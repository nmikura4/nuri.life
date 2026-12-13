// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';

vi.mock('../../hooks/useConfirm', () => ({ useConfirm: () => async () => true }));
import HabitModal from './HabitModal';

// N51: окно привычки закрывается только после записи; при ошибке введённое остаётся
const open = (onSave, habit = null) => {
  const onClose = vi.fn();
  render(<HabitModal isOpen onClose={onClose} onSave={onSave} onDelete={vi.fn()} habit={habit} />);
  return onClose;
};

describe('HabitModal: сохранение (N51)', () => {
  afterEach(cleanup);

  it('запись не прошла - окно открыто, название на месте', async () => {
    const onClose = open(vi.fn().mockResolvedValue(false));
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Бег' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Habit' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Habit' }).disabled).toBe(false));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Бег')).toBeTruthy();
  });

  it('запись прошла - окно закрывается; пока идёт запись - «Saving…», двойного сохранения нет', async () => {
    let finish;
    const onSave = vi.fn(() => new Promise(r => { finish = r; }));
    const onClose = open(onSave);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Бег' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Habit' }));
    const busy = await screen.findByRole('button', { name: 'Saving…' });
    fireEvent.submit(busy.closest('form'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish(true));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('архивирование не прошло - окно открыто', async () => {
    const onClose = open(vi.fn().mockResolvedValue(false), { id: 'h1', name: 'Бег', logs: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Archive' }).disabled).toBe(false));
    expect(onClose).not.toHaveBeenCalled();
  });
});
