/**
 * «Все задачи» (№913 Veyvo): задачи всех проектов шефа. Источник правды — ЗАДАЧИ.md на компьютере шефа;
 * служба tools/nuri-sync.py кладёт снимок в users/{uid}/taskBoard/* (несколько больших документов),
 * а сайт пишет просьбы об изменении в users/{uid}/taskActions — служба применяет их и ставит status done/error.
 */

export const PROJECT_LABELS = { V: 'Veyvo', N: 'nuri.life', 'Л': 'Личное', Y: 'Yuvam', VG: 'Village' };
export const PROJECT_ORDER = ['V', 'N', 'Л', 'Y', 'VG'];
export const WHO_LABELS = { claude: 'Claude', both: 'Together', you: 'You' };
export const PRIORITY_SECTIONS = {
  high: '🔴 Высокий приоритет',
  mid: '🟡 Средний приоритет',
  low: '🟢 Низкий приоритет',
};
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
  if ('Задача' in changed && !changed['Задача'].trim()) throw new Error('Task title cannot be empty');
  for (const [col, value] of Object.entries(changed)) {
    if (value.length > LIMITS.text) throw new Error(`«${col}» is longer than ${LIMITS.text} characters`);
  }
  return { type: 'edit', taskId: task.id, cells: task.cells, values: changed, move: moving };
}

export const closeAction = (task, result) => ({ type: 'close', taskId: task.id, cells: task.cells, result: result.slice(0, LIMITS.result) });

export function answerAction(task, text) {
  const t = text.trim();
  if (!t) throw new Error('Write a message first');
  if (t.length > LIMITS.answer) throw new Error(`Message is longer than ${LIMITS.answer} characters`);
  return { type: 'answer', taskId: task.id, text: t };
}

export const closeThreadAction = (task, closed) => ({ type: 'closeThread', taskId: task.id, closed: !!closed });

/** Проекты, куда можно добавить задачу с сайта (у Yuvam нет столбца «Кто») */
export const ADD_PROJECTS = ['Veyvo', 'nuri.life', 'Yuvam'];

/** Статус новой задачи (как в окне правки ЗАДАЧИ.html) */
export const ADD_STATUSES = { todo: '⬜ Not started', progress: '🔄 In progress', paused: '⏸ Paused' };

export function addAction({ title, description = '', project = 'Veyvo', section = 'mid', who = 'claude', due,
  critical = '', status = 'todo', need = '', comment = '' }) {
  const t = String(title || '').trim();
  if (!t) throw new Error('Task title is required');
  if (t.length > LIMITS.title) throw new Error(`Title is longer than ${LIMITS.title} characters`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(due || ''))) throw new Error('Pick a due date');
  if (!ADD_PROJECTS.includes(project)) throw new Error('New tasks can go to Veyvo, nuri.life or Yuvam only');
  if (!PRIORITY_SECTIONS[section] || !WHO_LABELS[who]) throw new Error('Wrong priority or owner');
  if (!ADD_STATUSES[status]) throw new Error('Wrong status');
  const crit = String(critical ?? '').trim();
  if (crit && !/^(100|[1-9]?\d)$/.test(crit)) throw new Error('Criticality is a whole number 0-100');
  const short = (v) => String(v ?? '').trim().slice(0, LIMITS.description);
  return { type: 'add', title: t, description: short(description), project, section, who, due,
    critical: crit, status, need: short(need), comment: short(comment) };
}

/** Текст состояния просьбы для пользователя */
export function actionState(action) {
  if (action.status === 'done') return { tone: 'done', text: action.message || 'Applied' };
  if (action.status === 'error') return { tone: 'error', text: action.message || 'Not applied' };
  return { tone: 'wait', text: action.pending ? 'Not sent yet (offline)' : 'Waiting for the computer to apply it' };
}

export const describeAction = (a) => {
  const what = { add: 'New task', edit: 'Edit', close: 'Close', answer: 'Answer', closeThread: 'Question', notes: 'Notes' }[a.type] || a.type;
  if (a.type === 'notes') return what;
  return a.type === 'add' ? `${what}: ${a.title || ''}` : `${what} ${a.taskId || ''}`;
};
