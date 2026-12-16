import { tr } from '../i18n';

/**
 * Итоги финансов (вынесено из FinancesDashboard.jsx).
 * Доходы/расходы и диаграмма — по транзакциям месяца; балансы карты и наличных — по всей истории плюс стартовые остатки.
 */
export const computeFinanceStats = ({ transactions = [], allMonthTransactions, allTransactions, categories = [], initialBalance, initialCardBalance, initialCashBalance }) => {
  let income = 0;
  let expense = 0;
  const expenseByCategory = {};
  const categorySpending = {};

  (allMonthTransactions || transactions).forEach(t => {
    const amount = Number(t.amount) || 0;
    if (t.type === 'income') {
      income += amount;
    } else {
      expense += amount;
      const catName = categories.find(c => c.id === t.categoryId)?.name || tr('Uncategorized');
      expenseByCategory[catName] = (expenseByCategory[catName] || 0) + amount;
      categorySpending[t.categoryId] = (categorySpending[t.categoryId] || 0) + amount;
    }
  });

  const chartData = Object.keys(expenseByCategory).map(name => ({
    name,
    value: expenseByCategory[name]
  })).sort((a, b) => b.value - a.value);

  // Cumulative balances including initial balances for card and cash
  let cardIncome = 0;
  let cardExpense = 0;
  let cashIncome = 0;
  let cashExpense = 0;

  const allTx = allTransactions && allTransactions.length > 0 ? allTransactions : (allMonthTransactions || transactions);
  allTx.forEach(t => {
    const amount = Number(t.amount) || 0;
    const isCash = t.paymentMethod === 'cash';
    if (t.type === 'income') {
      if (isCash) cashIncome += amount;
      else cardIncome += amount;
    } else {
      if (isCash) cashExpense += amount;
      else cardExpense += amount;
    }
  });

  const cardStart = initialCardBalance !== undefined 
    ? (Number(initialCardBalance) || 0) 
    : (Number(initialBalance) || 0);
  const cashStart = Number(initialCashBalance) || 0;

  const cardBalance = cardStart + cardIncome - cardExpense;
  const cashBalance = cashStart + cashIncome - cashExpense;
  const netBalance = cardBalance + cashBalance;

  return { 
    income, 
    expense, 
    balance: netBalance, 
    cardBalance,
    cashBalance,
    cardStart,
    cashStart,
    monthCashflow: income - expense, 
    chartData, 
    categorySpending 
  };
};
