// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import ThemeSwitch from './ThemeSwitch';

function ControlledSwitch({ variant, initialTheme = 'light', onChange = () => {} }) {
  const [theme, setTheme] = useState(initialTheme);
  return (
    <ThemeSwitch variant={variant} theme={theme} onThemeChange={(nextTheme) => {
      onChange(nextTheme);
      setTheme(nextTheme);
    }} />
  );
}

const getSwitch = () => screen.getByRole('switch', { name: 'Dark theme' });
const isSwitching = () => document.body.classList.contains('theme-switching');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ThemeSwitch', () => {
  it.each(['corner', 'straight'])('%s меняет тему в обе стороны и обновляет aria-checked', (variant) => {
    const onChange = vi.fn();
    render(<ControlledSwitch variant={variant} onChange={onChange} />);

    const button = getSwitch();
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-checked')).toBe('false');
    expect(isSwitching()).toBe(false);

    fireEvent.click(button.querySelector('.theme-switch__hit'));
    expect(onChange).toHaveBeenNthCalledWith(1, 'dark');
    expect(button.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(button);
    expect(onChange).toHaveBeenNthCalledWith(2, 'light');
    expect(button.getAttribute('aria-checked')).toBe('false');
  });

  it('второе нажатие продлевает класс до конца нового перехода', () => {
    vi.useFakeTimers();
    render(<ControlledSwitch initialTheme="dark" />);
    expect(getSwitch().getAttribute('aria-checked')).toBe('true');
    expect(isSwitching()).toBe(false);

    fireEvent.click(getSwitch());
    expect(isSwitching()).toBe(true);
    act(() => vi.advanceTimersByTime(300));

    fireEvent.click(getSwitch());
    act(() => vi.advanceTimersByTime(300));
    expect(isSwitching()).toBe(true);
    act(() => vi.advanceTimersByTime(250));
    expect(isSwitching()).toBe(false);
  });

  it('снимает класс и таймер при размонтировании', () => {
    vi.useFakeTimers();
    const { unmount } = render(<ControlledSwitch />);
    fireEvent.click(getSwitch());
    expect(isSwitching()).toBe(true);

    unmount();
    expect(isSwitching()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('учитывает prefers-reduced-motion', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    render(<ControlledSwitch />);

    fireEvent.click(getSwitch());
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(getSwitch().getAttribute('aria-checked')).toBe('true');
    expect(isSwitching()).toBe(false);
  });
});
