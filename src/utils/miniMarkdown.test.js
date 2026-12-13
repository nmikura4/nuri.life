import { describe, it, expect } from 'vitest';
import { parseBlocks, parseInline } from './miniMarkdown';

describe('miniMarkdown', () => {
  it('заголовки, списки с продолжением, таблица без строки-разделителя, цитата, абзац', () => {
    const md = '### Title\n- one\n  more\n  - two\n1. first\n\n| a | b |\n|---|---|\n| 1 | 2 |\n> note\nplain\ntext';
    expect(parseBlocks(md)).toEqual([
      { type: 'h', level: 3, text: 'Title' },
      { type: 'ul', items: [{ depth: 0, text: 'one more' }, { depth: 1, text: 'two' }, { depth: 0, text: 'first' }] },
      { type: 'table', rows: [['a', 'b'], ['1', '2']] },
      { type: 'quote', text: 'note' },
      { type: 'p', text: 'plain text' },
    ]);
  });

  it('пусто, null и CRLF не ломают разбор', () => {
    expect(parseBlocks('')).toEqual([]);
    expect(parseBlocks(null)).toEqual([]);
    expect(parseBlocks('a\r\nb')).toEqual([{ type: 'p', text: 'a b' }]);
  });

  it('inline: **жирный** и `код`, HTML остаётся текстом', () => {
    expect(parseInline('x **b** `c` <img src=x>')).toEqual([
      { text: 'x ' }, { text: 'b', bold: true }, { text: ' ' }, { text: 'c', code: true }, { text: ' <img src=x>' },
    ]);
    expect(parseInline('')).toEqual([]);
  });
});
