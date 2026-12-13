// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import TodayBoard from './TodayBoard';

const head = ['№', 'Задача', 'Кто', 'Срок', 'Что входит'];
const mk = (num, title, due, over = {}) => ({ id: `V-${num}`, code: 'V', project: 'Veyvo', num, section: '🔴 Высокий приоритет', head,
  cells: [num, title, '🤖 Claude', due, ''], title, status: 'todo', who: 'claude', due, done: false, editable: true, order: Number(num), ...over });
const tasks = [
  mk('1', 'Pick a colour', '20.12.2026'),
  mk('2', 'Late thing', '≈ 04.12.2026'),
  mk('3', 'Future thing', '30.12.2026'),
  mk('4', 'Fix button (скрин 12.12)', '—'),
  { ...mk('5', 'Shipped', ''), head: ['№', 'Задача', 'Кто', 'Когда'], cells: ['5', 'Shipped', '🤖 Claude', '12.12.2026'], done: true, status: 'done', editable: false },
];
const threads = { 1: { messages: [{ from: 'claude', text: 'Which one?\nа) Blue. СОВЕТУЮ.\nб) Red', at: '2026-12-12T10:00:00' }], closed: '' } };
const now = new Date(2026, 11, 12, 12, 0);

const setup = (props = {}) => {
  const onSend = vi.fn().mockResolvedValue(undefined);
  render(<TodayBoard tasks={tasks} threads={threads} now={now} onSend={onSend} {...props} />);
  return onSend;
};

describe('TodayBoard', () => {
  afterEach(cleanup);

  it('четыре блока: решение, срок, скрин, сделано', () => {
    setup();
    expect(screen.getByText('Pick a colour')).toBeTruthy();
    expect(screen.getByText('Late thing')).toBeTruthy();
    expect(screen.getByText(/8 d late/)).toBeTruthy();
    expect(screen.queryByText('Future thing')).toBeNull();
    expect(screen.getByText('Fix button (скрин 12.12)')).toBeTruthy();
    expect(screen.getByText('Shipped')).toBeTruthy();
  });

  it('кнопка варианта отправляет ответ в вопрос задачи', async () => {
    const onSend = setup();
    fireEvent.click(screen.getByRole('button', { name: /а\) Blue/ }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'answer', taskId: 'V-1', text: 'а) Blue. СОВЕТУЮ.' }));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /б\) Red/ })).toBeNull();
  });

  it('свой ответ; пустой не уходит; ошибка отправки видна, ответ остаётся', async () => {
    const onSend = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    render(<TodayBoard tasks={tasks} threads={threads} now={now} onSend={onSend} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Write a message/);
    expect(onSend).not.toHaveBeenCalled();
    const box = screen.getByRole('textbox', { name: 'Answer V-1' });
    fireEvent.change(box, { target: { value: 'Green' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/Not sent: offline/)).toBeTruthy();
    expect(box.value).toBe('Green');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSend).toHaveBeenLastCalledWith({ type: 'answer', taskId: 'V-1', text: 'Green' }));
  });

  it('пустой список: понятные пустые блоки, без падения', () => {
    render(<TodayBoard tasks={[]} threads={{}} now={now} onSend={vi.fn()} />);
    expect(screen.getByText('No open questions from Claude.')).toBeTruthy();
    expect(screen.getByText('Nothing due today.')).toBeTruthy();
  });
});

describe('TodayBoard — графики (№940)', () => {
  afterEach(cleanup);
  const charts = { chart: { today: '2026-12-12', doneByDay: { '2026-12-12': 3, '2026-12-01': 2 }, helperByDay: {}, designerByDay: {}, plannedByDay: {} } };

  it('цифры дня: ждут решения 1, просрочено 1, срок сегодня 0, сделано 1, скрины 1', () => {
    render(<TodayBoard tasks={tasks} threads={threads} charts={charts} now={now} onSend={vi.fn()} />);
    for (const name of ['Waiting for you: 1', 'Overdue: 1', 'Due today: 0', 'Done today: 1', 'Screenshot edits: 1']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('«Done in 14 days» считает сумму за окно; «Overdue by age» — 1 в корзине 8–14', () => {
    render(<TodayBoard tasks={tasks} threads={threads} charts={charts} now={now} onSend={vi.fn()} />);
    const done = screen.getByRole('region', { name: 'Done in 14 days' });
    expect(done.querySelector('h2').textContent).toMatch(/5$/);
    const age = screen.getByRole('region', { name: 'Overdue by age' });
    expect(age.querySelector('h2').textContent).toMatch(/1$/);
    expect(age.textContent).toMatch(/8–14 days late/);
  });

  it('без данных с компьютера — надпись вместо графика', () => {
    render(<TodayBoard tasks={tasks} threads={threads} now={now} onSend={vi.fn()} />);
    expect(screen.getByText('No numbers from the computer yet.')).toBeTruthy();
  });
});
