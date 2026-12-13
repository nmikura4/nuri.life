import { describe, expect, it } from 'vitest';
import { boldParts, entryDate, parseSections, splitEntries } from './taskText';

const NOW = new Date(2026, 11, 13);

describe('taskText (№944 п.2)', () => {
  it('parseSections: метки -> блоки, «Осталось шефу» первым; без меток - null', () => {
    const s = parseSections('**Суть:** платит картой. **Сделано:** ключи. **Осталось шефу:** сменить пароль. **Осталось Claude:** проверить вход.');
    expect(s.map(x => x.label)).toEqual(['Осталось шефу', 'Суть', 'Сделано', 'Осталось Claude']);
    expect(s[0].text).toBe('сменить пароль.');
    expect(parseSections('Салон сам оплачивает тариф')).toBeNull();
    expect(parseSections('')).toBeNull();
    expect(parseSections(undefined)).toBeNull();
    expect(parseSections('вступление **Сделано:** x').map(x => x.label)).toEqual(['', 'Сделано']);
    expect(parseSections('**Суть:** a **Осталось шефу:**').map(x => x.label)).toEqual(['Суть']);
  });

  it('entryDate: дата в начале записи, неверная и далёкая - нет, декабрь в январе - прошлый год', () => {
    expect(entryDate('13.12: текст', NOW)).toBe(20261213);
    expect(entryDate('**11.12 шеф:** да', NOW)).toBe(20261211);
    expect(entryDate('Запрос шефа 29.11', NOW)).toBe(20261129);
    expect(entryDate('Сравнение п.113; Rezneed', NOW)).toBeNull();
    expect(entryDate('45.13 ерунда', NOW)).toBeNull();
    expect(entryDate('x'.repeat(50) + ' 01.12', NOW)).toBeNull();
    expect(entryDate('20.12', new Date(2027, 0, 5))).toBe(20261220);
    expect(entryDate('03.01.2027 x', NOW)).toBe(20270103);
  });

  it('splitEntries: новые сверху, запись без даты - при предыдущей, одна запись - как есть', () => {
    const v = 'Запрос 29.11 · 22.11: перенос · без даты · 13.12: переписано · 03.12: заморожено';
    expect(splitEntries(v, NOW)).toEqual(['13.12: переписано', '03.12: заморожено', 'Запрос 29.11', '22.11: перенос', 'без даты']);
    expect(splitEntries('одна запись', NOW)).toEqual(['одна запись']);
    expect(splitEntries('', NOW)).toEqual([]);
  });

  it('boldParts: **x** -> жирный, остальное как есть', () => {
    expect(boldParts('a **b** c')).toEqual([{ text: 'a ', bold: false }, { text: 'b', bold: true }, { text: ' c', bold: false }]);
    expect(boldParts('без звёзд')).toEqual([{ text: 'без звёзд', bold: false }]);
    expect(boldParts('**незакрыт')).toEqual([{ text: '**незакрыт', bold: false }]);
  });
});
