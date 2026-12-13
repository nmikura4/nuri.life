// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// N44: файл вложения удаляется после записи в базу и только если на него не ссылаются другие записи
const calls = [];
const batch = { set: vi.fn(), update: vi.fn(), commit: vi.fn(async () => { calls.push(['commit']); }) };
const setDoc = vi.fn(async (path) => { calls.push(['setDoc', path]); });
const deleteDoc = vi.fn(async (path) => { calls.push(['deleteDoc', path]); });
const deleteObject = vi.fn(async (path) => { calls.push(['deleteObject', path]); });
vi.mock('firebase/firestore', () => ({
  doc: (...parts) => parts.slice(1).join('/'),
  setDoc: (...a) => setDoc(...a),
  deleteDoc: (...a) => deleteDoc(...a),
  writeBatch: () => batch,
  arrayUnion: (v) => ({ union: v }),
  arrayRemove: (v) => ({ remove: v }),
}));
vi.mock('firebase/storage', () => ({ ref: (_s, path) => path, deleteObject: (...a) => deleteObject(...a) }));
vi.mock('../firebase', () => ({ db: {}, storage: {} }));

import { AlertContext } from './useAlert';
import { useDataActions } from './useDataActions';

const file = (path) => ({ name: 'a.pdf', url: 'u', path });
const setup = (tasks, notes = []) => renderHook(() => useDataActions({
  user: { uid: 'u1' }, tasks, notes, projects: [], priorities: [], statuses: ['todo', 'done'], syncSettings: vi.fn(),
}), { wrapper: ({ children }) => <AlertContext.Provider value={vi.fn()}>{children}</AlertContext.Provider> });

describe('useDataActions: вложения (N44)', () => {
  beforeEach(() => { calls.length = 0; vi.clearAllMocks(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('удаление задачи: сначала документ, потом файл', async () => {
    const { result } = setup([{ id: 't1', title: 'A', file: file('p1') }]);
    await result.current.handleDeleteTask('t1');
    expect(calls).toEqual([['deleteDoc', 'users/u1/tasks/t1'], ['deleteObject', 'p1']]);
  });

  it('удаление одной копии-повтора не стирает файл у другой', async () => {
    const { result } = setup([{ id: 't1', title: 'A', file: file('p1') }, { id: 't2', title: 'A', file: file('p1') }]);
    await result.current.handleDeleteTask('t1');
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('удаление документа не прошло - файл остаётся (ошибку показывает сообщение, N53)', async () => {
    deleteDoc.mockRejectedValueOnce(new Error('offline'));
    const { result } = setup([{ id: 't1', title: 'A', file: file('p1') }]);
    await result.current.handleDeleteTask('t1');
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('файл убран из формы заметки - удаляется после записи; запись не прошла - не удаляется', async () => {
    const note = { id: 'n1', title: 'N', file: file('p2') };
    const { result } = setup([], [note]);
    expect(await result.current.handleSaveNote({ ...note, file: null })).toBe(true);
    expect(calls).toEqual([['setDoc', 'users/u1/notes/n1'], ['deleteObject', 'p2']]);

    calls.length = 0; deleteObject.mockClear();
    setDoc.mockRejectedValueOnce(new Error('denied'));
    expect(await result.current.handleSaveNote({ ...note, file: null })).toBe(false);
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('файл заменён в задаче - старый удаляется; файл тот же - ничего не удаляется', async () => {
    const task = { id: 't1', title: 'A', status: 'todo', file: file('p1') };
    const { result } = setup([task]);
    await result.current.handleSaveTask({ ...task, file: file('p9') });
    expect(deleteObject).toHaveBeenCalledWith('p1');
    deleteObject.mockClear();
    await result.current.handleSaveTask({ ...task, title: 'B' });
    expect(deleteObject).not.toHaveBeenCalled();
  });
});

describe('useDataActions: задачи без статуса и порядок (N45)', () => {
  beforeEach(() => { calls.length = 0; vi.clearAllMocks(); });
  it('задача без статуса (от AI) получает первый статус, createdAt - число', async () => {
    const { result } = setup([]);
    expect(await result.current.handleSaveTask({ title: 'AI' })).toBe(true);
    const saved = setDoc.mock.calls[0][1];
    expect(saved.status).toBe('todo');
    expect(typeof saved.createdAt).toBe('number');
  });
});

describe('useDataActions: порядок Kanban (N45)', () => {
  it('сохранение порядка пишет только order, не статус и не остальные поля', async () => {
    const { result } = setup([]);
    await result.current.handleReorderTasks([{ id: 'a', title: 'A', status: 'done', order: 0 }]);
    expect(batch.set).toHaveBeenCalledWith('users/u1/tasks/a', { order: 0 }, { merge: true });
  });
});

describe('useDataActions: связи задача-заметка (N47)', () => {
  beforeEach(() => { calls.length = 0; vi.clearAllMocks(); });
  const notes = [{ id: 'n1', title: 'A', linkedTasks: ['t1'] }, { id: 'n2', title: 'B', linkedTasks: [] }];
  const task = { id: 't1', title: 'T', status: 'todo', linkedNotes: ['n1'] };

  it('связь n1 снята, n2 добавлена: одна пачка, меняется только поле linkedTasks, с ожиданием', async () => {
    const { result } = setup([task], notes);
    expect(await result.current.handleSaveTask({ ...task, linkedNotes: ['n2'] })).toBe(true);
    expect(batch.update).toHaveBeenCalledWith('users/u1/notes/n2', { linkedTasks: { union: 't1' } });
    expect(batch.update).toHaveBeenCalledWith('users/u1/notes/n1', { linkedTasks: { remove: 't1' } });
    expect(setDoc).toHaveBeenCalledTimes(1); // только сама задача, заметки целиком не перезаписываются
    expect(calls.at(-1)).toEqual(['commit']);
  });

  it('пачка связей не записалась - сохранение сообщает ошибку', async () => {
    batch.commit.mockRejectedValueOnce(new Error('denied'));
    const { result } = setup([task], notes);
    expect(await result.current.handleSaveTask({ ...task, linkedNotes: ['n2'] })).toBe(false);
  });

  it('удаление задачи снимает ссылку на неё в заметках', async () => {
    const { result } = setup([task], notes);
    await result.current.handleDeleteTask('t1');
    expect(batch.update).toHaveBeenCalledWith('users/u1/notes/n1', { linkedTasks: { remove: 't1' } });
  });
});
