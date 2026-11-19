import { describe, it, expect } from 'vitest';
import { computeFinanceStats } from './financeStats';

const categories = [{ id: 'food', name: 'Еда' }, { id: 'taxi', name: 'Такси' }];

describe('computeFinanceStats', () => {
  it('итоги месяца и диаграмма расходов по категориям', () => {
    const month = [
      { type: 'income', amount: 1000, paymentMethod: 'card' },
      { type: 'expense', amount: '30', categoryId: 'food' },
      { type: 'expense', amount: 50, categoryId: 'taxi' },
      { type: 'expense', amount: 20, categoryId: 'food' },
      { type: 'expense', amount: 5, categoryId: 'unknown' },
    ];
    const s = computeFinanceStats({ transactions: month, categories });
    expect(s.income).toBe(1000);
    expect(s.expense).toBe(105);
    expect(s.monthCashflow).toBe(895);
    expect(s.chartData).toEqual([
      { name: 'Еда', value: 50 },
      { name: 'Такси', value: 50 },
      { name: 'Uncategorized', value: 5 },
    ]);
    expect(s.categorySpending).toEqual({ food: 50, taxi: 50, unknown: 5 });
  });

  it('балансы карты и наличных — по всей истории со стартовыми остатками', () => {
    const all = [
      { type: 'income', amount: 500, paymentMethod: 'card' },
      { type: 'expense', amount: 100, paymentMethod: 'cash' },
      { type: 'income', amount: 40, paymentMethod: 'cash' },
      { type: 'expense', amount: 60 },
    ];
    const s = computeFinanceStats({ transactions: [], allTransactions: all, categories, initialCardBalance: '200', initialCashBalance: 100 });
    expect(s.cardBalance).toBe(200 + 500 - 60);
    expect(s.cashBalance).toBe(100 + 40 - 100);
    expect(s.balance).toBe(s.cardBalance + s.cashBalance);
  });

  it('старый общий initialBalance используется как старт карты', () => {
    const s = computeFinanceStats({ transactions: [], categories, initialBalance: 300 });
    expect(s.cardStart).toBe(300);
    expect(s.balance).toBe(300);
  });

  it('без данных — нули', () => {
    const s = computeFinanceStats({});
    expect(s).toMatchObject({ income: 0, expense: 0, balance: 0, chartData: [] });
  });
});
