import { useState, useRef, useEffect } from 'react';
import { useChangedDuringRender } from '../../hooks/useChangedDuringRender';
import GlassCard from './GlassCard';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import './UI.css';
import { tr, trDate, trMonth } from '../../i18n';

const CustomDatePicker = ({ 
  value, 
  onChange, 
  enableTime = false, 
  startTimeValue = '', 
  onStartTimeChange = null,
  timeValue = '', 
  onTimeChange = null, 
  alignRight = false,
  placeholder = tr('Select a date...'),
  defaultMonth = '',
  clearable = true,
  showCalendarIcon = false,
  center = false,
  style = {},
  innerStyle = {}
}) => {
  const isCentered = center || innerStyle?.textAlign === 'center';
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState('bottom');
  const containerRef = useRef(null);

  const getInitialYearMonth = () => {
    if (value) {
      const d = new Date(value + 'T12:00:00');
      if (!isNaN(d.getTime())) return { y: d.getFullYear(), m: d.getMonth() };
    }
    if (defaultMonth && defaultMonth.includes('-')) {
      const [y, m] = defaultMonth.split('-').map(Number);
      if (y && m) return { y, m: m - 1 };
    }
    const today = new Date();
    return { y: today.getFullYear(), m: today.getMonth() };
  };

  const initial = getInitialYearMonth();
  const [displayYear, setDisplayYear] = useState(initial.y);
  const [displayMonth, setDisplayMonth] = useState(initial.m);

  const pickerInitChanged = useChangedDuringRender([value, defaultMonth, isOpen]);
  if (pickerInitChanged) {
    if (value) {
      const d = new Date(value + 'T12:00:00');
      if (!isNaN(d.getTime())) {
        setDisplayYear(d.getFullYear());
        setDisplayMonth(d.getMonth());
      }
    } else if (defaultMonth && defaultMonth.includes('-')) {
      const [y, m] = defaultMonth.split('-').map(Number);
      if (y && m) {
        setDisplayYear(y);
        setDisplayMonth(m - 1);
      }
    }
  }

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom - 16;
        const spaceAbove = rect.top - 16;
        if (spaceBelow < 320 && spaceAbove > spaceBelow) {
          setPlacement('top');
        } else {
          setPlacement('bottom');
        }
      }
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const monthName = trMonth(new Date(displayYear, displayMonth), 'long', 'default');

  const goToPrevMonth = (e) => {
    e.preventDefault();
    if (displayMonth === 0) {
      setDisplayMonth(11);
      setDisplayYear(prev => prev - 1);
    } else {
      setDisplayMonth(prev => prev - 1);
    }
  };
  
  const goToNextMonth = (e) => {
    e.preventDefault();
    if (displayMonth === 11) {
      setDisplayMonth(0);
      setDisplayYear(prev => prev + 1);
    } else {
      setDisplayMonth(prev => prev + 1);
    }
  };

  const handleSelectDate = (d) => {
    const y = displayYear;
    const m = String(displayMonth + 1).padStart(2, '0');
    const day = String(d).padStart(2, '0');
    onChange(`${y}-${m}-${day}`);
    setIsOpen(false);
  };

  const daysInMonth = new Date(displayYear, displayMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(displayYear, displayMonth, 1).getDay();
  const emptySlots = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

  const formatTimeRangeText = () => {
    if (!enableTime) return '';
    if (timeValue) return `, ${timeValue}`;
    if (startTimeValue) return `, ${startTimeValue}`;
    return '';
  };

  const displayValue = value 
    ? trDate(new Date(value + 'T12:00:00'), { day: 'numeric', month: 'short', year: 'numeric' }, 'en-GB') + formatTimeRangeText()
    : (formatTimeRangeText() ? tr('No date') + formatTimeRangeText() : placeholder);
  const canClear = clearable && !!(value || formatTimeRangeText());

  const justFocusedRef = useRef(false);

  const handleTimeFocus = (e, currentValue, defaultVal, onChange) => {
    if (!currentValue && onChange) {
      onChange(defaultVal);
    }
    justFocusedRef.current = true;
    const input = e.target;
    setTimeout(() => {
      if (input) {
        input.setSelectionRange(0, 0);
      }
    }, 10);
    setTimeout(() => {
      justFocusedRef.current = false;
    }, 300);
  };

  const handleTimeClick = (e) => {
    if (justFocusedRef.current) {
      e.target.setSelectionRange(0, 0);
    }
  };

  const handleTimeKeyDown = (e, val, defaultVal, onChange) => {
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      const input = e.target;
      let start = input.selectionStart;

      if (start === 2) {
        start = 3;
      }

      let current = (val && val.length === 5 && val.includes(':')) ? val : defaultVal;
      let chars = current.split('');

      if (start < 5) {
        chars[start] = e.key;
        chars[2] = ':';
        const newVal = chars.join('');
        if (onChange) onChange(newVal);

        const nextPos = (start === 1) ? 3 : Math.min(start + 1, 5);
        setTimeout(() => {
          if (input) input.setSelectionRange(nextPos, nextPos);
        }, 0);
      }
    } else if (e.key === 'Backspace') {
      const input = e.target;
      let start = input.selectionStart;
      let end = input.selectionEnd;

      if (start === end && start > 0) {
        e.preventDefault();
        const prevPos = (start === 3) ? 1 : start - 1;
        let current = (val && val.length === 5 && val.includes(':')) ? val : defaultVal;
        let chars = current.split('');
        chars[prevPos] = '0';
        chars[2] = ':';
        const newVal = chars.join('');
        if (onChange) onChange(newVal);
        setTimeout(() => {
          if (input) input.setSelectionRange(prevPos, prevPos);
        }, 0);
      }
    }
  };

  const handleTimeBlur = (rawVal, callback) => {
    if (!rawVal || !callback) return;
    let h, m;
    if (!rawVal.includes(':') && rawVal.length > 2) {
      h = parseInt(rawVal.substring(0, 2), 10);
      m = parseInt(rawVal.substring(2, 4), 10);
    } else {
      let parts = rawVal.split(':');
      h = parseInt(parts[0] || '0', 10);
      m = parseInt(parts[1] || '0', 10);
    }
    if (isNaN(h)) h = 0;
    if (isNaN(m)) m = 0;
    if (h > 23) h = 23;
    if (m > 59) m = 59;
    const formatted = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    callback(formatted);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', ...style }}>
      <div 
        className="neu-input" 
        onClick={() => setIsOpen(!isOpen)}
        style={{ 
          display: 'flex', 
          justifyContent: isCentered ? 'center' : 'space-between', 
          alignItems: 'center', 
          cursor: 'pointer',
          width: '100%',
          boxSizing: 'border-box',
          position: isCentered ? 'relative' : 'static',
          gap: isCentered ? '0' : '8px',
          ...innerStyle
        }}
      >
        <span style={{ 
          overflow: 'hidden', 
          textOverflow: 'ellipsis', 
          whiteSpace: 'nowrap',
          color: value ? 'var(--text-main)' : 'var(--text-muted)',
          fontSize: innerStyle.fontSize || 'inherit',
          fontWeight: value ? 600 : 500,
          textAlign: isCentered ? 'center' : (innerStyle.textAlign || 'inherit'),
          width: isCentered ? '100%' : 'auto',
          paddingLeft: isCentered && canClear ? '10px' : '0',
          paddingRight: isCentered && canClear ? '10px' : '0'
        }}>
          {displayValue}
        </span>
        {(showCalendarIcon || canClear) && (
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '4px', 
            flexShrink: 0,
            ...(isCentered ? {
              position: 'absolute',
              right: '6px',
              top: '50%',
              transform: 'translateY(-50%)'
            } : {})
          }}>
            {canClear && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                  // время без даты не имеет смысла - снимается вместе с ней (N66)
                  if (enableTime) { onStartTimeChange?.(''); onTimeChange?.(''); }
                }}
                style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                title={tr('Reset date')}
              >
                <X size={14} />
              </span>
            )}
            {showCalendarIcon && <Calendar size={16} color="var(--text-muted)" />}
          </div>
        )}
      </div>

      {isOpen && (
        <GlassCard style={{ 
          position: 'absolute', 
          ...(placement === 'top' ? { bottom: 'calc(100% + 8px)' } : { top: 'calc(100% + 8px)' }),
          ...(alignRight ? { right: 0 } : { left: 0 }),
          width: '300px', 
          maxWidth: 'calc(100vw - 32px)',
          padding: '18px', 
          zIndex: 150,
          boxShadow: 'var(--shadow-card)',
          background: 'var(--solid-card-bg)',
          borderRadius: '16px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <button onClick={goToPrevMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-main)' }}>
              <ChevronLeft size={18} />
            </button>
            <h3 style={{ fontSize: '15px', fontWeight: 700 }}>{monthName} {displayYear}</h3>
            <button onClick={goToNextMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-main)' }}>
              <ChevronRight size={18} />
            </button>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
            {[tr('Mo'), tr('Tu'), tr('We'), tr('Th'), tr('Fr'), tr('Sa'), tr('Su')].map((d, i) => <div key={i} style={{color: 'var(--text-muted)'}}>{d}</div>)}
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center', fontSize: '13px' }}>
            {Array.from({ length: emptySlots }, (_, i) => <div key={`empty-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const d = i + 1;
              const yStr = String(displayYear);
              const mStr = String(displayMonth + 1).padStart(2, '0');
              const dStr = String(d).padStart(2, '0');
              const currentDateStr = `${yStr}-${mStr}-${dStr}`;
              const isSelected = value === currentDateStr;
              
              const today = new Date();
              const isToday = displayYear === today.getFullYear() && displayMonth === today.getMonth() && d === today.getDate();

              return (
                <div 
                  key={d} 
                  onClick={() => handleSelectDate(d)}
                  style={{
                    padding: '6px 0',
                    borderRadius: '8px',
                    background: isSelected ? 'var(--btn-solid-bg)' : (isToday ? 'var(--card-bg)' : 'transparent'),
                    color: isSelected ? '#fff' : 'var(--text-main)',
                    boxShadow: isSelected ? 'var(--shadow-soft)' : (isToday ? 'var(--shadow-inner)' : 'none'),
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease',
                    fontWeight: isSelected || isToday ? 700 : 500
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.background = 'var(--item-bg-hover)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.background = isToday ? 'var(--card-bg)' : 'transparent';
                    }
                  }}
                >
                  <span style={{ color: isToday && !isSelected ? 'var(--text-coral)' : 'inherit' }}>
                    {d}
                  </span>
                </div>
              );
            })}
          </div>

          {enableTime && (
            <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {/* Start Time */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                    <Clock size={12} style={{ color: 'var(--text-blue)' }} />
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>{tr('Start')}</span>
                  </div>
                  <input 
                    type="text" 
                    placeholder="16:00"
                    value={startTimeValue || ''} 
                    onFocus={(e) => handleTimeFocus(e, startTimeValue, '16:00', onStartTimeChange)}
                    onClick={handleTimeClick}
                    onKeyDown={(e) => handleTimeKeyDown(e, startTimeValue, '16:00', onStartTimeChange)}
                    onChange={(e) => {
                      let val = e.target.value.replace(/[^\d:]/g, '');
                      if (val.length === 2 && !val.includes(':') && (startTimeValue || '').length < 2) {
                        val += ':';
                      }
                      if (onStartTimeChange) onStartTimeChange(val);
                    }}
                    onBlur={(e) => handleTimeBlur(e.target.value, onStartTimeChange)}
                    className="neu-input"
                    style={{ width: '100%', padding: '6px 8px', fontSize: '13px', textAlign: 'center', boxSizing: 'border-box' }}
                    maxLength="5"
                  />
                </div>

                {/* End Time / Deadline */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                    <Clock size={12} style={{ color: 'var(--text-coral)' }} />
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>{tr('Deadline')}</span>
                  </div>
                  <input 
                    type="text" 
                    placeholder="18:00"
                    value={timeValue || ''} 
                    onFocus={(e) => handleTimeFocus(e, timeValue, '18:00', onTimeChange)}
                    onClick={handleTimeClick}
                    onKeyDown={(e) => handleTimeKeyDown(e, timeValue, '18:00', onTimeChange)}
                    onChange={(e) => {
                      let val = e.target.value.replace(/[^\d:]/g, '');
                      if (val.length === 2 && !val.includes(':') && (timeValue || '').length < 2) {
                        val += ':';
                      }
                      if (onTimeChange) onTimeChange(val);
                    }}
                    onBlur={(e) => handleTimeBlur(e.target.value, onTimeChange)}
                    className="neu-input"
                    style={{ width: '100%', padding: '6px 8px', fontSize: '13px', textAlign: 'center', boxSizing: 'border-box' }}
                    maxLength="5"
                  />
                </div>
              </div>
            </div>
          )}
        </GlassCard>
      )}
    </div>
  );
};

export default CustomDatePicker;
