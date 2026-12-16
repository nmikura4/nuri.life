/**
 * Язык интерфейса (N69). Ключ словаря - сам текст в коде, на том языке, на каком он написан.
 * - язык не выбран ('') - текст показывается как написан (так сайт выглядел до переключателя);
 * - 'ru' - русский вариант из ru.js, 'en' - английский из en.js.
 * Одинаковые слова с разным смыслом различает хвост «##что это»: tr('None##pattern'); на экран хвост не попадает.
 * Переводится только показ: в базу, в просьбы к компьютеру и в выгрузки идут исходные значения.
 */
import ru from './ru';
import en from './en';
import safeStorage from '../utils/safeStorage';

export const LANGUAGES = ['ru', 'en'];
const STORAGE_KEY = 'nuri_language';
const DICT = { ru, en };
const LOCALE = { ru: 'ru-RU', en: 'en-GB' };

const valid = (lang) => (LANGUAGES.includes(lang) ? lang : '');
let current = valid(safeStorage.getItem(STORAGE_KEY, ''));
const listeners = new Set();

const applyToPage = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = current || 'en';
};
applyToPage();

/** Выбранный язык: 'ru', 'en' или '' - не выбирали */
export const getLanguage = () => current;

export const setLanguage = (lang) => {
  const next = valid(lang);
  if (next === current) return;
  current = next;
  safeStorage.setItem(STORAGE_KEY, next);
  applyToPage();
  listeners.forEach(f => f());
};

/** Подписка для useSyncExternalStore */
export const subscribeLanguage = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** Номер формы множественного числа: ru - 1 задача / 2 задачи / 5 задач, en - 1 task / 2 tasks */
export const pluralIndex = (lang, n) => {
  const abs = Math.abs(Number(n));
  if (lang !== 'ru') return abs === 1 ? 0 : 1;
  if (!Number.isInteger(abs)) return 1;
  const d = abs % 10, h = abs % 100;
  if (d === 1 && h !== 11) return 0;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? 1 : 2;
};

const own = (dict, key) => (Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined);
const fill = (text, params) => (params ? text.replace(/\{(\w+)\}/g, (all, name) => (params[name] === undefined ? all : String(params[name]))) : text);

/** Текст на выбранном языке. Формы множественного числа (массив в словаре) выбираются по params.n. */
export const tr = (key, params) => {
  if (typeof key !== 'string' || !key) return key;
  const found = current ? own(DICT[current], key) : undefined;
  const text = Array.isArray(found) ? found[pluralIndex(current, params?.n)] : found;
  return fill(text ?? key.replace(/##.*$/, ''), params);
};

/** Пометка текста, который лежит в постоянном списке и переводится позже, при показе: tr(item.label) */
export const trMark = (key) => key;

/** Варианты CustomSelect из постоянного списка: переводится label */
export const trOptions = (options) => options.map(o => ({ ...o, label: tr(o.label) }));

/**
 * Название статуса или приоритета. Переводятся только значения, которые завёл сам сайт (todo, progress, done, low, medium, high);
 * свои названия пользователя показываются как есть. В базе значение не меняется.
 */
const VALUES = {
  todo: trMark('todo##value'), progress: trMark('progress##value'), inprogress: trMark('progress##value'), done: trMark('done##value'),
  low: trMark('low##value'), medium: trMark('medium##value'), high: trMark('high##value'),
};
export const trValue = (value) => {
  if (!current || typeof value !== 'string') return value;
  const key = own(VALUES, value.toLowerCase().replace(/[\s_-]+/g, '')); // в старых записях бывает 'To-do', 'In progress', 'High'
  return key ? tr(key) : value;
};

/**
 * Дата на выбранном языке; пока язык не выбран - в прежней локали fallback.
 * По-русски без «г.» в конце: «16 декабря 2026».
 */
export const trDate = (date, options, fallback) => {
  const text = date.toLocaleDateString(current ? LOCALE[current] : fallback, options);
  return current === 'ru' ? text.replace(/\s?г\.$/, '') : text;
};

/** Название месяца отдельно от числа: «Декабрь», «December» (style: 'long' или 'short') */
export const trMonth = (date, style, fallback) => {
  const text = date.toLocaleDateString(current ? LOCALE[current] : fallback, { month: style });
  return current === 'ru' ? text.charAt(0).toUpperCase() + text.slice(1).replace('.', '') : text;
};

/** Запись чисел: «1 234,5» по-русски, «1,234.5» по-английски */
export const numberLocale = () => (current === 'ru' ? 'ru-RU' : 'en-US');

/** Повтор задачи: 'daily' → «Ежедневно» */
const RECURRENCE = { daily: trMark('Daily'), weekly: trMark('Weekly'), monthly: trMark('Monthly'), yearly: trMark('Yearly') };
export const trRecurrence = (value) => tr((typeof value === 'string' && own(RECURRENCE, value)) || value);
