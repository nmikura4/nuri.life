// Хранение рисунка Excalidraw в заметке (Veyvo №945).
// Сцена пишется JSON-строкой: Firestore не принимает вложенные массивы (точки линий - [[x, y], ...]).
// Старые поля tldraw (tldrawSnapshot, canvasImage) не трогаются: заметка без excalidrawScene открывается пустым холстом.

// Шкала пера 0-10 (шеф 13.12): 0-5 - новые тонкие ступени, 6-10 - бывшие 1-5 (толщины 1, 2, 4, 6, 8 как раньше).
// Номер ступени хранится в браузере под новым ключом; старое значение 1-5 переносится как n+5, чтобы толщина не прыгнула.
export const PEN_SIZE_KEY = 'drawing_pen_size_v2';
export const LEGACY_PEN_SIZE_KEYS = ['drawing_pen_size', 'tldraw_pen_size'];
export const PEN_SIZE_MIN = 0;
export const PEN_SIZE_MAX = 10;
export const DEFAULT_PEN_SIZE = '7';

const STROKE_WIDTHS = [0.25, 0.4, 0.5, 0.6, 0.75, 0.85, 1, 2, 4, 6, 8];

const clampSize = (n) => Math.min(Math.max(n, PEN_SIZE_MIN), PEN_SIZE_MAX);

// Ступень 0-10 -> ширина линии Excalidraw; мусор -> по умолчанию, края -> ближайшая допустимая
export const strokeWidthForSize = (size) => {
  const n = Math.round(Number(size));
  if (size === null || size === undefined || size === '' || !Number.isFinite(n)) return STROKE_WIDTHS[Number(DEFAULT_PEN_SIZE)];
  return STROKE_WIDTHS[clampSize(n)];
};

// Начальная ступень: новый ключ как есть, иначе старый (1-5) + 5, иначе по умолчанию
export const initialPenSize = (getItem) => {
  const currentRaw = getItem(PEN_SIZE_KEY);
  const current = Math.round(Number(currentRaw));
  if (currentRaw != null && currentRaw !== '' && Number.isFinite(current)) return String(clampSize(current));
  for (const key of LEGACY_PEN_SIZE_KEYS) {
    const raw = getItem(key);
    const old = Math.round(Number(raw));
    if (raw != null && raw !== '' && Number.isFinite(old)) return String(Math.min(Math.max(old, 1), 5) + 5);
  }
  return DEFAULT_PEN_SIZE;
};

export const parseScene = (raw) => {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.elements)) return null;
    const files = data.files && typeof data.files === 'object' && !Array.isArray(data.files) ? data.files : {};
    return { elements: data.elements, files };
  } catch {
    return null;
  }
};

// Только живые элементы и только те файлы (картинки), на которые они ссылаются
export const serializeScene = (elements, files) => {
  const live = (elements || []).filter(el => el && !el.isDeleted);
  const used = new Set(live.map(el => el.fileId).filter(Boolean));
  const keptFiles = {};
  for (const [id, file] of Object.entries(files || {})) {
    if (used.has(id)) keptFiles[id] = file;
  }
  return { count: live.length, json: JSON.stringify({ type: 'nuri-excalidraw', version: 1, elements: live, files: keptFiles }) };
};

// Что писать в заметку при сохранении.
// Холст пуст и заметка ещё не была в Excalidraw (новая или старая tldraw) - сцену не пишем, превью оставляем как было.
export const planDrawingSave = ({ count, json, hadScene, oldImage, newImage }) => {
  if (count === 0 && !hadScene) return { excalidrawScene: undefined, canvasImage: oldImage || null };
  if (count === 0) return { excalidrawScene: json, canvasImage: null };
  return { excalidrawScene: json, canvasImage: newImage ?? oldImage ?? null };
};
