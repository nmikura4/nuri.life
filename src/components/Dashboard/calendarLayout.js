import { tr, trDate } from '../../i18n';

// Раскладка задач в календаре (N56): общая для вида «День» и «Неделя», без React.

const TIME_RE = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

/** 'HH:MM' → минуты от полуночи; не время → null */
export const parseTimeToMinutes = (value) => {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!TIME_RE.test(s)) return null;
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

/** Минуты от полуночи → 'HH:MM' */
export const formatMinutes = (minutes) => {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/**
 * N61: подпись времени карточки. Только срок - «до 15:00» (а не «15:00 – 15:00»),
 * иначе «начало – конец» (недостающее берётся из раскладки).
 */
export const eventTimeText = (task, startM, endM) => {
  const start = task.startTime?.trim();
  const deadline = task.deadlineTime?.trim();
  if (!start && deadline) return tr('до {time}', { time: deadline });
  return `${start || formatMinutes(startM)} – ${deadline || formatMinutes(endM)}`;
};

/**
 * Задачи одного дня → { allDay, timed, completedCount }.
 * timed: { task, startM, endM, durationM, isDone, column, totalColumns } - пересекающиеся встают рядом.
 * Только начало - 45 мин; только срок - 30 мин от срока; конец не позже начала - 30 мин.
 * Задача целиком вне часов [startMin, endMin) уходит в «весь день».
 */
export const layoutDayTasks = (dayTasks, { startMin = 0, endMin = 24 * 60, doneStatus = 'done' } = {}) => {
  const allDay = [];
  const timed = [];
  let completedCount = 0;

  dayTasks.forEach(task => {
    if (task.status === doneStatus) completedCount++;
    const s = parseTimeToMinutes(task.startTime);
    const e = parseTimeToMinutes(task.deadlineTime);
    if (s === null && e === null) { allDay.push(task); return; }

    let startM;
    let endM;
    if (s !== null) {
      startM = s;
      endM = e !== null ? (e <= s ? s + 30 : e) : s + 45;
    } else {
      startM = e;
      endM = e + 30;
    }

    if (endM <= startMin || startM >= endMin) { allDay.push(task); return; }
    timed.push({ task, startM, endM, durationM: Math.max(15, endM - startM), isDone: task.status === doneStatus });
  });

  timed.sort((a, b) => a.startM - b.startM || b.durationM - a.durationM);

  const columns = [];
  timed.forEach(item => {
    let col = columns.findIndex(end => end <= item.startM);
    if (col === -1) { col = columns.length; columns.push(item.endM); } else { columns[col] = item.endM; }
    item.column = col;
  });
  timed.forEach(item => {
    const overlapping = timed.filter(o => o.startM < item.endM && o.endM > item.startM);
    item.totalColumns = Math.max(...overlapping.map(o => o.column)) + 1;
  });

  return { allDay, timed, completedCount };
};

/** Понедельник недели, в которую попадает дата (00:00 местного времени) */
export const startOfWeek = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const shift = (d.getDay() + 6) % 7; // пн = 0 … вс = 6
  d.setDate(d.getDate() - shift);
  return d;
};

/** Семь дат недели с понедельника */
export const weekDates = (date) => {
  const monday = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
};

/** Дата ± n дней (новый объект) */
export const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

const dayMonth = (d) => trDate(d, { day: 'numeric', month: 'long' }, 'ru-RU');

/** Заголовок недели: «8 – 14 декабря 2026», «30 ноября – 6 декабря 2026», «28 декабря 2026 – 3 января 2027» */
export const formatWeekRange = (date) => {
  const days = weekDates(date);
  const a = days[0];
  const b = days[6];
  if (a.getFullYear() !== b.getFullYear()) return `${dayMonth(a)} ${a.getFullYear()} – ${dayMonth(b)} ${b.getFullYear()}`;
  if (a.getMonth() !== b.getMonth()) return `${dayMonth(a)} – ${dayMonth(b)} ${b.getFullYear()}`;
  return `${a.getDate()} – ${dayMonth(b)} ${b.getFullYear()}`;
};

// ---- N60: перетаскивание и растяжение карточек ----

export const DRAG_STEP = 15; // шаг, минут
export const DAY_END = 24 * 60;

/** Конец задачи в 'HH:MM': полночь (24:00) не выразить - пишется 23:59 */
export const formatEndMinutes = (minutes) => (minutes >= DAY_END ? '23:59' : formatMinutes(minutes));

const snap = (m) => Math.round(m / DRAG_STEP) * DRAG_STEP;

/**
 * Новое время после перетаскивания на deltaMin минут.
 * move - сдвиг целиком (длительность та же), resize - меняется только конец.
 * Шаг 15 мин, всё в пределах [minM, maxM] (часы календаря, не дальше 24:00), конец минимум на 15 мин позже начала.
 */
export const applyDrag = ({ mode, startM, endM, deltaMin, minM = 0, maxM = DAY_END }) => {
  const lo = Math.max(0, minM);
  const hi = Math.min(DAY_END, maxM);
  if (mode === 'resize') {
    const end = Math.min(hi, Math.max(startM + DRAG_STEP, snap(endM + deltaMin)));
    return { startM, endM: Math.max(end, startM + 1) };
  }
  const duration = Math.max(DRAG_STEP, endM - startM);
  const latest = Math.max(lo, hi - duration);
  const start = Math.min(latest, Math.max(lo, snap(startM + deltaMin)));
  return { startM: start, endM: Math.min(hi, start + duration) };
};

/** Повторяющаяся задача: двигается только время, день серии не меняется */
export const isRecurringTask = (task) => !!task?.recurrence && task.recurrence !== 'none';

/** Поля задачи для нового места: startTime, deadlineTime и (не для повторов) deadline */
export const rescheduleFields = (task, { startM, endM, dateStr }) => {
  const fields = { startTime: formatMinutes(startM), deadlineTime: formatEndMinutes(endM) };
  if (dateStr && !isRecurringTask(task) && dateStr !== task.deadline) fields.deadline = dateStr;
  return fields;
};
