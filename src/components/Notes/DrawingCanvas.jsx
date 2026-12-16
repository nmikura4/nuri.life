import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pen, Eraser, Undo2, Redo2, Trash2 } from 'lucide-react';
import safeStorage from '../../utils/safeStorage';
import { strokeWidthForSize } from './drawingScene';
import {
  EXCALIDRAW_WIDTH_FACTOR, appendPoint, drawStroke, drawStrokeCached, eventPressure, loadStrokes, sceneBounds, serializeInk, strokeBounds, strokeHit,
} from './inkScene';
import { tr } from '../../i18n';

// Холст-тетрадь (шеф 13.12) вместо Excalidraw: письмо пером без задержки.
// Готовые штрихи лежат на нижнем холсте и перерисовываются только при сдвиге, масштабе, ластике и отмене;
// текущий штрих дорисовывается на верхнем холсте кусками по кадрам, все точки пера (getCoalescedEvents) и нажим.
// Ладонь: после первого касания пером один палец не рисует (два пальца - сдвиг и масштаб); пока перо у экрана, пальцы не считаются.

const PREVIEW_MAX = 800;
const ZOOM_MIN = 0.1;
const ZOOM_MAX = 8;
const ERASER_RADIUS = 10; // в пикселях экрана
const COLOR_KEY = 'drawing_pen_color';
const START_VIEW = { scrollX: 0, scrollY: 0, zoom: 1 };
const COLORS = ['#1e1e1e', '#868e96', '#e03131', '#f08c00', '#2f9e44', '#1971c2', '#9c36b5'];

