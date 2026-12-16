// Главная-дашборд (N59): расчёты без React и Firestore, чтобы их можно было проверить тестами.
import { isTaskOnDate } from './recurrence';
import { localDateStr } from './localDate';
import { isTaskDone, sortBoardTasks } from './tasksBoard';
import { tr, trMark } from '../i18n';

/** Сколько цветов сфер в палитре (--sphere-1 … --sphere-8 в index.css) */
export const SPHERE_COLORS = 8;

/** Неделя с понедельника, в которую входит дата: 7 строк 'YYYY-MM-DD' */
export const weekDates = (now = new Date()) => {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return localDateStr(d);
  });
};

/**
 * Номер цвета сферы 1..8: выбранный в настройках или по порядку проекта в списке.
 * 0 - задача без сферы (нейтральный цвет).
 */
export const sphereColorIndex = (project, projects = [], sphereColors = {}) => {
  if (!project) return 0;
  const chosen = Number(sphereColors?.[project]);
  if (Number.isInteger(chosen) && chosen >= 1 && chosen <= SPHERE_COLORS) return chosen;
  const i = projects.indexOf(project);
  return i < 0 ? 0 : (i % SPHERE_COLORS) + 1;
};

export const sphereVar = (index) => (index ? `var(--sphere-${index})` : 'var(--text-muted)');

/** Время задачи для сортировки плана дня: начало, иначе срок по времени; без времени - в конец */
const taskTime = (t) => t.startTime || t.deadlineTime || '';

/** План дня: задачи на дату (с повторами), по времени, без времени - в конце, затем по названию */
export const dayPlan = (tasks = [], dateStr) => tasks
  .filter(t => isTaskOnDate(t, dateStr))
  .sort((a, b) => {
    const ta = taskTime(a), tb = taskTime(b);
    if (ta !== tb) return !ta ? 1 : !tb ? -1 : ta.localeCompare(tb);
    return String(a.title || '').localeCompare(String(b.title || ''));
  });

/**
 * Невыполненное, чего нет в плане дня (N66): просроченное (сначала самое давнее) и без срока (сначала новое).
 * Повтор, который стоит сегодня, уже есть в плане - сюда не попадает.
 */
export const backlog = (tasks = [], statuses = [], dateStr) => {
  const open = tasks.filter(t => !isTaskDone(t, statuses));
  return {
    overdue: sortBoardTasks(open.filter(t => t.deadline && t.deadline < dateStr && !isTaskOnDate(t, dateStr)), 'asc'),
    undated: sortBoardTasks(open.filter(t => !t.deadline), ''),
  };
};

/** Сферы за неделю: сколько задач сферы стоит на эту неделю и сколько из них выполнено */
export const sphereWeekStats = (tasks = [], projects = [], statuses = [], week = []) => projects.map(project => {
  const inWeek = tasks.filter(t => t.project === project && week.some(d => isTaskOnDate(t, d)));
  return { project, total: inWeek.length, done: inWeek.filter(t => isTaskDone(t, statuses)).length };
});

/**
 * Неделя по сферам: для каждой сферы и дня - 'none' (задач нет), 'done' (все выполнены), 'open' (есть невыполненные).
 * Сферы без задач на неделе не показываются.
 */
export const weekGrid = (tasks = [], projects = [], statuses = [], week = []) => projects
  .map(project => {
    const days = week.map(d => {
      const list = tasks.filter(t => t.project === project && isTaskOnDate(t, d));
      if (!list.length) return 'none';
      return list.every(t => isTaskDone(t, statuses)) ? 'done' : 'open';
    });
    return { project, days };
  })
  .filter(row => row.days.some(s => s !== 'none'));

export const GOAL_HORIZONS = [
  { key: 'short', label: trMark('Ближайшие'), hint: trMark('1–3 месяца') },
  { key: 'mid', label: trMark('Средние'), hint: trMark('3–12 месяцев') },
  { key: 'long', label: trMark('Долгие'), hint: trMark('год и больше') },
];

/** Цели по горизонтам: сначала невыполненные, внутри - по дате создания */
export const groupGoals = (goals = []) => {
  const groups = { short: [], mid: [], long: [] };
  goals.forEach(g => (groups[g.horizon] || groups.short).push(g));
  Object.values(groups).forEach(list => list.sort((a, b) =>
    (a.done === b.done ? 0 : a.done ? 1 : -1) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))));
  return groups;
};

/** Финансы месяца ('YYYY-MM'): доходы, расходы, остаток и последние операции */
export const monthSummary = (transactions = [], month, recentCount = 5) => {
  const list = transactions.filter(t => typeof t.date === 'string' && t.date.startsWith(month));
  let income = 0, expense = 0;
  list.forEach(t => {
    const amount = Number(t.amount) || 0;
    if (t.type === 'income') income += amount; else expense += amount;
  });
  const recent = [...list]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, recentCount);
  return { income, expense, rest: income - expense, recent };
};

/** Ссылка на фото шапки: только http(s), иначе пусто (в src не попадёт javascript: и т. п.) */
export const safePhotoUrl = (url) => {
  if (typeof url !== 'string') return '';
  const s = url.trim();
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
};

export const greeting = (hour) => {
  if (hour >= 5 && hour < 12) return tr('Доброе утро');
  if (hour >= 12 && hour < 18) return tr('Добрый день');
  if (hour >= 18 && hour < 23) return tr('Добрый вечер');
  return tr('Доброй ночи');
};
