// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@babel/parser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ru from './ru';
import en from './en';
import { getLanguage, pluralIndex, setLanguage, subscribeLanguage, tr, trDate, trMonth, trRecurrence, trValue } from './index';
import { leftLabel, buildSections } from '../utils/tasksBoard';
import { fileWord, editAction, addAction } from '../utils/allTasks';

afterEach(() => setLanguage('ru'));

/** Все файлы кода, кроме тестов и самих словарей */
const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const path = join(dir, e.name);
  if (e.isDirectory()) return e.name === 'i18n' ? [join(path, 'index.js')] : sources(path);
  return /\.jsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [path] : [];
});

const visit = (node, parents, fn) => {
  if (!node || typeof node.type !== 'string') return;
  fn(node, parents);
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === 'string') visit(child, [...parents, node], fn);
    }
  }
};

const IGNORE_TEXT = new Set([
  'nuri.life', 'Gemini', 'Google Gemini API Key', 'Google AI Studio', 'Google', 'Claude ·', 'Veyvo/ЗАДАЧИ.md', 'G', 'i', // имена и знаки
  'Язык / Language',
]);
const letters = (s) => /\p{L}/u.test(s);
const SHOWN = new Set(['title', 'placeholder', 'aria-label', 'label', 'alt', 'empty']);

const keys = new Map(); // ключ → файл
const bare = []; // текст, который виден на экране, но не проходит через tr()
const early = []; // tr() вне функции: выполнится один раз, до выбора языка
for (const file of sources('src')) {
  const ast = parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  visit(ast.program, [], (node, parents) => {
    if (node.type === 'JSXText') {
      const text = node.value.replace(/&\w+;/g, '').trim();
      const tag = parents.at(-1).openingElement?.name.name;
      if (letters(text) && tag !== 'style' && !IGNORE_TEXT.has(text)) bare.push(`${file}:${node.loc.start.line} ${text}`);
    }
    if (node.type === 'JSXAttribute' && SHOWN.has(node.name.name) && node.value?.type === 'StringLiteral' && letters(node.value.value)
      && !/@|^https?:/.test(node.value.value)) bare.push(`${file}:${node.loc.start.line} ${node.value.value}`);
    if (node.type !== 'CallExpression' || !['tr', 'trMark'].includes(node.callee.name)) return;
    if (node.callee.name === 'tr' && !parents.some(p => /Function|Method/.test(p.type))) early.push(`${file}:${node.loc.start.line}`);
    const take = (arg) => {
      if (arg?.type === 'StringLiteral') keys.set(arg.value, file);
      if (arg?.type === 'ConditionalExpression') { take(arg.consequent); take(arg.alternate); }
    };
    take(node.arguments[0]);
  });
}

const isRussian = (key) => /[а-яё]/i.test(key.replace(/\{\w+\}/g, '').match(/\p{L}/u)?.[0] || '');
const params = (text) => [...new Set(text.match(/\{\w+\}/g) || [])].sort().join();
const has = (dict, key) => Object.prototype.hasOwnProperty.call(dict, key);

describe('словари', () => {
  it('у каждой надписи есть перевод на другой язык', () => {
    expect(keys.size).toBeGreaterThan(600);
    const missing = [...keys].filter(([key]) => !has(isRussian(key) ? en : ru, key)).map(([key, file]) => `${file}: ${key}`);
    expect(missing).toEqual([]);
  });

  it('нет надписей мимо перевода и раннего перевода', () => {
    expect(bare).toEqual([]);
    expect(early).toEqual([]);
  });

  it('нет лишних записей', () => {
    expect([...Object.keys(ru), ...Object.keys(en)].filter(key => !keys.has(key))).toEqual([]);
  });

  it('параметры и число форм совпадают', () => {
    for (const [dict, forms] of [[ru, 3], [en, 2]]) {
      for (const [key, value] of Object.entries(dict)) {
        if (Array.isArray(value)) expect([key, value.length]).toEqual([key, forms]);
        for (const text of [value].flat()) {
          expect(text.trim(), key).not.toBe('');
          expect([key, params(text)]).toEqual([key, params(key)]);
          expect([key, /^\s/.test(text), /\s$/.test(text)]).toEqual([key, /^\s/.test(key), /\s$/.test(key)]);
        }
      }
    }
  });

  it('в русском нет английских фраз, в английском - русских', () => {
    const bad = Object.values(en).flat().filter(text => /[а-яё]/i.test(text));
    expect(bad).toEqual([]);
    expect(Object.entries(ru).filter(([key, value]) => key === value && key !== 'OK')).toEqual([]);
  });
});

