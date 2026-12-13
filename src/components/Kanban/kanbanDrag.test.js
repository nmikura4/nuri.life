import { describe, it, expect } from 'vitest';
import { moveOnBoard, planDragEnd } from './kanbanDrag';

// N45: доска не меняет объекты задач напрямую; статус - только через updateTaskStatus
describe('moveOnBoard', () => {
  it('перенос в другую колонку - новый объект, исходный не тронут', () => {
    const a = { id: 'a', status: 'todo' }, b = { id: 'b', status: 'done' };
    const prev = Object.freeze([Object.freeze(a), Object.freeze(b)]);
    const next = moveOnBoard(prev, 'a', 'done', { isOverColumn: true });
    expect(a.status).toBe('todo');
    expect(next.map(t => [t.id, t.status])).toEqual([['b', 'done'], ['a', 'done']]);
    const overTask = moveOnBoard(prev, 'a', 'b', { isOverTask: true });
    expect(overTask.find(t => t.id === 'a').status).toBe('done');
    expect(moveOnBoard(prev, 'zz', 'b', { isOverTask: true })).toBe(prev);
  });
});

describe('planDragEnd', () => {
  it('смена колонки - statusChange, а в порядке у задачи прежний статус', () => {
    const tasks = [{ id: 'a', status: 'todo' }, { id: 'b', status: 'done' }];
    const board = [{ id: 'b', status: 'done' }, { id: 'a', status: 'done' }];
    const { reordered, statusChange } = planDragEnd(tasks, board, 'a');
    expect(statusChange).toEqual({ id: 'a', status: 'done' });
    expect(reordered).toEqual([{ id: 'b', status: 'done', order: 0 }, { id: 'a', status: 'todo', order: 1 }]);
  });
  it('перестановка внутри колонки - без смены статуса', () => {
    const tasks = [{ id: 'a', status: 'todo' }, { id: 'b', status: 'todo' }];
    const { statusChange, reordered } = planDragEnd(tasks, [tasks[1], tasks[0]], 'a');
    expect(statusChange).toBeNull();
    expect(reordered.map(t => t.order)).toEqual([0, 1]);
  });
});
