import { describe, it, expect } from 'vitest';
import { readBoard, filterTasks, groupSections, projectCounts, editAction, closeAction, answerAction, addAction, actionState, priorityKey, taskLabel, applyPending, pendingActions } from './allTasks';
import { readFileSync } from 'node:fs';

const head = ['№', 'Задача', 'Кто', 'Срок'];
const t = (over) => ({ id: 'V-1', code: 'V', project: 'Veyvo', num: '1', section: '🔴 Высокий приоритет', head,
  cells: ['1', 'Fix login', '🤖 Claude', '2026-12-12'], title: 'Fix login', status: 'todo', who: 'claude', due: '2026-12-12',
  done: false, editable: true, order: 1, ...over });

describe('readBoard', () => {
  it('берёт только куски из meta и помечает недостающие', () => {
    const docs = {
      meta: { chunks: ['V-open-0', 'V-open-1', 'threads'] },
      'V-open-0': { tasks: [t()] },
      'old-chunk': { tasks: [t({ id: 'V-9' })] },
      threads: { part: 'threads', threads: { 1: { messages: [{ text: 'hi' }] } } },
    };
    const b = readBoard(docs);
    expect(b.tasks.map(x => x.id)).toEqual(['V-1']);
    expect(b.missing).toEqual(['V-open-1']);
    expect(b.threads[1].messages).toHaveLength(1);
  });
  it('пустая база', () => {
    expect(readBoard({})).toMatchObject({ tasks: [], threads: {}, meta: null, missing: [] });
  });
});

describe('filterTasks / groupSections / projectCounts', () => {
  const tasks = [t(), t({ id: 'V-2', num: '2', title: 'Done one', cells: ['2', 'Done one', '', ''], done: true, section: '✅ Готово' }),
    t({ id: 'Y-5', code: 'Y', project: 'Yuvam', num: '5', title: 'Map', cells: ['5', 'Map'], editable: false })];
  it('открытые / готовые / проект / поиск по коду', () => {
    expect(filterTasks(tasks).map(x => x.id)).toEqual(['V-1', 'Y-5']);
    expect(filterTasks(tasks, { show: 'done' }).map(x => x.id)).toEqual(['V-2']);
    expect(filterTasks(tasks, { project: 'Y', show: 'all' }).map(x => x.id)).toEqual(['Y-5']);
    expect(filterTasks(tasks, { query: 'y-5', show: 'all' }).map(x => x.id)).toEqual(['Y-5']);
    expect(filterTasks(tasks, { query: 'login' }).map(x => x.id)).toEqual(['V-1']);
  });
  it('разделы: Veyvo раньше Yuvam; счётчики', () => {
    expect(groupSections(filterTasks(tasks)).map(s => s.project)).toEqual(['Veyvo', 'Yuvam']);
    expect(projectCounts(tasks, 'open')).toEqual({ V: 1, Y: 1 });
  });
});

