import { describe, it, expect } from 'vitest';
import { parseImportFile } from './importData';

describe('parseImportFile', () => {
  it('maps every collection item to its own id and merges settings', () => {
    const { writes, counts } = parseImportFile(JSON.stringify({
      tasks: [{ id: 'a', title: 'T' }, { id: 7, title: 'N' }],
      notes: [], habits: [{ id: 'h', name: 'Run' }], categories: [], transactions: [{ id: 't1', type: 'expense', amount: 5, date: '2026-12-01' }],
      settings: { projects: ['Work'] },
      ai_chat: { history: { messages: [{ role: 'user', text: 'hi' }] } },
    }));
    expect(counts).toEqual({ tasks: 2, notes: 0, habits: 1, categories: 0, transactions: 1, settings: 1, ai_chat: 1 });
    expect(writes.find(w => w.path[1] === '7').path).toEqual(['tasks', '7']);
    expect(writes.find(w => w.path[0] === 'settings')).toMatchObject({ path: ['settings', 'global'], merge: true });
    expect(writes.find(w => w.path[0] === 'ai_chat').path).toEqual(['ai_chat', 'history']);
  });

  it('rejects files that are not exports or have items without ids', () => {
    expect(() => parseImportFile('[]')).toThrow();
    expect(() => parseImportFile('{}')).toThrow(/Nothing to import/);
    expect(() => parseImportFile(JSON.stringify({ tasks: [{ title: 'no id' }] }))).toThrow(/no usable id/);
    expect(() => parseImportFile(JSON.stringify({ notes: [{ id: 'a/b' }] }))).toThrow(/no usable id/);
  });

  it('accepts the real export file shape (settings_all and empty ai_chat are ignored)', () => {
    const { counts } = parseImportFile(JSON.stringify({ tasks: [{ id: 'x', title: 'T' }], settings: {}, settings_all: { global: {} }, ai_chat: {} }));
    expect(counts).toEqual({ tasks: 1, notes: 0, habits: 0, categories: 0, transactions: 0, settings: 1 });
  });
});

describe('parseImportFile: checks (audit F12)', () => {
  it('never imports the AI key and drops unsafe settings', () => {
    const { writes } = parseImportFile(JSON.stringify({
      settings: { geminiApiKey: 'secret', avatarUrl: 'https://evil.example/a.png', projects: ['Work', 5], theme: 'neon', currency: 'AZN', calendarStartHour: 8 },
    }));
    expect(writes[0].data).toEqual({ currency: 'AZN', calendarStartHour: 8 });
  });

  it('rejects wrong field types, unknown transaction types and duplicate ids', () => {
    expect(() => parseImportFile(JSON.stringify({ tasks: [{ id: 'a', title: 5 }] }))).toThrow(/title/);
    expect(() => parseImportFile(JSON.stringify({ transactions: [{ id: 't', type: 'expense', amount: 'x', date: '2026-12-01' }] }))).toThrow(/amount/);
    expect(() => parseImportFile(JSON.stringify({ transactions: [{ id: 't', type: 'gift', amount: 1, date: '2026-12-01' }] }))).toThrow(/income or expense/);
    expect(() => parseImportFile(JSON.stringify({ notes: [{ id: 'a' }, { id: 'a' }] }))).toThrow(/same id/);
    expect(() => parseImportFile(JSON.stringify({ tasks: {} }))).toThrow(/must be a list/);
  });

  it('cleans attachments, drawings, note HTML and chat messages', () => {
    const { writes } = parseImportFile(JSON.stringify({
      tasks: [{ id: 'a', title: 'A', file: { name: 'x', url: 'https://evil.example/x' } }, { id: 'b', title: 'B', file: { name: 'y', url: 'https://firebasestorage.googleapis.com/v0/b/x', size: 3 } }],
      notes: [{ id: 'n', content: '<p>hi</p><img src=x onerror=alert(1)>', canvasImage: 'https://evil.example/c.png' }],
      ai_chat: { history: { messages: [{ role: 'user', text: 'q' }, { role: 'system', text: 'x' }, { role: 'model', text: 'a', extra: 1 }] } },
    }), { sanitizeHtml: (h) => h.replace(/<img[^>]*>/g, '') });
    const byId = Object.fromEntries(writes.map(w => [w.path.join('/'), w.data]));
    expect(byId['tasks/a'].file).toBeNull();
    expect(byId['tasks/b'].file).toMatchObject({ name: 'y', size: 3 });
    expect(byId['notes/n']).toMatchObject({ content: '<p>hi</p>', canvasImage: null });
    expect(byId['ai_chat/history'].messages).toEqual([{ role: 'user', text: 'q' }, { role: 'model', text: 'a' }]);
  });

  it('cleans the Excalidraw drawing of a note (Veyvo №945)', () => {
    const img = 'data:image/png;base64,AAAA';
    const scene = JSON.stringify({
      type: 'nuri-excalidraw', version: 1,
      elements: [
        { id: 'r', type: 'rectangle', link: 'javascript:alert(1)' },
        { id: 'l', type: 'text', link: 'https://example.com' },
        { id: 'e', type: 'embeddable', link: 'https://evil.example' },
        { id: 'i', type: 'image', fileId: 'f1' },
        { id: 'j', type: 'image', fileId: 'f2' },
        'junk',
      ],
      files: { f1: { id: 'f1', dataURL: img }, f2: { id: 'f2', dataURL: 'https://evil.example/x.png' }, f3: { id: 'f3', dataURL: img } },
    });
    const { writes } = parseImportFile(JSON.stringify({
      notes: [{ id: 'a', excalidrawScene: scene }, { id: 'b', excalidrawScene: '{broken' }, { id: 'c', excalidrawScene: { elements: [] } }, { id: 'd' }],
    }));
    const byId = Object.fromEntries(writes.map(w => [w.path[1], w.data]));
    const out = JSON.parse(byId.a.excalidrawScene);
    expect(out.elements.map(e => e.id)).toEqual(['r', 'l', 'i', 'j']);
    expect(out.elements[0].link).toBeNull();
    expect(out.elements[1].link).toBe('https://example.com');
    expect(Object.keys(out.files)).toEqual(['f1']);
    expect(byId.b.excalidrawScene).toBeNull();
    expect(byId.c.excalidrawScene).toBeNull();
    expect('excalidrawScene' in byId.d).toBe(false);
  });

  it('cleans the ink drawing of a note: bad strokes dropped, broken scene -> null', () => {
    const scene = JSON.stringify({
      type: 'nuri-ink', version: 1,
      strokes: [
        { c: '#1E1E1E', w: 6, p: [0, 0, 50, 10, 10, 60] },
        { c: 'red;background:url(x)', w: 6, p: [0, 0, 50] },
        { c: '#000000', w: 1e9, p: [0, 0, 50] },
        { c: '#000000', w: 6, p: [0, 0] },
        { c: '#000000', w: 6, p: [0, 'x', 50] },
        { c: '#000000', w: 6, p: [0, 0, 500] },
        'junk',
      ],
    });
    const { writes } = parseImportFile(JSON.stringify({
      notes: [{ id: 'a', inkScene: scene }, { id: 'b', inkScene: '{broken' }, { id: 'c', inkScene: { strokes: [] } }, { id: 'd', inkScene: '{"type":"other","strokes":[]}' }],
    }));
    const byId = Object.fromEntries(writes.map(w => [w.path[1], w.data]));
    expect(JSON.parse(byId.a.inkScene).strokes).toEqual([{ c: '#1e1e1e', w: 6, p: [0, 0, 50, 10, 10, 60] }]);
    expect(byId.b.inkScene).toBeNull();
    expect(byId.c.inkScene).toBeNull();
    expect(byId.d.inkScene).toBeNull();
  });
});

