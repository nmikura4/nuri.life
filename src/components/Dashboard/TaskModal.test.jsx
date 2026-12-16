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

// постоянные ссылки: форма заполняется заново, когда меняется task или statuses
const STATUSES = ['todo', 'done'], PRIORITIES = ['low', 'medium'];
const UNDATED = { id: 't1', title: 'Дело', status: 'todo', priority: 'low' };
const REPEAT_NO_DATE = { ...UNDATED, recurrence: 'weekly' };
const TIME_NO_DATE = { ...UNDATED, deadlineTime: '18:00' };
const WITH_SUBTASK = { ...UNDATED, deadline: '2026-12-17', deadlineTime: '12:00', subtasks: [{ id: 's1', title: 'Старый шаг', isCompleted: false }] };

// N66: срок появляется, только если его выбрали
describe('TaskModal: срок не подставляется (N66)', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  const show = (props) => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(<TaskModal isOpen onClose={vi.fn()} onSave={onSave} statuses={STATUSES} priorities={PRIORITIES} {...props} />);
    return onSave;
  };
  const save = async (onSave) => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Task' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    return onSave.mock.calls[0][0];
  };

  it('задача без срока сохраняется без срока, со сроком - с прежним', async () => {
    expect((await save(show({ task: UNDATED }))).deadline).toBe('');
    cleanup();
    const task = { ...UNDATED, deadline: '2026-12-01', startTime: '10:00', deadlineTime: '11:00' };
    expect(await save(show({ task }))).toMatchObject({ deadline: '2026-12-01', startTime: '10:00', deadlineTime: '11:00' });
  });

  it('новая задача - без срока; из календаря - с выбранным днём и временем', async () => {
    const title = () => fireEvent.change(screen.getByPlaceholderText('What needs to be done?'), { target: { value: 'Новое' } });
    let onSave = show({});
    title();
    expect((await save(onSave)).deadline).toBe('');
    cleanup();
    onSave = show({ initialDeadline: '2026-12-23', initialStartTime: '14:00', initialDeadlineTime: '15:00' });
    title();
    expect(await save(onSave)).toMatchObject({ deadline: '2026-12-23', startTime: '14:00', deadlineTime: '15:00' });
  });

  it('подзадача не берёт срок задачи ни при добавлении, ни при правке', async () => {
    const onSave = show({ task: WITH_SUBTASK });
    fireEvent.change(screen.getByPlaceholderText('Add a step...'), { target: { value: 'Новый шаг' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.click(screen.getByText('Старый шаг'));
    fireEvent.click(screen.getByRole('button', { name: 'Save Subtask' }));
    const saved = await save(onSave);
    expect(saved.subtasks.map(s => [s.title, s.deadline, s.deadlineTime])).toEqual([['Старый шаг', '', ''], ['Новый шаг', '', '']]);
  });

  it('повтор или время без даты не сохраняются молча; крестик снимает дату вместе со временем', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    let onSave = show({ task: REPEAT_NO_DATE });
    fireEvent.click(screen.getByRole('button', { name: 'Save Task' }));
    expect(alert.mock.calls[0][0]).toMatch(/repeating task needs a deadline date/);
    expect(onSave).not.toHaveBeenCalled();
    cleanup();
    onSave = show({ task: TIME_NO_DATE });
    expect(screen.getByText('No date, 18:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save Task' }));
    expect(alert.mock.calls[1][0]).toMatch(/time is set without a date/);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTitle('Reset date'));
    expect(await save(onSave)).toMatchObject({ deadline: '', startTime: '', deadlineTime: '' });
  });
});
