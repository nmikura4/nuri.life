// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';

vi.mock('react-quill-new', () => ({ default: ({ value, onChange, placeholder }) => <textarea placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} /> }));
vi.mock('react-quill-new/dist/quill.snow.css', () => ({}));
vi.mock('../UI/FileUploader', () => ({ default: () => null }));
vi.mock('../../hooks/useConfirm', () => ({ useConfirm: () => async () => true }));
let ready;
vi.mock('./DrawingCanvas', () => ({ default: ({ onReady }) => { ready = onReady; return <p>canvas</p>; } }));
import { AlertContext } from '../../hooks/useAlert';
import NoteModal from './NoteModal';

// N37: окно заметки закрывается только после записи; при ошибке текст и рисунок не теряются
const showAlert = vi.fn();
const open = (props) => {
  const onClose = vi.fn();
  render(<AlertContext.Provider value={showAlert}><NoteModal isOpen onClose={onClose} {...props} /></AlertContext.Provider>);
  return onClose;
};

describe('NoteModal: сохранение (N37)', () => {
  afterEach(() => { cleanup(); showAlert.mockReset(); });

  it('запись не прошла - окно открыто, текст на месте', async () => {
    const onSave = vi.fn().mockResolvedValue(false);
    const onClose = open({ onSave });
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), { target: { value: 'Идея' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(false));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Идея')).toBeTruthy();
  });

  it('запись прошла - окно закрывается', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const onClose = open({ onSave });
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), { target: { value: 'Идея' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('рисунок не прочитался - ничего не пишется, окно открыто, сообщение', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const onClose = open({ onSave, note: { id: 'n1', type: 'drawing', title: 'Рисунок', tags: [] } });
    await screen.findByText('canvas');
    await act(async () => ready({ getSnapshot: async () => { throw new Error('canvas broken'); } }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save & Exit' })));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('nothing was saved'));
  });
});
