import { describe, it, expect } from 'vitest';
import { isTaskOnDate, calculateNextDeadline, formatDisplayDate, seriesDay } from './recurrence';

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
    expect(calculateNextDeadline('2028-02-29', 'yearly')).toBe('2029-02-28'); // как в календаре (N38)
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

describe('повтор по месяцам и годам: задача и календарь совпадают (N38)', () => {
  // Цепочка задач: каждая следующая создаётся при закрытии предыдущей, как в useDataActions
  const chain = (deadline, recurrence, n) => {
    const out = [];
    let task = { deadline, recurrence };
    for (let i = 0; i < n; i++) {
      const anchorDay = seriesDay(task);
      task = { deadline: calculateNextDeadline(task.deadline, recurrence, anchorDay), recurrence, recurrenceDay: anchorDay };
      out.push(task.deadline);
    }
    return out;
  };

  it('31-е: 31.01 → 28.02 → 31.03 → 30.04 → 31.05, не 03.03', () => {
    expect(chain('2026-01-31', 'monthly', 4)).toEqual(['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
    expect(chain('2027-12-31', 'monthly', 3)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);
  });

  it('30-е и 15-е не уезжают', () => {
    expect(chain('2026-01-30', 'monthly', 3)).toEqual(['2026-02-28', '2026-03-30', '2026-04-30']);
    expect(chain('2026-11-15', 'monthly', 3)).toEqual(['2026-12-15', '2027-01-15', '2027-02-15']);
  });

  it('29.02 ежегодно: 28.02 в обычный год, 29.02 в високосный', () => {
    expect(chain('2028-02-29', 'yearly', 4)).toEqual(['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });

  it('календарь показывает тот же день, что создаётся следующей задачей', () => {
    const t = { deadline: '2026-01-31', recurrence: 'monthly' };
    for (const next of chain('2026-01-31', 'monthly', 12)) expect(isTaskOnDate(t, next)).toBe(true);
    expect(isTaskOnDate(t, '2026-03-03')).toBe(false);
    const second = { deadline: '2026-02-28', recurrence: 'monthly', recurrenceDay: 31 };
    expect(isTaskOnDate(second, '2026-03-31')).toBe(true);
    expect(isTaskOnDate(second, '2026-03-28')).toBe(false);
    const leap = { deadline: '2028-02-29', recurrence: 'yearly' };
    expect(isTaskOnDate(leap, '2029-02-28')).toBe(true);
    expect(isTaskOnDate(leap, '2032-02-29')).toBe(true);
  });

  it('срок поменяли руками - день серии берётся из нового срока', () => {
    expect(seriesDay({ deadline: '2026-03-15', recurrenceDay: 31 })).toBe(15);
    expect(seriesDay({ deadline: '2026-02-28', recurrenceDay: 31 })).toBe(31);
    expect(seriesDay({ deadline: '2026-02-28' })).toBe(28);
    expect(seriesDay({ deadline: '2026-02-28', recurrenceDay: 'x' })).toBe(28);
  });
});
