// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// N52: смена статуса и переименование списков пишут только своё поле, не задачу целиком
const setDoc = vi.fn(async () => {});
const updateDoc = vi.fn(async () => {});
vi.mock('firebase/firestore', () => ({
  doc: (...parts) => parts.slice(1).join('/'),
  setDoc: (...a) => setDoc(...a),
  updateDoc: (...a) => updateDoc(...a),
  deleteDoc: vi.fn(),
  writeBatch: vi.fn(),
}));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), deleteObject: vi.fn() }));
vi.mock('../firebase', () => ({ db: {}, storage: {} }));

import { AlertContext } from './useAlert';
import { useDataActions } from './useDataActions';

const showAlert = vi.fn();
const task = (id, extra = {}) => ({ id, title: 'старый заголовок', project: 'P', priority: 'high', status: 'todo', ...extra });
const setup = (tasks) => renderHook(() => useDataActions({
  user: { uid: 'u1' }, tasks, notes: [], projects: ['P', 'Q'], priorities: ['high', 'low'],
  statuses: ['todo', 'doing', 'done'], syncSettings: vi.fn(),
}), { wrapper: ({ children }) => <AlertContext.Provider value={showAlert}>{children}</AlertContext.Provider> });

beforeEach(() => {
  setDoc.mockClear(); updateDoc.mockReset(); updateDoc.mockResolvedValue(); showAlert.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useDataActions: только изменённые поля (N52)', () => {
  it('смена статуса пишет только status и completedAt', async () => {
    const { result } = setup([task('t1')]);
    await result.current.updateTaskStatus('t1', 'doing');
    expect(setDoc).not.toHaveBeenCalled();
    expect(updateDoc).toHaveBeenCalledWith('users/u1/tasks/t1', { status: 'doing', completedAt: null });
  });

  it('готово у повторяющейся: старая - только поля, новая копия - целиком', async () => {
    const { result } = setup([task('t1', { recurrence: 'daily', deadline: '2026-12-14' })]);
    await result.current.updateTaskStatus('t1', 'done');
    expect(updateDoc).toHaveBeenCalledTimes(1);
    expect(Object.keys(updateDoc.mock.calls[0][1]).sort()).toEqual(['completedAt', 'status']);
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc.mock.calls[0][1]).toMatchObject({ title: 'старый заголовок', status: 'todo', deadline: '2026-12-15' });
  });

  it('статус не записался - сообщение, следующий повтор не создаётся', async () => {
    updateDoc.mockRejectedValue(new Error('not-found'));
    const { result } = setup([task('t1', { recurrence: 'daily', deadline: '2026-12-14' })]);
    await result.current.updateTaskStatus('t1', 'done');
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('status was not saved'));
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('переименование и удаление проекта, приоритета, статуса - только это поле', async () => {
    const { result } = setup([task('t1'), task('t2', { project: 'Q' })]);
    await result.current.handleRenameProject('P', 'P2');
    await result.current.handleDeleteProject('Q');
    await result.current.handleRenamePriority('high', 'urgent');
    await result.current.handleDeletePriority('high');
    await result.current.handleRenameStatus('todo', 'new');
    await result.current.handleDeleteStatus('todo');
    expect(setDoc).not.toHaveBeenCalled();
    expect(updateDoc.mock.calls).toEqual([
      ['users/u1/tasks/t1', { project: 'P2' }],
      ['users/u1/tasks/t2', { project: '' }],
      ['users/u1/tasks/t1', { priority: 'urgent' }], ['users/u1/tasks/t2', { priority: 'urgent' }],
      ['users/u1/tasks/t1', { priority: 'low' }], ['users/u1/tasks/t2', { priority: 'low' }],
      ['users/u1/tasks/t1', { status: 'new' }], ['users/u1/tasks/t2', { status: 'new' }],
      ['users/u1/tasks/t1', { status: 'doing' }], ['users/u1/tasks/t2', { status: 'doing' }],
    ]);
  });

  it('переименование не записалось - одно сообщение, а не молчание', async () => {
    updateDoc.mockRejectedValue(new Error('offline'));
    const { result } = setup([task('t1'), task('t2')]);
    await result.current.handleRenameProject('P', 'P2');
    expect(showAlert).toHaveBeenCalledTimes(1);
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('not updated'));
  });
});
