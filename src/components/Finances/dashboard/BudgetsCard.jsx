import GlassCard from '../../UI/GlassCard';
import { tr } from '../../../i18n';

/** Траты месяца против бюджета по каждой категории расходов, у которой бюджет задан. */
const BudgetsCard = ({ categories, categorySpending, formatMoney }) => {
  const categoriesWithBudgets = categories ? categories.filter(c => c.type === 'expense' && c.budget > 0) : [];
  if (categoriesWithBudgets.length === 0) return null;

  return (
    <GlassCard style={{ padding: '24px', display: 'flex', flexDirection: 'column', height: '350px', overflowY: 'auto' }}>
      <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '20px' }}>{tr('Budget Tracking')}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {categoriesWithBudgets.map(cat => {
          const spent = categorySpending[cat.id] || 0;
          const budget = cat.budget;
          const percent = Math.min(100, Math.round((spent / budget) * 100));
          
          let progressColor = 'var(--accent-green)';
          if (percent >= 100) progressColor = 'var(--accent-coral)';
          else if (percent >= 80) progressColor = 'var(--accent-yellow)';

          return (
            <div key={cat.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '14px' }}>
                <span style={{ fontWeight: 600 }}>{cat.name}</span>
                <span style={{ color: 'var(--text-muted)' }}>
                  <span style={{ color: percent >= 100 ? 'var(--text-coral)' : 'inherit' }}>{formatMoney(spent)}</span> / {formatMoney(budget)}
                </span>
              </div>
              <div style={{ height: '8px', background: 'var(--card-border)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ 
                  height: '100%', 
                  width: `${percent}%`, 
                  background: progressColor,
                  borderRadius: '4px',
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
};

export default BudgetsCard;
