import { describe, it, expect } from 'vitest';
import { historyForModel } from './aiHistory';

describe('historyForModel', () => {
  it('keeps only the last messages and starts with a user message', () => {
    const msgs = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'model' : 'user', text: String(i) }));
    const out = historyForModel(msgs, 5);
    expect(out[0]).toEqual({ role: 'user', text: '26' });
    expect(out.map(m => m.text)).toEqual(['26', '27', '28', '29']);
  });

  it('handles empty and broken history', () => {
    expect(historyForModel(undefined)).toEqual([]);
    expect(historyForModel([{ role: 'model', text: 'hi' }, null, { role: 'user' }])).toEqual([]);
  });
});
