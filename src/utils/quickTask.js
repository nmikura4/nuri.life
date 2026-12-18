import { localDateStr } from './localDate';

const relativeDays = new Map([
  ['сегодня', 0], ['today', 0],
  ['завтра', 1], ['tomorrow', 1],
  ['послезавтра', 2], ['day after tomorrow', 2], ['the day after tomorrow', 2],
]);
const weekdays = [
  'воскресенье sun sunday',
  'понедельник mon monday',
  'вторник tue tues tuesday',
  'среду среда wed wednesday',
  'четверг thu thur thurs thursday',
  'пятницу пятница fri friday',
  'субботу суббота sat saturday',
];
const weekdayByName = new Map(weekdays.flatMap((names, day) => names.split(' ').map(name => [name, day])));
const dateWords = [
  ...[...relativeDays.keys()].reverse(),
  `(?:(?:в|во|on) )?(?:${[...weekdayByName.keys()].join('|')})`,
  '\\d{1,2}\\.\\d{1,2}(?:\\.\\d{4})?',
].join('|').replaceAll(' ', '\\s+');
const timeWords = '(?:(?:в|at)\\s+)?\\d{1,2}:\\d{2}|(?:в|at)\\s+\\d{1,2}';

function exactDate(year, month, day) {
  const date = new Date(2000, month - 1, day, 12);
  date.setFullYear(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function readDate(token, now) {
  const relative = relativeDays.get(token);
  const weekday = weekdayByName.get(token.replace(/^(в|во|on) /, ''));
  if (relative !== undefined || weekday !== undefined) {
    const offset = relative ?? ((weekday - now.getDay() + 7) % 7 || 7);
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    return { date, relative };
  }

  const [day, month, year] = token.split('.').map(Number);
  if (year !== undefined) {
    const date = year >= 1000 && exactDate(year, month, day);
    return date ? { date } : null;
  }

  const today = localDateStr(now);
  // До восьми лет между 29 февраля по разные стороны от невисокосного столетия.
  for (let y = now.getFullYear(); y <= now.getFullYear() + 8; y++) {
    const date = exactDate(y, month, day);
    if (date && localDateStr(date) >= today) return { date };
  }
  return null;
}

function readTime(token) {
  const [hours, minutes = 0] = token.replace(/^(в|at) /, '').split(':').map(Number);
  return hours < 24 && minutes < 60
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    : '';
}

export function parseQuickTask(text, now) {
  const input = text.trim();
  const tokens = new RegExp(
    `(?:^|,?\\s+|,)(?:(${dateWords})|(${timeWords}))\\.?(?=$|[\\s,!?])`, 'giu',
  );
  let dateInfo = null;
  let deadlineTime = '';
  const title = input.replace(tokens, (match, date, time) => {
    if (date && !dateInfo) {
      dateInfo = readDate(date.toLowerCase().replace(/\s+/g, ' '), now);
      if (dateInfo) return ' ';
    }
    if (time && !deadlineTime) {
      deadlineTime = readTime(time.toLowerCase().replace(/\s+/g, ' '));
      if (deadlineTime) return ' ';
    }
    return match;
  }).trim().replace(/^,+\s*|\s*,+$/g, '').replace(/ {2,}/g, ' ').replace(/\s+([,!?])/g, '$1');
  if (!dateInfo && !deadlineTime) return { title: input, deadline: '', deadlineTime: '' };
  return {
    title: /^[!?]*$/.test(title) ? '' : title,
    deadline: localDateStr(dateInfo?.date ?? now),
    deadlineTime,
    relative: dateInfo ? dateInfo.relative : 0,
  };
}
