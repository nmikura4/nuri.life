/**
 * Логика страницы «Tasks» (вид в стиле таблицы задач): статусы, разделы, фильтры, итоги, данные графика.
 * Только чистые функции — компонент TasksBoardView лишь отображает результат.
 */

export const getDoneStatus = (statuses = []) => (statuses.length > 0 ? statuses[statuses.length - 1] : 'done');

/** 'todo' — первый статус, 'done' — последний, всё между ними — 'progress' */
export const statusKind = (status, statuses = []) => {
  if (status === getDoneStatus(statuses) || status === 'done') return 'done';
  if (!statuses.length) return status === 'todo' ? 'todo' : 'progress';
  return status === statuses[0] ? 'todo' : 'progress';
};

/** Date → 'YYYY-MM-DD' по местному времени */
export const localDateStr = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
export const filterBoardTasks = (tasks = [], filters = {}, statuses = []) => {
  const { query = '', project = '', status = 'open', priority = '' } = filters;
  const q = query.trim().toLowerCase();
  const doneStatus = getDoneStatus(statuses);
  return tasks.filter(t => {
    if (status === 'open' && (t.status === doneStatus || t.status === 'done')) return false;
    if (status && status !== 'open' && t.status !== status) return false;
    if (project === '__none__' ? !!t.project : project && t.project !== project) return false;
    if (priority && t.priority !== priority) return false;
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

/**
 * Разделы страницы: открытые задачи по приоритетам (от высокого к низкому), затем «без приоритета», затем «Done».
 * priorities в настройках идут от низкого к высокому, поэтому порядок разворачивается.
 */
export const buildSections = (tasks = [], { priorities = [], statuses = [] } = {}) => {
  const doneStatus = getDoneStatus(statuses);
  const isDone = t => t.status === doneStatus || t.status === 'done';
  const open = tasks.filter(t => !isDone(t));
  const order = [...priorities].reverse();
  const sections = order.map(p => ({
    key: `p:${p}`, title: `${p.charAt(0).toUpperCase()}${p.slice(1)} priority`, tone: priorityTone(p),
    tasks: open.filter(t => t.priority === p),
  }));
  sections.push({ key: 'p:none', title: 'No priority', tone: 'none', tasks: open.filter(t => !priorities.includes(t.priority)) });
  sections.push({ key: 'done', title: 'Done', tone: 'done', tasks: tasks.filter(isDone) });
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

const plural = (n) => (n === 1 ? 'day' : 'days');

/** Подпись «Left» как на странице задач: '3 days', 'today', 'overdue 2 days' */
export const leftLabel = (left) => {
  if (left === null) return '';
  if (left === 0) return 'today';
  if (left > 0) return `${left} ${plural(left)}`;
  return `overdue ${-left} ${plural(-left)}`;
};
