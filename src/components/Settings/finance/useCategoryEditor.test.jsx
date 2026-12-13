// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// N53: категории пишутся только изменёнными полями, ошибка записи видна, правка не закрывается
const setDoc = vi.fn(async () => {});
const deleteDoc = vi.fn(async () => {});
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: (...parts) => parts.slice(1).join('/'),
  setDoc: (...a) => setDoc(...a),
  deleteDoc: (...a) => deleteDoc(...a),
  onSnapshot: () => () => {},
}));
vi.mock('../../../firebase', () => ({ db: {} }));
vi.mock('../../../hooks/useConfirm', () => ({ useConfirm: () => async () => true }));

import { AlertContext } from '../../../hooks/useAlert';
import { useCategoryEditor } from './useCategoryEditor';

const showAlert = vi.fn();
const cat = { id: 'c1', name: 'Еда', type: 'expense', iconName: 'Tag', budget: 100, order: 3, subcategories: [{ id: 's1', name: 'Кафе' }, { id: 's2', name: 'Магазин' }] };
const setup = () => renderHook(() => useCategoryEditor({ uid: 'u1' }), {
  wrapper: ({ children }) => <AlertContext.Provider value={showAlert}>{children}</AlertContext.Provider>,
});

beforeEach(() => {
  setDoc.mockReset(); setDoc.mockResolvedValue(); deleteDoc.mockReset(); deleteDoc.mockResolvedValue(); showAlert.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useCategoryEditor (N53)', () => {
  it('правка категории пишет только имя, значок и бюджет - не order и не подкатегории', async () => {
    const { result } = setup();
    act(() => result.current.startEdit(cat));
    act(() => result.current.setEditCatName('Продукты'));
    await act(() => result.current.saveEdit(cat));
    expect(setDoc).toHaveBeenCalledWith('users/u1/categories/c1', { name: 'Продукты', iconName: 'Tag', budget: 100 }, { merge: true });
    expect(result.current.editingCatId).toBe(null);
  });

  it('ошибка записи категории видна, правка остаётся открытой с введённым', async () => {
    setDoc.mockRejectedValue(new Error('offline'));
    const { result } = setup();
    act(() => result.current.startEdit(cat));
    act(() => result.current.setEditCatName('Продукты'));
    await act(() => result.current.saveEdit(cat));
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('offline'));
    expect(result.current.editingCatId).toBe('c1');
    expect(result.current.editCatName).toBe('Продукты');
  });

  it('правка и удаление подкатегории пишут только subcategories', async () => {
    const { result } = setup();
    act(() => result.current.startEditSubcat(cat.subcategories[0]));
    act(() => result.current.setEditSubcatName('Рестораны'));
    await act(() => result.current.saveEditSubcat(cat, 's1'));
    expect(setDoc.mock.calls[0][1]).toEqual({ subcategories: [{ id: 's1', name: 'Рестораны', iconName: 'Tag' }, { id: 's2', name: 'Магазин' }] });
    await act(() => result.current.handleDeleteSubcat(cat, 's2'));
    expect(setDoc.mock.calls[1][1]).toEqual({ subcategories: [{ id: 's1', name: 'Кафе' }] });
  });

  it('ошибки удаления категории, подкатегории и добавления видны; имя новой категории не стирается', async () => {
    setDoc.mockRejectedValue(new Error('denied'));
    deleteDoc.mockRejectedValue(new Error('denied'));
    const { result } = setup();
    await act(() => result.current.handleDelete('c1'));
    await act(() => result.current.handleDeleteSubcat(cat, 's1'));
    act(() => result.current.setNewCatName('Транспорт'));
    await act(() => result.current.handleAdd({ preventDefault() {} }));
    expect(showAlert).toHaveBeenCalledTimes(3);
    expect(result.current.newCatName).toBe('Транспорт');
  });
});
