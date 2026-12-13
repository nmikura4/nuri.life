import { describe, it, expect, vi, beforeEach } from 'vitest';

// Firestore подменён: пачка помнит свои записи, commit можно уронить
const commits = [];
let failOn = -1;
vi.mock('firebase/firestore', () => ({
  doc: (_db, ...parts) => parts.join('/'),
  writeBatch: () => {
    const ops = [];
    return {
      set: (path, data, opts) => ops.push({ path, data, opts }),
      commit: async () => { if (commits.length === failOn) throw new Error('network'); commits.push(ops); },
    };
  },
}));
import { planRecurring, writeRecurring, recurringCopyId } from './financeRecurring';

const monthly = { id: 'r1', date: '2026-01-31', amount: 10, type: 'expense', recurrence: 'monthly', recurrenceNextDate: '2026-02-28' };

describe('planRecurring (N38, N40)', () => {
  it('31.01: копии 28.02 и 31.03, следующий повтор 30.04 (было 28.04)', () => {
    const { clones, updatedOriginal } = planRecurring(monthly, '2026-04-05', 'T');
    expect(clones.map(c => c.date)).toEqual(['2026-02-28', '2026-03-31']);
    expect(clones.map(c => c.id)).toEqual([recurringCopyId('r1', '2026-02-28'), recurringCopyId('r1', '2026-03-31')]);
    expect(clones.every(c => c.recurrence === 'none' && c.amount === 10 && c.recurringFrom === 'r1')).toBe(true);
    expect(updatedOriginal.recurrenceNextDate).toBe('2026-04-30');
  });

  it('конец повторов: копии до даты окончания, повтор выключается', () => {
    const { clones, updatedOriginal } = planRecurring({ ...monthly, recurrenceEndDate: '2026-03-15' }, '2026-06-01');
    expect(clones.map(c => c.date)).toEqual(['2026-02-28']);
    expect(updatedOriginal.recurrence).toBe('none');
    expect(updatedOriginal.recurrenceNextDate).toBeNull();
  });

  it('неизвестный повтор или битая дата - без бесконечного цикла', () => {
    expect(planRecurring({ ...monthly, recurrence: 'hourly' }, '2026-06-01').clones).toHaveLength(1);
    expect(planRecurring({ ...monthly, recurrenceNextDate: 'x' }, '2026-06-01')).toEqual({ clones: [], updatedOriginal: null });
  });
});

describe('writeRecurring (N40)', () => {
  beforeEach(() => { commits.length = 0; failOn = -1; });

  it('копии и сдвиг исходной - одной пачкой, исходная последней', async () => {
    await writeRecurring({}, 'u1', [monthly], '2026-04-05');
    expect(commits).toHaveLength(1);
    expect(commits[0].map(o => o.path)).toEqual([
      'users/u1/transactions/r1_r_2026-02-28', 'users/u1/transactions/r1_r_2026-03-31', 'users/u1/transactions/r1',
    ]);
  });

  it('ежедневная за 3 года: пачки не больше 450, исходная только в последней; обрыв - исходная не сдвинута, повтор пишет те же id', async () => {
    const daily = { id: 'd1', date: '2024-01-01', recurrence: 'daily', recurrenceNextDate: '2024-01-02' };
    failOn = 1;
    await expect(writeRecurring({}, 'u1', [daily], '2026-12-31')).rejects.toThrow('network');
    expect(commits).toHaveLength(1);
    expect(commits[0].some(o => o.path === 'users/u1/transactions/d1')).toBe(false);
    const firstIds = commits[0].map(o => o.path);

    commits.length = 0; failOn = -1;
    await writeRecurring({}, 'u1', [daily], '2026-12-31');
    expect(commits.every(c => c.length <= 451)).toBe(true);
    const all = commits.flat().map(o => o.path);
    expect(all.slice(0, firstIds.length)).toEqual(firstIds);
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter(p => p === 'users/u1/transactions/d1')).toHaveLength(1);
    expect(commits.at(-1).at(-1).path).toBe('users/u1/transactions/d1');
    expect(commits.at(-1).at(-1).data.recurrenceNextDate).toBe('2027-01-01');
  });
});
