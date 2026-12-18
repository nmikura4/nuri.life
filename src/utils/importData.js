import { parseInkScene, serializeInk } from '../components/Notes/inkScene';
import { validDayRow } from './dayRecords';
import { LANGUAGES, tr } from '../i18n';

// Collections that a JSON import may write; each item is stored under its own `id`, so a repeat import overwrites, not duplicates.
const IMPORT_COLLECTIONS = ['tasks', 'notes', 'habits', 'categories', 'transactions', 'days'];

// Limits (audit F12): the file is read whole in the browser, and a Firestore document is at most 1 MiB.
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const MAX_ROWS_PER_COLLECTION = 10000;
const MAX_ROW_BYTES = 900 * 1024;
const MAX_CHAT_MESSAGES = 500;

// Expected types of known fields; a field of another type makes the whole file invalid.
const STR = 'string', NUM = 'number', ARR = 'array', OBJ = 'object';
const FIELD_TYPES = {
  tasks: { title: STR, desc: STR, description: STR, status: STR, priority: STR, project: STR, deadline: STR, deadlineTime: STR, startTime: STR, recurrence: STR, recurrenceEndDate: STR, tags: ARR, subtasks: ARR, linkedNotes: ARR },
  notes: { title: STR, content: STR, color: STR, mood: STR, type: STR, updatedAt: STR, tags: ARR, linkedTasks: ARR },
  habits: { name: STR, desc: STR, color: STR, frequency: STR, logs: OBJ },
  categories: { name: STR, type: STR, iconName: STR, order: NUM, subcategories: ARR },
  transactions: { type: STR, amount: NUM, date: STR, categoryId: STR, subcategoryId: STR, comment: STR, counterparty: STR, person: STR, paymentMethod: STR, tags: ARR },
};

// Fields every item must have (N41): without them the app breaks (search calls title.toLowerCase, sums need amount).
const REQUIRED = {
  tasks: ['title'],
  habits: ['name'],
  categories: ['name', 'type'],
  transactions: ['amount', 'date'],
};
// Lists that the app reads as lists of strings (search calls tag.toLowerCase).
const STRING_LISTS = { tasks: ['tags'], notes: ['tags'], transactions: ['tags'] };

const typeOf = (v) => (Array.isArray(v) ? ARR : v === null ? 'null' : typeof v);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDataImage = (v) => typeof v === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(v);
const isStorageUrl = (v) => typeof v === 'string' && v.startsWith('https://firebasestorage.googleapis.com/');

/**
 * Export row (N43): an attachment goes out without its download link - the link carries an access token.
 * Name, path, size and type stay as a record of what was attached.
 */
export function exportRow(row) {
  if (!isPlainObject(row) || !isPlainObject(row.file)) return row;
  const { url: _url, ...file } = row.file;
  return { ...row, file };
}

// Attachment from our own export (no link): the item is written field by field and its current attachment is kept.
const isExportedFile = (file) => isPlainObject(file) && !('url' in file);

/** Attachment: only a file in this project's Storage; anything else (links to other sites, other projects) is dropped. */
function cleanFile(file) {
  if (!isPlainObject(file) || !isStorageUrl(file.url)) return null;
  return {
    name: String(file.name || 'file').slice(0, 255),
    url: file.url,
    path: typeof file.path === 'string' ? file.path : null,
    size: Number.isFinite(file.size) ? file.size : 0,
    type: typeof file.type === 'string' ? file.type : '',
  };
}

