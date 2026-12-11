import { describe, it, expect } from 'vitest';
import { projectChartMonths, projectChartSeries, projectHourDays, projectHourBuckets } from './projectCharts';
import { readBoard } from './allTasks';

const chart = {
  today: '2026-12-11',
  plannedByDay: { '2026-12-11': 6, '2026-12-20': 2, '2026-11-30': 1 },
  doneByDay: { '2026-12-10': 9, '2026-12-11': 3, '2026-12-12': 5 },
  helperByDay: { '2026-12-11': 4 },
  designerByDay: { '2026-10-05': 1 },
};

describe('projectChartMonths', () => {
  it('все месяцы с данными и месяц «сегодня», по порядку', () => {
    expect(projectChartMonths(chart)).toEqual(['2026-10', '2026-11', '2026-12']);
  });
  it('пусто и мусор', () => {
    expect(projectChartMonths(null)).toEqual([]);
    expect(projectChartMonths({ today: 'x', doneByDay: { junk: 1 } })).toEqual([]);
  });
});

describe('projectChartSeries', () => {
  it('числа как прислал компьютер; после «сегодня» сделанного нет', () => {
    const s = projectChartSeries(chart, '2026-12');
    expect(s).toHaveLength(31);
    expect(s[10]).toEqual({ day: 11, key: '2026-12-11', planned: 6, done: 3, helper: 4, designer: 0 });
    expect(s[11]).toMatchObject({ planned: 0, done: null, helper: null, designer: null }); // 12.12 не наступил
    expect(s[19].planned).toBe(2); // план на будущее виден
  });
  it('февраль и неверные значения', () => {
    expect(projectChartSeries(chart, '2027-02')).toHaveLength(28);
    expect(projectChartSeries({ ...chart, doneByDay: { '2026-12-01': -3, '2026-12-02': 'a' } }, '2026-12')[0].done).toBe(0);
    expect(projectChartSeries(chart, 'bad')).toEqual([]);
  });
});

describe('projectHourDays / projectHourBuckets', () => {
  const hours = {
    '2026-12-10': { 1: [['892', 'Fix', '≈ 2 мин']], 14: [['5', 'A', '1 ч'], ['6', 'B', '']] },
    '2026-12-11': {},
  };
  it('дни с задачами, новые сверху, пустые дни скрыты', () => {
    expect(projectHourDays(hours)).toEqual([{ day: '2026-12-10', count: 3 }]);
    expect(projectHourDays(undefined)).toEqual([]);
  });
  it('24 часа, задачи на своих часах', () => {
    const b = projectHourBuckets(hours, '2026-12-10');
    expect(b).toHaveLength(24);
    expect(b[14].map(t => t.num)).toEqual(['5', '6']);
    expect(b[1][0]).toEqual({ num: '892', title: 'Fix', spent: '≈ 2 мин' });
    expect(projectHourBuckets(hours, '2020-01-01').every(h => h.length === 0)).toBe(true);
  });
});

describe('readBoard: документ графиков', () => {
  it('charts берётся из meta.chunks и не попадает в задачи', () => {
    const b = readBoard({ meta: { chunks: ['charts', 'V-open-0'] }, charts: { part: 'charts', chart, hours: {} }, 'V-open-0': { tasks: [] } });
    expect(b.charts.chart.today).toBe('2026-12-11');
    expect(b.tasks).toEqual([]);
  });
  it('нет документа — графиков нет', () => {
    expect(readBoard({ meta: { chunks: [] } }).charts).toBeNull();
  });
});
