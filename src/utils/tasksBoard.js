import { localDateStr } from './localDate';
import { tr, trValue } from '../i18n';
/**
 * Логика страницы «Tasks» (вид в стиле таблицы задач): статусы, разделы, фильтры, итоги, данные графика.
 * Только чистые функции — компонент TasksBoardView лишь отображает результат.
 */

export const getDoneStatus = (statuses = []) => (statuses.length > 0 ? statuses[statuses.length - 1] : 'done');

/** Ключ для сравнения статусов и приоритетов: 'To-do' → 'todo', 'In progress' → 'inprogress' */
const normKey = (value) => String(value ?? '').toLowerCase().replace(/[\s_-]+/g, '');
const DONE_WORDS = ['done', 'completed', 'complete', 'finished', 'closed'];
const TODO_WORDS = ['todo', 'backlog', 'new', 'notstarted', 'open'];
const PROGRESS_WORDS = ['progress', 'inprogress', 'doing', 'wip', 'started'];

/**
 * Статус задачи → статус из настроек. В старых данных встречаются 'Done', 'To-do', 'In progress',
 * а в настройках 'todo' / 'progress' / 'done': сравнение без регистра, пробелов и дефисов, плюс синонимы.
 * Незнакомый статус возвращается как есть.
 */
export const canonicalStatus = (status, statuses = []) => {
  const k = normKey(status);
  const hit = statuses.find(s => normKey(s) === k);
  if (hit !== undefined) return hit;
  if (DONE_WORDS.includes(k)) return getDoneStatus(statuses);
  if (TODO_WORDS.includes(k)) return statuses[0] ?? 'todo';
  if (PROGRESS_WORDS.includes(k)) {
    return statuses.find(s => PROGRESS_WORDS.includes(normKey(s))) ?? (statuses.length > 2 ? statuses[1] : 'progress');
  }
  return status;
};

/** Приоритет задачи → приоритет из настроек без учёта регистра ('High' → 'high') */
export const canonicalPriority = (priority, priorities = []) => {
  const k = normKey(priority);
  if (!k) return priority;
  return priorities.find(p => normKey(p) === k) ?? priority;
};

/** 'todo' — первый статус, 'done' — последний, всё между ними — 'progress' */
export const statusKind = (status, statuses = []) => {
  const c = canonicalStatus(status, statuses);
  if (c === getDoneStatus(statuses) || DONE_WORDS.includes(normKey(c))) return 'done';
  if (!statuses.length) return TODO_WORDS.includes(normKey(c)) ? 'todo' : 'progress';
  return c === statuses[0] ? 'todo' : 'progress';
};

/** Выполнена ли задача (с учётом старых написаний статуса) */
export const isTaskDone = (task, statuses = []) => statusKind(task.status, statuses) === 'done';

/** Date → 'YYYY-MM-DD' по местному времени (одна функция на приложение - utils/localDate.js, N46) */
export { localDateStr };

/** Сколько дней до срока: 0 — сегодня, < 0 — просрочено, null — срока нет */
export const daysLeft = (deadline, now = Date.now()) => {
  if (!deadline) return null;
  const [y, m, d] = deadline.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - today) / 864e5);
};

/** Нормализованный ключ приоритета для цвета точки */
export const priorityTone = (priority) => {
  const p = String(priority || '').toLowerCase();
  if (p === 'high' || p === 'urgent') return 'high';
  if (p === 'medium' || p === 'mid') return 'mid';
  if (p === 'low') return 'low';
  return 'none';
};

const matchesQuery = (task, q) => {
  if (!q) return true;
  const hay = [task.title, task.desc, task.project, ...(Array.isArray(task.tags) ? task.tags : [])]
    .filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q);
};

export const DEFAULT_BOARD_FILTERS = { query: '', project: '', status: 'open', priority: '', sort: '' };

/**
 * Фильтр задач.
 * status: 'open' — все кроме готовых, '' — все, иначе конкретный статус.
 * project: '' — все, '__none__' — без проекта.
 */
export const filterBoardTasks = (tasks = [], filters = {}, statuses = [], priorities = []) => {
  const { query = '', project = '', status = 'open', priority = '' } = filters;
  const q = query.trim().toLowerCase();
  return tasks.filter(t => {
    if (status === 'open' && isTaskDone(t, statuses)) return false;
    if (status && status !== 'open' && canonicalStatus(t.status, statuses) !== status) return false;
    if (project === '__none__' ? !!t.project : project && t.project !== project) return false;
    if (priority && canonicalPriority(t.priority, priorities) !== priority) return false;
    return matchesQuery(t, q);
  });
};

/** sort: '' — новые сверху, 'asc' — ближайший срок, 'desc' — дальний срок; без срока всегда в конце */
export const sortBoardTasks = (tasks = [], sort = '') => {
  const byCreated = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
  const key = t => (t.deadline ? `${t.deadline}T${t.deadlineTime || '23:59'}` : '');
  return [...tasks].sort((a, b) => {
    if (!sort) return byCreated(a, b);
    const ka = key(a), kb = key(b);
    if (!ka && !kb) return byCreated(a, b);
    if (!ka) return 1;
    if (!kb) return -1;
    if (ka === kb) return byCreated(a, b);
    return (sort === 'asc' ? 1 : -1) * (ka < kb ? -1 : 1);
  });
};

