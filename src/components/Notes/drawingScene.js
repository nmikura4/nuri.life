// Хранение рисунка Excalidraw в заметке (Veyvo №945).
// Сцена пишется JSON-строкой: Firestore не принимает вложенные массивы (точки линий - [[x, y], ...]).
// Старые поля tldraw (tldrawSnapshot, canvasImage) не трогаются: заметка без excalidrawScene открывается пустым холстом.

export const PEN_SIZE_KEY = 'drawing_pen_size';
export const OLD_PEN_SIZE_KEY = 'tldraw_pen_size';

const STROKE_WIDTHS = [1, 2, 4, 6, 8];

// Толщина пера 1-5 -> ширина линии Excalidraw; мусор и края -> ближайшее допустимое
export const strokeWidthForSize = (size) => {
  const n = Math.round(Number(size));
  if (!Number.isFinite(n)) return STROKE_WIDTHS[1];
  return STROKE_WIDTHS[Math.min(Math.max(n, 1), 5) - 1];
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
