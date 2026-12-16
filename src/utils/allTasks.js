/**
 * «Все задачи» (№913 Veyvo): задачи всех проектов шефа. Источник правды — ЗАДАЧИ.md на компьютере шефа;
 * служба tools/nuri-sync.py кладёт снимок в users/{uid}/taskBoard/* (несколько больших документов),
 * а сайт пишет просьбы об изменении в users/{uid}/taskActions — служба применяет их и ставит status done/error.
 */

import { tr, trMark } from '../i18n';

export const PROJECT_LABELS = { V: 'Veyvo', N: 'nuri.life', 'Л': 'Личное', Y: 'Yuvam', VG: 'Village' };
export const PROJECT_ORDER = ['V', 'N', 'Л', 'Y', 'VG'];
export const WHO_LABELS = { claude: 'Claude', both: trMark('Together'), you: trMark('You') };
export const PRIORITY_SECTIONS = {
  high: '🔴 Высокий приоритет',
  mid: '🟡 Средний приоритет',
  low: '🟢 Низкий приоритет',
};
/**
 * Слова самого файла ЗАДАЧИ.md: столбцы, разделы, метки, готовые значения «Статус» и «Кто». На другом языке меняется
 * только показ, в просьбы к компьютеру уходят исходные слова. Названия и тексты задач здесь не участвуют.
 */
const FILE_WORDS = new Set([
  trMark('Задача'), trMark('Критичность'), trMark('Проект'), trMark('Кто'), trMark('Что нужно от вас'), trMark('Приоритет'),
  trMark('Сложность'), trMark('Статус'), trMark('Срок'), trMark('Что входит'), trMark('Комментарий'), trMark('Когда'), trMark('Результат'),
  trMark('Высокий приоритет'), trMark('Средний приоритет'), trMark('Низкий приоритет'), trMark('Готово'), trMark('Личное'),
  trMark('Суть'), trMark('Сделано'), trMark('Осталось шефу'), trMark('Осталось Claude'),
  trMark('⬜ Не начата'), trMark('🔄 В работе'), trMark('⏸ Пауза'), trMark('🤝 Вместе'), trMark('👤 Вы'),
]);
export const fileWord = (text) => (FILE_WORDS.has(text) ? tr(text) : text);
export const LIMITS = { text: 20000, title: 200, description: 2000, answer: 4000, result: 2000 };

/** Документы taskBoard → { tasks, threads, charts, meta }. Документы, которых нет в meta.chunks, — устаревшие, их не берём. */
export function readBoard(docs) {
  const meta = docs.meta || null;
  const chunks = meta && Array.isArray(meta.chunks) ? meta.chunks : Object.keys(docs).filter(k => k !== 'meta');
  const tasks = [];
  let threads = {};
  let charts = null;
  let notes = null;
  let rules = null;
  for (const id of chunks) {
    const doc = docs[id];
    if (!doc) continue;
    if (doc.part === 'threads') threads = doc.threads || {};
    else if (doc.part === 'charts') charts = doc;
    else if (doc.part === 'notes') notes = doc;
    else if (doc.part === 'rules') rules = doc;
    else if (Array.isArray(doc.tasks)) tasks.push(...doc.tasks);
  }
  const missing = chunks.filter(id => !docs[id]);
  return { tasks, threads, charts, notes, rules, meta, missing };
}

/**
 * «Ждёт шефа»: флаг waitsShef считает компьютер по одному общему правилу (Veyvo/tools/shef_waiting.py,
 * им же пользуется session-start.py). Сайт правило не повторяет - только читает флаг; закрытые не показываются.
 */
export const waitsForShef = (task) => task?.waitsShef === true && !task.done;

/** Номер задачи для показа: поле label из снимка («806», «V-1», «N-4»); старый снимок без label - «код-номер» без буквы в номере. */
export function taskLabel(task) {
  if (task && typeof task.label === 'string' && task.label.trim()) return task.label.trim();
  const num = String(task?.num ?? '').replace(/^\p{L}+/u, '');
  return task?.code ? `${task.code}-${num}` : num;
}

/** Значение столбца по его названию */
export const cell = (task, column) => {
  const i = Array.isArray(task.head) ? task.head.indexOf(column) : -1;
  return i >= 0 && Array.isArray(task.cells) ? task.cells[i] ?? '' : '';
};

