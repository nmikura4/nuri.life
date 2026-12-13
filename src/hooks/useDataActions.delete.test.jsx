// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// N53: удаление задачи и заметки - ошибка видна, файл и связи не трогаются
const deleteDoc = vi.fn(async () => {});
const deleteObject = vi.fn(async () => {});
vi.mock('firebase/firestore', () => ({
  doc: (...parts) => parts.slice(1).join('/'),
  setDoc: vi.fn(async () => {}), updateDoc: vi.fn(async () => {}),
  deleteDoc: (...a) => deleteDoc(...a),
  writeBatch: () => ({ set: vi.fn(), update: vi.fn(), commit: async () => {} }),
}));
vi.mock('firebase/storage', () => ({ ref: (_s, p) => p, deleteObject: (...a) => deleteObject(...a) }));
vi.mock('../firebase', () => ({ db: {}, storage: {} }));

import { AlertContext } from './useAlert';
import { useDataActions } from './useDataActions';

const showAlert = vi.fn();
const tasks = [{ id: 't1', title: 'a', file: { path: 'f/t1' } }];
const notes = [{ id: 'n1', title: 'b', file: { path: 'f/n1' } }];
const setup = () => renderHook(() => useDataActions({
  user: { uid: 'u1' }, tasks, notes, projects: [], priorities: [], statuses: ['todo', 'done'], syncSettings: vi.fn(),
}), { wrapper: ({ children }) => <AlertContext.Provider value={showAlert}>{children}</AlertContext.Provider> });

beforeEach(() => {
  deleteDoc.mockReset(); deleteObject.mockReset(); showAlert.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useDataActions: ошибка удаления видна (N53)', () => {
  it('задача не удалилась - сообщение, файл остаётся, ошибка не уходит наружу', async () => {
    deleteDoc.mockRejectedValue(new Error('offline'));
    const { result } = setup();
    await expect(result.current.handleDeleteTask('t1')).resolves.toBeUndefined();
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('offline'));
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('заметка не удалилась - сообщение, файл остаётся', async () => {
    deleteDoc.mockRejectedValue(new Error('offline'));
    const { result } = setup();
    await result.current.handleDeleteNote('n1');
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('offline'));
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('удаление прошло - сообщения нет, файл удалён', async () => {
    deleteDoc.mockResolvedValue();
    const { result } = setup();
    await result.current.handleDeleteTask('t1');
    await result.current.handleDeleteNote('n1');
    expect(showAlert).not.toHaveBeenCalled();
    expect(deleteObject.mock.calls.map(c => c[0])).toEqual(['f/t1', 'f/n1']);
  });
});
