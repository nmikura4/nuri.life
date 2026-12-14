import { useEffect, useRef, useState } from 'react';
import { applyDrag } from './calendarLayout';
import './CalendarDrag.css';

// N60: перетаскивание карточки (другое время и день) и растяжение за нижний край (время конца).
// Мышь: тянуть сразу. Палец: карточку - после удержания (иначе листается календарь), край - сразу.
const LONG_PRESS_MS = 350;
const MOUSE_SLOP = 4;
const TOUCH_SLOP = 8;
const EDGE_PX = 48;      // у края прокрутки - автопрокрутка
const EDGE_SPEED = 12;   // px за кадр

/**
 * scrollRef - прокручиваемый блок с сеткой; колонки дней внутри помечены data-date (для смены дня).
 * pxPerMin - масштаб сетки; minM/maxM - видимые часы; onCommit(item, {startM, endM, dateStr}) - отпустили.
 * Возвращает preview ({id, startM, endM, dateStr} во время перетаскивания) и startDrag(event, item, mode).
 * item: {id, startM, endM, dateStr, canChangeDay}; mode: 'move' | 'resize'.
 */
export function useCalendarDrag({ scrollRef, pxPerMin, minM, maxM, onCommit }) {
  const [preview, setPreview] = useState(null);
  const sessionRef = useRef(null);

  // Пока тянем пальцем, календарь не листается (слушатель не пассивный, висит всё время - решение принимается на касании)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const onTouchMove = (e) => { if (sessionRef.current?.active) e.preventDefault(); };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, [scrollRef]);

  // Уход со страницы посреди перетаскивания - снять слушатели
  useEffect(() => () => sessionRef.current?.stop(), []);

  const startDrag = (e, item, mode) => {
    if (!onCommit || sessionRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (mode === 'resize') e.stopPropagation();
    const el = scrollRef.current;
    const isTouch = e.pointerType === 'touch';
    const s = {
      item, mode, isTouch, active: false,
      pointerId: e.pointerId,
      x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
      scroll0: el ? el.scrollTop : 0,
      timer: null, raf: 0, last: null,
    };
    sessionRef.current = s;

    const compute = () => {
      const box = scrollRef.current;
      const dy = s.y - s.y0 + ((box ? box.scrollTop : 0) - s.scroll0);
      const { startM, endM } = applyDrag({ mode, startM: item.startM, endM: item.endM, deltaMin: dy / pxPerMin, minM, maxM });
      let dateStr = item.dateStr;
      if (mode === 'move' && item.canChangeDay && box) {
        const cols = [...box.querySelectorAll('[data-date]')];
        if (cols.length > 1) {
          let best = null;
          let bestDist = Infinity;
          cols.forEach(col => {
            const r = col.getBoundingClientRect();
            const dist = s.x < r.left ? r.left - s.x : s.x > r.right ? s.x - r.right : 0;
            if (dist < bestDist) { bestDist = dist; best = col; }
          });
          if (best) dateStr = best.dataset.date;
        }
      }
      return { startM, endM, dateStr };
    };

    const update = () => {
      const next = compute();
      const prev = s.last;
      if (!prev || prev.startM !== next.startM || prev.endM !== next.endM || prev.dateStr !== next.dateStr) {
        s.last = next;
        setPreview({ id: item.id, ...next });
      }
    };

    // Автопрокрутка, пока палец/мышь у верхнего или нижнего края
    const tick = () => {
      const box = scrollRef.current;
      if (box) {
        const r = box.getBoundingClientRect();
        let step = 0;
        if (s.y < r.top + EDGE_PX) step = -EDGE_SPEED;
        else if (s.y > r.bottom - EDGE_PX) step = EDGE_SPEED;
        if (step) {
          const before = box.scrollTop;
          box.scrollTop = before + step;
          if (box.scrollTop !== before) update();
        }
      }
      s.raf = requestAnimationFrame(tick);
    };

    const activate = () => {
      s.active = true;
      clearTimeout(s.timer);
      document.body.classList.add('cal-dragging');
      if (mode === 'resize') document.body.classList.add('cal-resizing');
      if (isTouch) navigator.vibrate?.(10);
      update();
      if (typeof requestAnimationFrame === 'function') s.raf = requestAnimationFrame(tick);
    };

    const stop = () => {
      clearTimeout(s.timer);
      if (s.raf) cancelAnimationFrame(s.raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('contextmenu', onContextMenu, true);
      document.body.classList.remove('cal-dragging', 'cal-resizing');
      if (sessionRef.current === s) sessionRef.current = null;
    };
    s.stop = stop;

    // После перетаскивания браузер шлёт click - он не должен открыть задачу или «новую задачу» в колонке
    const swallowNextClick = () => {
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 300);
    };

    function onMove(ev) {
      if (ev.pointerId !== s.pointerId) return;
      s.x = ev.clientX;
      s.y = ev.clientY;
      if (!s.active) {
        const dist = Math.hypot(s.x - s.x0, s.y - s.y0);
        if (isTouch && mode === 'move') { if (dist > TOUCH_SLOP) stop(); return; }
        if (dist > (isTouch ? 2 : MOUSE_SLOP)) activate();
        else return;
      }
      update();
    }

    function onUp(ev) {
      if (ev.pointerId !== s.pointerId) return;
      if (!s.active) { stop(); return; }
      s.x = ev.clientX;
      s.y = ev.clientY;
      const final = compute();
      stop();
      swallowNextClick();
      const changed = final.startM !== item.startM || final.endM !== item.endM || final.dateStr !== item.dateStr;
      if (changed) onCommit(item, final);
      setPreview(null);
    }

    function onCancel(ev) {
      if (ev.pointerId !== s.pointerId) return;
      stop();
      setPreview(null);
    }

    function onKey(ev) {
      if (ev.key === 'Escape' && s.active) { stop(); swallowNextClick(); setPreview(null); }
    }

    function onContextMenu(ev) { if (isTouch) ev.preventDefault(); }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    window.addEventListener('contextmenu', onContextMenu, true);
    if (isTouch && mode === 'move') s.timer = setTimeout(activate, LONG_PRESS_MS);
  };

  return { preview, startDrag, enabled: !!onCommit };
}

/** Задачи с подставленным местом из preview - раскладка рисует карточку там, куда её тянут */
export const withPreview = (tasks, preview, fieldsFor) => {
  if (!preview) return tasks;
  return tasks.map(t => (t.id === preview.id ? { ...t, ...fieldsFor(t, preview) } : t));
};
