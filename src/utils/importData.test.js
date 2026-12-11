import { describe, it, expect } from 'vitest';
import { parseImportFile } from './importData';

describe('parseImportFile', () => {
  it('maps every collection item to its own id and merges settings', () => {
    const { writes, counts } = parseImportFile(JSON.stringify({
      tasks: [{ id: 'a', title: 'T' }, { id: 7, title: 'N' }],
      notes: [], habits: [{ id: 'h' }], categories: [], transactions: [{ id: 't1', amount: 5 }],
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
    const { counts } = parseImportFile(JSON.stringify({ tasks: [{ id: 'x' }], settings: {}, settings_all: { global: {} }, ai_chat: {} }));
    expect(counts).toEqual({ tasks: 1, notes: 0, habits: 0, categories: 0, transactions: 0, settings: 1 });
  });
});
