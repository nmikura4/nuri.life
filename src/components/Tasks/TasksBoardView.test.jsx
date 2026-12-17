// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TasksBoardView from './TasksBoardView';

const statuses = ['todo', 'progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const tasks = [
  { id: '1', title: 'Write report', status: 'progress', priority: 'high', project: 'Work', deadline: '2030-01-10', desc: 'Quarterly numbers', createdAt: 2 },
  { id: '2', title: 'Buy milk', status: 'todo', priority: 'low', project: 'Shopping', createdAt: 1 },
  { id: '3', title: 'Old task', status: 'done', priority: 'medium', createdAt: 0 },
];

const setup = (props = {}) => {
  const handlers = { onEditTask: vi.fn(), onToggleStatus: vi.fn(), onAddTask: vi.fn() };
  render(
    <MemoryRouter>
      <TasksBoardView tasks={tasks} statuses={statuses} priorities={priorities} projects={['Work']} {...handlers} {...props} />
    </MemoryRouter>
  );
  return handlers;
};

describe('TasksBoardView', () => {
  afterEach(() => { cleanup(); localStorage.clear(); });

  it('в Прежнем виде сохраняет обе кнопки темы', () => {
    setup({ look: 'classic', theme: 'dark', onThemeChange: vi.fn() });
    expect(screen.queryByRole('switch')).toBeNull();
    const themeButtons = within(screen.getByRole('group', { name: 'Theme' }));
    expect(themeButtons.getByRole('button', { name: 'Light theme' })).toBeTruthy();
    expect(themeButtons.getByRole('button', { name: 'Dark theme' }).classList.contains('on')).toBe(true);
  });

  it('показывает итоги и открытые задачи по разделам, готовые скрыты', () => {
    setup();
    expect(screen.getByText('open tasks').previousSibling.textContent).toBe('2');
    expect(screen.getByRole('heading', { name: /High priority/ })).toBeTruthy();
    expect(screen.getByText('Write report')).toBeTruthy();
    expect(screen.queryByText('Old task')).toBeNull();
  });

  it('строка раскрывается и даёт действия', () => {
    const h = setup();
    fireEvent.click(screen.getByText('Write report'));
    expect(screen.getByText('Quarterly numbers')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    expect(h.onEditTask).toHaveBeenCalledWith(tasks[0]);
  });

  it('иконка статуса отмечает задачу, не раскрывая строку', () => {
    const h = setup();
    const row = screen.getByText('Buy milk').closest('tr');
    fireEvent.click(within(row).getByLabelText('Mark as done'));
    expect(h.onToggleStatus).toHaveBeenCalledWith('2', expect.anything());
    expect(row.getAttribute('aria-expanded')).toBe('false');
  });

  it('поиск фильтрует, «Reset» сбрасывает', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'milk' } });
    expect(screen.queryByText('Write report')).toBeNull();
    expect(screen.getByText('Buy milk')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(screen.getByText('Write report')).toBeTruthy();
  });

  it('переход к разделу Done показывает готовые задачи', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /^Done/ }));
    expect(screen.getByText('Old task')).toBeTruthy();
  });

  it('палитра страницы включается на body и снимается при уходе со страницы', () => {
    setup();
    expect(document.body.classList.contains('tb-body')).toBe(true);
    cleanup();
    expect(document.body.classList.contains('tb-body')).toBe(false);
  });

  it('пустое состояние', () => {
    setup({ tasks: [] });
    expect(screen.getByText(/No tasks yet/)).toBeTruthy();
  });
});