describe('parseImportFile: обязательные поля (N41)', () => {
  const imp = (data) => () => parseImportFile(JSON.stringify(data));
  it('задача без названия, привычка без имени, операция без суммы или даты - файл не принимается', () => {
    expect(imp({ tasks: [{ id: 'a' }] })).toThrow(/"title" is missing/);
    expect(imp({ tasks: [{ id: 'a', title: null }] })).toThrow(/"title" is missing/);
    expect(imp({ habits: [{ id: 'h' }] })).toThrow(/"name" is missing/);
    expect(imp({ categories: [{ id: 'c', name: 'Home' }] })).toThrow(/"type" is missing/);
    expect(imp({ transactions: [{ id: 't', type: 'expense', date: '2026-12-01' }] })).toThrow(/"amount" is missing/);
    expect(imp({ transactions: [{ id: 't', type: 'expense', amount: 1 }] })).toThrow(/"date" is missing/);
    expect(imp({ transactions: [{ id: 't', type: 'expense', amount: 1, date: 'вчера' }] })).toThrow(/date must look like/);
  });
  it('теги - только текст', () => {
    expect(imp({ tasks: [{ id: 'a', title: 'T', tags: ['ok', 5] }] })).toThrow(/list of text/);
    expect(imp({ notes: [{ id: 'n', tags: [null] }] })).toThrow(/list of text/);
    expect(imp({ tasks: [{ id: 'a', title: '', tags: ['ok'] }] })).not.toThrow();
  });
  it('заметка без названия (рисунок) принимается', () => {
    expect(imp({ notes: [{ id: 'n', type: 'drawing' }] })).not.toThrow();
  });
});

// N43: в экспорте нет ссылки на скачивание вложения (в ней токен доступа); импорт такого файла вложение не стирает
import { exportRow } from './importData';
describe('export of attachments (N43)', () => {
  const url = 'https://firebasestorage.googleapis.com/v0/b/x/o/uploads%2Fu1%2Fa.pdf?alt=media&token=secret';
  it('drops the download link, keeps name/path/size/type', () => {
    const row = exportRow({ id: 't', title: 'T', file: { name: 'a.pdf', url, path: 'uploads/u1/a.pdf', size: 5, type: 'application/pdf' } });
    expect(JSON.stringify(row)).not.toContain('token');
    expect(row.file).toEqual({ name: 'a.pdf', path: 'uploads/u1/a.pdf', size: 5, type: 'application/pdf' });
    expect(exportRow({ id: 'n', file: null })).toEqual({ id: 'n', file: null });
  });
  it('import of an exported row keeps the attachment in the account (field-by-field write without file)', () => {
    const exported = JSON.stringify({ tasks: [exportRow({ id: 't', title: 'T', file: { name: 'a.pdf', url, path: 'uploads/u1/a.pdf' } }), { id: 'u', title: 'U', file: null }] });
    const { writes } = parseImportFile(exported);
    const t = writes.find(w => w.path[1] === 't');
    expect(t.data).not.toHaveProperty('file');
    expect(t.mergeFields).toEqual(Object.keys(t.data));
    expect(t.mergeFields).not.toContain('file');
    const u = writes.find(w => w.path[1] === 'u');
    expect(u.data.file).toBeNull();
    expect(u.mergeFields).toBeUndefined();
  });
});
