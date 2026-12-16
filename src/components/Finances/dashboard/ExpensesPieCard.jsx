import { useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend, Sector } from 'recharts';
import GlassCard from '../../UI/GlassCard';
import ChartTooltip from './ChartTooltip';
import { tr } from '../../../i18n';

const COLORS = [
  '#6e819a', // Slate blue
  '#c4a77d', // Sand
  '#8c6f5a', // Clay
  '#8fa596', // Sage
  '#a3889f', // Mauve
  '#5c6b7a', // Deep slate
  '#d4b88f', // Wheat
  '#7f9bab', // Steel sky
  '#b08470', // Muted terracotta
  '#9aa37a', // Olive
  '#786a8a', // Dusk
  '#c9967a', // Apricot
  '#5f8a86', // Muted teal
  '#a06b6b'  // Rosewood
];

const renderActiveShape = (props) => {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
  return (
    <g>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius - 3}
        outerRadius={outerRadius + 6}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        style={{ filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.2))', transition: 'all 0.2s ease' }}
      />
    </g>
  );
};

/** Круговая диаграмма расходов месяца по категориям; наведение на сектор или легенду выделяет категорию. */
const ExpensesPieCard = ({ chartData, totalChartExpense, formatMoney, isSmallScreen }) => {
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(null);

  const renderCustomLegend = () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 12px', paddingTop: '12px' }}>
      {chartData.map((catData, index) => {
        const isHovered = activeCategoryIndex === index;
        const isOtherHovered = activeCategoryIndex !== null && !isHovered;
        const color = COLORS[index % COLORS.length];
        const percent = totalChartExpense > 0 ? Math.round((catData.value / totalChartExpense) * 100) : 0;

        return (
          <div
            key={`legend-${catData.name}-${index}`}
            onMouseEnter={() => setActiveCategoryIndex(index)}
            onMouseLeave={() => setActiveCategoryIndex(null)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              opacity: isOtherHovered ? 0.4 : 1,
              transform: isHovered ? 'scale(1.05)' : 'scale(1)',
              padding: '4px 10px',
              borderRadius: '12px',
              background: isHovered ? 'var(--item-bg)' : 'transparent',
              boxShadow: isHovered ? 'var(--shadow-soft)' : 'none',
              transition: 'all 0.2s ease',
              userSelect: 'none'
            }}
          >
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: color,
                display: 'inline-block',
                flexShrink: 0
              }}
            />
            <span style={{ 
              fontSize: '13px', 
              fontWeight: isHovered ? 700 : 500, 
              color: isHovered ? 'var(--text-main)' : 'var(--text-muted)',
              transition: 'color 0.2s ease'
            }}>
              {catData.name} {percent > 0 && <span style={{ opacity: 0.75, fontSize: '11px', marginLeft: '2px' }}>({percent}%)</span>}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <GlassCard style={{ padding: isSmallScreen ? '16px 12px' : '20px', minHeight: '300px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '20px', padding: isSmallScreen ? '0 6px' : '0' }}>{tr('Expenses by Category')}</h3>
      {chartData.length > 0 ? (
        <div style={{ flex: 1, width: '100%', minHeight: isSmallScreen ? '260px' : '250px', minWidth: 0 }}>
          <ResponsiveContainer width="100%" height={isSmallScreen ? 260 : 250}>
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={isSmallScreen ? 38 : 60}
                outerRadius={isSmallScreen ? 64 : 90}
                paddingAngle={4}
                dataKey="value"
                nameKey="name"
                stroke="none"
                activeIndex={activeCategoryIndex !== null ? activeCategoryIndex : undefined}
                activeShape={renderActiveShape}
                onMouseEnter={(_, index) => setActiveCategoryIndex(index)}
                onMouseLeave={() => setActiveCategoryIndex(null)}
              >
                {chartData.map((entry, index) => {
                  const isHovered = activeCategoryIndex === index;
                  const isOtherHovered = activeCategoryIndex !== null && !isHovered;
                  return (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={COLORS[index % COLORS.length]} 
                      opacity={isOtherHovered ? 0.35 : 1}
                      style={{ transition: 'opacity 0.2s ease', cursor: 'pointer' }}
                    />
                  );
                })}
              </Pie>
              <RechartsTooltip content={<ChartTooltip totalChartExpense={totalChartExpense} formatMoney={formatMoney} />} />
              <Legend content={renderCustomLegend} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
          {tr('No expense data for this month.')}
        </div>
      )}
    </GlassCard>
  );
};

export default ExpensesPieCard;
