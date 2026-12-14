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

const dayMonth = (d) => d.toLocaleString('ru-RU', { day: 'numeric', month: 'long' });

/** Заголовок недели: «8 – 14 декабря 2026», «30 ноября – 6 декабря 2026», «28 декабря 2026 – 3 января 2027» */
export const formatWeekRange = (date) => {
  const days = weekDates(date);
  const a = days[0];
  const b = days[6];
  if (a.getFullYear() !== b.getFullYear()) return `${dayMonth(a)} ${a.getFullYear()} – ${dayMonth(b)} ${b.getFullYear()}`;
  if (a.getMonth() !== b.getMonth()) return `${dayMonth(a)} – ${dayMonth(b)} ${b.getFullYear()}`;
  return `${a.getDate()} – ${dayMonth(b)} ${b.getFullYear()}`;
};
