// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccessContext } from '../../context/AccessContext';
import QuickTaskInput from './QuickTaskInput';

afterEach(cleanup);

it('показывает срок, сохраняет задачу и оставляет фокус в поле', async () => {
  const onSaveTask = vi.fn().mockResolvedValue(true);
  const onOpenTask = vi.fn();
  render(<QuickTaskInput statuses={['backlog', 'done']} onSaveTask={onSaveTask} onOpenTask={onOpenTask} />);
  const input = screen.getByRole('textbox', { name: 'Add a task…' });
  fireEvent.change(input, { target: { value: 'Call tomorrow at 15' } });
  expect(screen.getByText('Tomorrow, 15:00')).toBeTruthy();
  fireEvent.submit(input.form);
  await waitFor(() => expect(input.value).toBe(''));
  expect(document.activeElement).toBe(input);
  expect(onSaveTask).toHaveBeenCalledWith(expect.objectContaining({
    id: expect.any(String), title: 'Call', status: 'backlog', priority: 'low',
    deadline: expect.any(String), startTime: '', deadlineTime: '15:00', linkedNotes: [], file: null,
  }));
  expect(screen.getByRole('status').textContent).toBe('Added');
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  expect(onOpenTask).toHaveBeenCalledWith(onSaveTask.mock.calls[0][0]);
});

it('не пишет пустую строку, сохраняет ввод после ошибки, Esc очищает поле', async () => {
  const onSaveTask = vi.fn().mockResolvedValue(false);
  render(<QuickTaskInput onSaveTask={onSaveTask} />);
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: '   ' } });
  fireEvent.submit(input.form);
  expect(onSaveTask).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'Call' } });
  fireEvent.submit(input.form);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add task' }).disabled).toBe(false));
  expect(input.value).toBe('Call');
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input.value).toBe('');
});

it('скрывает поле при доступе только на чтение', () => {
  render(
    <AccessContext.Provider value={{ guest: { access: { tasks: 'view' } } }}>
      <QuickTaskInput onSaveTask={vi.fn()} />
    </AccessContext.Provider>,
  );
  expect(screen.queryByRole('textbox')).toBeNull();
});