describe('действия', () => {
  it('правка: только изменённые столбцы, № не меняется', () => {
    const a = editAction(t(), { '№': '999', 'Задача': 'Fix login', 'Срок': '2026-12-20' });
    expect(a).toEqual({ type: 'edit', taskId: 'V-1', cells: t().cells, values: { 'Срок': '2026-12-20' }, move: '' });
  });
  it('правка без изменений - null; перенос раздела', () => {
    expect(editAction(t(), { 'Задача': 'Fix login' })).toBeNull();
    expect(priorityKey(t())).toBe('high');
    expect(priorityKey(t({ code: 'Y', project: 'Yuvam', section: '🟢 Низкий приоритет' }))).toBe('low');
    expect(priorityKey(t({ code: 'N', section: 'nuri.life' }))).toBe('');
    expect(editAction(t(), {}, 'low').move).toBe('low');
    expect(editAction(t(), {}, 'high')).toBeNull();
  });
  it('пустое название и слишком длинный текст - ошибка', () => {
    expect(() => editAction(t(), { 'Задача': '  ' })).toThrow();
    expect(() => editAction(t(), { 'Срок': 'x'.repeat(20001) })).toThrow();
  });
  it('закрыть, ответ', () => {
    expect(closeAction(t(), 'x'.repeat(3000)).result).toHaveLength(2000);
    expect(() => answerAction(t(), '   ')).toThrow();
    expect(answerAction(t(), ' ok ')).toEqual({ type: 'answer', taskId: 'V-1', text: 'ok' });
  });
  it('новая задача: проверки полей', () => {
    const ok = { title: 'New', due: '2026-12-20' };
    expect(addAction(ok)).toMatchObject({ type: 'add', title: 'New', project: 'Veyvo', section: 'mid', who: 'claude' });
    expect(() => addAction({ ...ok, title: ' ' })).toThrow();
    expect(() => addAction({ ...ok, title: 'x'.repeat(201) })).toThrow();
    expect(() => addAction({ ...ok, due: '' })).toThrow();
    expect(addAction({ ...ok, project: 'Yuvam' })).toMatchObject({ type: 'add', project: 'Yuvam' });
    expect(() => addAction({ ...ok, project: 'Village' })).toThrow();
    expect(() => addAction({ ...ok, section: 'urgent' })).toThrow();
    // №942 «а»: критичность 0-100 целым, статус из трёх, пустые поля - пустые строки
    expect(addAction(ok)).toMatchObject({ critical: '', taskStatus: 'todo', need: '', comment: '' });
    // N62: служебное поле status просьбы ставит сайт ('new') - статус задачи в нём затирался
    expect(addAction(ok)).not.toHaveProperty('status');
    for (const c of ['0', '7', '55', '100', ' 30 ']) expect(addAction({ ...ok, critical: c }).critical).toBe(c.trim());
    for (const c of ['-1', '101', '1000', '5.5', 'abc', '05', '1e2']) expect(() => addAction({ ...ok, critical: c })).toThrow();
    expect(addAction({ ...ok, status: 'paused' }).taskStatus).toBe('paused');
    expect(() => addAction({ ...ok, status: 'done' })).toThrow();
    expect(addAction({ ...ok, need: ' x ', comment: 'y'.repeat(3000) })).toMatchObject({ need: 'x', comment: 'y'.repeat(2000) });
  });
  it('состояние просьбы', () => {
    expect(actionState({ status: 'new', pending: true }).tone).toBe('wait');
    expect(actionState({ status: 'done', message: 'Готово' })).toEqual({ tone: 'done', text: 'Готово' });
    expect(actionState({ status: 'error', message: 'Задача не найдена' }).tone).toBe('error');
  });
});

describe('taskLabel', () => {
  it('shows the label from the snapshot', () => {
    expect(taskLabel(t({ num: '806', label: '806' }))).toBe('806');
    expect(taskLabel(t({ id: 'V-V1', num: 'V1', label: 'V-1' }))).toBe('V-1');
    expect(taskLabel(t({ code: 'N', num: 'N4', label: 'N-4' }))).toBe('N-4');
    expect(taskLabel(t({ code: 'Y', num: 'Y1', label: 'Y-1' }))).toBe('Y-1');
  });
  it('old snapshot without label: code-number, no letter doubled', () => {
    expect(taskLabel(t({ code: 'N', num: 'N4' }))).toBe('N-4');
    expect(taskLabel(t({ code: 'Л', num: 'Л1' }))).toBe('Л-1');
    expect(taskLabel(t({ code: 'V', num: 'V1' }))).toBe('V-1');
    expect(taskLabel(t({ num: '806' }))).toBe('V-806');
    expect(taskLabel(t({ num: '806', label: '  ' }))).toBe('V-806');
  });
  it('search finds a task by its label', () => {
    const list = [t({ id: 'V-V1', num: 'V1', label: 'V-1' }), t({ id: 'N-N4', code: 'N', num: 'N4', label: 'N-4' })];
    expect(filterTasks(list, { query: 'n-4' }).map(x => x.id)).toEqual(['N-N4']);
  });
});

describe('Notes/Rules и «Waiting for you» (шеф 13.12)', () => {
  it('readBoard отдаёт документы notes и rules отдельно, задачами их не считает', () => {
    const docs = {
      meta: { chunks: ['V-open-0', 'notes', 'rules'] },
      'V-open-0': { tasks: [t()] },
      notes: { part: 'notes', text: '## A', hash: 'h1' },
      rules: { part: 'rules', files: [], memory: [] },
    };
    const b = readBoard(docs);
    expect(b.tasks).toHaveLength(1);
    expect(b.notes).toMatchObject({ text: '## A', hash: 'h1' });
    expect(b.rules).toMatchObject({ files: [] });
    expect(readBoard({})).toMatchObject({ notes: null, rules: null });
  });

  it('show=shef: только открытые с waitsShef === true; счётчик проектов так же', () => {
    const list = [t({ id: 'V-1', waitsShef: true }), t({ id: 'V-2', waitsShef: true, done: true }), t({ id: 'V-3' }),
      t({ id: 'V-4', waitsShef: 'yes' }), t({ id: 'Y-5', code: 'Y', project: 'Yuvam', waitsShef: true })];
    expect(filterTasks(list, { show: 'shef' }).map(x => x.id)).toEqual(['V-1', 'Y-5']);
    expect(projectCounts(list, 'shef')).toEqual({ V: 1, Y: 1 });
  });
});

