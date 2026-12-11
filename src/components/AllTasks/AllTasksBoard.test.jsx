// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import AllTasksBoard from './AllTasksBoard';

const head = ['№', 'Задача', 'Кто', 'Срок', 'Что входит'];
const tasks = [
  { id: 'V-1', code: 'V', project: 'Veyvo', num: '1', section: '🔴 Высокий приоритет', head,
    cells: ['1', 'Fix login', '🤖 Claude', '2030-01-10', 'Login breaks on Safari'], title: 'Fix login',
    status: 'progress', who: 'claude', due: '2030-01-10', done: false, editable: true, order: 1 },
  { id: 'V-2', code: 'V', project: 'Veyvo', num: '2', section: '✅ Готово', head, cells: ['2', 'Old', '', '', ''],
    title: 'Old', status: 'done', who: '', due: '', done: true, editable: false, order: 2 },
  { id: 'Y-5', code: 'Y', project: 'Yuvam', num: '5', section: 'Open', head: ['№', 'Задача'], cells: ['5', 'Map tiles'],
    title: 'Map tiles', status: 'todo', who: '', due: '', done: false, editable: false, order: 3 },
];
const threads = { 1: { messages: [{ from: 'claude', text: 'Which browser?', at: '2026-12-11T10:00' }], closed: '' } };

const setup = (props = {}) => {
  const onSend = vi.fn().mockResolvedValue(undefined);
  render(<AllTasksBoard tasks={tasks} threads={threads} meta={{ syncedAt: '2026-12-11T19:00:00' }} onSend={onSend} {...props} />);
  return onSend;
};

describe('AllTasksBoard', () => {
  afterEach(cleanup);

  it('открытые задачи всех проектов, готовые скрыты; фильтр проекта', () => {
    setup();
    expect(screen.getByText('Fix login')).toBeTruthy();
    expect(screen.getByText('Map tiles')).toBeTruthy();
    expect(screen.queryByText('Old')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Yuvam/ }));
    expect(screen.queryByText('Fix login')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Nothing found.')).toBeTruthy();
  });

  it('правка отправляет только изменённый столбец', async () => {
    const onSend = setup();
    fireEvent.click(screen.getByText('Fix login'));
    expect(screen.getByText('Login breaks on Safari')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    fireEvent.change(screen.getByDisplayValue('2030-01-10'), { target: { value: '2030-02-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    expect(onSend.mock.calls[0][0]).toMatchObject({ type: 'edit', taskId: 'V-1', values: { 'Срок': '2030-02-01' }, move: '' });
  });

  it('ответ в вопросе; пустой ответ не уходит', async () => {
    const onSend = setup();
    fireEvent.click(screen.getByText('Fix login'));
    expect(screen.getByText('Which browser?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Write a message/);
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: 'Safari 18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'answer', taskId: 'V-1', text: 'Safari 18' }));
  });

  it('Yuvam - только просмотр', () => {
    setup();
    fireEvent.click(screen.getByText('Map tiles'));
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull();
    expect(screen.getByText(/view only/)).toBeTruthy();
  });

  it('Yuvam: правка с переносом раздела; новая задача без «Кто»', async () => {
    const yuvam = { id: 'Y-7', code: 'Y', project: 'Yuvam', num: '7', section: '🔴 Высокий приоритет',
      head: ['№', 'Задача', 'Приоритет', 'Статус'], cells: ['7', 'Battery', '🔴', '⬜'], title: 'Battery',
      status: 'todo', who: '', due: '', done: false, editable: true, order: 4 };
    const onSend = setup({ tasks: [...tasks, yuvam] });
    fireEvent.click(screen.getByText('Battery'));
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    fireEvent.change(screen.getByLabelText('Priority section'), { target: { value: 'low' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'edit', taskId: 'Y-7', cells: yuvam.cells, values: {}, move: 'low' }));
    fireEvent.click(screen.getByRole('button', { name: /New task/ }));
    fireEvent.change(screen.getByLabelText('Project'), { target: { value: 'Yuvam' } });
    expect(screen.queryByLabelText('Who')).toBeNull();
  });

  it('ошибка отправки видна, форма не закрывается', async () => {
    setup({ onSend: vi.fn().mockRejectedValue(new Error('Missing or insufficient permissions.')) });
    fireEvent.click(screen.getByRole('button', { name: /New task/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('alert').textContent).toMatch(/title is required/);
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Call bank' } });
    fireEvent.change(screen.getByLabelText('Due'), { target: { value: '2030-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Not sent: Missing/));
    expect(screen.getByLabelText('Task')).toBeTruthy();
  });

  it('состояния просьб и пустой список', () => {
    setup({ tasks: [], actions: [
      { id: 'a', type: 'edit', taskId: 'V-1', status: 'error', message: 'Задача не найдена' },
      { id: 'b', type: 'add', title: 'X', status: 'new', pending: true },
    ] });
    expect(screen.getByText(/No task list yet/)).toBeTruthy();
    expect(screen.getByText(/Задача не найдена/)).toBeTruthy();
    expect(screen.getByText(/Not sent yet/)).toBeTruthy();
  });
});
