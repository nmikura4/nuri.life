// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import BoardNotes from './BoardNotes';

const notes = { part: 'notes', text: '### Idea\n- **bold** point\n<script>alert(1)</script>', hash: 'h1' };
const rules = { part: 'rules', files: [{ name: 'AGENTS.md', text: '# Rules\ntext' }, { name: 'CLAUDE.md', missing: true }],
  memory: [{ file: 'feedback-a.md', name: 'Ask first', description: 'ask шеф' }] };

describe('BoardNotes', () => {
  afterEach(cleanup);

  it('показывает заметки как разметку, HTML - только текстом', () => {
    const { container } = render(<BoardNotes notes={notes} rules={rules} onSend={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Idea' })).toBeTruthy();
    expect(screen.getByText('bold').tagName).toBe('B');
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
  });

  it('правка уходит просьбой notes с base = hash; отмена ничего не шлёт', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<BoardNotes notes={notes} rules={rules} onSend={onSend} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(true); // без изменений не сохраняется
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'new text' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'notes', notes: 'new text', base: 'h1' }));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  });

  it('ошибка отправки видна, текст правки остаётся', async () => {
    const onSend = vi.fn().mockRejectedValue(new Error('offline'));
    render(<BoardNotes notes={notes} rules={rules} onSend={onSend} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'mine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toContain('offline');
    expect(screen.getByRole('textbox').value).toBe('mine');
  });

  it('файл на компьютере изменился во время правки - предупреждение', () => {
    const { rerender } = render(<BoardNotes notes={notes} rules={rules} onSend={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    rerender(<BoardNotes notes={{ ...notes, text: 'other', hash: 'h2' }} rules={rules} onSend={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toMatch(/changed on the computer/);
  });

  it('вкладка Rules: файлы, отсутствующий файл, память', () => {
    render(<BoardNotes notes={notes} rules={rules} onSend={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));
    expect(screen.getByText('AGENTS.md')).toBeTruthy();
    expect(screen.getByText(/file not found/)).toBeTruthy();
    expect(screen.getByText('Ask first')).toBeTruthy();
  });

  it('нет данных - понятный текст, а не пустота', () => {
    render(<BoardNotes onSend={vi.fn()} />);
    expect(screen.getByText(/No notes yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));
    expect(screen.getByText(/No rules yet/)).toBeTruthy();
  });
});
