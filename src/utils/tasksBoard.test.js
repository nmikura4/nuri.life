import { describe, it, expect } from 'vitest';
import {
  statusKind, daysLeft, priorityTone, filterBoardTasks, sortBoardTasks, buildSections,
  boardStats, chartMonths, chartSeries, leftLabel, smoothPath, DEFAULT_BOARD_FILTERS,
  canonicalStatus, canonicalPriority, completionDays, hourBuckets,
} from './tasksBoard';

const statuses = ['todo', 'progress', 'review', 'done'];
const priorities = ['low', 'medium', 'high'];
const NOW = new Date(2026, 10, 19, 12, 0).getTime(); // 19.11.2026

const tasks = [
  { id: 'a', title: 'Отчёт', status: 'progress', priority: 'high', project: 'Work', deadline: '2026-11-18', createdAt: 3 },
  { id: 'b', title: 'Молоко', status: 'todo', priority: 'low', project: 'Shopping', deadline: '2026-11-19', createdAt: 2, tags: ['дом'] },
  { id: 'c', title: 'Спорт', status: 'done', priority: 'medium', deadline: '2026-11-17', createdAt: 1, completedAt: new Date(2026, 10, 17, 20).getTime() },
  { id: 'd', title: 'Идея', status: 'review', priority: '', createdAt: 4, desc: 'без срока' },
  { id: 'e', title: 'Отпуск', status: 'todo', priority: 'medium', deadline: '2026-11-25', createdAt: 5 },
];

describe('statusKind', () => {
  it('первый — не начато, последний — готово, между — в работе', () => {
    expect(statusKind('todo', statuses)).toBe('todo');
    expect(statusKind('review', statuses)).toBe('progress');
    expect(statusKind('done', statuses)).toBe('done');
  });
});

describe('daysLeft / leftLabel', () => {
  it('считает дни до срока относительно сегодняшней даты', () => {
    expect(daysLeft('2026-11-19', NOW)).toBe(0);
    expect(daysLeft('2026-11-22', NOW)).toBe(3);
    expect(daysLeft('2026-11-17', NOW)).toBe(-2);
    expect(daysLeft('', NOW)).toBeNull();
  });
  it('подписи', () => {
    expect(leftLabel(0)).toBe('today');
    expect(leftLabel(1)).toBe('1 day');
    expect(leftLabel(-3)).toBe('overdue 3 days');
    expect(leftLabel(null)).toBe('');
  });
});

describe('priorityTone', () => {
  it('нормализует названия', () => {
    expect(priorityTone('High')).toBe('high');
    expect(priorityTone('medium')).toBe('mid');
    expect(priorityTone('low')).toBe('low');
    expect(priorityTone('someday')).toBe('none');
  });
});

describe('filterBoardTasks', () => {
  const ids = (f) => filterBoardTasks(tasks, { ...DEFAULT_BOARD_FILTERS, ...f }, statuses).map(t => t.id);
  it('по умолчанию — только открытые', () => expect(ids({})).toEqual(['a', 'b', 'd', 'e']));
  it('все и конкретный статус', () => {
    expect(ids({ status: '' })).toHaveLength(5);
    expect(ids({ status: 'done' })).toEqual(['c']);
  });
  it('проект и «без проекта»', () => {
    expect(ids({ project: 'Work' })).toEqual(['a']);
    expect(ids({ project: '__none__' })).toEqual(['d', 'e']);
  });
  it('приоритет и поиск по описанию и тегам', () => {
    expect(ids({ priority: 'medium' })).toEqual(['e']);
    expect(ids({ query: 'СРОКА' })).toEqual(['d']);
    expect(ids({ query: 'дом' })).toEqual(['b']);
  });
});

describe('sortBoardTasks', () => {
  it('новые сверху и по сроку (без срока в конце)', () => {
    expect(sortBoardTasks(tasks).map(t => t.id)).toEqual(['e', 'd', 'a', 'b', 'c']);
    expect(sortBoardTasks(tasks, 'asc').map(t => t.id)).toEqual(['c', 'a', 'b', 'e', 'd']);
    expect(sortBoardTasks(tasks, 'desc').map(t => t.id)).toEqual(['e', 'b', 'a', 'c', 'd']);
  });
});

describe('buildSections', () => {
  it('приоритеты от высокого к низкому, без приоритета, затем Done; пустые разделы не показываются', () => {
    const s = buildSections(tasks, { priorities, statuses });
    expect(s.map(x => [x.key, x.tasks.map(t => t.id)])).toEqual([
      ['p:high', ['a']], ['p:medium', ['e']], ['p:low', ['b']], ['p:none', ['d']], ['done', ['c']],
    ]);
    expect(s[0].title).toBe('High priority');
  });
});