// Drawing (Veyvo №945): only regular Excalidraw shapes; embedded web pages are dropped, element links only http(s),
// pictures only embedded images that some element uses. A broken scene becomes null (the note opens an empty canvas).
const SCENE_ELEMENT_TYPES = new Set(['rectangle', 'diamond', 'ellipse', 'arrow', 'line', 'freedraw', 'text', 'image', 'frame']);
function cleanScene(raw) {
  if (typeof raw !== 'string') return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!isPlainObject(data) || !Array.isArray(data.elements)) return null;
  const elements = data.elements
    .filter(el => isPlainObject(el) && SCENE_ELEMENT_TYPES.has(el.type))
    .map(el => (el.link == null || (typeof el.link === 'string' && /^https?:\/\//i.test(el.link)) ? el : { ...el, link: null }));
  const used = new Set(elements.map(el => el.fileId).filter(id => typeof id === 'string'));
  const files = {};
  for (const [id, file] of Object.entries(isPlainObject(data.files) ? data.files : {})) {
    if (used.has(id) && isPlainObject(file) && isDataImage(file.dataURL)) files[id] = file;
  }
  return JSON.stringify({ type: 'nuri-excalidraw', version: 1, elements, files });
}

// Drawing of the own canvas (13.12): only valid strokes (colour #rrggbb, sane width and coordinates); a broken scene becomes null.
function cleanInkScene(raw) {
  const ink = parseInkScene(raw);
  return ink ? serializeInk(ink.strokes).json : null;
}

function cleanRow(col, row, sanitizeHtml) {
  for (const field of REQUIRED[col] || []) {
    if (row[field] === undefined || row[field] === null) throw new Error(tr('"{list}" item {id}: field "{field}" is missing.', { list: col, id: row.id, field }));
  }
  if (col === 'days' && !validDayRow(row)) throw new Error(tr('Invalid day record: {id}.', { id: row.id }));
  for (const [field, type] of Object.entries(FIELD_TYPES[col] || {})) {
    if (row[field] === undefined || row[field] === null) continue;
    if (typeOf(row[field]) !== type || (type === NUM && !Number.isFinite(row[field]))) {
      throw new Error(tr('"{list}" item {id}: field "{field}" must be {type}.', { list: col, id: row.id, field, type }));
    }
  }
  for (const field of STRING_LISTS[col] || []) {
    if (Array.isArray(row[field]) && !row[field].every(x => typeof x === 'string')) {
      throw new Error(tr('"{list}" item {id}: "{field}" must be a list of text.', { list: col, id: row.id, field }));
    }
  }
  if (col === 'transactions' && !/^\d{4}-\d{2}-\d{2}/.test(row.date)) {
    throw new Error(tr('"{list}" item {id}: date must look like 2026-12-31.', { list: col, id: row.id }));
  }
  if (col === 'transactions' && !['income', 'expense'].includes(row.type)) {
    throw new Error(tr('"{list}" item {id}: type must be income or expense.', { list: col, id: row.id }));
  }
  const out = { ...row, id: String(row.id) };
  if ('file' in out) out.file = cleanFile(out.file);
  if (col === 'notes') {
    if (typeof out.content === 'string') out.content = sanitizeHtml(out.content);
    if ('canvasImage' in out && !isDataImage(out.canvasImage)) out.canvasImage = null;
    if ('excalidrawScene' in out) out.excalidrawScene = cleanScene(out.excalidrawScene);
    if ('inkScene' in out) out.inkScene = cleanInkScene(out.inkScene);
  }
  if (JSON.stringify(out).length > MAX_ROW_BYTES) throw new Error(tr('"{list}" item {id} is too large.', { list: col, id: row.id }));
  return out;
}

/** Settings: the AI key is never imported; lists must be lists of strings, the avatar only an embedded picture. */
function cleanSettings(settings) {
  const out = { ...settings };
  delete out.geminiApiKey;
  for (const list of ['projects', 'priorities', 'statuses']) {
    if (list in out && !(Array.isArray(out[list]) && out[list].every(x => typeof x === 'string'))) delete out[list];
  }
  if ('avatarUrl' in out && out.avatarUrl !== null && !isDataImage(out.avatarUrl)) delete out.avatarUrl;
  if ('theme' in out && !['light', 'dark'].includes(out.theme)) delete out.theme;
  if ('language' in out && !LANGUAGES.includes(out.language)) delete out.language;
  for (const n of ['calendarStartHour', 'calendarEndHour']) {
    if (n in out && !(Number.isInteger(out[n]) && out[n] >= 0 && out[n] <= 23)) delete out[n];
  }
  return out;
}

/**
 * Parses an export file into Firestore writes. Throws with a readable message if the file is not a valid export.
 * `sanitizeHtml` cleans note HTML (the app passes DOMPurify.sanitize).
 */
export function parseImportFile(text, { sanitizeHtml = (html) => html } = {}) {
  if (typeof text === 'string' && text.length > MAX_IMPORT_BYTES) throw new Error(tr('The file is larger than 20 MB.'));
  const data = JSON.parse(text);
  if (!isPlainObject(data)) throw new Error(tr('The file is not a nuri.life export.'));
  const writes = [];
  const counts = {};
  for (const col of IMPORT_COLLECTIONS) {
    if (col === 'days' && data.days === undefined) continue;
    if (data[col] !== undefined && !Array.isArray(data[col])) throw new Error(tr('"{list}" must be a list.', { list: col }));
    const rows = data[col] || [];
    if (rows.length > MAX_ROWS_PER_COLLECTION) throw new Error(tr('"{list}" has more than {max} items.', { list: col, max: MAX_ROWS_PER_COLLECTION }));
    const valid = rows.filter(r => isPlainObject(r) && r.id !== undefined && r.id !== null && String(r.id).trim() !== '' && !String(r.id).includes('/'));
    if (valid.length !== rows.length) throw new Error(tr('{n} item(s) in "{list}" have no usable id.', { n: rows.length - valid.length, list: col }));
    const ids = new Set(valid.map(r => String(r.id)));
    if (ids.size !== valid.length) throw new Error(tr('"{list}" has items with the same id.', { list: col }));
    valid.forEach(r => {
      const data = cleanRow(col, r, sanitizeHtml);
      if (isExportedFile(r.file)) {
        delete data.file;
        writes.push({ path: [col, String(r.id)], data, mergeFields: Object.keys(data) });
      } else {
        writes.push({ path: [col, String(r.id)], data });
      }
    });
    counts[col] = valid.length;
  }
  if (isPlainObject(data.settings)) {
    writes.push({ path: ['settings', 'global'], data: cleanSettings(data.settings), merge: true });
    counts.settings = 1;
  }
  const history = data.ai_chat && data.ai_chat.history;
  if (isPlainObject(history) && Array.isArray(history.messages)) {
    const messages = history.messages
      .filter(m => isPlainObject(m) && ['user', 'model'].includes(m.role) && typeof m.text === 'string')
      .slice(-MAX_CHAT_MESSAGES)
      .map(m => ({ role: m.role, text: m.text }));
    writes.push({ path: ['ai_chat', 'history'], data: { messages } });
    counts.ai_chat = messages.length;
  }
  if (writes.length === 0) throw new Error(tr('Nothing to import in this file.'));
  return { writes, counts };
}
