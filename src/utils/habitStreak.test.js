import { describe, it, expect } from 'vitest';
import { calculateStreak } from './habitStreak';

// N39: «сегодня» - среда 16.12.2026 (неделя пн 14.12 - вс 20.12), середина дня
const now = new Date(2026, 11, 16, 15, 30);

describe('calculateStreak, еженедельная (N39)', () => {
  it('отметка на этой неделе - 1; снятая отметка - 0', () => {
    expect(calculateStreak({ '2026-12-15': true }, 'weekly', now)).toBe(1);
    expect(calculateStreak({ '2026-12-15': false }, 'weekly', now)).toBe(0);
  });

  it('прошлая неделя сделана, эта ещё нет - 1, не 0', () => {
    expect(calculateStreak({ '2026-12-08': true }, 'weekly', now)).toBe(1);
  });

  it('три недели подряд, потом пропуск', () => {
    const logs = { '2026-12-14': true, '2026-12-13': true, '2026-12-01': true, '2026-11-17': true };
    expect(calculateStreak(logs, 'weekly', now)).toBe(3);
  });

  it('понедельник 00:00 и воскресенье - в своей неделе', () => {
    const mon = new Date(2026, 11, 14, 0, 0);
    expect(calculateStreak({ '2026-12-14': true, '2026-12-13': true }, 'weekly', mon)).toBe(2);
    expect(calculateStreak({ '2026-12-20': true }, 'weekly', now)).toBe(1);
  });

  it('пропущенная неделя рвёт серию; пусто и мусор - 0', () => {
    expect(calculateStreak({ '2026-12-01': true }, 'weekly', now)).toBe(0);
    expect(calculateStreak({}, 'weekly', now)).toBe(0);
    expect(calculateStreak(null, 'weekly', now)).toBe(0);
  });
});

describe('calculateStreak, ежедневная', () => {
  it('сегодня ещё нет - считается со вчера; снятая отметка рвёт серию', () => {
    expect(calculateStreak({ '2026-12-15': true, '2026-12-14': true }, 'daily', now)).toBe(2);
    expect(calculateStreak({ '2026-12-16': true, '2026-12-15': false, '2026-12-14': true }, 'daily', now)).toBe(1);
    expect(calculateStreak({ '2026-12-13': true }, 'daily', now)).toBe(0);
  });

  it('через смену года', () => {
    const jan1 = new Date(2027, 0, 1, 9);
    expect(calculateStreak({ '2027-01-01': true, '2026-12-31': true, '2026-12-30': true }, 'daily', jan1)).toBe(3);
  });
});
