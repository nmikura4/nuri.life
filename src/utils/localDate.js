// Дата по местному времени (N46). new Date().toISOString().substring(0, 10) - это дата по UTC:
// в Баку (UTC+4) с 00:00 до 04:00 она ещё вчерашняя.

/** Date (или то, что понимает new Date) → 'YYYY-MM-DD' по местному времени; без аргумента - сегодня. */
export const localDateStr = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
