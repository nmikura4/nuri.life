// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';

vi.mock('../UI/FileUploader', () => ({ default: () => null }));
vi.mock('../../hooks/useConfirm', () => ({ useConfirm: () => async () => true }));
import TaskModal from './TaskModal';

// N37: окно задачи закрывается только после записи; при ошибке введённое остаётся
const open = (onSave, onClose = vi.fn()) => {
  render(<TaskModal isOpen onClose={onClose} onSave={onSave} statuses={['todo', 'done']} priorities={['low', 'medium']} projects={['Inbox']} />);
  fireEvent.change(screen.getByPlaceholderText("What needs to be done?"), { target: { value: 'Купить хлеб' } });
  return onClose;
};

describe('TaskModal: сохранение (N37)', () => {
  afterEach(cleanup);

  it('запись не прошла - окно открыто, название на месте, кнопка снова активна', async () => {
    const onClose = open(vi.fn().mockResolvedValue(false));
    fireEvent.click(screen.getByRole('button', { name: 'Save Task' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Task' }).disabled).toBe(false));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Купить хлеб')).toBeTruthy();
  });

  it('запись прошла - окно закрывается; пока идёт запись - «Saving…», второе нажатие не пишет дважды', async () => {
    let finish;
    const onSave = vi.fn(() => new Promise(r => { finish = r; }));
    const onClose = open(onSave);
    fireEvent.click(screen.getByRole('button', { name: 'Save Task' }));
    const busy = await screen.findByRole('button', { name: 'Saving…' });
    expect(busy.disabled).toBe(true);
    fireEvent.submit(busy.closest('form'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish(true));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