describe('язык', () => {
  it('не выбран - русский, в браузере ничего не записано', async () => {
    localStorage.clear();
    vi.resetModules();
    const fresh = await import('./index');
    expect(fresh.getLanguage()).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect([fresh.tr('Save Task'), fresh.tr('Отмена'), fresh.trValue('todo'), fresh.numberLocale()]).toEqual(['Сохранить', 'Отмена', 'не начата', 'ru-RU']);
    expect(localStorage.getItem('nuri_language')).toBe(null);
  });

  it('прежний выбор английского сохраняется', async () => {
    localStorage.setItem('nuri_language', 'en');
    vi.resetModules();
    const fresh = await import('./index');
    expect([fresh.getLanguage(), fresh.tr('Отмена')]).toEqual(['en', 'Cancel']);
  });

  it('служебный хвост на экран не попадает', () => {
    setLanguage('en');
    expect(tr('Save Task')).toBe('Save Task');
    expect(tr('None##pattern')).toBe('None');
  });

  it('выбор запоминается и сообщается подписчикам, вместо чужого значения - русский', () => {
    setLanguage('en');
    let calls = 0;
    const off = subscribeLanguage(() => { calls++; });
    setLanguage('ru');
    expect(localStorage.getItem('nuri_language')).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(tr('Save Task')).toBe('Сохранить');
    setLanguage('en');
    expect(tr('Отмена')).toBe('Cancel');
    setLanguage('de');
    expect(getLanguage()).toBe('ru');
    off();
    expect(calls).toBe(3);
  });

  it('множественное число', () => {
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111, 0].map(n => pluralIndex('ru', n))).toEqual([0, 1, 2, 2, 2, 0, 1, 2, 2, 2]);
    setLanguage('ru');
    expect([1, 3, 11, 24].map(n => tr('{n} Tasks', { n }))).toEqual(['1 задача', '3 задачи', '11 задач', '24 задачи']);
    expect([leftLabel(1), leftLabel(3), leftLabel(0), leftLabel(-5), leftLabel(-1)])
      .toEqual(['1 день', '3 дня', 'сегодня', 'просрочено 5 дней', 'просрочено 1 день']);
    setLanguage('en');
    expect([1, 2].map(n => tr('{n} Tasks', { n }))).toEqual(['1 task', '2 tasks']);
    expect([leftLabel(1), leftLabel(-2)]).toEqual(['1 day', 'overdue 2 days']);
  });

  it('даты', () => {
    const date = new Date(2026, 11, 16);
    const full = { day: 'numeric', month: 'long', year: 'numeric' };
    setLanguage('ru');
    expect(trDate(date, full)).toBe('16 декабря 2026');
    expect(trMonth(date, 'long')).toBe('Декабрь');
    setLanguage('en');
    expect(trDate(date, full)).toBe('16 December 2026');
    expect(trMonth(date, 'long')).toBe('December');
  });
});

describe('значения из базы: переводится только показ', () => {
  it('статусы и приоритеты сайта переводятся, свои названия - нет', () => {
    setLanguage('ru');
    expect(['todo', 'In progress', 'Done', 'high'].map(trValue)).toEqual(['не начата', 'в работе', 'готово', 'высокий']);
    expect(['review', 'срочно', '', undefined].map(trValue)).toEqual(['review', 'срочно', '', undefined]);
    expect(trRecurrence('daily')).toBe('Ежедневно');
    const sections = buildSections([{ id: 1, priority: 'high', status: 'todo' }, { id: 2, priority: 'urgent', status: 'todo' }],
      { priorities: ['high', 'urgent'], statuses: ['todo', 'done'] });
    expect(sections.map(s => [s.key, s.title])).toEqual([['p:urgent', 'Приоритет: Urgent'], ['p:high', 'Высокий приоритет']]);
  });

  it('просьбы к компьютеру уходят с исходными словами', () => {
    setLanguage('en');
    expect(fileWord('Срок')).toBe('Due');
    expect(fileWord('Купить хлеб')).toBe('Купить хлеб');
    const task = { id: 'V-1', code: 'V', section: '🔴 Высокий приоритет', head: ['№', 'Задача', 'Статус'], cells: ['1', 'А', '⬜ Не начата'] };
    expect(editAction(task, { Задача: 'Б', Статус: '🔄 В работе' })).toMatchObject({ values: { Задача: 'Б', Статус: '🔄 В работе' } });
    expect(addAction({ title: 'А', due: '2026-12-20', status: 'progress' })).toMatchObject({ taskStatus: 'progress', section: 'mid', who: 'claude' });
  });
});
