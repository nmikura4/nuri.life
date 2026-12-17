import { useMemo, useState, useEffect } from 'react';
import { useFinance } from './financeContext';
import safeStorage from '../../utils/safeStorage';
import { computeFinanceStats } from '../../utils/financeStats';
import { makeFormatMoney } from './dashboard/formatMoney';
import RecurringDueBanner from './dashboard/RecurringDueBanner';
import BalanceColumn from './dashboard/BalanceColumn';
import ExpensesPieCard from './dashboard/ExpensesPieCard';
import TrendsCard from './dashboard/TrendsCard';
import BudgetsCard from './dashboard/BudgetsCard';
import InitialBalanceModal from './dashboard/InitialBalanceModal';
import { useAccess } from '../../context/AccessContext';

/** Верх страницы финансов: повторы к проведению, остатки и итоги месяца, диаграммы, бюджеты. */
const FinancesDashboard = () => {
  const {
    transactions,
    allTransactions,
    allMonthTransactions,
    categories,
    currency,
    initialBalance = 0,
    initialCardBalance,
    initialCashBalance,
    updateInitialBalances,
    processRecurring
  } = useFinance();
  const [isSmallScreen, setIsSmallScreen] = useState(() => typeof window !== 'undefined' && window.innerWidth < 520);
  const { canEdit, isGuest } = useAccess('finances');
  const [isInitialModalOpen, setIsInitialModalOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsSmallScreen(window.innerWidth < 520);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [isTrendsCollapsed, setIsTrendsCollapsed] = useState(() => {
    return safeStorage.getBool('finances_trends_collapsed', false);
  });

  const toggleTrendsCollapsed = () => {
    setIsTrendsCollapsed(prev => {
      const next = !prev;
      safeStorage.setItem('finances_trends_collapsed', next);
      return next;
    });
  };

  const formatMoney = makeFormatMoney(currency);

  const stats = useMemo(() => computeFinanceStats({
    transactions, allMonthTransactions, allTransactions, categories, initialBalance, initialCardBalance, initialCashBalance,
  }), [allMonthTransactions, allTransactions, transactions, categories, initialBalance, initialCardBalance, initialCashBalance]);
  const totalChartExpense = stats.chartData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: isTrendsCollapsed ? '16px' : '24px',
      marginBottom: isTrendsCollapsed ? '-14px' : '-6px',
      transition: 'all 0.3s ease'
    }}>
      {canEdit && <RecurringDueBanner allTransactions={allTransactions} onProcessRecurring={processRecurring} />}

      {/* Main Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '30px' }}>
        <BalanceColumn
          stats={stats}
          formatMoney={formatMoney}
          isSmallScreen={isSmallScreen}
          onOpenInitialBalance={isGuest ? undefined : () => setIsInitialModalOpen(true)}
        />
        <ExpensesPieCard
          chartData={stats.chartData}
          totalChartExpense={totalChartExpense}
          formatMoney={formatMoney}
          isSmallScreen={isSmallScreen}
        />
      </div>

      {/* Row 2: Trend Chart and Budgets */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 350px), 1fr))', gap: '30px', alignItems: 'start' }}>
        <TrendsCard
          allTransactions={allTransactions}
          totalChartExpense={totalChartExpense}
          formatMoney={formatMoney}
          isSmallScreen={isSmallScreen}
          isCollapsed={isTrendsCollapsed}
          onToggleCollapsed={toggleTrendsCollapsed}
        />
        <BudgetsCard categories={categories} categorySpending={stats.categorySpending} formatMoney={formatMoney} />
      </div>

      {isInitialModalOpen && (
        <InitialBalanceModal
          initialBalance={initialBalance}
          initialCardBalance={initialCardBalance}
          initialCashBalance={initialCashBalance}
          currency={currency}
          updateInitialBalances={updateInitialBalances}
          onClose={() => setIsInitialModalOpen(false)}
        />
      )}

    </div>
  );
};

export default FinancesDashboard;
