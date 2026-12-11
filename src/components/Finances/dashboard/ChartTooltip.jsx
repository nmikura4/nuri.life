// Отдельный компонент, а не функция внутри панели: компонент, созданный при каждом рендере, сбрасывает своё состояние
const ChartTooltip = ({ active, payload, label, totalChartExpense = 0, formatMoney }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{ 
        background: 'var(--solid-card-bg)', 
        border: '1px solid var(--card-border)', 
        borderRadius: '16px', 
        padding: '12px 16px', 
        boxShadow: 'var(--shadow-modal)' 
      }}>
        {label && <p style={{ margin: '0 0 8px 0', fontWeight: 700, fontSize: '14px', color: 'var(--text-main)' }}>{label}</p>}
        {payload.map((entry, index) => {
          const pct = totalChartExpense > 0 ? Math.round((Number(entry.value) / totalChartExpense) * 100) : 0;
          const color = entry.payload?.fill || entry.color || 'var(--text-main)';
          return (
            <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0', fontSize: '13px', fontWeight: 700, color }}>
              {entry.name}: {formatMoney(entry.value)} {pct > 0 && `(${pct}%)`}
            </div>
          );
        })}
      </div>
    );
  }
  return null;
};

export default ChartTooltip;