const PatternLayer = ({ pattern, view }) => {
  if (!pattern || pattern === 'none') return null;
  const z = view.zoom || 1;
  const s = (pattern === 'lines' ? 36 : pattern === 'grid' ? 30 : 24) * z;
  const mod = (v) => ((v % s) + s) % s;
  const xo = mod(0.5 + view.scrollX * z);
  const yo = mod(0.5 + view.scrollY * z);
  const stroke = 'rgba(0, 0, 0, 0.08)';
  return (
    <svg className="drawing-pattern" aria-hidden="true">
      <defs>
        <pattern id="drawing-pattern" width={s} height={s} patternUnits="userSpaceOnUse">
          {pattern === 'dots' && <circle cx={xo} cy={yo} r={1.5} fill={stroke} />}
          {pattern === 'lines' && <line x1={0} y1={yo} x2={s} y2={yo} stroke={stroke} strokeWidth={1.5} />}
          {pattern === 'grid' && (
            <>
              <line x1={xo} y1={0} x2={xo} y2={s} stroke={stroke} strokeWidth={1.5} />
              <line x1={0} y1={yo} x2={s} y2={yo} stroke={stroke} strokeWidth={1.5} />
            </>
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#drawing-pattern)" />
    </svg>
  );
};

const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
const withBounds = (s) => ({ ...s, b: strokeBounds(s) });
const touchList = (map) => [...map.values()];

const DrawingCanvas = ({ sceneJson, legacySceneJson, background, pattern, penSize, onReady }) => {
  const wrapRef = useRef(null);
  const baseRef = useRef(null);
  const liveRef = useRef(null);
  // Сцена читается один раз при открытии: дальше холст живёт своим состоянием
  const [initialStrokes] = useState(() => loadStrokes({ inkScene: sceneJson, excalidrawScene: legacySceneJson }).map(withBounds));
  const strokesRef = useRef(initialStrokes);
  const historyRef = useRef({ undo: [], redo: [] });
  const viewRef = useRef(START_VIEW);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1, fitted: false });
  const currentRef = useRef(null); // { mode: 'draw'|'erase', pointerId, pointerType, stroke, drawnTo, erased }
  const touchesRef = useRef(new Map()); // пальцы у экрана: id -> { x, y }
  const gestureRef = useRef(null); // сдвиг/масштаб двумя пальцами или средней кнопкой мыши
  const penSeenRef = useRef(false);
  const penDownRef = useRef(false);
  const dirtyRef = useRef(false);
  const frameRef = useRef({ id: 0, base: false, live: false });
  const cursorRef = useRef(null); // кружок ластика

  const [view, setView] = useState(START_VIEW);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(() => {
    const saved = safeStorage.getItem(COLOR_KEY, null);
    return COLORS.includes(saved) ? saved : COLORS[0];
  });
  const [counts, setCounts] = useState({ undo: 0, redo: 0, strokes: initialStrokes.length });
  const toolRef = useRef(tool);
  const colorRef = useRef(color);
  const widthRef = useRef(0);
  useEffect(() => {
    toolRef.current = tool;
    colorRef.current = color;
    widthRef.current = strokeWidthForSize(penSize) * EXCALIDRAW_WIDTH_FACTOR;
  }, [tool, color, penSize]);

  const setTransform = (ctx) => {
    const { dpr } = sizeRef.current;
    const { scrollX, scrollY, zoom } = viewRef.current;
    const k = dpr * zoom;
    ctx.setTransform(k, 0, 0, k, k * scrollX, k * scrollY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const renderBase = () => {
    const canvas = baseRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setTransform(ctx);
    const { w, h } = sizeRef.current;
    const { scrollX, scrollY, zoom } = viewRef.current;
    const left = -scrollX;
    const top = -scrollY;
    const right = left + w / zoom;
    const bottom = top + h / zoom;
    for (const s of strokesRef.current) {
      if (s.b.maxX < left || s.b.minX > right || s.b.maxY < top || s.b.minY > bottom) continue;
      drawStrokeCached(ctx, s);
    }
  };

  const clearLive = () => {
    const canvas = liveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const renderLive = () => {
    const canvas = liveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cur = currentRef.current;
    if (cur?.mode === 'draw') {
      // Только новые отрезки: уже нарисованное на верхнем холсте не трогаем
      const n = cur.stroke.p.length / 3;
      if (cur.drawnTo < n - 1) {
        setTransform(ctx);
        drawStroke(ctx, cur.stroke, cur.drawnTo + 1);
        cur.drawnTo = n - 1;
      }
      return;
    }
    clearLive();
    const c = cursorRef.current;
    if (c && toolRef.current === 'eraser') {
      const { dpr } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      ctx.arc(c.x, c.y, ERASER_RADIUS, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fill();
      ctx.stroke();
    }
  };

  const schedule = (what) => {
    const f = frameRef.current;
    if (what !== 'live') f.base = true;
    if (what !== 'base') f.live = true;
    if (f.id) return;
    f.id = requestAnimationFrame(() => {
      f.id = 0;
      if (f.base) { f.base = false; renderBase(); }
      if (f.live) { f.live = false; renderLive(); }
    });
  };

  const applyView = (next) => {
    viewRef.current = next;
    setView(next);
    if (currentRef.current?.mode === 'draw') {
      clearLive();
      currentRef.current.drawnTo = -1;
    }
    schedule('both');
  };

  const syncCounts = () => {
    const hist = historyRef.current;
    setCounts({ undo: hist.undo.length, redo: hist.redo.length, strokes: strokesRef.current.length });
  };

  const pushHistory = (entry) => {
    const hist = historyRef.current;
    hist.undo.push(entry);
    if (hist.undo.length > 200) hist.undo.shift();
    hist.redo = [];
    dirtyRef.current = true;
    syncCounts();
  };

  const toWorld = (sx, sy) => {
    const { scrollX, scrollY, zoom } = viewRef.current;
    return { x: sx / zoom - scrollX, y: sy / zoom - scrollY };
  };

  const localPoint = (e) => {
    const rect = liveRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  // Ластик проверяет весь путь от прошлой точки шагами в полрадиуса: быстрый взмах не перепрыгивает линию
  const eraseAt = (cur, sx, sy) => {
    const r = ERASER_RADIUS / viewRef.current.zoom;
    const end = toWorld(sx, sy);
    const start = cur.last || end;
    cur.last = end;
    const steps = Math.min(500, Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / (r / 2))));
    const strokes = strokesRef.current;
    let changed = false;
    for (let k = 1; k <= steps; k += 1) {
      const x = start.x + ((end.x - start.x) * k) / steps;
      const y = start.y + ((end.y - start.y) * k) / steps;
      for (let i = strokes.length - 1; i >= 0; i -= 1) {
        if (strokeHit(strokes[i], x, y, r, strokes[i].b)) {
          cur.erased.push({ stroke: strokes[i], index: i });
          strokes.splice(i, 1);
          changed = true;
        }
      }
    }
    if (changed) schedule('base');
  };

  const addPoints = (cur, e) => {
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const list = events.length ? events : [e];
    const rect = liveRef.current.getBoundingClientRect();
    const zoom = viewRef.current.zoom;
    for (const ev of list) {
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      if (cur.mode === 'erase') {
        eraseAt(cur, sx, sy);
      } else {
        const { x, y } = toWorld(sx, sy);
        appendPoint(cur.stroke.p, x, y, eventPressure(ev.pointerType || e.pointerType, ev.pressure), 0.5 / zoom);
      }
    }
    schedule('live');
  };

  const startStroke = (e, mode) => {
    const pt = localPoint(e);
    const cur = { mode, pointerId: e.pointerId, pointerType: e.pointerType, drawnTo: -1, erased: [] };
    if (mode === 'draw') {
      const { x, y } = toWorld(pt.x, pt.y);
      cur.stroke = { c: colorRef.current, w: widthRef.current, p: [] };
      appendPoint(cur.stroke.p, x, y, eventPressure(e.pointerType, e.pressure), 0);
      clearLive();
    } else {
      eraseAt(cur, pt.x, pt.y);
    }
    currentRef.current = cur;
    schedule('live');
  };

  // Палец, принятый за начало штриха, оказался ладонью или вторым пальцем - штрих выбрасывается без следа
  const discardStroke = () => {
    const cur = currentRef.current;
    if (!cur) return;
    if (cur.mode === 'erase' && cur.erased.length) {
      for (let i = cur.erased.length - 1; i >= 0; i -= 1) strokesRef.current.splice(cur.erased[i].index, 0, cur.erased[i].stroke);
      schedule('base');
    }
    currentRef.current = null;
    clearLive();
    schedule('live');
  };

  const finishStroke = () => {
    const cur = currentRef.current;
    if (!cur) return;
    currentRef.current = null;
    if (cur.mode === 'draw') {
      const stroke = withBounds(cur.stroke);
      strokesRef.current.push(stroke);
      // Готовый штрих - на нижний холст одним проходом, без перерисовки остальных
      const canvas = baseRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        setTransform(ctx);
        drawStroke(ctx, stroke);
      }
      clearLive();
      pushHistory({ type: 'add', stroke });
    } else {
      if (cur.erased.length) pushHistory({ type: 'erase', items: cur.erased });
      schedule('live');
    }
  };

  const pinchState = () => {
    const pts = touchList(touchesRef.current);
    if (pts.length < 2) return null;
    return {
      mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
    };
  };

  const startPinch = () => {
    const st = pinchState();
    gestureRef.current = st ? { kind: 'touch', ...st, view: { ...viewRef.current } } : null;
  };

  const moveGesture = (mid, dist) => {
    const g = gestureRef.current;
    const v0 = g.view;
    const zoom = g.dist > 0 && dist > 0 ? clampZoom((v0.zoom * dist) / g.dist) : v0.zoom;
    const wx = g.mid.x / v0.zoom - v0.scrollX;
    const wy = g.mid.y / v0.zoom - v0.scrollY;
    applyView({ zoom, scrollX: mid.x / zoom - wx, scrollY: mid.y / zoom - wy });
  };

  const onPointerDown = (e) => {
    const pt = localPoint(e);
    if (e.pointerType === 'touch') {
      touchesRef.current.set(e.pointerId, pt);
      if (penDownRef.current) return;
      if (touchesRef.current.size >= 2) {
        if (currentRef.current?.pointerType === 'touch') discardStroke();
        startPinch();
        return;
      }
      if (penSeenRef.current || currentRef.current) return;
      startStroke(e, toolRef.current === 'eraser' ? 'erase' : 'draw');
      return;
    }
    if (e.pointerType === 'pen') {
      penSeenRef.current = true;
      penDownRef.current = true;
      gestureRef.current = null;
      if (currentRef.current?.pointerType === 'touch') discardStroke();
    }
    if (e.pointerType === 'mouse' && e.button === 1) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      gestureRef.current = { kind: 'mouse', pointerId: e.pointerId, mid: pt, dist: 0, view: { ...viewRef.current } };
      return;
    }
    if (e.button !== 0 || currentRef.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    // Кнопка-ластик на пере (buttons 32) стирает, даже если выбрано перо
    startStroke(e, toolRef.current === 'eraser' || (e.buttons & 32) ? 'erase' : 'draw');
  };

  const onPointerMove = (e) => {
    const pt = localPoint(e);
    if (e.pointerType === 'touch' && touchesRef.current.has(e.pointerId)) touchesRef.current.set(e.pointerId, pt);
    const g = gestureRef.current;
    if (g?.kind === 'mouse' && g.pointerId === e.pointerId) { moveGesture(pt, 0); return; }
    if (g?.kind === 'touch' && e.pointerType === 'touch') {
      const st = pinchState();
      if (st) moveGesture(st.mid, st.dist);
      return;
    }
    if (toolRef.current === 'eraser' && e.pointerType !== 'touch') {
      cursorRef.current = pt;
      if (!currentRef.current) schedule('live');
    }
    const cur = currentRef.current;
    if (cur && cur.pointerId === e.pointerId) addPoints(cur, e);
  };

  const onPointerUp = (e) => {
    if (e.pointerType === 'pen') penDownRef.current = false;
    if (e.pointerType === 'touch') {
      touchesRef.current.delete(e.pointerId);
      // Палец, оставшийся после щипка, не рисует и не двигает
      if (gestureRef.current?.kind === 'touch') {
        if (touchesRef.current.size >= 2) startPinch();
        else gestureRef.current = null;
      }
    }
    if (gestureRef.current?.kind === 'mouse' && gestureRef.current.pointerId === e.pointerId) gestureRef.current = null;
    if (currentRef.current?.pointerId === e.pointerId) finishStroke();
  };

  const onPointerLeave = () => {
    if (cursorRef.current) { cursorRef.current = null; schedule('live'); }
  };

  const undo = useCallback(() => {
    if (currentRef.current) return;
    const hist = historyRef.current;
    const entry = hist.undo.pop();
    if (!entry) return;
    const strokes = strokesRef.current;
    if (entry.type === 'add') {
      const i = strokes.indexOf(entry.stroke);
      if (i >= 0) strokes.splice(i, 1);
    } else if (entry.type === 'erase') {
      for (let i = entry.items.length - 1; i >= 0; i -= 1) strokes.splice(entry.items[i].index, 0, entry.items[i].stroke);
    } else if (entry.type === 'clear') {
      strokesRef.current = [...entry.strokes];
    }
    hist.redo.push(entry);
    dirtyRef.current = true;
    syncCounts();
    schedule('base');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const redo = useCallback(() => {
    if (currentRef.current) return;
    const hist = historyRef.current;
    const entry = hist.redo.pop();
    if (!entry) return;
    const strokes = strokesRef.current;
    if (entry.type === 'add') strokes.push(entry.stroke);
    else if (entry.type === 'erase') {
      for (const it of entry.items) {
        const i = strokes.indexOf(it.stroke);
        if (i >= 0) strokes.splice(i, 1);
      }
    } else if (entry.type === 'clear') strokesRef.current = [];
    hist.undo.push(entry);
    dirtyRef.current = true;
    syncCounts();
    schedule('base');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearAll = () => {
    if (currentRef.current || !strokesRef.current.length) return;
    const entry = { type: 'clear', strokes: [...strokesRef.current] };
    strokesRef.current = [];
    pushHistory(entry);
    schedule('base');
  };

  // Размер холстов под окно и плотность пикселей экрана; при первом размере - показать рисунок целиком
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      for (const c of [baseRef.current, liveRef.current]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const size = sizeRef.current;
      size.w = w; size.h = h; size.dpr = dpr;
      if (!size.fitted) {
        size.fitted = true;
        const b = sceneBounds(strokesRef.current);
        if (b) {
          const bw = b.maxX - b.minX;
          const bh = b.maxY - b.minY;
          const zoom = clampZoom(Math.min(1, (w - 48) / Math.max(bw, 1), (h - 48) / Math.max(bh, 1)));
          applyView({ zoom, scrollX: w / (2 * zoom) - (b.minX + bw / 2), scrollY: h / (2 * zoom) - (b.minY + bh / 2) });
          return;
        }
      }
      if (currentRef.current?.mode === 'draw') currentRef.current.drawnTo = -1;
      schedule('both');
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Колесо: сдвиг; с Ctrl (и щипок на тачпаде) - масштаб вокруг курсора
  useEffect(() => {
    const canvas = liveRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) {
        const pt = localPoint(e);
        const zoom = clampZoom(v.zoom * Math.exp(-e.deltaY * 0.01));
        const wx = pt.x / v.zoom - v.scrollX;
        const wy = pt.y / v.zoom - v.scrollY;
        applyView({ zoom, scrollX: pt.x / zoom - wx, scrollY: pt.y / zoom - wy });
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        applyView({ ...v, scrollX: v.scrollX - dx / v.zoom, scrollY: v.scrollY - dy / v.zoom });
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, кроме полей ввода (название рисунка)
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  useEffect(() => {
    const frame = frameRef.current;
    return () => cancelAnimationFrame(frame.id);
  }, []);

  const handle = useMemo(() => ({
    // Снимок для сохранения. Ничего не меняли - null: заметка сохраняется как была (в том числе старый рисунок Excalidraw).
    async getSnapshot() {
      if (!dirtyRef.current) return null;
      const strokes = strokesRef.current;
      const { count, json } = serializeInk(strokes);
      let image;
      if (count > 0) {
        try {
          const b = sceneBounds(strokes);
          const pad = 16;
          const bw = b.maxX - b.minX + pad * 2;
          const bh = b.maxY - b.minY + pad * 2;
          const scale = Math.min(1, PREVIEW_MAX / Math.max(bw, bh, 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(bw * scale));
          canvas.height = Math.max(1, Math.round(bh * scale));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = background || '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.setTransform(scale, 0, 0, scale, scale * (pad - b.minX), scale * (pad - b.minY));
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const s of strokes) drawStroke(ctx, s);
          image = canvas.toDataURL('image/png');
        } catch (e) {
          console.error('Drawing preview export failed', e);
        }
      }
      return { count, json, image };
    },
  }), [background]);

  useEffect(() => { onReady?.(handle); }, [handle, onReady]);

  const pickColor = (c) => {
    setColor(c);
    setTool('pen');
    safeStorage.setItem(COLOR_KEY, c);
  };

  return (
    <div ref={wrapRef} className="drawing-canvas" style={{ background: background || '#ffffff' }}>
      <PatternLayer pattern={pattern} view={view} />
      <canvas ref={baseRef} className="ink-layer" aria-hidden="true" />
      <canvas
        ref={liveRef}
        className={`ink-layer ink-input${tool === 'eraser' ? ' is-eraser' : ''}`}
        aria-label={tr('Drawing canvas')}
        data-testid="ink-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="ink-toolbar" role="toolbar" aria-label={tr('Drawing tools')}>
        <button type="button" className={`ink-btn${tool === 'pen' ? ' is-active' : ''}`} onClick={() => setTool('pen')} title={tr('Pen')} aria-pressed={tool === 'pen'}>
          <Pen size={18} />
        </button>
        <button type="button" className={`ink-btn${tool === 'eraser' ? ' is-active' : ''}`} onClick={() => setTool('eraser')} title={tr('Eraser')} aria-pressed={tool === 'eraser'}>
          <Eraser size={18} />
        </button>
        <span className="ink-sep" aria-hidden="true" />
        {COLORS.map(c => (
          <button
            key={c}
            type="button"
            className={`ink-swatch${tool === 'pen' && color === c ? ' is-active' : ''}`}
            style={{ '--swatch': c }}
            onClick={() => pickColor(c)}
            title={c}
            aria-label={tr('Color {color}', { color: c })}
            aria-pressed={color === c}
          />
        ))}
        <span className="ink-sep" aria-hidden="true" />
        <button type="button" className="ink-btn" onClick={undo} disabled={!counts.undo} title={tr('Undo (Ctrl+Z)')} aria-label={tr('Undo')}><Undo2 size={18} /></button>
        <button type="button" className="ink-btn" onClick={redo} disabled={!counts.redo} title={tr('Redo (Ctrl+Shift+Z)')} aria-label={tr('Redo')}><Redo2 size={18} /></button>
        <button type="button" className="ink-btn" onClick={clearAll} disabled={!counts.strokes} title={tr('Clear')} aria-label={tr('Clear')}><Trash2 size={18} /></button>
      </div>
    </div>
  );
};

export default DrawingCanvas;