/** «High priority»; свой приоритет пользователя не склоняется: «Приоритет: Urgent» */
const prioritySectionTitle = (p) => {
  const shown = trValue(p);
  const name = `${shown.charAt(0).toUpperCase()}${shown.slice(1)}`;
  return shown === p ? tr('{name} priority##own', { name }) : tr('{name} priority', { name });
};

/**
 * Разделы страницы: открытые задачи по приоритетам (от высокого к низкому), затем «без приоритета», затем «Done».
 * priorities в настройках идут от низкого к высокому, поэтому порядок разворачивается.
 */
export const buildSections = (tasks = [], { priorities = [], statuses = [] } = {}) => {
  const isDone = t => isTaskDone(t, statuses);
  const open = tasks.filter(t => !isDone(t));
  const prio = t => canonicalPriority(t.priority, priorities);
  const order = [...priorities].reverse();
  const sections = order.map(p => ({
    key: `p:${p}`, title: prioritySectionTitle(p), tone: priorityTone(p),
    tasks: open.filter(t => prio(t) === p),
  }));
  sections.push({ key: 'p:none', title: tr('No priority'), tone: 'none', tasks: open.filter(t => !priorities.includes(prio(t))) });
  sections.push({ key: 'done', title: tr('Done'), tone: 'done', tasks: tasks.filter(isDone) });
  return sections.filter(s => s.tasks.length > 0);
};

/** Итоги для карточек сверху (по всем задачам, без учёта фильтров) */
export const boardStats = (tasks = [], statuses = [], now = Date.now()) => {
  const stats = { open: 0, high: 0, progress: 0, overdue: 0, today: 0, week: 0, done: 0 };
  tasks.forEach(t => {
    const kind = statusKind(t.status, statuses);
    if (kind === 'done') { stats.done++; return; }
    stats.open++;
    if (priorityTone(t.priority) === 'high') stats.high++;
    if (kind === 'progress') stats.progress++;
    const left = daysLeft(t.deadline, now);
    if (left === null) return;
    if (left < 0) stats.overdue++;
    else if (left === 0) stats.today++;
    if (left >= 0 && left <= 7) stats.week++;
  });
  return stats;
};

/** Месяцы, за которые есть данные для графика (+ текущий), по возрастанию: ['2026-10', '2026-11'] */
export const chartMonths = (tasks = [], now = Date.now()) => {
  const set = new Set([localDateStr(now).slice(0, 7)]);
  tasks.forEach(t => {
    if (t.deadline) set.add(t.deadline.slice(0, 7));
    if (t.completedAt) set.add(localDateStr(t.completedAt).slice(0, 7));
  });
  return [...set].filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
};

/**
 * Данные графика за месяц 'YYYY-MM': по каждому дню —
 * planned: задачи со сроком на этот день (и открытые, и выполненные);
 * done: задачи, выполненные в этот день (по completedAt); для будущих дней — null.
 */
export const chartSeries = (tasks = [], month, now = Date.now()) => {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const todayStr = localDateStr(now);
  const planned = {}, done = {};
  tasks.forEach(t => {
    if (t.deadline && t.deadline.startsWith(month)) planned[t.deadline] = (planned[t.deadline] || 0) + 1;
    if (t.completedAt) {
      const d = localDateStr(t.completedAt);
      if (d.startsWith(month)) done[d] = (done[d] || 0) + 1;
    }
  });
  return Array.from({ length: days }, (_, i) => {
    const key = `${month}-${String(i + 1).padStart(2, '0')}`;
    return { day: i + 1, key, planned: planned[key] || 0, done: key <= todayStr ? (done[key] || 0) : null };
  });
};

/** Монотонный кубический сплайн (Fritsch–Carlson): гладкая линия без выбросов ниже нуля и выше реальных значений */
export const smoothPath = (pts) => {
  const n = pts.length;
  if (!n) return '';
  if (n < 2) return `M${pts[0][0]},${pts[0][1]}`;
  const dx = [], dy = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dy[i] / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    d += ` C${pts[i][0] + dx[i] / 3},${pts[i][1] + t[i] * dx[i] / 3} ${pts[i + 1][0] - dx[i] / 3},${pts[i + 1][1] - t[i + 1] * dx[i] / 3} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
};

/** Подпись «Left» как на странице задач: '3 days', 'today', 'overdue 2 days' */
export const leftLabel = (left) => {
  if (left === null) return '';
  if (left === 0) return tr('today');
  if (left > 0) return tr(left === 1 ? '{n} day' : '{n} days', { n: left });
  return tr(left === -1 ? 'overdue {n} day' : 'overdue {n} days', { n: -left });
};

/** Дни, в которые были выполнены задачи (по completedAt): [{ day: 'YYYY-MM-DD', count }], новые сверху */
export const completionDays = (tasks = []) => {
  const counts = {};
  tasks.forEach(t => {
    if (!t.completedAt) return;
    const d = localDateStr(t.completedAt);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) counts[d] = (counts[d] || 0) + 1;
  });
  return Object.keys(counts).sort().reverse().map(day => ({ day, count: counts[day] }));
};

/** Задачи, выполненные в день 'YYYY-MM-DD', по часам: массив из 24 списков (по местному времени) */
export const hourBuckets = (tasks = [], day) => {
  const hours = Array.from({ length: 24 }, () => []);
  tasks.forEach(t => {
    if (!t.completedAt || localDateStr(t.completedAt) !== day) return;
    hours[new Date(t.completedAt).getHours()].push(t);
  });
  hours.forEach(list => list.sort((a, b) => a.completedAt - b.completedAt));
  return hours;
};
