// Свой холст-тетрадь вместо Excalidraw (шеф 13.12): только штрихи пера, без фигур и текста.
// Рисунок хранится в заметке полем inkScene - JSON-строкой (Firestore не любит вложенные массивы):
//   { type: 'nuri-ink', version: 1, strokes: [{ c: '#rrggbb', w: <ширина>, p: [x, y, нажим 0-100, x, y, нажим, ...] }] }
// Координаты - мировые (до сдвига и масштаба), с точностью 0,1. Нажим 50 = обычная толщина (мышь, палец, Excalidraw без нажима).
// Старые рисунки Excalidraw (excalidrawScene) читаются: штрихи пера переносятся, фигуры и текст - нет (шеф: «рисунки не волнуют»).

export const INK_TYPE = 'nuri-ink';
export const INK_VERSION = 1;
// Видимая ширина линии Excalidraw при среднем нажиме = 6 x strokeWidth (perfect-freehand, size = 4.25 x strokeWidth).
export const EXCALIDRAW_WIDTH_FACTOR = 6;
export const DEFAULT_PRESSURE = 50;
const MAX_WIDTH = 200;
const MAX_COORD = 1e6;
const MAX_STROKES = 20000;
const MAX_POINTS = 50000;
const COLOR_RE = /^#[0-9a-f]{6}$/i;

const round1 = (v) => Math.round(v * 10) / 10;
const clampPressure = (v) => Math.min(100, Math.max(0, Math.round(v)));

// Множитель ширины от нажима, как у Excalidraw (thinning 0.6, easing sin): 50 -> 1, 0 -> ~0.45, 100 -> ~1.34
export const pressureFactor = (pressure) => {
  const p = Math.min(1, Math.max(0, pressure / 100));
  return Math.sin((Math.PI / 2) * (0.5 - 0.6 * (0.5 - p))) / Math.SQRT1_2;
};

// Нажим события указателя -> 0-100. Только перо даёт настоящий нажим; мышь и палец - обычная толщина.
export const eventPressure = (pointerType, pressure) => {
  if (pointerType !== 'pen' || !Number.isFinite(pressure) || pressure <= 0) return DEFAULT_PRESSURE;
  return clampPressure(pressure * 100);
};

// Проверка одного штриха; неверный -> null
export const cleanStroke = (s) => {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  if (typeof s.c !== 'string' || !COLOR_RE.test(s.c)) return null;
  if (typeof s.w !== 'number' || !Number.isFinite(s.w) || s.w <= 0 || s.w > MAX_WIDTH) return null;
  if (!Array.isArray(s.p) || s.p.length < 3 || s.p.length % 3 !== 0 || s.p.length > MAX_POINTS * 3) return null;
  for (let i = 0; i < s.p.length; i += 1) {
    const v = s.p[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    if (i % 3 === 2 ? v < 0 || v > 100 : Math.abs(v) > MAX_COORD) return null;
  }
  return { c: s.c.toLowerCase(), w: s.w, p: s.p };
};

export const parseInkScene = (raw) => {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.type !== INK_TYPE || !Array.isArray(data.strokes)) return null;
    return { strokes: data.strokes.slice(0, MAX_STROKES).map(cleanStroke).filter(Boolean) };
  } catch {
    return null;
  }
};

export const serializeInk = (strokes) => {
  const clean = (strokes || []).map(cleanStroke).filter(Boolean);
  return {
    count: clean.length,
    json: JSON.stringify({ type: INK_TYPE, version: INK_VERSION, strokes: clean.map(({ c, w, p }) => ({ c, w, p })) }),
  };
};

