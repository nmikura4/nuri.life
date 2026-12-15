import { describe, it, expect } from 'vitest';
import { miaInfo } from './miaMark';

describe('miaInfo', () => {
  it('нет пометки - null', () => {
    expect(miaInfo({ title: 'x' })).toBeNull();
    expect(miaInfo(null)).toBeNull();
    expect(miaInfo({ mia: 'да' })).toBeNull();
  });
  it('Timestamp из Firestore', () => {
    const at = { toDate: () => new Date(2026, 11, 15, 9, 5) };
    expect(miaInfo({ mia: { added: true, at } })).toEqual({ added: true, when: '15.12 09:05' });
  });
  it('{seconds} после JSON и правка чужой записи', () => {
    const seconds = new Date(2026, 11, 15, 18, 30).getTime() / 1000;
    expect(miaInfo({ mia: { added: false, at: { seconds, nanoseconds: 0 } } })).toEqual({ added: false, when: '15.12 18:30' });
  });
  it('без времени или с мусором - пометка всё равно есть', () => {
    expect(miaInfo({ mia: { added: true } })).toEqual({ added: true, when: '' });
    expect(miaInfo({ mia: { added: 1, at: 'мусор' } })).toEqual({ added: false, when: '' });
  });
});
