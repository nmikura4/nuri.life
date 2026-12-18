import { useMemo, useState } from 'react';
import { ResponsiveContainer, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { ChevronDown, ChevronUp } from 'lucide-react';
import GlassCard from '../../UI/GlassCard';
import safeStorage from '../../../utils/safeStorage';
import ChartTooltip from './ChartTooltip';
import { tr, trMonth } from '../../../i18n';

const PeriodButton = ({ value, label, trendsPeriod, isCollapsed, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(value)}
    style={{
      padding: isCollapsed ? '2px 8px' : '4px 10px',
      borderRadius: '12px',
      border: 'none',
      cursor: 'pointer',
      background: trendsPeriod === value ? 'var(--trends-period-bg, var(--btn-solid-bg))' : 'transparent',
      fontWeight: trendsPeriod === value ? 700 : 500,
      fontSize: isCollapsed ? '11px' : '12px',
      color: trendsPeriod === value ? 'var(--trends-period-ink, var(--btn-solid-fg))' : 'var(--text-muted)',
      boxShadow: trendsPeriod === value ? 'var(--shadow-soft)' : 'none',
      transition: 'all 0.2s ease'
    }}
  >
    {label}
  </button>
);

/**
 * Доход и расход по месяцам за 6 или 12 месяцев. Период и свёрнутость запоминаются в localStorage;
 * свёрнутость хранит родитель — от неё зависят отступы всей панели.
 */
const TrendsCard = ({ allTransactions, totalChartExpense, formatMoney, isSmallScreen, isCollapsed, onToggleCollapsed }) => {
  const [trendsPeriod, setTrendsPeriod] = useState(() => {
    return safeStorage.getChoice('finances_trends_period', [6, 12], 6);
  });

  const handlePeriodChange = (period) => {
    setTrendsPeriod(period);
    safeStorage.setItem('finances_trends_period', period);
  };

  const trendsData = useMemo(() => {
    const monthsMap = {};
    const today = new Date();
    const count = Number(trendsPeriod) || 6;
    
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = trMonth(d, 'short');
      monthsMap[key] = { name: label, Income: 0, Expenses: 0, sortKey: key };
    }

    if (allTransactions) {
      allTransactions.forEach(t => {
        const txMonth = t.date?.substring(0, 7);
        if (monthsMap[txMonth]) {
          if (t.type === 'income') monthsMap[txMonth].Income += Number(t.amount) || 0;
          else monthsMap[txMonth].Expenses += Number(t.amount) || 0;
        }
      });
    }

    return Object.values(monthsMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [allTransactions, trendsPeriod]);

  return (
    <GlassCard className="finance-trends" style={{
      padding: isCollapsed ? (isSmallScreen ? '6px 14px' : '8px 24px') : (isSmallScreen ? '16px' : '24px'), 
      display: 'flex', 
      flexDirection: 'column', 
      justifyContent: isCollapsed ? 'center' : 'flex-start',
      minHeight: isCollapsed ? undefined : (isSmallScreen ? '290px' : '350px'),
      minWidth: 0, 
      transition: 'all 0.3s ease' 
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isCollapsed ? '0' : '20px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: isCollapsed ? '13.5px' : '15px', fontWeight: 600, margin: 0, transition: 'font-size 0.2s ease' }}>
            {trendsPeriod === 12 ? tr('1-Year Trends') : tr('6-Month Trends')}
          </h3>
          <div style={{ display: 'flex', gap: '3px', background: 'var(--item-bg)', padding: isCollapsed ? '2px' : '3px', borderRadius: '16px' }}>
            <PeriodButton value={6} label={tr('6M')} trendsPeriod={trendsPeriod} isCollapsed={isCollapsed} onChange={handlePeriodChange} />
            <PeriodButton value={12} label={tr('1Y')} trendsPeriod={trendsPeriod} isCollapsed={isCollapsed} onChange={handlePeriodChange} />
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleCollapsed}
          className="neu-icon-btn"
          style={{ width: isCollapsed ? '28px' : '32px', height: isCollapsed ? '28px' : '32px', borderRadius: '50%', color: 'var(--text-muted)' }}
          title={isCollapsed ? tr('Expand chart') : tr('Collapse chart')}
          aria-label={isCollapsed ? tr('Expand chart') : tr('Collapse chart')}
        >
          {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={16} />}
        </button>
      </div>

      {!isCollapsed && (
        <div style={{ flexShrink: 0, width: '100%', height: isSmallScreen ? '200px' : '240px', minWidth: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trendsData} margin={{ top: 10, right: 10, left: isSmallScreen ? -25 : -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--card-border)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} tickFormatter={(val) => val >= 1000 ? `${(val/1000).toFixed(0)}k` : val} />
              <RechartsTooltip 
                cursor={{ fill: 'var(--item-bg-hover)' }}
                content={<ChartTooltip totalChartExpense={totalChartExpense} formatMoney={formatMoney} />}
              />
              <Legend iconType="circle" wrapperStyle={{ left: 0, width: '100%', paddingTop: '10px', fontSize: '13px' }}
                formatter={(name, item) => <span style={{ color: item.dataKey === 'Income' ? 'var(--text-blue)' : 'var(--text-coral)' }}>{name}</span>} />
              <Bar dataKey="Income" name={tr('Income')} fill="var(--accent-blue)" radius={[4, 4, 0, 0]} maxBarSize={trendsPeriod === 12 ? 24 : 40} />
              <Bar dataKey="Expenses" name={tr('Expenses')} fill="var(--accent-coral)" radius={[4, 4, 0, 0]} maxBarSize={trendsPeriod === 12 ? 24 : 40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </GlassCard>
  );
};

export default TrendsCard;