// Старая сцена Excalidraw -> штрихи: только живые freedraw, поворот не учитывается (у пера его не бывает)
export const strokesFromExcalidraw = (raw) => {
  if (typeof raw !== 'string' || !raw) return [];
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!data || !Array.isArray(data.elements)) return [];
  const out = [];
  for (const el of data.elements) {
    if (!el || el.type !== 'freedraw' || el.isDeleted || !Array.isArray(el.points) || !el.points.length) continue;
    const x0 = Number(el.x) || 0;
    const y0 = Number(el.y) || 0;
    const sw = Number(el.strokeWidth);
    const color = typeof el.strokeColor === 'string' && COLOR_RE.test(el.strokeColor) ? el.strokeColor : '#1e1e1e';
    const usePressure = !el.simulatePressure && Array.isArray(el.pressures) && el.pressures.length === el.points.length;
    const p = [];
    el.points.forEach((pt, i) => {
      if (!Array.isArray(pt)) return;
      const x = x0 + Number(pt[0]);
      const y = y0 + Number(pt[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const pr = usePressure && Number.isFinite(el.pressures[i]) ? clampPressure(el.pressures[i] * 100) : DEFAULT_PRESSURE;
      p.push(round1(x), round1(y), pr);
    });
    const stroke = cleanStroke({ c: color, w: (Number.isFinite(sw) && sw > 0 ? sw : 1) * EXCALIDRAW_WIDTH_FACTOR, p });
    if (stroke) out.push(stroke);
  }
  return out;
};

// Что открыть: новый формат, иначе перенос из Excalidraw, иначе пусто
export const loadStrokes = ({ inkScene, excalidrawScene }) => {
  const ink = parseInkScene(inkScene);
  if (ink) return ink.strokes;
  return strokesFromExcalidraw(excalidrawScene);
};

// Добавить точку к штриху; точка ближе minDist к прошлой не пишется (экономия места), нажим при этом обновляется
export const appendPoint = (p, x, y, pressure, minDist = 0.5) => {
  const n = p.length;
  const rx = round1(x);
  const ry = round1(y);
  if (n >= 3 && Math.hypot(rx - p[n - 3], ry - p[n - 2]) < minDist) {
    p[n - 1] = Math.max(p[n - 1], pressure);
    return false;
  }
  p.push(rx, ry, pressure);
  return true;
};

export const strokeBounds = (s) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < s.p.length; i += 3) {
    if (s.p[i] < minX) minX = s.p[i];
    if (s.p[i] > maxX) maxX = s.p[i];
    if (s.p[i + 1] < minY) minY = s.p[i + 1];
    if (s.p[i + 1] > maxY) maxY = s.p[i + 1];
  }
  const pad = (s.w * pressureFactor(100)) / 2;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
};

export const sceneBounds = (strokes) => {
  if (!strokes.length) return null;
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const s of strokes) {
    const sb = strokeBounds(s);
    b.minX = Math.min(b.minX, sb.minX);
    b.minY = Math.min(b.minY, sb.minY);
    b.maxX = Math.max(b.maxX, sb.maxX);
    b.maxY = Math.max(b.maxY, sb.maxY);
  }
  return b;
};

const distToSegment = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

// Задевает ли ластик (круг радиуса r вокруг x, y) штрих
export const strokeHit = (s, x, y, r, bounds = strokeBounds(s)) => {
  if (x < bounds.minX - r || x > bounds.maxX + r || y < bounds.minY - r || y > bounds.maxY + r) return false;
  const p = s.p;
  if (p.length === 3) return Math.hypot(x - p[0], y - p[1]) <= r + (s.w * pressureFactor(p[2])) / 2;
  for (let i = 3; i < p.length; i += 3) {
    const half = (s.w * pressureFactor(Math.max(p[i - 1], p[i + 2]))) / 2;
    if (distToSegment(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) <= r + half) return true;
  }
  return false;
};

// Ширина отрезка с округлением до 5 %: соседние отрезки почти одной ширины идут одним путём - быстрее, на глаз не видно
const segmentWidth = (s, pa, pb) => {
  const raw = s.w * pressureFactor((pa + pb) / 2);
  const step = Math.max(0.05, s.w * 0.05);
  return Math.max(0.05, Math.round(raw / step) * step);
};

// Готовый штрих для перерисовки нижнего холста: контуры (Path2D) строятся один раз и кэшируются в объекте штриха
export const drawStrokeCached = (ctx, s) => {
  if (typeof Path2D === 'undefined' || s.p.length < 6) { drawStroke(ctx, s); return; }
  if (!s.runs) {
    const p = s.p;
    const n = p.length / 3;
    const runs = [];
    let run = null;
    for (let i = 1; i < n; i += 1) {
      const w = segmentWidth(s, p[i * 3 - 1], p[i * 3 + 2]);
      if (!run || run.w !== w) {
        run = { w, path: new Path2D() };
        run.path.moveTo(p[i * 3 - 3], p[i * 3 - 2]);
        runs.push(run);
      }
      run.path.lineTo(p[i * 3], p[i * 3 + 1]);
    }
    Object.defineProperty(s, 'runs', { value: runs, enumerable: false });
  }
  ctx.strokeStyle = s.c;
  for (const r of s.runs) {
    ctx.lineWidth = r.w;
    ctx.stroke(r.path);
  }
};

// Рисует штрих с точки from (номер точки) до конца
export const drawStroke = (ctx, s, from = 0) => {
  const p = s.p;
  const n = p.length / 3;
  ctx.strokeStyle = s.c;
  ctx.fillStyle = s.c;
  if (n === 1) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], (s.w * pressureFactor(p[2])) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const start = Math.max(1, from);
  let width = -1;
  for (let i = start; i < n; i += 1) {
    const w = segmentWidth(s, p[i * 3 - 1], p[i * 3 + 2]);
    if (w !== width) {
      if (width > 0) ctx.stroke();
      width = w;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(p[i * 3 - 3], p[i * 3 - 2]);
    }
    ctx.lineTo(p[i * 3], p[i * 3 + 1]);
  }
  if (width > 0) ctx.stroke();
};
