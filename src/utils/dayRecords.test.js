import { describe, expect, it } from 'vitest';
import { boardProgress, monthSummary, parseTime, personalProgress, sleepMinutes } from './dayRecords';
import { exportRow, parseImportFile } from './importData';

describe('Day records', () => {
  it.each([
    ['2345', '23:45'], ['730', '07:30'], ['7:30', '07:30'], ['0', '00:00'], ['', ''],
    ['2360', null], ['2400', null], ['7:3', null], ['no time', null], ['7a30', null],
  ])('parses %j as %j', (text, expected) => expect(parseTime(text)).toBe(expected));

  it('counts overnight sleep on the day of waking', () => {
    expect(sleepMinutes({ bed: '23:45', up: '07:30' })).toBe(465);
    expect(sleepMinutes({ bed: '01:30', up: '07:30' })).toBe(360);
    expect(sleepMinutes({ bed: '', up: '07:30' })).toBeNull();
  });

  it('summarizes the month through today and averages only complete sleep records', () => {
    expect(monthSummary({
      '2026-11-30': { bed: '23:00', up: '08:00', mood: 4 },
      '2026-12-01': { bed: '23:45', up: '07:30', mood: 4, pain: ['head', 'head'] },
      '2026-12-02': { bed: '', up: '07:30', mood: 3, pain: ['head', 'back'] },
      '2026-12-03': { bed: '00:00', up: '06:00', mood: 2 },
      '2026-12-04': { bed: '23:00', up: '13:00', mood: 4, pain: ['back'] },
    }, '2026-12-01', '2026-12-03')).toEqual({ sleep: 415, good: 2, topPain: ['head', 2] });
  });

  it('counts the synced projects with pending changes and skips paused open tasks', () => {
    const docs = { meta: { chunks: ['part1'] }, part1: { tasks: [
      { id: 'v1', code: 'V', done: true, status: 'paused' },
      { id: 'v2', code: 'V', done: false, status: 'paused' },
      { id: 'v3', code: 'V', done: false, status: 'todo' },
      { id: 'v4', code: 'V', done: false, status: 'todo' },
      { id: 'v5', code: 'V', done: false, status: 'todo' },
      { id: 'y1', code: 'Y', done: false, status: 'todo' },
      { id: 'vg1', code: 'VG', done: true },
      { id: 'other', code: 'Л', done: true },
    ] } };
    const pending = [
      { type: 'close', status: 'new', taskId: 'y1' },
      { type: 'add', id: 'new', status: 'new', project: 'nuri.life', taskStatus: 'paused' },
    ];
    expect(boardProgress(docs, pending)).toEqual([
      { name: 'Veyvo', done: 1, total: 4, percent: 25 },
      { name: 'Yuvam', done: 1, total: 1, percent: 100 },
      { name: 'nuri.life', done: 0, total: 0, percent: 0 },
    ]);
    expect(boardProgress({ meta: docs.meta }, pending)).toBeNull();
    expect(boardProgress({}, pending)).toBeNull();
    expect(boardProgress(docs, null)).toBeNull();
    expect(personalProgress([
      { project: 'Veyvo', status: 'complete' }, { project: 'Yuvam' }, { project: 'nuri.life' },
      { project: 'Other' }, { status: 'done' }, { status: 'complete' },
    ], ['open', 'complete'])).toEqual({ name: 'Personal', done: 1, total: 3, percent: 33 });
  });

  it('round-trips day records and custom pain areas through the backup format', () => {
    const days = [
      { id: '2028-02-29', mood: 4, feel: 'mid', pain: ['head', 'Ankle'], bed: '00:30', up: '06:00',
        food: { breakfast: 'Porridge', lunch: '', dinner: '', snack: '' }, text: 'A test day', updatedAt: '2028-02-29T10:00:00.000Z' },
      { id: '2028-03-01', mood: null, feel: null, food: { lunch: 'Soup' } },
      { id: 'custom', pain: ['Ankle'] },
    ];
    const backup = JSON.stringify({ days: days.map(exportRow) });
    expect(parseImportFile(backup)).toMatchObject({
      counts: { days: 3 },
      writes: days.map(day => ({ path: ['days', day.id], data: day })),
    });
    expect(parseImportFile('{"tasks":[{"id":"test","title":"Read"}]}').writes).toHaveLength(1);
  });

  it.each([
    { id: '2026-02-29' }, { id: '2026-12-32' }, { id: '2026-13-01' }, { id: 'custom', pain: [null] },
    { mood: 5 }, { mood: 2.5 }, { feel: ['good'] }, { pain: [''] }, { bed: '7:30' }, { up: '24:10' },
    { text: null }, { food: [] }, { food: { lunch: 1 } }, { food: { tea: 'Yes' } },
    { updatedAt: '2026-02-30T00:00:00.000Z' },
  ])('rejects invalid day fields %j', record => {
    expect(() => parseImportFile(JSON.stringify({ days: [{ id: '2026-12-01', ...record }] }))).toThrow();
  });
});
