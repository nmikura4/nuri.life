// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// N37: сохранение задачи/заметки сообщает результат; ошибка записи видна, а не только в консоли
const setDoc = vi.fn();
vi.mock('firebase/firestore', () => ({
  doc: (...parts) => parts.slice(1).join('/'),
  setDoc: (...a) => setDoc(...a),
  deleteDoc: vi.fn(),
  writeBatch: vi.fn(),
}));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), deleteObject: vi.fn() }));
vi.mock('../firebase', () => ({ db: {}, storage: {} }));

import { AlertContext } from './useAlert';
import { useDataActions } from './useDataActions';

const showAlert = vi.fn();
const setup = () => renderHook(() => useDataActions({
  user: { uid: 'u1' }, tasks: [], notes: [], projects: [], priorities: [], statuses: ['todo', 'done'], syncSettings: vi.fn(),
}), { wrapper: ({ children }) => <AlertContext.Provider value={showAlert}>{children}</AlertContext.Provider> });

describe('useDataActions: результат сохранения (N37)', () => {
  beforeEach(() => { setDoc.mockReset(); showAlert.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('запись прошла - true, без сообщения', async () => {
    setDoc.mockResolvedValue();
    const { result } = setup();
    expect(await result.current.handleSaveNote({ title: 'a' })).toBe(true);
    expect(await result.current.handleSaveTask({ title: 'a', status: 'todo' })).toBe(true);
    expect(showAlert).not.toHaveBeenCalled();
  });

  it('запись отклонена - false и сообщение (заметка и задача)', async () => {
    setDoc.mockRejectedValue(new Error('permission-denied'));
    const { result } = setup();
    expect(await result.current.handleSaveNote({ title: 'a' })).toBe(false);
    expect(showAlert).toHaveBeenLastCalledWith(expect.stringContaining('note was not saved'));
    expect(await result.current.handleSaveTask({ title: 'a', status: 'todo' })).toBe(false);
    expect(showAlert).toHaveBeenLastCalledWith(expect.stringContaining('task was not saved'));
  });
});
