import { describe, it, expect } from 'vitest';
import { parseDue, dueTasks, doneToday, screenTasks, parseOptions, decisions, DECISIONS_MAX } from './today';

const today = new Date(2026, 11, 12, 15, 30);
const task = (over) => ({ id: 'V-1', code: 'V', project: 'Veyvo', num: '1', section: 'S', head: ['№', 'Задача'], cells: ['1', 'T'],
  title: 'T', status: 'todo', who: '', due: '', done: false, order: 1, ...over });

describe('parseDue', () => {
  it('даты из ЗАДАЧИ.md', () => {
    expect(parseDue('12.12.2026', today)).toEqual(new Date(2026, 11, 12));
    expect(parseDue('≈ 04.12.2026', today)).toEqual(new Date(2026, 11, 4));
  });
  it('дата без года — заметка, не срок (как в session-start.py)', () => {
    expect(parseDue('14.12', today)).toBeNull();
    expect(parseDue('08.12 частично (№860): подсказка', today)).toBeNull();
    expect(parseDue('08.12 (с №861, ветка claude/2026-12-08-861)', today)).toBeNull();
  });
  it('не срок: пусто, прочерк, «после …», пауза, неверная дата', () => {
    for (const v of ['', '—', '-', 'после выпуска 11.12', '⏸ до выхода на рынок', '31.02.2026', '12.13.2026', '1.1.20261', undefined]) {
      expect(parseDue(v, today)).toBeNull();
    }
  });
});

describe('dueTasks', () => {
  it('сегодня и просроченные, самые старые первыми; будущие, закрытые и без срока — нет', () => {
    const list = [
      task({ id: 'a', due: '12.12.2026', order: 2 }),
      task({ id: 'b', due: '≈ 04.12.2026', order: 3 }),
      task({ id: 'c', due: '13.12.2026' }),
      task({ id: 'd', due: '01.12.2026', done: true }),
      task({ id: 'e', due: '—' }),
    ];
    const r = dueTasks(list, today);
    expect(r.map(x => x.task.id)).toEqual(['b', 'a']);
    expect(r.map(x => x.overdueDays)).toEqual([8, 0]);
  });
});

describe('doneToday и screenTasks', () => {
  it('закрыто сегодня по «Когда» (Veyvo) и «Статус» (Yuvam)', () => {
    const v = task({ id: 'v', done: true, head: ['№', 'Задача', 'Когда'], cells: ['1', 'T', '12.12.2026'] });
    const y = task({ id: 'y', done: true, head: ['№', 'Задача', 'Статус'], cells: ['2', 'T', '✅ 12.12.2026'] });
    const old = task({ id: 'o', done: true, head: ['№', 'Задача', 'Когда'], cells: ['3', 'T', '11.12.2026'] });
    const open = task({ id: 'p', head: ['№', 'Задача', 'Когда'], cells: ['4', 'T', '12.12.2026'] });
    expect(doneToday([v, y, old, open], today).map(t => t.id)).toEqual(['v', 'y']);
  });
  it('правки по скринам: пометка «скрин ДД.ММ», только открытые', () => {
    const s = task({ id: 's', cells: ['1', 'Кнопка уехала (скрин 12.12)'] });
    const done = task({ id: 'd', done: true, cells: ['2', 'скрин 10.12'] });
    const word = task({ id: 'w', cells: ['3', 'сделать скриншоты для магазина'] });
    expect(screenTasks([s, done, word]).map(t => t.id)).toEqual(['s']);
  });
});

describe('parseOptions', () => {
  it('русские и латинские варианты', () => {
    expect(parseOptions('Варианты:\nа) Добавить. СОВЕТУЮ.\nб) Скрыть\nв) Показать дату')).toEqual([
      { key: 'а', text: 'Добавить. СОВЕТУЮ.' }, { key: 'б', text: 'Скрыть' }, { key: 'в', text: 'Показать дату' },
    ]);
    expect(parseOptions('a) yes\nb) no').map(o => o.key)).toEqual(['a', 'b']);
  });
  it('один вариант или без «а» — не выбор', () => {
    expect(parseOptions('а) только одно')).toEqual([]);
    expect(parseOptions('б) x\nв) y')).toEqual([]);
    expect(parseOptions('просто текст (с) скобкой')).toEqual([]);
  });
});

describe('decisions', () => {
  const t = (num, over) => task({ id: `V-${num}`, num, ...over });
  it('только открытые вопросы, где последнее слово за Claude, и задача открыта; новые первыми', () => {
    const tasks = [t('1'), t('2'), t('3'), t('4', { done: true }), t('5'), task({ id: 'Y-6', num: '6', project: 'Yuvam', code: 'Y' })];
    const threads = {
      1: { messages: [{ from: 'claude', text: 'q1', at: '2026-12-10T10:00' }] },
      2: { messages: [{ from: 'claude', text: 'q', at: '2026-12-11T10:00' }, { from: 'owner', text: 'ok', at: '2026-12-11T11:00' }] },
      3: { messages: [{ from: 'claude', text: 'q3', at: '2026-12-12T09:00' }] },
      4: { messages: [{ from: 'claude', text: 'q4', at: '2026-12-12T09:00' }] },
      5: { messages: [{ from: 'claude', text: 'q5', at: '2026-12-12T08:00' }], closed: '2026-12-12' },
      6: { messages: [{ from: 'claude', text: 'q6', at: '2026-12-12T08:00' }] },
      7: { messages: [{ from: 'claude', text: 'нет задачи', at: '2026-12-12T08:00' }] },
    };
    const r = decisions(tasks, threads);
    expect(r.shown.map(d => d.task.num)).toEqual(['3', '1']);
    expect(r.more).toBe(0);
  });
  it('«принял» и «делаю» от Claude — не решение; принятые считаются к закрытию', () => {
    const tasks = [t('1'), t('2'), t('3'), t('4', { done: true })];
    const threads = {
      1: { messages: [{ from: 'claude', text: 'а) x\nб) y', at: '2026-12-12T09:00' }, { from: 'claude', text: 'Принял «а»', at: '2026-12-12T09:10', accept: true }] },
      2: { messages: [{ from: 'claude', text: 'Изучу рынок', at: '2026-12-12T09:00', working: true }] },
      3: { messages: [{ from: 'claude', text: 'Решай: исправить оплату или оставить?', at: '2026-12-12T08:00' }] },
      4: { messages: [{ from: 'claude', text: 'Принял', at: '2026-12-12T09:00', accept: true }] },
    };
    const r = decisions(tasks, threads);
    expect(r.shown.map(d => d.task.num)).toEqual(['3']);
    expect(r.toClose).toBe(1);
  });
  it(`не больше ${DECISIONS_MAX}, остальное числом`, () => {
    const tasks = Array.from({ length: 13 }, (_, i) => t(String(i + 1)));
    const threads = Object.fromEntries(tasks.map((x, i) => [x.num, { messages: [{ from: 'claude', text: 'q', at: `2026-12-${String(i + 1).padStart(2, '0')}T10:00` }] }]));
    const r = decisions(tasks, threads);
    expect(r.shown).toHaveLength(DECISIONS_MAX);
    expect(r.shown[0].task.num).toBe('13');
    expect(r.more).toBe(3);
  });
  it('пусто и без вопросов', () => {
    expect(decisions([], {})).toEqual({ shown: [], more: 0, toClose: 0 });
    expect(decisions([t('1')], undefined)).toEqual({ shown: [], more: 0, toClose: 0 });
  });
});