describe('boardStats', () => {
  it('итоги по открытым задачам', () => {
    expect(boardStats(tasks, statuses, NOW)).toEqual({ open: 4, high: 1, progress: 2, overdue: 1, today: 1, week: 2, done: 1 });
  });
});

describe('график', () => {
  it('месяцы с данными плюс текущий', () => {
    expect(chartMonths([{ deadline: '2026-09-01' }, { completedAt: new Date(2026, 9, 5).getTime() }], NOW)).toEqual(['2026-09', '2026-10', '2026-11']);
  });
  it('план по срокам, сделано по дате выполнения, будущее — null', () => {
    const s = chartSeries(tasks, '2026-11', NOW);
    expect(s).toHaveLength(30);
    expect(s[16]).toMatchObject({ day: 17, planned: 1, done: 1 });
    expect(s[18]).toMatchObject({ day: 19, planned: 1, done: 0 });
    expect(s[24]).toMatchObject({ day: 25, planned: 1, done: null });
  });
  it('сглаженная линия', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([[0, 0]])).toBe('M0,0');
    expect(smoothPath([[0, 10], [10, 0], [20, 0]])).toMatch(/^M0,10 C/);
  });
});

describe('старые написания статусов и приоритетов', () => {
  const base = ['todo', 'progress', 'done'];
  it('Done, To-do, In progress сводятся к статусам из настроек', () => {
    expect(canonicalStatus('Done', base)).toBe('done');
    expect(canonicalStatus('To-do', base)).toBe('todo');
    expect(canonicalStatus('Todo', base)).toBe('todo');
    expect(canonicalStatus('In progress', base)).toBe('progress');
    expect(canonicalStatus('completed', ['new', 'doing', 'closed'])).toBe('closed');
    expect(canonicalStatus('что-то своё', base)).toBe('что-то своё');
    expect(statusKind('Done', base)).toBe('done');
    expect(statusKind('To-do', base)).toBe('todo');
    expect(statusKind('In progress', base)).toBe('progress');
  });
  it('High и Medium считаются приоритетами high и medium', () => {
    expect(canonicalPriority('High', priorities)).toBe('high');
    expect(canonicalPriority('', priorities)).toBe('');
    expect(canonicalPriority('urgent', priorities)).toBe('urgent');
  });
  it('итоги, разделы и фильтры учитывают старые написания', () => {
    const old = [
      { id: 1, status: 'Done', priority: 'High', createdAt: 1 },
      { id: 2, status: 'To-do', priority: 'High', createdAt: 2 },
      { id: 3, status: 'In progress', priority: 'Medium', createdAt: 3 },
    ];
    const st = boardStats(old, base, NOW);
    expect(st).toMatchObject({ open: 2, done: 1, progress: 1, high: 1 });
    const secs = buildSections(old, { priorities, statuses: base });
    expect(secs.map(s => [s.key, s.tasks.map(t => t.id)])).toEqual([['p:high', [2]], ['p:medium', [3]], ['done', [1]]]);
    const f = (x) => filterBoardTasks(old, { ...DEFAULT_BOARD_FILTERS, ...x }, base, priorities).map(t => t.id);
    expect(f({ status: 'done' })).toEqual([1]);
    expect(f({ status: '', priority: 'high' })).toEqual([1, 2]);
  });
});

describe('Done by hour', () => {
  const at = (d, h, m = 0) => new Date(2026, 10, d, h, m).getTime();
  const done = [
    { id: 1, title: 'a', completedAt: at(19, 9, 30) },
    { id: 2, title: 'b', completedAt: at(19, 9, 5) },
    { id: 3, title: 'c', completedAt: at(19, 23, 59) },
    { id: 4, title: 'd', completedAt: at(18, 0, 0) },
    { id: 5, title: 'нет даты' },
  ];
  it('дни с выполненными задачами, новые сверху', () => {
    expect(completionDays(done)).toEqual([{ day: '2026-11-19', count: 3 }, { day: '2026-11-18', count: 1 }]);
    expect(completionDays([])).toEqual([]);
  });
  it('раскладка по часам: 24 корзины, внутри по времени', () => {
    const h = hourBuckets(done, '2026-11-19');
    expect(h).toHaveLength(24);
    expect(h[9].map(t => t.id)).toEqual([2, 1]);
    expect(h[23].map(t => t.id)).toEqual([3]);
    expect(h[0]).toEqual([]);
    expect(hourBuckets(done, '2026-11-18')[0].map(t => t.id)).toEqual([4]);
  });
});
