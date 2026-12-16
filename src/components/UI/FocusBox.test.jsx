// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import FocusBox from './FocusBox';

afterEach(cleanup);

const Page = ({ open, inner }) => (
  <>
    <button>Открыть</button>
    {open && <FocusBox role="dialog" aria-label="Окно"><input aria-label="Поле" />{inner && <FocusBox role="dialog" aria-label="Вложенное"><input aria-label="Поиск" /></FocusBox>}</FocusBox>}
  </>
);

describe('FocusBox: окно открывается без выделенного поля (N72)', () => {
  it('фокус на окне, после закрытия - на кнопке, которой открыли', () => {
    const view = render(<Page />);
    const button = screen.getByText('Открыть');
    button.focus();
    view.rerender(<Page open />);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Окно' }));
    view.rerender(<Page />);
    expect(document.activeElement).toBe(button);
  });

  it('вложенное окно закрыто: фокус на внешнем окне, а не в поле, где печатали', () => {
    const view = render(<Page open />);
    screen.getByLabelText('Поле').focus();
    view.rerender(<Page open inner />);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Вложенное' }));
    view.rerender(<Page open />);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Окно' }));
  });

  it('autoFocus в коде сайта не используется', () => {
    const files = readdirSync('src', { recursive: true }).filter(f => f.endsWith('.jsx') && !f.includes('.test.'));
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter(f => /\bautoFocus\b/.test(readFileSync(join('src', f), 'utf8')))).toEqual([]);
  });
});
