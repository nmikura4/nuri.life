import { localDateStr } from './localDate';

const relativeDays = new Map([
  ['сегодня', 0], ['today', 0],
  ['завтра', 1], ['tomorrow', 1],
  ['послезавтра', 2], ['day after tomorrow', 2], ['the day after tomorrow', 2],
]);
const weekdays = [
  'воскресенье воскресенья воскресенью sun sunday',
  'понедельник понедельника понедельнику mon monday',
  'вторник вторника вторнику tue tues tuesday',
  'среду среда среды среде wed wednesday',
  'четверг четверга четвергу thu thur thurs thursday',
  'пятницу пятница пятницы пятнице fri friday',
  'субботу суббота субботы субботе sat saturday',
];
const weekdayByName = new Map(weekdays.flatMap((names, day) => names.split(' ').map(name => [name, day])));
const shortWeekdays = new Set(['sun', 'mon', 'tue', 'tues', 'wed', 'thu', 'thur', 'thurs', 'fri', 'sat']);
const dateWords = [
  ...[...relativeDays.keys()].reverse(),
  ...weekdayByName.keys(),
  '\\d{1,2}\\.\\d{2}(?:\\.\\d{4})?',
].join('|').replaceAll(' ', '\\s+');
const datePrefix = 'в|во|на|к|ко|до|по|с|со|после|on|by|before|until|for|after|from';
const hoursWord = 'час(?:а|ов)?';
const timeWords = [
  '(?:(?:в|at)\\s+)?(?:\\d{1,2}:\\d{2}|\\d{1,2}\\s*(?:am|pm))',
  `(?:в|at)\\s+\\d{1,2}(?:\\s+${hoursWord})?`,
].join('|');
const tokens = new RegExp(
  `(?:^|,?\\s+|,)(?:(?:(?<preposition>${datePrefix})\\s+)?(?<date>${dateWords})|(?<time>${timeWords}))\\.?(?=$|[\\s,!?])`,
  'giu',
);
const timeParts = new RegExp(`^(?:(?:в|at) )?(\\d{1,2})(?::(\\d{2})| ?(am|pm)| (${hoursWord}))?$`);
const normalize = (token) => token.toLowerCase().replace(/\s+/g, ' ');
const atEnd = (input, match) => /^[\s,.!?]*$/.test(input.slice(match.index + match[0].length));

function exactDate(year, month, day) {
  const date = new Date(2000, month - 1, day, 12);
  date.setFullYear(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function readDate(token, now) {
  const relative = relativeDays.get(token);
  const weekday = weekdayByName.get(token);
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

function readTime(token, allowBareHour) {
  const [, rawHour, rawMinutes, meridiem, hours] = timeParts.exec(normalize(token));
  if (rawMinutes === undefined && !meridiem && !hours && !allowBareHour) return '';
  const hour = Number(rawHour);
  const minutes = Number(rawMinutes ?? 0);
  if (minutes >= 60 || (meridiem ? hour < 1 || hour > 12 : hour >= 24)) return '';
  const hour24 = meridiem ? hour % 12 + (meridiem === 'pm' ? 12 : 0) : hour;
  return `${String(hour24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function parseQuickTask(text, now) {
  const input = text.trim();
  const matches = [...input.matchAll(tokens)];
  let dateInfo = null;
  let dateMatch;
  for (const match of matches) {
    if (!match.groups.date) continue;
    const date = normalize(match.groups.date);
    if (shortWeekdays.has(date) && match.groups.preposition?.toLowerCase() !== 'on' && !atEnd(input, match)) continue;
    dateInfo = readDate(date, now);
    if (dateInfo) {
      dateMatch = match;
      break;
    }
  }

  const times = matches.filter(match => match.groups.time)
    .map(match => ({ match, time: readTime(match.groups.time, !!dateInfo || atEnd(input, match)) }))
    .filter(item => item.time);
  const singleTime = times.length === 1 ? times[0] : null;
  if (!dateInfo && !singleTime) return { title: input, deadline: '', deadlineTime: '' };

  // Пару времён оставляем в названии целиком: одна отметка времени исказила бы смысл.
  const title = times.length > 1 ? input : input.replace(tokens, (token, _preposition, _date, _time, index) =>
    index === dateMatch?.index || index === singleTime?.match.index ? ' ' : token)
    .trim().replace(/^,+\s*|\s*,+$/g, '').replace(/ {2,}/g, ' ').replace(/\s+([,!?])/g, '$1');
  return {
    title: /^[!?]*$/.test(title) ? '' : title,
    deadline: localDateStr(dateInfo?.date ?? now),
    deadlineTime: singleTime?.time ?? '',
    relative: dateInfo ? dateInfo.relative : 0,
  };
}
