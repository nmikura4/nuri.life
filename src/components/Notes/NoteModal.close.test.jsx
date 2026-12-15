// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('react-quill-new', () => ({ default: ({ value, onChange, placeholder }) => <textarea placeholder={placeholder} value={value} onChange={e => onChange(e.target.value, null, 'user')} /> }));
vi.mock('react-quill-new/dist/quill.snow.css', () => ({}));
vi.mock('../UI/FileUploader', () => ({ default: () => null }));
vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, storage: {}, db: {} }));
let confirmAnswer = true;
const confirmFn = vi.fn(async () => confirmAnswer);
vi.mock('../../hooks/useConfirm', () => ({ useConfirm: () => confirmFn }));
import { AlertContext } from '../../hooks/useAlert';
import { auth } from '../../firebase';
import { clearAccountStorage } from '../../utils/accountStorage';
import NoteModal from './NoteModal';

// N54: заметка не теряет текст при закрытии по Escape, клику мимо, крестику и при закрытии вкладки
const NEW_NOTE = { type: 'text' }; // так App открывает новую заметку
const TITLE = "What's on your mind?";
const BODY = 'Type your thoughts here...';

const open = (props = {}) => {
  const onClose = vi.fn();
  const onSave = props.onSave || vi.fn().mockResolvedValue(true);
  const utils = render(<AlertContext.Provider value={vi.fn()}><NoteModal isOpen onClose={onClose} onSave={onSave} onDelete={vi.fn()} note={NEW_NOTE} {...props} /></AlertContext.Provider>);
  return { onClose, onSave, ...utils };
};
const type = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const draftKeys = () => Object.keys(localStorage).filter(k => k.startsWith('nuri_note_draft:'));

const CLOSERS = {
  Escape: () => fireEvent.keyDown(document, { key: 'Escape' }),
  'клик мимо окна': () => fireEvent.click(document.querySelector('.modal-overlay')),
  крестик: () => fireEvent.click(screen.getByRole('button', { name: 'Close' })),
};

describe('NoteModal: закрытие без потери текста (N54)', () => {
  beforeEach(() => { localStorage.clear(); confirmAnswer = true; confirmFn.mockClear(); auth.currentUser = { uid: 'u1' }; });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  for (const [name, close] of Object.entries(CLOSERS)) {
    it(`${name}: написанный текст сохраняется (5 раз подряд)`, async () => {
      for (let i = 1; i <= 5; i++) {
        const { onClose, onSave, unmount } = open();
        type(BODY, `Мысль ${i}`);
        await act(async () => close());
        expect(onSave).toHaveBeenCalledTimes(1);
        expect(onSave.mock.calls[0][0].content).toBe(`Мысль ${i}`);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(draftKeys()).toEqual([]);
        unmount();
      }
    });

    it(`${name}: без правок окно просто закрывается, заметка не пишется`, async () => {
      const { onClose, onSave } = open({ note: { id: 'n1', type: 'text', title: 'Старая', content: '<p>текст</p>', tags: [] } });
      await act(async () => close());
      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it(`${name}: пустая новая заметка не создаётся (5 раз)`, async () => {
      for (let i = 0; i < 5; i++) {
        const { onClose, onSave, unmount } = open();
        type(TITLE, 'a');
        type(TITLE, '');
        type(BODY, '<p><br></p>');
        await act(async () => close());
        expect(onSave).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
        unmount();
      }
    });
  }

  it('запись не прошла при закрытии - окно открыто, текст на месте', async () => {
    const { onClose } = open({ onSave: vi.fn().mockResolvedValue(false) });
    type(TITLE, 'Важное');
    await act(async () => CLOSERS.Escape());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Важное')).toBeTruthy();
  });

  it('Cancel с правками спрашивает; «нет» - окно и текст остаются, «да» - закрывается без записи', async () => {
    const { onClose, onSave } = open();
    type(TITLE, 'Черновик');
    confirmAnswer = false;
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
    expect(confirmFn).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Черновик')).toBeTruthy();
    confirmAnswer = true;
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(draftKeys()).toEqual([]);
  });

  it('Cancel без правок закрывает сразу, без вопроса', async () => {
    const { onClose } = open();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
    expect(confirmFn).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('вкладку закрыли - черновик остаётся и возвращается при следующем открытии (5 раз)', async () => {
    for (let i = 1; i <= 5; i++) {
      const first = open();
      type(BODY, `Текст ${i}`);
      act(() => { window.dispatchEvent(new Event('pagehide')); });
      first.unmount();
      expect(draftKeys()).toEqual(['nuri_note_draft:u1:new']);

      const second = open();
      expect(screen.getByDisplayValue(`Текст ${i}`)).toBeTruthy();
      expect(screen.getByRole('status').textContent).toContain('restored');
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));
      expect(second.onSave.mock.calls[0][0].content).toBe(`Текст ${i}`);
      expect(draftKeys()).toEqual([]);
      second.unmount();
    }
  });

  it('черновик пишется сам через паузу после правки; beforeunload спрашивает', async () => {
    vi.useFakeTimers();
    open();
    type(TITLE, 'Идея');
    expect(draftKeys()).toEqual([]);
    act(() => { vi.advanceTimersByTime(400); });
    expect(JSON.parse(localStorage.getItem('nuri_note_draft:u1:new')).formData.title).toBe('Идея');
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('черновик старой версии заметки (её потом изменили) не подставляется', () => {
    localStorage.setItem('nuri_note_draft:u1:n1', JSON.stringify({ formData: { title: 'Старый черновик' }, tagInput: '', baseUpdatedAt: '2026-12-01' }));
    open({ note: { id: 'n1', type: 'text', title: 'Новая версия', content: '', tags: [], updatedAt: '2026-12-10' } });
    expect(screen.getByDisplayValue('Новая версия')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(draftKeys()).toEqual([]);
  });

  it('без входа черновик не пишется; выход из аккаунта стирает черновики', () => {
    auth.currentUser = null;
    const { unmount } = open();
    type(TITLE, 'Без входа');
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    unmount();
    expect(draftKeys()).toEqual([]);

    localStorage.setItem('nuri_note_draft:u1:new', '{}');
    localStorage.setItem('nuri_theme', 'dark');
    clearAccountStorage();
    expect(Object.keys(localStorage)).toEqual(['nuri_theme']);
  });

  it('Escape при открытом вопросе «удалить?» заметку не закрывает', async () => {
    let answer;
    confirmFn.mockImplementationOnce(() => new Promise(r => { answer = r; }));
    const { onClose, onSave } = open({ note: { id: 'n1', type: 'text', title: 'Есть', content: '', tags: [] } });
    type(TITLE, 'Есть и правка');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => CLOSERS.Escape());
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => answer(false));
  });
});
