// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { tr } from '../i18n';
import Sidebar from './Sidebar';

const uiCss = readFileSync('src/components/UI/UI.css', 'utf8');

afterEach(cleanup);

describe('Sidebar', () => {
  it.each([
    ['link', 'Settings'],
    ['button', 'Logout'],
  ])('%s (%s) после нажатия скрывает подсказку по фокусу до его смены', (role, label) => {
    render(
      <MemoryRouter>
        <style>{uiCss}</style>
        <Sidebar onLogout={() => {}} />
      </MemoryRouter>,
    );

    const control = screen.getByRole(role, { name: tr(label) });
    const dashboard = screen.getByRole('link', { name: tr('Dashboard') });
    const tip = screen.getByText(tr(label));
    const visibility = () => window.getComputedStyle(tip).visibility;

    expect(visibility()).toBe('hidden');
    act(() => control.focus());
    expect(visibility()).toBe('visible');

    fireEvent.mouseLeave(control, { relatedTarget: dashboard });
    expect(visibility()).toBe('visible');

    fireEvent.click(control);
    expect(document.activeElement).toBe(control);
    expect(visibility()).toBe('hidden');

    fireEvent.mouseLeave(control, { relatedTarget: dashboard });
    expect(document.activeElement).toBe(control);
    expect(visibility()).toBe('hidden');

    fireEvent.blur(control, { relatedTarget: null });
    expect(document.activeElement).toBe(control);
    expect(visibility()).toBe('hidden');

    act(() => dashboard.focus());
    expect(visibility()).toBe('hidden');
    act(() => control.focus());
    expect(visibility()).toBe('visible');
  });
});
