import { describe, it, expect } from 'vitest';
import { parseTimeToMinutes, layoutDayTasks, startOfWeek, weekDates, formatWeekRange } from './calendarLayout';
import { localDateStr } from '../../utils/localDate';

// N56: раскладка календаря - общая для «Дня» и «Недели»
describe('parseTimeToMinutes', () => {
  it('HH:MM → минуты, мусор → null', () => {
    expect(parseTimeToMinutes('07:30')).toBe(450);
    expect(parseTimeToMinutes(' 9:05 ')).toBe(545);
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('')).toBeNull();
    expect(parseTimeToMinutes(undefined)).toBeNull();
  });
});

describe('layoutDayTasks', () => {
  it('без времени и вне часов - «весь день»; длительность по умолчанию', () => {
    const tasks = [
      { id: 'a', title: 'без времени' },
      { id: 'b', startTime: '09:00' },
      { id: 'c', deadlineTime: '10:00' },
      { id: 'd', startTime: '11:00', deadlineTime: '10:00' },
      { id: 'e', startTime: '05:00', deadlineTime: '06:00' },
    ];
    const { allDay, timed } = layoutDayTasks(tasks, { startMin: 8 * 60, endMin: 20 * 60 });
    expect(allDay.map(t => t.id)).toEqual(['a', 'e']);
    const byId = Object.fromEntries(timed.map(t => [t.task.id, [t.startM, t.endM]]));
    expect(byId).toEqual({ b: [540, 585], c: [600, 630], d: [660, 690] });
  });

  it('пересекающиеся встают в колонки, непересекающиеся - во всю ширину', () => {
    const tasks = [
      { id: 'a', startTime: '09:00', deadlineTime: '10:00' },
      { id: 'b', startTime: '09:30', deadlineTime: '10:30' },
      { id: 'c', startTime: '12:00', deadlineTime: '13:00' },
    ];
    const { timed } = layoutDayTasks(tasks);
    const byId = Object.fromEntries(timed.map(t => [t.task.id, [t.column, t.totalColumns]]));
    expect(byId).toEqual({ a: [0, 2], b: [1, 2], c: [0, 1] });
  });

  it('считает выполненные по последнему статусу', () => {
    const { completedCount } = layoutDayTasks([{ id: 'a', status: 'done' }, { id: 'b', status: 'todo' }], { doneStatus: 'done' });
    expect(completedCount).toBe(1);
  });
});

describe('неделя', () => {
  it('начинается с понедельника, воскресенье - конец той же недели', () => {
    expect(localDateStr(startOfWeek(new Date(2026, 11, 14)))).toBe('2026-12-14');
    expect(localDateStr(startOfWeek(new Date(2026, 11, 20)))).toBe('2026-12-14');
    expect(localDateStr(startOfWeek(new Date(2026, 11, 21)))).toBe('2026-12-21');
    expect(weekDates(new Date(2026, 11, 16)).map(localDateStr)).toEqual(
      ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });

  it('заголовок: один месяц, два месяца, два года', () => {
    expect(formatWeekRange(new Date(2026, 11, 14))).toBe('14 – 20 декабря 2026');
    expect(formatWeekRange(new Date(2026, 11, 2))).toBe('30 ноября – 6 декабря 2026');
    expect(formatWeekRange(new Date(2026, 11, 30))).toBe('28 декабря 2026 – 3 января 2027');
  });
});