describe('N62: firestore.rules пропускают все поля просьб сайта', () => {
  const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const allowed = new Set([...rules.match(/ d\.keys\(\)\.hasOnly\(\[([^\]]+)\]\)/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
  const ok = { title: 'New', due: '2026-12-20', critical: '40', need: 'n', comment: 'c' };
  const sent = (action) => Object.keys({ ...action, status: 'new', createdAt: 1 });
  it('новая задача, правка, закрытие, ответ', () => {
    for (const action of [addAction(ok), addAction({ ...ok, project: 'Yuvam' }), editAction(t(), { Задача: 'X' }, 'low'),
      closeAction(t(), 'done'), answerAction(t(), 'hi')]) {
      expect(sent(action).filter(k => !allowed.has(k))).toEqual([]);
    }
  });
});

describe('N62: applyPending - правка видна сразу, без компьютера', () => {
  const at = (ms) => ({ toMillis: () => ms });
  it('правка меняет столбцы, название, срок, раздел и помечает задачу', () => {
    const [x] = applyPending([t()], [{ id: 'a', type: 'edit', taskId: 'V-1', status: 'new', createdAt: at(1),
      values: { Задача: 'Fix login fast', Срок: '2026-12-20', Кто: '👤 Вы' }, move: 'low' }]);
    expect(x).toMatchObject({ title: 'Fix login fast', due: '2026-12-20', who: 'you', section: '🟢 Низкий приоритет', pending: true });
    expect(x.cells).toEqual(['1', 'Fix login fast', '👤 Вы', '2026-12-20']);
  });
  it('две правки подряд складываются по порядку отправки; применённые и с ошибкой не накладываются', () => {
    const list = applyPending([t()], [
      { id: 'b', type: 'edit', taskId: 'V-1', status: 'new', createdAt: at(2), values: { Задача: 'second' } },
      { id: 'a', type: 'edit', taskId: 'V-1', status: 'new', createdAt: at(1), values: { Задача: 'first', Срок: 'D' } },
      { id: 'c', type: 'edit', taskId: 'V-1', status: 'error', createdAt: at(3), values: { Задача: 'refused' } },
      { id: 'd', type: 'edit', taskId: 'V-1', status: 'done', createdAt: at(4), values: { Задача: 'applied' } },
    ]);
    expect(list[0]).toMatchObject({ title: 'second', due: 'D' });
  });
  it('только что отправленная (без времени сервера) идёт последней', () => {
    expect(pendingActions([{ id: 'x', status: 'new', createdAt: null }, { id: 'y', status: 'new', createdAt: at(5) }]).map(a => a.id))
      .toEqual(['y', 'x']);
  });
  it('закрытие и новая задача', () => {
    const list = applyPending([t(), t({ id: 'V-2' })], [
      { id: 'c', type: 'close', taskId: 'V-2', status: 'new', createdAt: at(1) },
      { id: 'n', ...addAction({ title: 'Brand new', due: '2026-12-20', project: 'nuri.life', status: 'progress' }), status: 'new', createdAt: at(2) },
    ]);
    expect(list[1]).toMatchObject({ id: 'V-2', done: true, editable: false, pending: true });
    expect(list[2]).toMatchObject({ id: 'new-n', code: 'N', title: 'Brand new', status: 'progress', section: 'nuri.life', pending: true, editable: false });
    expect(filterTasks(list, { show: 'open' }).map(x => x.id)).toEqual(['V-1', 'new-n']);
  });
  it('без просьб - тот же массив; просьба к неизвестной задаче не ломает список', () => {
    const tasks = [t()];
    expect(applyPending(tasks, [])).toBe(tasks);
    expect(applyPending(tasks, [{ id: 'z', type: 'edit', taskId: 'V-9', status: 'new', values: { Задача: 'x' } }])).toEqual(tasks);
  });
});
