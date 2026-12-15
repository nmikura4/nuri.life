// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { safeStorage } from './safeStorage';
import { clearAccountStorage } from './accountStorage';

// N48: строки из localStorage читаются как значения; подсказки операций стираются при выходе
describe('safeStorage (N48)', () => {
  beforeEach(() => localStorage.clear());

  it('сохранённое false читается как false, «true» как true, мусор - запасное', () => {
    safeStorage.setItem('c', false);
    expect(safeStorage.getBool('c', true)).toBe(false);
    safeStorage.setItem('c', true);
    expect(safeStorage.getBool('c', false)).toBe(true);
    localStorage.setItem('c', 'yes');
    expect(safeStorage.getBool('c', false)).toBe(false);
    expect(safeStorage.getBool('none', true)).toBe(true);
  });

  it('период 12 читается числом 12; чужое значение - запасное', () => {
    safeStorage.setItem('p', 12);
    expect(safeStorage.getChoice('p', [6, 12], 6)).toBe(12);
    localStorage.setItem('p', '999');
    expect(safeStorage.getChoice('p', [6, 12], 6)).toBe(6);
    expect(safeStorage.getChoice('none', [6, 12], 6)).toBe(6);
  });

  it('выход стирает подсказки операций и аватар, а тему и настройки вида оставляет', () => {
    ['lastTxDate', 'lastTxType', 'lastTxCatId', 'lastTxCounterparty', 'lastTxPaymentMethod', 'nuri_avatar', 'nuri_acct:u1:lastTx', 'nuri_acct:u1:avatar', 'nuri_theme']
      .forEach(k => localStorage.setItem(k, 'x'));
    clearAccountStorage();
    expect(Object.keys(localStorage)).toEqual(['nuri_theme']);
  });
});
