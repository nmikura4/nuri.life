import { describe, it, expect } from 'vitest';
import { attachmentPath, fileToRelease } from './attachments';

// N44: файл удаляется, только если на него не ссылается другая запись
const f = (path) => ({ name: 'a', url: 'u', path });

describe('fileToRelease (N44)', () => {
  it('удаление записи: файл свободен - путь; есть копия-повтор с тем же файлом - null', () => {
    const a = { id: 'a', file: f('p1') };
    expect(fileToRelease(a, null, [[a]])).toBe('p1');
    expect(fileToRelease(a, null, [[a, { id: 'b', file: f('p1') }]])).toBeNull();
    expect(fileToRelease(a, null, [[a], [{ id: 'n', file: f('p1') }]])).toBeNull();
  });
  it('файл убран или заменён в форме - путь старого; тот же файл или без файла - null', () => {
    const a = { id: 'a', file: f('p1') };
    expect(fileToRelease(a, { id: 'a', file: null }, [[a]])).toBe('p1');
    expect(fileToRelease(a, { id: 'a', file: f('p2') }, [[a]])).toBe('p1');
    expect(fileToRelease(a, { id: 'a', file: f('p1') }, [[a]])).toBeNull();
    expect(fileToRelease({ id: 'a', file: null }, { id: 'a' }, [[]])).toBeNull();
  });
  it('id числом и строкой - одна и та же запись; битые данные не падают', () => {
    const a = { id: 1, file: f('p1') };
    expect(fileToRelease(a, null, [[{ id: '1', file: f('p1') }]])).toBe('p1');
    expect(attachmentPath({ file: { path: 5 } })).toBeNull();
    expect(fileToRelease(a, null, [undefined, [null]])).toBe('p1');
  });
});
