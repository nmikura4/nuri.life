import { describe, it, expect } from 'vitest';
import {
  weekDates, sphereColorIndex, dayPlan, backlog, sphereWeekStats, weekGrid, groupGoals, monthSummary, safePhotoUrl, greeting,
} from './lifeDashboard';
import { setLanguage } from '../i18n';

setLanguage('ru'); // подписи в этих проверках русские

const statuses = ['todo', 'progress', 'done'];
// среда 16.12.2026
const now = new Date(2026, 11, 16, 10, 0);
const week = weekDates(now);

describe('weekDates', () => {
  it('неделя с понедельника', () => {
    expect(week).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });
  it('воскресенье относится к прошедшей неделе', () => {
    expect(weekDates(new Date(2026, 11, 20))[0]).toBe('2026-12-14');
  });
});

describe('sphereColorIndex', () => {
  const projects = ['Работа', 'Здоровье'];
  it('без сферы - 0, по умолчанию - по порядку', () => {
    expect(sphereColorIndex('', projects)).toBe(0);
    expect(sphereColorIndex('Работа', projects)).toBe(1);
    expect(sphereColorIndex('Здоровье', projects)).toBe(2);
    expect(sphereColorIndex('Удалённый', projects)).toBe(0);
  });
  it('выбранный цвет важнее порядка, неверный - игнорируется', () => {
    expect(sphereColorIndex('Работа', projects, { 'Работа': 5 })).toBe(5);
    expect(sphereColorIndex('Работа', projects, { 'Работа': 9 })).toBe(1);
    expect(sphereColorIndex('Работа', projects, { 'Работа': 'x' })).toBe(1);
  });
  it('девятый проект снова берёт первый цвет', () => {
    const many = Array.from({ length: 9 }, (_, i) => `p${i}`);
    expect(sphereColorIndex('p8', many)).toBe(1);
  });
});

describe('dayPlan', () => {
  it('задачи дня с повторами, по времени, без времени - в конце', () => {
    const tasks = [
      { id: 'a', title: 'Без времени', deadline: '2026-12-16' },
      { id: 'b', title: 'Вечер', deadline: '2026-12-16', startTime: '19:00' },
      { id: 'c', title: 'Каждый день', deadline: '2026-12-01', recurrence: 'daily', startTime: '07:00' },
      { id: 'd', title: 'Завтра', deadline: '2026-12-17' },
      { id: 'e', title: 'Срок в 12', deadline: '2026-12-16', deadlineTime: '12:00' },
    ];
    expect(dayPlan(tasks, '2026-12-16').map(t => t.id)).toEqual(['c', 'e', 'b', 'a']);
  });
});

describe('backlog (N66)', () => {
  it('просроченное - с самого давнего, без срока - с нового; без выполненных, сегодняшних и стоящих сегодня повторов', () => {
    const tasks = [
      { id: 'вчера', deadline: '2026-12-15', status: 'todo' },
      { id: 'давно', deadline: '2026-11-02', status: 'progress' },
      { id: 'сделано', deadline: '2026-12-01', status: 'Done' },
      { id: 'сегодня', deadline: '2026-12-16', status: 'todo' },
      { id: 'завтра', deadline: '2026-12-17', status: 'todo' },
      { id: 'ежедневно', deadline: '2026-12-01', recurrence: 'daily', status: 'todo' },
      { id: 'по понедельникам', deadline: '2026-12-14', recurrence: 'weekly', status: 'todo' },
      { id: 'без срока, старое', deadline: '', status: 'todo', createdAt: 1 },
      { id: 'без срока, новое', status: 'todo', createdAt: 2 },
      { id: 'без срока, сделано', deadline: '', status: 'done' },
    ];
    const { overdue, undated } = backlog(tasks, statuses, '2026-12-16');
    expect(overdue.map(t => t.id)).toEqual(['давно', 'по понедельникам', 'вчера']);
    expect(undated.map(t => t.id)).toEqual(['без срока, новое', 'без срока, старое']);
  });
});

describe('sphereWeekStats и weekGrid', () => {
  const tasks = [
    { id: 1, project: 'Работа', deadline: '2026-12-14', status: 'done' },
    { id: 2, project: 'Работа', deadline: '2026-12-16', status: 'todo' },
    { id: 3, project: 'Работа', deadline: '2026-12-25', status: 'todo' },
    { id: 4, project: 'Спорт', deadline: '2026-12-15', status: 'Done' },
    { id: 5, project: '', deadline: '2026-12-15', status: 'todo' },
  ];
  it('считает задачи недели и выполненные (старое написание Done тоже)', () => {
    expect(sphereWeekStats(tasks, ['Работа', 'Спорт', 'Чтение'], statuses, week)).toEqual([
      { project: 'Работа', total: 2, done: 1 },
      { project: 'Спорт', total: 1, done: 1 },
      { project: 'Чтение', total: 0, done: 0 },
    ]);
  });
  it('сетка недели: пустые сферы скрыты', () => {
    expect(weekGrid(tasks, ['Работа', 'Спорт', 'Чтение'], statuses, week)).toEqual([
      { project: 'Работа', days: ['done', 'none', 'open', 'none', 'none', 'none', 'none'] },
      { project: 'Спорт', days: ['none', 'done', 'none', 'none', 'none', 'none', 'none'] },
    ]);
  });
});

describe('groupGoals', () => {
  it('по горизонтам, невыполненные сверху, неизвестный горизонт - в ближайшие', () => {
    const g = groupGoals([
      { id: 1, horizon: 'short', done: true, createdAt: '1' },
      { id: 2, horizon: 'short', done: false, createdAt: '2' },
      { id: 3, horizon: 'long', done: false, createdAt: '1' },
      { id: 4, horizon: '???', done: false, createdAt: '3' },
    ]);
    expect(g.short.map(x => x.id)).toEqual([2, 4, 1]);
    expect(g.mid).toEqual([]);
    expect(g.long.map(x => x.id)).toEqual([3]);
  });
});

describe('monthSummary', () => {
  it('доходы, расходы, остаток и последние операции месяца', () => {
    const tx = [
      { id: 1, type: 'income', amount: 1000, date: '2026-12-01' },
      { id: 2, type: 'expense', amount: '250', date: '2026-12-10' },
      { id: 3, type: 'expense', amount: 50, date: '2026-11-30' },
      { id: 4, type: 'expense', amount: 'abc', date: '2026-12-12' },
    ];
    const s = monthSummary(tx, '2026-12', 2);
    expect([s.income, s.expense, s.rest]).toEqual([1000, 250, 750]);
    expect(s.recent.map(t => t.id)).toEqual([4, 2]);
  });
});

describe('safePhotoUrl и greeting', () => {
  it('пропускает только http(s)', () => {
    expect(safePhotoUrl(' https://example.com/a.jpg ')).toBe('https://example.com/a.jpg');
    expect(safePhotoUrl('javascript:alert(1)')).toBe('');
    expect(safePhotoUrl('data:image/png;base64,AAA')).toBe('');
    expect(safePhotoUrl('просто текст')).toBe('');
    expect(safePhotoUrl(null)).toBe('');
  });
  it('приветствие по часу', () => {
    expect(greeting(8)).toBe('Доброе утро');
    expect(greeting(13)).toBe('Добрый день');
    expect(greeting(20)).toBe('Добрый вечер');
    expect(greeting(2)).toBe('Доброй ночи');
  });
});
