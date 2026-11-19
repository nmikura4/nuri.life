import { describe, it, expect } from 'vitest';
import { pomodoroReducer, WORK_SECONDS, BREAK_SECONDS } from './pomodoro';

const start = { mode: 'work', timeLeft: WORK_SECONDS, isRunning: true, finished: null, finishedCount: 0 };

describe('pomodoroReducer', () => {
  it('тик уменьшает время только когда таймер запущен', () => {
    expect(pomodoroReducer(start, { type: 'tick' }).timeLeft).toBe(WORK_SECONDS - 1);
    const paused = { ...start, isRunning: false };
    expect(pomodoroReducer(paused, { type: 'tick' })).toBe(paused);
  });

  it('конец работы → перерыв продолжается; конец перерыва → работа на паузе', () => {
    const toBreak = pomodoroReducer({ ...start, timeLeft: 1 }, { type: 'tick' });
    expect(toBreak).toMatchObject({ mode: 'break', timeLeft: BREAK_SECONDS, isRunning: true, finished: 'work', finishedCount: 1 });
    const toWork = pomodoroReducer({ ...toBreak, timeLeft: 1 }, { type: 'tick' });
    expect(toWork).toMatchObject({ mode: 'work', timeLeft: WORK_SECONDS, isRunning: false, finished: 'break', finishedCount: 2 });
  });

  it('сброс возвращает полное время текущего режима и останавливает', () => {
    expect(pomodoroReducer({ ...start, timeLeft: 10 }, { type: 'reset' })).toMatchObject({ timeLeft: WORK_SECONDS, isRunning: false });
    expect(pomodoroReducer({ ...start, mode: 'break', timeLeft: 10 }, { type: 'reset' }).timeLeft).toBe(BREAK_SECONDS);
  });
});
