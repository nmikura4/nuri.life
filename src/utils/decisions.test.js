import { describe, expect, it } from 'vitest';
import { decisionDate, decisionTextParts, sortDecisions } from './decisions';

const at = (seconds, nanoseconds = 0) => ({ seconds, nanoseconds });
const entry = (id, data) => ({ id, data: { kind: 'question', title: id, ...data } });

describe('decisions', () => {
  it('sorts open items by order, creation time and id, and hides closed items', () => {
    const { questions, todos } = sortDecisions([
      entry('c', { order: 3, createdAt: at(10) }),
      entry('d', { order: 2, createdAt: at(12) }),
      entry('b', { order: 2, createdAt: at(11, 1) }),
      entry('a', { order: 2, createdAt: at(11) }),
      entry('e', { order: 1, closed: true, answer: { at: at(52) } }),
      entry('t', { order: 1, kind: 'todo' }),
      entry('z', { order: '0' }),
    ]);
    expect(questions.map(item => item.id)).toEqual(['a', 'b', 'd', 'c', 'z']);
    expect(todos.map(item => item.id)).toEqual(['t']);
  });

  it('handles malformed fields, incomplete server timestamps and taken markers at nanosecond precision', () => {
    const { questions, resolved } = sortDecisions([
      entry('broken1', { kind: 'unknown' }),
      entry('broken2', { title: null }),
      entry('q1', { options: 'bad', advice: 3 }),
      entry('q2', { options: [null, 'yes', 'no'], advice: 1 }),
      entry('q3', { options: ['yes'], advice: 5 }),
      entry('pending', { answer: { at: null } }),
      entry('second', { answer: { at: at(50, 1) }, takenAt: at(50, 1) }),
      entry('first', { answer: { at: at(50, 2) }, takenAt: at(50, 1) }),
    ]);
    expect(questions.map(({ options, advice }) => [options, advice])).toEqual([[[], ''], [['yes', 'no'], 'yes'], [['yes'], '']]);
    expect(resolved.map(({ id, canReturn }) => [id, canReturn])).toEqual([['first', true], ['second', false], ['pending', true]]);
    expect(decisionDate(resolved[2].answer.at)).toBe('');
    expect(decisionDate(at(new Date(2026, 11, 7, 12).getTime() / 1000))).toBe('07.12');
  });

  it('links https only and preserves surrounding text', () => {
    const text = 'See (https://example.test/stuff). javascript:alert(1) http://example.test';
    const parts = decisionTextParts(text);
    expect(parts.map(part => part.text).join('')).toBe(text);
    expect(parts.filter(part => part.href).map(part => part.href)).toEqual(['https://example.test/stuff']);
  });
});
