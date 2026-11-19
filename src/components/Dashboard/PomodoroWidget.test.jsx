// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { PomodoroWidget } from './Widgets';

const tickSeconds = (n) => act(() => { vi.advanceTimersByTime(n * 1000); });

describe('PomodoroWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.Notification = Object.assign(vi.fn(), { permission: 'denied' });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    delete globalThis.Notification;
  });

  const startButton = () => screen.getAllByRole('button')[0];
  const resetButton = () => screen.getAllByRole('button')[1];

  it('идёт по секунде и встаёт на паузу', () => {
    render(<PomodoroWidget />);
    expect(screen.getByText('25:00')).toBeTruthy();
    fireEvent.click(startButton());
    tickSeconds(3);
    expect(screen.getByText('24:57')).toBeTruthy();
    fireEvent.click(startButton());
    tickSeconds(5);
    expect(screen.getByText('24:57')).toBeTruthy();
  });

  it('после работы переключается на перерыв и продолжает, после перерыва — останавливается', () => {
    globalThis.Notification.permission = 'granted';
    render(<PomodoroWidget />);
    fireEvent.click(startButton());
    tickSeconds(25 * 60);
    expect(screen.getByText('BREAK')).toBeTruthy();
    expect(screen.getByText('05:00')).toBeTruthy();
    expect(globalThis.Notification).toHaveBeenCalledTimes(1);

    tickSeconds(2);
    expect(screen.getByText('04:58')).toBeTruthy();

    tickSeconds(5 * 60);
    expect(screen.getByText('WORK')).toBeTruthy();
    expect(screen.getByText('25:00')).toBeTruthy();
    tickSeconds(10);
    expect(screen.getByText('25:00')).toBeTruthy(); // таймер остановлен
    expect(globalThis.Notification).toHaveBeenCalledTimes(2);
  });

  it('сброс возвращает полное время режима', () => {
    render(<PomodoroWidget />);
    fireEvent.click(startButton());
    tickSeconds(10);
    fireEvent.click(resetButton());
    expect(screen.getByText('25:00')).toBeTruthy();
  });
});
