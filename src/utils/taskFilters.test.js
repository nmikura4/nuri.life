import { describe, it, expect } from 'vitest';
import { filterAndSortTasks } from './taskFilters';

const statuses = ['todo', 'progress', 'done'];
const tasks = [
  { id: 1, title: 'Купить молоко', status: 'todo', priority: 'low', deadline: '2026-11-25', createdAt: 1, tags: ['дом'] },
  { id: 2, title: 'Отчёт', desc: 'квартальный', status: 'progress', priority: 'high', deadline: '2026-11-10', createdAt: 2, project: 'Работа' },
  { id: 3, title: 'Спорт', status: 'done', priority: 'medium', createdAt: 3 },
  { id: 4, title: 'Звонок', status: 'todo', priority: 'medium', deadline: '2026-11-10', deadlineTime: '09:00', createdAt: 4 },
];
const ids = (list) => list.map(t => t.id);

describe('filterAndSortTasks', () => {
  it('скрывает «готово» только при hideDone', () => {
    expect(ids(filterAndSortTasks(tasks, { statuses, hideDone: true }))).not.toContain(3);
    expect(ids(filterAndSortTasks(tasks, { statuses, hideDone: false }))).toContain(3);
  });

  it('по умолчанию — новые сверху', () => {
    expect(ids(filterAndSortTasks(tasks, { statuses }))).toEqual([4, 3, 2, 1]);
  });

  it('сортировка по сроку: время учитывается, без срока — в конце', () => {
    expect(ids(filterAndSortTasks(tasks, { statuses, sortBy: 'date_asc' }))).toEqual([4, 2, 1, 3]);
    expect(ids(filterAndSortTasks(tasks, { statuses, sortBy: 'date_desc' }))).toEqual([1, 2, 4, 3]);
  });

  it('по приоритету', () => {
    expect(ids(filterAndSortTasks(tasks, { statuses, sortBy: 'priority' }))).toEqual([2, 4, 3, 1]);
  });

  it('просроченные относительно now', () => {
    const now = new Date(2026, 10, 19, 15, 0);
    expect(ids(filterAndSortTasks(tasks, { statuses, sortBy: 'overdue', now }))).toEqual([4, 2]);
  });

  it('поиск по названию, описанию, проекту и тегам без учёта регистра', () => {
    expect(ids(filterAndSortTasks(tasks, { searchQuery: 'КВАРТАЛ' }))).toEqual([2]);
    expect(ids(filterAndSortTasks(tasks, { searchQuery: 'работа' }))).toEqual([2]);
    expect(ids(filterAndSortTasks(tasks, { searchQuery: 'дом' }))).toEqual([1]);
  });

  it('поиск не падает на задаче без названия, с числом в тегах или проектом-не строкой (N41)', () => {
    const odd = [{ id: 9 }, { id: 10, title: null, tags: [5, 'дом'] }, { id: 11, title: 'Дом', project: 3, desc: {} }];
    expect(ids(filterAndSortTasks(odd, { searchQuery: 'дом' })).sort()).toEqual([10, 11]);
  });

  it('фильтр по выбранной дате', () => {
    expect(ids(filterAndSortTasks(tasks, { selectedDate: new Date(2026, 10, 10) }))).toEqual([4, 2]);
  });

  it('не меняет исходный массив', () => {
    const copy = [...tasks];
    filterAndSortTasks(tasks, { sortBy: 'date_asc' });
    expect(tasks).toEqual(copy);
  });
});
