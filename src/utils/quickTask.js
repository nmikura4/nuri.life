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
const dayPart = 'утра|дня|вечера|ночи';
const timePrefix = 'в|к|до|с|после|at|by|before|until|from|after';
const timeWords = [
  `(?:(?:${timePrefix})\\s+)?(?:\\d{1,2}:\\d{2}(?:\\s+(?:${dayPart}))?|\\d{1,2}\\s*(?:am|pm))`,
  `(?:(?:${timePrefix})\\s+)?\\d{1,2}(?:\\s+${hoursWord})?\\s+(?:${dayPart})`,
  `(?:в|at)\\s+\\d{1,2}(?:\\s+${hoursWord})?`,
].join('|');
const tokens = new RegExp(
  `(?:^|,?\\s+|,)(?:(?:(?<preposition>${datePrefix})\\s+)?(?<date>${dateWords})|(?<time>${timeWords}))\\.?(?=$|[\\s,!?])`,
  'giu',
);
const timeParts = new RegExp(
  `^(?:(${timePrefix}) )?(\\d{1,2})(?::(\\d{2}))?(?: ?(am|pm))?(?: (${hoursWord}))?(?: (${dayPart}))?$`,
);
// «После пятницы», «с 15:00» - начало, а не срок; «каждую субботу», «next Friday» - не ближайший день.
const startPrefix = /^(?:с|со|после|from|after)$/;
const otherDay = /(?:^|\s)(?:кажд|следующ|прошл|every|each|next|last)\S*$/i;
const version = /(?:^|\s)(?:верси\S*|version|v\.?)$/i;
const unit = /^\s*(?:кг|г|гр|грамм\S*|л|мл|литр\S*|м|см|км|метр\S*|тыс|млн|руб\S*|ман\S*|azn|kg|g|l|km|m|usd|eur)(?=$|[\s.,!?])/i;
// «В 10 кабинет», «в 3 раза» - число относится к следующему слову, даже если в строке есть дата.
const counted = /^\s*(?:раз|кабинет|комнат|этаж|квартир|офис|дом(?=а?\s|$)|корпус|подъезд|палат|класс|школ|магазин|мест|дн|минут|процент|rooms?|floors?|offices?|places?|stores?|shops?|times|days|%)/i;
const normalize = (token) => token.toLowerCase().replace(/\s+/g, ' ');
const before = (input, match) => input.slice(0, match.index);
const after = (input, match) => input.slice(match.index + match[0].length);
const atEnd = (input, match) => /^[\s,.!?]*$/.test(after(input, match));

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

function readTime(input, match, hasDate) {
  const [, , rawHour, rawMinutes, meridiem, hours, part] = timeParts.exec(normalize(match.groups.time));
  // «Сделать в 3 дня» без даты - это за три дня.
  if (part === 'дня' && rawMinutes === undefined && !hours && !hasDate) return '';
  if (rawMinutes === undefined && !meridiem && !hours && !part
    && (counted.test(after(input, match)) || !(hasDate || atEnd(input, match)))) return '';
  let hour = Number(rawHour);
  const minutes = Number(rawMinutes ?? 0);
  if (minutes >= 60 || hour >= 24) return '';
  if (meridiem) {
    if (hour < 1 || hour > 12) return '';
    hour = hour % 12 + (meridiem === 'pm' ? 12 : 0);
  } else if (part === 'утра') {
    if (hour < 1 || hour > 11) return '';
  } else if (part === 'дня') {
    if (hour >= 1 && hour <= 6) hour += 12;
    else if (hour < 12 || hour > 18) return '';
  } else if (part === 'вечера') {
    if (hour >= 4 && hour <= 11) hour += 12;
    else if (hour < 16) return '';
  } else if (part === 'ночи') {
    if (hour === 12) hour = 0;
    else if (hour >= 9 && hour <= 11) hour += 12;
    else if (hour > 5 && hour < 21) return '';
  }
  return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function parseQuickTask(text, now) {
  const input = text.trim();
  const matches = [...input.matchAll(tokens)];
  let dateInfo = null;
  let dateMatch;
  for (const match of matches) {
    if (!match.groups.date) continue;
    const date = normalize(match.groups.date);
    const preposition = match.groups.preposition?.toLowerCase();
    if (shortWeekdays.has(date) && preposition !== 'on' && !atEnd(input, match)) continue;
    if (startPrefix.test(preposition) || otherDay.test(before(input, match))) continue;
    if (/^\d/.test(date) && (version.test(before(input, match)) || unit.test(after(input, match)))) continue;
    dateInfo = readDate(date, now);
    if (dateInfo) {
      dateMatch = match;
      break;
    }
  }

  const times = matches.filter(match => match.groups.time)
    .map(match => ({ match, time: readTime(input, match, !!dateInfo) }))
    .filter(item => item.time);
  const singleTime = times.length === 1 && !startPrefix.test(normalize(times[0].match.groups.time).split(' ')[0])
    ? times[0] : null;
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
