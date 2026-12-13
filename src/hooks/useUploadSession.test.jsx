// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { renderHook, render, screen, fireEvent, cleanup, act } from '@testing-library/react';

const removed = vi.fn();
vi.mock('../utils/removeStoredFile', () => ({ removeStoredFile: (p) => removed(p) }));
// Загрузчик в окне: кнопка «загрузить» отдаёт форме файл с новым путём, как настоящий после загрузки
let uploadNo = 0;
vi.mock('../components/UI/FileUploader', () => ({
  default: ({ onChange }) => <button type="button" onClick={() => onChange({ name: 'a.pdf', path: `uploads/u/x/${++uploadNo}_a.pdf`, url: 'u', size: 1 })}>upload</button>,
}));
vi.mock('../hooks/useConfirm', () => ({ useConfirm: () => async () => true }));
vi.mock('react-quill-new', () => ({ default: () => null }));
vi.mock('react-quill-new/dist/quill.snow.css', () => ({}));
vi.mock('../components/Notes/DrawingCanvas', () => ({ default: () => null }));

import { useUploadSession } from './useUploadSession';
import TransactionModal from '../components/Finances/TransactionModal';
import TaskModal from '../components/Dashboard/TaskModal';
import NoteModal from '../components/Notes/NoteModal';

const f = (path) => ({ name: 'a', path });

describe('useUploadSession (N52)', () => {
  beforeEach(() => removed.mockClear());
  afterEach(cleanup);

  it('закрыли без сохранения - загруженные за это открытие файлы удаляются', () => {
    const { result, rerender } = renderHook(({ open }) => useUploadSession(open), { initialProps: { open: true } });
    result.current.track(f('p1'));
    result.current.track(f('p2'));
    rerender({ open: false });
    expect(removed.mock.calls.map(c => c[0]).sort()).toEqual(['p1', 'p2']);
  });

  it('сохранили - остаётся файл записи, заменённый до сохранения удаляется; закрытие после не трогает ничего', () => {
    const { result, rerender } = renderHook(({ open }) => useUploadSession(open), { initialProps: { open: true } });
    result.current.track(f('old-upload'));
    result.current.track(f('kept'));
    result.current.saveStarted();
    result.current.saveFinished(true, f('kept'));
    expect(removed.mock.calls.map(c => c[0])).toEqual(['old-upload']);
    rerender({ open: false });
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it('файл, который был в записи до открытия, не удаляется ни при отмене, ни при сохранении', () => {
    const { result, rerender } = renderHook(({ open }) => useUploadSession(open), { initialProps: { open: true } });
    result.current.saveStarted();
    result.current.saveFinished(true, f('record-file'));
    rerender({ open: false });
    expect(removed).not.toHaveBeenCalled();
  });

  it('закрыли, пока запись идёт, - файлы не трогаем (запись может дойти позже)', () => {
    const { result, rerender } = renderHook(({ open }) => useUploadSession(open), { initialProps: { open: true } });
    result.current.track(f('p1'));
    result.current.saveStarted();
    rerender({ open: false });
    result.current.saveFinished(true, f('p1'));
    expect(removed).not.toHaveBeenCalled();
  });

  it('запись не прошла - файлы остаются в форме; потом отмена - удаляются', () => {
    const { result, rerender } = renderHook(({ open }) => useUploadSession(open), { initialProps: { open: true } });
    result.current.track(f('p1'));
    result.current.saveStarted();
    result.current.saveFinished(false, f('p1'));
    expect(removed).not.toHaveBeenCalled();
    rerender({ open: false });
    expect(removed.mock.calls.map(c => c[0])).toEqual(['p1']);
  });
});

describe('окна с вложением удаляют файл формы, закрытой без сохранения (N52)', () => {
  const categories = [{ id: 'c1', name: 'Home', type: 'expense' }];
  beforeEach(() => removed.mockClear());
  afterEach(cleanup);

  it('операция: прикрепили и нажали Cancel - файл удалён', () => {
    const props = { onClose: vi.fn(), onSave: vi.fn(), categories };
    const { rerender } = render(<TransactionModal isOpen {...props} />);
    fireEvent.click(screen.getByText('upload'));
    rerender(<TransactionModal isOpen={false} {...props} />);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(removed.mock.calls[0][0]).toMatch(/_a\.pdf$/);
  });

  it('операция: заменили файл и сохранили - удалён только первый, сохранённый остаётся', async () => {
    const onSave = vi.fn(async () => true);
    const props = { onClose: vi.fn(), onSave, categories };
    const { rerender } = render(<TransactionModal isOpen {...props} />);
    fireEvent.click(screen.getByText('upload'));
    fireEvent.click(screen.getByText('upload'));
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '5' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add Transaction' })); });
    const savedPath = onSave.mock.calls[0][0].file.path;
    rerender(<TransactionModal isOpen={false} {...props} />);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(removed.mock.calls[0][0]).not.toBe(savedPath);
  });

  it('задача: прикрепили и закрыли без сохранения - файл удалён', () => {
    const props = { onClose: vi.fn(), onSave: vi.fn(), statuses: ['todo', 'done'], priorities: ['low'], projects: ['Inbox'] };
    const { rerender } = render(<TaskModal isOpen {...props} />);
    fireEvent.click(screen.getByText('upload'));
    rerender(<TaskModal isOpen={false} {...props} />);
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it('заметка: прикрепили и закрыли без сохранения - файл удалён', () => {
    const props = { onClose: vi.fn(), onSave: vi.fn() };
    const { rerender } = render(<NoteModal isOpen {...props} />);
    fireEvent.click(screen.getByText('upload'));
    rerender(<NoteModal isOpen={false} {...props} />);
    expect(removed).toHaveBeenCalledTimes(1);
  });
});
