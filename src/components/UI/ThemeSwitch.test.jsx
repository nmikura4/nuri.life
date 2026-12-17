// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import ThemeSwitch from './ThemeSwitch';

function ControlledSwitch({ variant, onChange = () => {} }) {
  const [theme, setTheme] = useState('light');
  return (
    <ThemeSwitch variant={variant} theme={theme} onThemeChange={(nextTheme, options) => {
      onChange(nextTheme, options);
      setTheme(nextTheme);
    }} />
  );
}

const getSwitch = () => screen.getByRole('switch', { name: 'Dark theme' });
const root = document.documentElement;
const isSwitching = () => root.classList.contains('theme-switching');
const transitionName = (button) => button.style.getPropertyValue('view-transition-name');

function mockTransitions() {
  const transitions = [];
  const startViewTransition = vi.fn((update) => {
    const ready = Promise.withResolvers();
    const finished = Promise.withResolvers();
    const updateCallbackDone = Promise.withResolvers();
    const transition = {
      update: () => {
        update();
        updateCallbackDone.resolve();
        ready.resolve();
      },
      fail: (error) => {
        ready.reject(error);
        updateCallbackDone.reject(error);
        finished.reject(error);
      },
      finish: () => finished.resolve(),
      hasClassAtStart: isSwitching(),
      namedAtStart: screen.getAllByRole('switch').filter((button) => transitionName(button) === 'theme-switch'),
      ready: ready.promise,
      finished: finished.promise,
      updateCallbackDone: updateCallbackDone.promise,
      skipTransition: vi.fn(() => ready.reject(new Error('Skipped'))),
    };
    transitions.push(transition);
    return transition;
  });
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: startViewTransition });
  return { startViewTransition, transitions };
}

function mockButtonRect(button) {
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ left: 10, right: 94, top: 20, bottom: 56 });
}

afterEach(() => {
  cleanup();
  delete document.startViewTransition;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ThemeSwitch', () => {
  it.each(['corner', 'straight'])('%s применяет обе темы внутри обратного вызова и снимает имя по finished', async (variant) => {
    const { transitions } = mockTransitions();
    const onChange = vi.fn();
    render(<>
      <ControlledSwitch variant={variant} onChange={onChange} />
      <ControlledSwitch variant={variant === 'corner' ? 'straight' : 'corner'} />
    </>);

    const [button, otherButton] = screen.getAllByRole('switch', { name: 'Dark theme' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-checked')).toBe('false');
    expect(transitionName(button)).toBe('');
    expect(isSwitching()).toBe(false);

    fireEvent.click(button.querySelector('.theme-switch__hit'));
    expect(onChange).not.toHaveBeenCalled();
    expect(transitions[0].hasClassAtStart).toBe(true);
    expect(transitions[0].namedAtStart).toEqual([button]);
    expect(transitionName(otherButton)).toBe('');

    act(() => {
      transitions[0].update();
      expect(button.getAttribute('aria-checked')).toBe('true');
    });
    expect(onChange).toHaveBeenNthCalledWith(1, 'dark', { immediateTheme: true });
    await act(async () => transitions[0].finish());
    expect(isSwitching()).toBe(false);
    expect(transitionName(button)).toBe('');

    fireEvent.click(button);
    act(() => {
      transitions[1].update();
      expect(button.getAttribute('aria-checked')).toBe('false');
    });
    expect(onChange).toHaveBeenNthCalledWith(2, 'light', { immediateTheme: true });
    await act(async () => transitions[1].finish());
  });

  it('запоминает щелчок по снимку переключателя, а щелчок за его пределами игнорирует', async () => {
    const { startViewTransition, transitions } = mockTransitions();
    const onChange = vi.fn();
    render(<ControlledSwitch onChange={onChange} />);
    const button = getSwitch();
    mockButtonRect(button);

    fireEvent.click(button);
    act(() => transitions[0].update());
    fireEvent.click(root, { clientX: 100, clientY: 30 });
    fireEvent.click(root, { clientX: 50, clientY: 30 });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(transitions[0].skipTransition).not.toHaveBeenCalled();

    await act(async () => transitions[0].finish());
    expect(startViewTransition).toHaveBeenCalledTimes(2);
    act(() => transitions[1].update());
    expect(button.getAttribute('aria-checked')).toBe('false');
    await act(async () => transitions[1].finish());
  });

  it('два нажатия в пути взаимно гасятся, включая нажатие с клавиатуры', async () => {
    const { startViewTransition, transitions } = mockTransitions();
    render(<ControlledSwitch />);
    const button = getSwitch();
    mockButtonRect(button);

    fireEvent.click(button);
    act(() => transitions[0].update());
    fireEvent.click(button, { detail: 0, clientX: 50, clientY: 30 });
    fireEvent.click(root, { clientX: 50, clientY: 30 });

    await act(async () => transitions[0].finish());
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-checked')).toBe('true');
    expect(isSwitching()).toBe(false);
  });

  it('снимает класс, имя и обработчик при размонтировании в пути', async () => {
    const { startViewTransition, transitions } = mockTransitions();
    const onChange = vi.fn();
    const { unmount } = render(<ControlledSwitch onChange={onChange} />);
    const button = getSwitch();
    mockButtonRect(button);
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');

    fireEvent.click(button);
    fireEvent.click(root, { clientX: 50, clientY: 30 });
    const clickListener = add.mock.calls.find(([type]) => type === 'click')[1];
    unmount();
    expect(isSwitching()).toBe(false);
    expect(transitionName(button)).toBe('');
    expect(remove).toHaveBeenCalledWith('click', clickListener);
    expect(transitions[0].skipTransition).toHaveBeenCalledOnce();

    act(() => transitions[0].update());
    await act(async () => transitions[0].finish());
    expect(onChange).not.toHaveBeenCalled();
    expect(startViewTransition).toHaveBeenCalledOnce();
  });

  it('снимает класс и имя, если промисы перехода отклонены', async () => {
    const { transitions } = mockTransitions();
    render(<ControlledSwitch />);
    const button = getSwitch();

    fireEvent.click(button);
    await act(async () => transitions[0].fail(new Error('Transition failed')));
    expect(isSwitching()).toBe(false);
    expect(transitionName(button)).toBe('');
  });

  it('применяет тему сразу при prefers-reduced-motion', () => {
    const { startViewTransition } = mockTransitions();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    render(<ControlledSwitch />);

    fireEvent.click(getSwitch());
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(getSwitch().getAttribute('aria-checked')).toBe('true');
    expect(isSwitching()).toBe(false);
  });

  it('применяет тему сразу в браузере без startViewTransition', () => {
    render(<ControlledSwitch />);
    const button = getSwitch();

    fireEvent.click(button);
    expect(button.getAttribute('aria-checked')).toBe('true');
    expect(transitionName(button)).toBe('');
    expect(isSwitching()).toBe(false);
  });
});