export function filterTasks(tasks, { project = '', show = 'open', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return tasks.filter(t => {
    if (project && t.code !== project) return false;
    if (show === 'open' && t.done) return false;
    if (show === 'done' && !t.done) return false;
    if (show === 'shef' && !waitsForShef(t)) return false;
    if (!q) return true;
    return t.id.toLowerCase() === q || (`${t.code}-${t.num}`.toLowerCase().includes(q) || taskLabel(t).toLowerCase().includes(q))
      || (t.cells || []).some(c => String(c).toLowerCase().includes(q));
  });
}

/** Разделы в порядке файла: «Проект · раздел» */
export function groupSections(tasks) {
  const map = new Map();
  for (const t of [...tasks].sort((a, b) => PROJECT_ORDER.indexOf(a.code) - PROJECT_ORDER.indexOf(b.code)
    || (a.project === b.project ? 0 : a.project < b.project ? -1 : 1) || a.order - b.order)) {
    const key = `${t.project}|${t.section}`;
    if (!map.has(key)) map.set(key, { key, project: t.project, title: t.section, tasks: [] });
    map.get(key).tasks.push(t);
  }
  return [...map.values()];
}

export function projectCounts(tasks, show) {
  const counts = {};
  for (const t of tasks) {
    if (show === 'open' && t.done) continue;
    if (show === 'done' && !t.done) continue;
    if (show === 'shef' && !waitsForShef(t)) continue;
    counts[t.code] = (counts[t.code] || 0) + 1;
  }
  return counts;
}

/** Ключ priority-раздела, если задача в одном из трёх разделов приоритета Veyvo или Yuvam */
export const priorityKey = (task) => (task.code === 'V' || task.code === 'Y'
  ? Object.keys(PRIORITY_SECTIONS).find(k => PRIORITY_SECTIONS[k] === task.section) || ''
  : '');

/** Ответы в вопросе — только у задач файла Veyvo (V, N, Л) */
export const canAnswer = (task) => task.project === 'Veyvo';

/** Просьба «изменить»: только изменённые столбцы; № не меняется. Возвращает null, если менять нечего. */
export function editAction(task, values, move = '') {
  const changed = {};
  for (const [col, value] of Object.entries(values)) {
    if (col === '№') continue;
    if (String(value) !== String(cell(task, col))) changed[col] = String(value);
  }
  const here = priorityKey(task);
  const moving = move && here && move !== here ? move : '';
  if (!Object.keys(changed).length && !moving) return null;
  if ('Задача' in changed && !changed['Задача'].trim()) throw new Error(tr('Task title cannot be empty'));
  for (const [col, value] of Object.entries(changed)) {
    if (value.length > LIMITS.text) throw new Error(tr('«{column}» is longer than {max} characters', { column: fileWord(col), max: LIMITS.text }));
  }
  return { type: 'edit', taskId: task.id, cells: task.cells, values: changed, move: moving };
}

export const closeAction = (task, result) => ({ type: 'close', taskId: task.id, cells: task.cells, result: result.slice(0, LIMITS.result) });

export function answerAction(task, text) {
  const t = text.trim();
  if (!t) throw new Error(tr('Write a message first'));
  if (t.length > LIMITS.answer) throw new Error(tr('Message is longer than {max} characters', { max: LIMITS.answer }));
  return { type: 'answer', taskId: task.id, text: t };
}

export const closeThreadAction = (task, closed) => ({ type: 'closeThread', taskId: task.id, closed: !!closed });

/** Проекты, куда можно добавить задачу с сайта (у Yuvam нет столбца «Кто») */
export const ADD_PROJECTS = ['Veyvo', 'nuri.life', 'Yuvam'];

/** Статус новой задачи (как в окне правки ЗАДАЧИ.html) */
export const ADD_STATUSES = { todo: '⬜ Не начата', progress: '🔄 В работе', paused: '⏸ Пауза' };

export function addAction({ title, description = '', project = 'Veyvo', section = 'mid', who = 'claude', due,
  critical = '', status = 'todo', need = '', comment = '' }) {
  const t = String(title || '').trim();
  if (!t) throw new Error(tr('Task title is required'));
  if (t.length > LIMITS.title) throw new Error(tr('Title is longer than {max} characters', { max: LIMITS.title }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(due || ''))) throw new Error(tr('Pick a due date'));
  if (!ADD_PROJECTS.includes(project)) throw new Error(tr('New tasks can go to Veyvo, nuri.life or Yuvam only'));
  if (!PRIORITY_SECTIONS[section] || !WHO_LABELS[who]) throw new Error(tr('Wrong priority or owner'));
  if (!ADD_STATUSES[status]) throw new Error(tr('Wrong status'));
  const crit = String(critical ?? '').trim();
  if (crit && !/^(100|[1-9]?\d)$/.test(crit)) throw new Error(tr('Criticality is a whole number 0-100'));
  const short = (v) => String(v ?? '').trim().slice(0, LIMITS.description);
  return { type: 'add', title: t, description: short(description), project, section, who, due,
    // статус задачи - отдельным полем: поле status у просьбы служебное (new/done/error), сайт ставит его сам
    critical: crit, taskStatus: status, need: short(need), comment: short(comment) };
}

/** Текст состояния просьбы для пользователя */
export function actionState(action) {
  if (action.status === 'done') return { tone: 'done', text: action.message || tr('Applied') };
  if (action.status === 'error') return { tone: 'error', text: action.message || tr('Not applied') };
  return { tone: 'wait', text: action.pending ? tr('Not sent yet (offline)') : tr('Waiting for the computer to apply it') };
}

export const describeAction = (a) => {
  const what = { add: tr('New task'), edit: tr('Edit##request'), close: tr('Close##request'), answer: tr('Answer'), closeThread: tr('Question'), notes: tr('Notes') }[a.type] || a.type;
  if (a.type === 'notes') return what;
  return a.type === 'add' ? `${what}: ${a.title || ''}` : `${what} ${a.taskId || ''}`;
};

/* N62: правка видна сразу, без компьютера шефа. Просьбы со status «new» (ещё не применены службой) накладываются
 * на снимок: правка меняет столбцы, закрытие отмечает задачу закрытой, новая задача появляется в списке.
 * ЗАДАЧИ.md остаётся источником правды: служба применит просьбы, когда компьютер включится, и при конфликте
 * поставит status «error» - тогда наложение пропадает, а ошибка видна в «Recent changes». */

const statusKindOf = (value, doneSection) => {
  if (doneSection || value.includes('✅')) return 'done';
  if (value.includes('🔄')) return 'progress';
  if (value.includes('⏸')) return 'paused';
  return 'todo';
};
const whoKindOf = (value) => (value.includes('🤖') ? 'claude' : value.includes('👤') ? 'you' : value.includes('🤝') ? 'both' : '');
const prioOf = (text) => (text.includes('🔴') ? 'high' : text.includes('🟡') ? 'mid' : text.includes('🟢') ? 'low' : '');
const createdMs = (a) => {
  const c = a?.createdAt;
  if (c && typeof c.toMillis === 'function') return c.toMillis();
  const t = Date.parse(c);
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t; // ещё без времени сервера (только что отправлена) - в конец
};

/** Столбцы задачи после правки: как сделает служба (значение столбца по названию). */
export function overlayCells(task, values) {
  const cells = [...(task.cells || [])];
  for (const [col, value] of Object.entries(values || {})) {
    const i = Array.isArray(task.head) ? task.head.indexOf(col) : -1;
    if (i >= 0) cells[i] = String(value);
  }
  return cells;
}

const withCells = (task, cells, section = task.section) => {
  const row = Object.fromEntries((task.head || []).map((c, i) => [c, cells[i] ?? '']));
  const doneSection = section.startsWith('✅');
  const status = statusKindOf(row['Статус'] ?? '', doneSection);
  return {
    ...task, cells, section,
    title: row['Задача'] ?? task.title,
    due: row['Срок'] ?? task.due,
    who: 'Кто' in row ? whoKindOf(row['Кто']) : task.who,
    prio: prioOf(row['Приоритет'] || section) || task.prio,
    status, done: status === 'done',
  };
};

/** Просьбы, которые служба ещё не применила, по порядку отправки. */
export const pendingActions = (actions) => (actions || [])
  .filter(a => a && (a.status === 'new' || a.status === undefined))
  .sort((a, b) => createdMs(a) - createdMs(b));

/**
 * Снимок + неприменённые просьбы → задачи, как они будут после применения. У изменённых задач pending: true
 * и pendingNote - что ждёт компьютер. Новые задачи - с id «new-<id просьбы>», только для просмотра.
 */
export function applyPending(tasks, actions) {
  const pending = pendingActions(actions);
  if (!pending.length) return tasks;
  const byId = new Map(tasks.map(t => [t.id, t]));
  const added = [];
  for (const a of pending) {
    if (a.type === 'add') {
      const project = a.project === 'nuri.life' ? 'Veyvo' : a.project || 'Veyvo';
      const code = a.project === 'nuri.life' ? 'N' : a.project === 'Yuvam' ? 'Y' : 'V';
      added.push({
        id: `new-${a.id}`, code, label: `${code}-?`, project, num: '?',
        section: code === 'N' ? 'nuri.life' : PRIORITY_SECTIONS[a.section] || '',
        head: [], cells: [], title: a.title || '', status: a.taskStatus || 'todo', prio: a.section || '', who: a.who || '',
        due: a.due || '', done: false, editable: false, waitsShef: false, order: Number.MAX_SAFE_INTEGER,
        pending: true, pendingNote: tr('New task - waiting for the computer to add it to ЗАДАЧИ.md'),
      });
      continue;
    }
    const task = byId.get(a.taskId);
    if (!task || task.done) continue;
    if (a.type === 'edit') {
      const section = a.move && PRIORITY_SECTIONS[a.move] ? PRIORITY_SECTIONS[a.move] : task.section;
      byId.set(task.id, { ...withCells(task, overlayCells(task, a.values), section), pending: true,
        pendingNote: tr('Edited - waiting for the computer to write it to ЗАДАЧИ.md') });
    } else if (a.type === 'close') {
      byId.set(task.id, { ...task, status: 'done', done: true, editable: false, pending: true,
        pendingNote: tr('Closed - waiting for the computer to move it to «Готово»') });
    }
  }
  return [...tasks.map(t => byId.get(t.id)), ...added];
}
