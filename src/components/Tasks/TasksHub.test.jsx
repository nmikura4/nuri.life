// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

// Firestore не нужен: «Projects» подменён заглушкой, проверяется только переключение вида
vi.mock('../AllTasks/AllTasksView', () => ({
  default: ({ viewSwitch }) => <div><p>projects-board</p>{viewSwitch}</div>,
}));
import TasksHub from './TasksHub';

const Where = () => <p data-testid="where">{useLocation().search}</p>;
const setup = (url = '/tasks') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes><Route path="/tasks" element={<><TasksHub user={{ uid: 'u1' }} tasks={[]} statuses={['todo', 'done']} priorities={[]} projects={[]} /><Where /></>} /></Routes>
  </MemoryRouter>
);

describe('TasksHub', () => {
  afterEach(() => { cleanup(); localStorage.clear(); });

  it('по умолчанию свои задачи; «Projects» открывает задачи проектов и пишет вид в адрес', () => {
    setup();
    expect(screen.getByRole('tab', { name: 'Mine' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('projects-board')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Projects' }));
    expect(screen.getByText('projects-board')).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe('?view=projects');
    fireEvent.click(screen.getByRole('tab', { name: 'Mine' }));
    expect(screen.queryByText('projects-board')).toBeNull();
    expect(screen.getByTestId('where').textContent).toBe('');
  });

  it('адрес ?view=today открывает «Today», «Mine» убирает вид из адреса', () => {
    setup('/tasks?view=today');
    expect(screen.getByRole('tab', { name: 'Today' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('projects-board')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Mine' }));
    expect(screen.getByTestId('where').textContent).toBe('');
  });

  it('адрес ?view=projects сразу открывает задачи проектов', () => {
    setup('/tasks?view=projects');
    expect(screen.getByText('projects-board')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Projects' }).getAttribute('aria-selected')).toBe('true');
  });
});
