import { describe, it, expect } from 'vitest';
import { isTaskOnDate, calculateNextDeadline, formatDisplayDate } from './recurrence';

describe('isTaskOnDate', () => {
  it('совпадение по сроку без повтора', () => {
    expect(isTaskOnDate({ deadline: '2026-11-19' }, '2026-11-19')).toBe(true);
    expect(isTaskOnDate({ deadline: '2026-11-19' }, '2026-11-20')).toBe(false);
  });

  it('пустые данные', () => {
    expect(isTaskOnDate(null, '2026-11-19')).toBe(false);
    expect(isTaskOnDate({}, '2026-11-19')).toBe(false);
    expect(isTaskOnDate({ deadline: '2026-11-19' }, '')).toBe(false);
  });

  it('ежедневная: не раньше старта и не позже даты окончания', () => {
    const t = { deadline: '2026-11-19', recurrence: 'daily', recurrenceEndDate: '2026-11-25' };
    expect(isTaskOnDate(t, '2026-11-18')).toBe(false);
    expect(isTaskOnDate(t, '2026-11-22')).toBe(true);
    expect(isTaskOnDate(t, '2026-11-25')).toBe(true);
    expect(isTaskOnDate(t, '2026-11-26')).toBe(false);
  });

  it('еженедельная — тот же день недели', () => {
    const t = { deadline: '2026-11-19', recurrence: 'weekly' }; // четверг
    expect(isTaskOnDate(t, '2026-11-26')).toBe(true);
    expect(isTaskOnDate(t, '2026-11-27')).toBe(false);
  });

  it('ежемесячная с 31-го числа переносится на последний день короткого месяца', () => {
    const t = { deadline: '2026-01-31', recurrence: 'monthly' };
    expect(isTaskOnDate(t, '2026-02-28')).toBe(true);
    expect(isTaskOnDate(t, '2026-02-27')).toBe(false);
    expect(isTaskOnDate(t, '2026-04-30')).toBe(true);
    expect(isTaskOnDate(t, '2026-05-31')).toBe(true);
  });

  it('ежегодная', () => {
    const t = { deadline: '2026-03-08', recurrence: 'yearly' };
    expect(isTaskOnDate(t, '2027-03-08')).toBe(true);
    expect(isTaskOnDate(t, '2027-03-09')).toBe(false);
  });
});

describe('calculateNextDeadline', () => {
  it('считает следующий срок', () => {
    expect(calculateNextDeadline('2026-11-19', 'daily')).toBe('2026-11-20');
    expect(calculateNextDeadline('2026-12-31', 'daily')).toBe('2027-01-01');
    expect(calculateNextDeadline('2026-11-19', 'weekly')).toBe('2026-11-26');
    expect(calculateNextDeadline('2026-11-19', 'monthly')).toBe('2026-12-19');
    expect(calculateNextDeadline('2028-02-29', 'yearly')).toBe('2029-03-01');
  });

  it('без повтора — null', () => {
    expect(calculateNextDeadline('2026-11-19', 'none')).toBeNull();
    expect(calculateNextDeadline('', 'daily')).toBeNull();
    expect(calculateNextDeadline('2026-11-19', 'hourly')).toBeNull();
  });
});

describe('formatDisplayDate', () => {
  it('форматирует строку и Date', () => {
    expect(formatDisplayDate('2026-06-11')).toBe('11 Jun 2026');
    expect(formatDisplayDate(new Date(2026, 8, 2))).toBe('2 Sept 2026'.replace('Sept', new Date(2026, 8, 2).toLocaleDateString('en-GB', { month: 'short' })));
  });

  it('некорректные значения — пустая строка', () => {
    expect(formatDisplayDate('')).toBe('');
    expect(formatDisplayDate(42)).toBe('');
    expect(formatDisplayDate('not-a-date')).toBe('');
  });
});
