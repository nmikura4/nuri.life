import { describe, it, expect } from 'vitest';
import { splitEmoji } from './taskEmoji';

describe('splitEmoji', () => {
  it('отделяет эмодзи в начале', () => {
    expect(splitEmoji('🤖 Vio отвечает')).toEqual({ emoji: '🤖', text: 'Vio отвечает' });
    expect(splitEmoji('✉️ Письма')).toEqual({ emoji: '✉️', text: 'Письма' });
    expect(splitEmoji('🏋️ Зал')).toEqual({ emoji: '🏋️', text: 'Зал' });
    expect(splitEmoji('🔴 Высокий приоритет')).toEqual({ emoji: '🔴', text: 'Высокий приоритет' });
  });
  it('без эмодзи и с эмодзи не в начале — как есть', () => {
    expect(splitEmoji('План на случай падения')).toEqual({ emoji: '', text: 'План на случай падения' });
    expect(splitEmoji('Цена 5 ⭐')).toEqual({ emoji: '', text: 'Цена 5 ⭐' });
    expect(splitEmoji('')).toEqual({ emoji: '', text: '' });
    expect(splitEmoji(undefined)).toEqual({ emoji: '', text: '' });
  });
  it('цифра в начале — не эмодзи', () => {
    expect(splitEmoji('2FA вход')).toEqual({ emoji: '', text: '2FA вход' });
  });
});
