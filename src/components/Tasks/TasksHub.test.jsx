// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

// Firestore не нужен: «Projects» подменён заглушкой, проверяется только переключение вида
vi.mock('../AllTasks/AllTasksView', () => ({
  default: ({ viewSwitch, mode }) => <div><p>projects-board</p><p>mode:{mode}</p>{viewSwitch}</div>,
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

  it('по умолчанию «Mine» (N66); остальные виды пишутся в адрес, «Mine» убирает вид из адреса', () => {
    setup();
    expect(screen.getByRole('tab', { name: 'Mine' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('projects-board')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Projects' }));
    expect(screen.getByTestId('where').textContent).toBe('?view=projects');
    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(screen.getByTestId('where').textContent).toBe('?view=notes');
    expect(screen.getByText('mode:notes')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Today' }));
    expect(screen.getByTestId('where').textContent).toBe('?view=today');
    expect(screen.getByText('mode:today')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Mine' }));
    expect(screen.getByTestId('where').textContent).toBe('');
    expect(screen.queryByText('projects-board')).toBeNull();
  });

  it('?view=today открывает «Today»; старая ссылка ?view=mine и неизвестный вид - свои задачи', () => {
    setup('/tasks?view=today');
    expect(screen.getByRole('tab', { name: 'Today' }).getAttribute('aria-selected')).toBe('true');
    cleanup();
    setup('/tasks?view=xxx');
    expect(screen.getByRole('tab', { name: 'Mine' }).getAttribute('aria-selected')).toBe('true');
    cleanup();
    setup('/tasks?view=mine');
    expect(screen.getByRole('tab', { name: 'Mine' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('projects-board')).toBeNull();
  });

  it('адрес ?view=projects сразу открывает задачи проектов', () => {
    setup('/tasks?view=projects');
    expect(screen.getByText('projects-board')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Projects' }).getAttribute('aria-selected')).toBe('true');
  });
});
