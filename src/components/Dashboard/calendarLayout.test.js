import { describe, it, expect } from 'vitest';
import { parseTimeToMinutes, layoutDayTasks, startOfWeek, weekDates, formatWeekRange, applyDrag, formatEndMinutes, rescheduleFields, isRecurringTask, eventTimeText } from './calendarLayout';
import { localDateStr } from '../../utils/localDate';
import { setLanguage } from '../../i18n';

setLanguage('ru'); // подписи в этих проверках русские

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

// N60: перетаскивание и растяжение карточек
describe('applyDrag', () => {
  const base = { startM: 600, endM: 660, minM: 420, maxM: 22 * 60 }; // 10:00–11:00, часы 07–22

  it('move: сдвиг целиком с шагом 15 мин, длительность та же', () => {
    expect(applyDrag({ ...base, mode: 'move', deltaMin: 37 })).toEqual({ startM: 630, endM: 690 });
    expect(applyDrag({ ...base, mode: 'move', deltaMin: -52 })).toEqual({ startM: 555, endM: 615 });
    expect(applyDrag({ ...base, mode: 'move', deltaMin: 5 })).toEqual({ startM: 600, endM: 660 });
  });

  it('move: не выше начала и не ниже конца часов календаря', () => {
    expect(applyDrag({ ...base, mode: 'move', deltaMin: -1000 })).toEqual({ startM: 420, endM: 480 });
    expect(applyDrag({ ...base, mode: 'move', deltaMin: 1000 })).toEqual({ startM: 1260, endM: 1320 });
    expect(applyDrag({ ...base, mode: 'move', deltaMin: 1000, maxM: 2000 })).toEqual({ startM: 1380, endM: 1440 });
  });

  it('resize: меняется только конец, минимум 15 мин, максимум конец часов / 24:00', () => {
    expect(applyDrag({ ...base, mode: 'resize', deltaMin: 23 })).toEqual({ startM: 600, endM: 690 });
    expect(applyDrag({ ...base, mode: 'resize', deltaMin: -500 })).toEqual({ startM: 600, endM: 615 });
    expect(applyDrag({ ...base, mode: 'resize', deltaMin: 5000 })).toEqual({ startM: 600, endM: 1320 });
    expect(applyDrag({ ...base, mode: 'resize', deltaMin: 5000, maxM: 24 * 60 })).toEqual({ startM: 600, endM: 1440 });
  });

  it('20 сдвигов подряд туда-обратно возвращают на место', () => {
    let cur = { startM: 600, endM: 660 };
    for (let i = 0; i < 20; i++) cur = applyDrag({ ...base, ...cur, mode: 'move', deltaMin: i % 2 ? -45 : 45 });
    expect(cur).toEqual({ startM: 600, endM: 660 });
  });
});

describe('rescheduleFields', () => {
  it('время и новый день; конец 24:00 пишется 23:59', () => {
    expect(formatEndMinutes(1440)).toBe('23:59');
    expect(formatEndMinutes(615)).toBe('10:15');
    const task = { id: 'a', deadline: '2026-12-16', startTime: '10:00', deadlineTime: '11:00' };
    expect(rescheduleFields(task, { startM: 1380, endM: 1440, dateStr: '2026-12-17' }))
      .toEqual({ startTime: '23:00', deadlineTime: '23:59', deadline: '2026-12-17' });
    expect(rescheduleFields(task, { startM: 630, endM: 690, dateStr: '2026-12-16' }))
      .toEqual({ startTime: '10:30', deadlineTime: '11:30' });
  });

  it('повтор: день серии не меняется, только время', () => {
    const task = { id: 'r', deadline: '2026-12-01', startTime: '08:00', recurrence: 'daily' };
    expect(isRecurringTask(task)).toBe(true);
    expect(isRecurringTask({ recurrence: 'none' })).toBe(false);
    expect(isRecurringTask({})).toBe(false);
    expect(rescheduleFields(task, { startM: 540, endM: 585, dateStr: '2026-12-17' }))
      .toEqual({ startTime: '09:00', deadlineTime: '09:45' });
  });

  it('после перетаскивания раскладка ставит карточку на новое место', () => {
    const task = { id: 'b', deadline: '2026-12-16', deadlineTime: '10:00', status: 'todo' };
    const moved = { ...task, ...rescheduleFields(task, { startM: 1425, endM: 1440, dateStr: '2026-12-16' }) };
    const { timed } = layoutDayTasks([moved]);
    expect(timed[0]).toMatchObject({ startM: 1425, endM: 1439 });
  });
});

describe('eventTimeText (N61)', () => {
  it('только срок - «до 15:00», а не «15:00 – 15:00»', () => {
    expect(eventTimeText({ deadlineTime: '15:00' }, 900, 930)).toBe('до 15:00');
  });
  it('начало и срок - диапазон', () => {
    expect(eventTimeText({ startTime: '09:00', deadlineTime: '10:30' }, 540, 630)).toBe('09:00 – 10:30');
  });
  it('только начало - конец из раскладки', () => {
    expect(eventTimeText({ startTime: '09:00', deadlineTime: ' ' }, 540, 585)).toBe('09:00 – 09:45');
  });
});
