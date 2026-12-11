/**
 * Графики «Projects» (Veyvo №913, шеф 11.12.2026): те же «Задачи по дням» и «Сделано по часам», что на странице
 * задач на компьютере. Числа считает компьютер (tools/tasks-html.py) и присылает документом taskBoard/charts:
 *   chart: { plannedByDay, doneByDay, helperByDay, designerByDay, today } — { 'YYYY-MM-DD': число }
 *   hours: { 'YYYY-MM-DD': { '0'..'23': [[№, название, потрачено]] } }
 * Здесь только раскладка по месяцу и по часам, без пересчёта.
 */

const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const count = (map, key) => {
  const v = map && typeof map === 'object' ? map[key] : 0;
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** Месяцы с данными (+ месяц «сегодня»), по возрастанию */
export function projectChartMonths(chart) {
  if (!chart || typeof chart !== 'object') return [];
  const set = new Set();
  if (isDay(chart.today)) set.add(chart.today.slice(0, 7));
  for (const key of ['plannedByDay', 'doneByDay', 'helperByDay', 'designerByDay']) {
    Object.keys(chart[key] || {}).filter(isDay).forEach(d => set.add(d.slice(0, 7)));
  }
  return [...set].sort();
}

/** Дни месяца 'YYYY-MM': planned на любой день; done/helper/designer после «сегодня» — null (день не наступил) */
export function projectChartSeries(chart, month) {
  if (!chart || !/^\d{4}-\d{2}$/.test(month || '')) return [];
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const today = isDay(chart.today) ? chart.today : '9999-12-31';
  return Array.from({ length: days }, (_, i) => {
    const key = `${month}-${String(i + 1).padStart(2, '0')}`;
    const past = key <= today;
    return {
      day: i + 1, key,
      planned: count(chart.plannedByDay, key),
      done: past ? count(chart.doneByDay, key) : null,
      helper: past ? count(chart.helperByDay, key) : null,
      designer: past ? count(chart.designerByDay, key) : null,
    };
  });
}

/** Дни с закрытыми задачами: [{ day, count }], новые сверху */
export function projectHourDays(hours) {
  if (!hours || typeof hours !== 'object') return [];
  return Object.keys(hours).filter(isDay).sort().reverse()
    .map(day => ({ day, count: Object.values(hours[day] || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0) }))
    .filter(d => d.count > 0);
}

/** 24 списка задач дня по часам: [{ num, title, spent }] */
export function projectHourBuckets(hours, day) {
  const byHour = (hours && hours[day]) || {};
  return Array.from({ length: 24 }, (_, h) => (Array.isArray(byHour[String(h)]) ? byHour[String(h)] : [])
    .filter(Array.isArray)
    .map(([num, title, spent]) => ({ num: String(num ?? ''), title: String(title ?? ''), spent: String(spent ?? '') })));
}
