import { useState, useRef, useEffect } from 'react';
import GlassCard from './GlassCard';
import { Calendar } from 'lucide-react';
import './UI.css';
import { tr, trMark } from '../../i18n';

const MONTHS = [trMark('Jan'), trMark('Feb'), trMark('Mar'), trMark('Apr'), trMark('May'), trMark('Jun'), trMark('Jul'), trMark('Aug'), trMark('Sep'), trMark('Oct'), trMark('Nov'), trMark('Dec')];
const FULL_MONTHS = [trMark('January'), trMark('February'), trMark('March'), trMark('April'), trMark('May'), trMark('June'), trMark('July'), trMark('August'), trMark('September'), trMark('October'), trMark('November'), trMark('December')];

const CustomMonthPicker = ({ value, onChange, style = {}, inputStyle = {} }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // value is YYYY-MM
  const initialYear = value ? parseInt(value.split('-')[0], 10) : new Date().getFullYear();
  const [displayYear] = useState(initialYear);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleSelectMonth = (monthIndex) => {
    const m = String(monthIndex + 1).padStart(2, '0');
    onChange(`${displayYear}-${m}`);
    setIsOpen(false);
  };

  const handleThisMonth = () => {
    const d = new Date();
    onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
  };

  const displayValue = value 
    ? `${tr(FULL_MONTHS[parseInt(value.split('-')[1], 10) - 1])} ${value.split('-')[0]}`
    : tr('Select Month');

  const selectedYear = value ? parseInt(value.split('-')[0], 10) : null;
  const selectedMonth = value ? parseInt(value.split('-')[1], 10) - 1 : null;

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '200px', ...style }}>
      <button type="button" aria-expanded={isOpen}
        className="neu-input picker-trigger"
        onClick={() => setIsOpen(!isOpen)}
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          cursor: 'pointer',
          width: '100%',
          height: '40px',
          padding: '0 12px',
          gap: '8px',
          boxSizing: 'border-box',
          ...inputStyle
        }}
      >
        <span>{displayValue}</span>
        <Calendar size={16} color="var(--text-muted)" />
      </button>

      {isOpen && (
        <GlassCard className="picker-panel month-picker-panel">
          <div style={{ background: 'var(--item-bg-hover)', padding: '8px 12px', borderRadius: '8px', marginBottom: '15px', fontWeight: 600, fontSize: '15px' }}>
            {displayYear}
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', textAlign: 'center', marginBottom: '20px' }}>
            {MONTHS.map((m, i) => {
              const isSelected = selectedYear === displayYear && selectedMonth === i;
              return (
                <button
                  key={m}
                  type="button"
                  className={`picker-cell ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleSelectMonth(i)}
                >
                  {tr(m)}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button onClick={handleClear} style={{ background: 'none', border: 'none', color: 'var(--text-blue)', cursor: 'pointer', fontSize: '14px' }}>{tr('Clear')}</button>
            <button onClick={handleThisMonth} style={{ background: 'none', border: 'none', color: 'var(--text-blue)', cursor: 'pointer', fontSize: '14px' }}>{tr('This month')}</button>
          </div>
        </GlassCard>
      )}
    </div>
  );
};

export default CustomMonthPicker;
