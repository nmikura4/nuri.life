import { trMark } from '../i18n';
import { localDateStr } from './localDate';
import { applyPending, readBoard } from './allTasks';

export const MEALS = { breakfast: trMark('Breakfast'), lunch: trMark('Lunch'), dinner: trMark('Dinner'), snack: trMark('Snack') };
export const MOODS = [trMark('Bad'), trMark('So-so'), trMark('Okay'), trMark('Good'), trMark('Great')];
export const FEELS = { good: trMark('I feel good'), mid: trMark('I feel fair'), bad: trMark('I feel bad') };
export const PAINS = { head: trMark('Head'), back: trMark('Back##body'), stomach: trMark('Stomach'), throat: trMark('Throat') };

export function dateFromKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  return date;
}

export const shiftDay = (key, offset) => {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + offset);
  return localDateStr(date);
};

export const firstOfMonth = (key) => key.slice(0, 7) + '-01';
export const shiftMonth = (key, offset) => {
  const date = dateFromKey(firstOfMonth(key));
  date.setMonth(date.getMonth() + offset);
  return localDateStr(date);
};
export const firstOfWeek = (key) => shiftDay(key, -((dateFromKey(key).getDay() + 6) % 7));

export function watchToday(onToday) {
  let timer;
  const refresh = () => {
    clearTimeout(timer);
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    timer = setTimeout(refresh, midnight - now);
    onToday(localDateStr(now));
  };
  refresh();
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('focus', refresh);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
    window.removeEventListener('focus', refresh);
  };
}

export function parseTime(input) {
  const text = input.trim();
  if (!text) return '';
  const match = /^(\d{1,2}):(\d{2})$/.exec(text) || /^(\d{1,2})(\d{2})?$/.exec(text);
  if (!match) return null;
  const [, hour, minute = '00'] = match;
  return Number(hour) < 24 && Number(minute) < 60 ? hour.padStart(2, '0') + ':' + minute : null;
}

export function sleepMinutes({ bed, up }) {
  if (!bed || !up) return null;
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return (minutes(up) - minutes(bed) + 1440) % 1440;
}

export function monthSummary(records, month, today) {
  let minutes = 0, sleeps = 0, good = 0;
  const painCounts = new Map();
  for (const [id, record] of Object.entries(records)) {
    if (firstOfMonth(id) !== month || id > today) continue;
    const sleep = sleepMinutes(record);
    if (sleep !== null) {
      minutes += sleep;
      sleeps++;
    }
    if (record.mood === 3 || record.mood === 4) good++;
    for (const pain of new Set(record.pain)) painCounts.set(pain, (painCounts.get(pain) || 0) + 1);
  }
  const topPain = [...painCounts].sort((a, b) => b[1] - a[1])[0];
  return { sleep: sleeps ? Math.round(minutes / sleeps / 5) * 5 : null, good, topPain };
}

const PROJECTS = { V: 'Veyvo', Y: 'Yuvam', N: 'nuri.life' };
const SITE_PROJECTS = Object.values(PROJECTS).map(name => name.toLowerCase());

const progress = (name, total, done) => ({ name, done, total, percent: total ? Math.floor(done / total * 100) : 0 });

export function boardProgress(docs, pending) {
  if (!docs || !pending || Object.keys(docs).length === 0) return null;
  const board = readBoard(docs);
  if (board.missing.length) return null;
  const tasks = applyPending(board.tasks, pending);
  return Object.entries(PROJECTS).map(([code, name]) => {
    const group = tasks.filter(t => t.code === code && (t.done || t.status !== 'paused'));
    return progress(name, group.length, group.filter(t => t.done).length);
  });
}

export function personalProgress(tasks, statuses) {
  const doneStatus = statuses.at(-1) || 'done';
  const personal = tasks.filter(t => !SITE_PROJECTS.includes(t.project?.trim().toLowerCase()));
  return progress(trMark('Personal'), personal.length, personal.filter(t => t.status === doneStatus).length);
}

const isDate = (value) => typeof value === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)
  && localDateStr(dateFromKey(value)).padStart(10, '0') === value;
const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isPain = (value) => Array.isArray(value) && value.every(pain => typeof pain === 'string' && pain.trim() !== '');
const isTime = (value) => typeof value === 'string' && (value === '' || (/^\d{2}:\d{2}$/.test(value) && parseTime(value) === value));
const DAY_FIELDS = {
  mood: value => value === null || (Number.isInteger(value) && value >= 0 && value <= 4),
  feel: value => value === null || (typeof value === 'string' && Object.hasOwn(FEELS, value)),
  pain: isPain,
  bed: isTime,
  up: isTime,
  food: value => isMap(value) && Object.entries(value).every(([key, text]) => Object.hasOwn(MEALS, key) && typeof text === 'string'),
  text: value => typeof value === 'string',
  updatedAt: value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,
};

export function validDayRow({ id, ...fields }) {
  if (id === 'custom') return Object.keys(fields).length === 1 && isPain(fields.pain);
  return isDate(id) && Object.entries(fields).every(([key, value]) => Object.hasOwn(DAY_FIELDS, key) && DAY_FIELDS[key](value));
}

export function dayWithChanges(day, changes) {
  const merged = { ...day };
  for (const [key, value] of Object.entries(changes)) {
    if (key.startsWith('food.')) merged.food = { ...merged.food, [key.slice(5)]: value };
    else if (key !== 'custom') merged[key] = value;
  }
  return merged;
}
