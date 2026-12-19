import { useState, useMemo, useRef, useEffect, useReducer } from 'react';
import GlassCard from '../UI/GlassCard';
import CustomSelect from '../UI/CustomSelect';
import { X, ChevronLeft, ChevronRight, Eye, Play, Pause, RotateCcw } from 'lucide-react';
import { isTaskOnDate } from '../../utils/recurrence';
import { pomodoroReducer, WORK_SECONDS } from '../../utils/pomodoro';
import { tr, trDate, trMonth } from '../../i18n';

export const ProgressWidget = ({ tasks = [], statuses = [] }) => {
  const [timeframe, setTimeframe] = useState('day');

  const filteredTasks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    return tasks.filter(task => {
      if (!task.deadline) return false;
      
      if (timeframe === 'day') {
        return isTaskOnDate(task, todayStr);
      } 
      
      if (timeframe === 'week') {
        const weekRef = new Date(today.getTime());
        const day = weekRef.getDay();
        const diffToMonday = weekRef.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(weekRef);
        monday.setDate(diffToMonday);
        monday.setHours(0, 0, 0, 0);
        
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);

        for (let cur = new Date(monday); cur <= sunday; cur.setDate(cur.getDate() + 1)) {
          const curStr = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
          if (isTaskOnDate(task, curStr)) return true;
        }
        return false;
      }

      if (timeframe === 'month') {
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        for (let cur = new Date(firstDay); cur <= lastDay; cur.setDate(cur.getDate() + 1)) {
          const curStr = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
          if (isTaskOnDate(task, curStr)) return true;
        }
        return false;
      }

      return false;
    });
  }, [tasks, timeframe]);

  const totalTasks = filteredTasks.length;
  const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';
  const doneTasks = filteredTasks.filter(t => t.status === doneStatus).length;
  const progress = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);
  
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (progress / 100) * circumference;

  const [tooltip, setTooltip] = useState({ visible: false, text: '', x: 0, y: 0 });
  const widgetRef = useRef(null);

  const handleMouseMove = (e, text) => {
    if (!widgetRef.current) return;
    const rect = widgetRef.current.getBoundingClientRect();
    setTooltip({ visible: true, text, x: e.clientX - rect.left, y: e.clientY - rect.top });
  };
  const handleMouseLeave = () => setTooltip({ visible: false, text: '', x: 0, y: 0 });

  return (
    <GlassCard ref={widgetRef} className="responsive-card dashboard-widget-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center', height: '260px', width: '100%', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>{tr('Progress')}</h3>
        <div style={{ minWidth: '90px' }}>
          <CustomSelect 
            value={timeframe} 
            onChange={setTimeframe}
            style={{
              padding: '0',
              boxShadow: 'none',
              background: 'transparent'
            }}
            options={[
              { value: 'day', label: tr('Day') },
              { value: 'week', label: tr('Week') },
              { value: 'month', label: tr('Month') }
            ]}
          />
        </div>
      </div>
      
      <div style={{ position: 'relative', width: '110px', height: '110px', margin: 'auto 0' }}>
        <svg width="110" height="110" viewBox="0 0 120 120" style={{ transform: 'rotate(-90deg)' }}>
          <circle 
            cx="60" cy="60" r={radius} fill="none" stroke="var(--ring-track)" strokeWidth="10"
            style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
            onPointerMove={(e) => handleMouseMove(e, tr('Remaining: {n}', { n: totalTasks - doneTasks }))}
            onPointerLeave={handleMouseLeave}
          />
          <circle 
            cx="60" cy="60" r={radius} fill="none" stroke="var(--accent-coral)" strokeWidth="10" 
            strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" 
            style={{ transition: 'stroke-dashoffset 0.5s ease-in-out', cursor: 'pointer', pointerEvents: 'stroke' }}
            onPointerMove={(e) => handleMouseMove(e, tr('Completed: {n}', { n: doneTasks }))}
            onPointerLeave={handleMouseLeave}
          />
        </svg>
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', pointerEvents: 'none' }}>
          <span style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)' }}>{progress}%</span>
        </div>
      </div>
      
      <p style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>
        {totalTasks === 0 ? tr('No tasks for this period.') : (doneTasks === totalTasks ? tr('All done! Great job!') : tr('{n} tasks remaining.', { n: totalTasks - doneTasks }))}
      </p>

      {tooltip.visible && (
        <div style={{
          position: 'absolute',
          left: tooltip.x + 15,
          top: tooltip.y + 15,
          background: 'var(--card-bg)',
          WebkitBackdropFilter: 'blur(10px)',
          backdropFilter: 'blur(10px)',
          padding: '8px 12px',
          borderRadius: '12px',
          boxShadow: 'var(--shadow-card)',
          color: 'var(--text-main)',
          fontSize: '13px',
          fontWeight: 600,
          pointerEvents: 'none',
          zIndex: 10000,
          border: '1px solid var(--card-border)'
        }}>
          {tooltip.text}
        </div>
      )}
    </GlassCard>
  );
};

export const MiniCalendarWidget = ({ selectedDate, onSelectDate, tasks = [], statuses = [], onToggleCalendar }) => {
  const today = new Date();
  const [displayYear, setDisplayYear] = useState(today.getFullYear());
  const [displayMonth, setDisplayMonth] = useState(today.getMonth());
  
  const monthName = trMonth(new Date(displayYear, displayMonth), 'long');
  
  const goToPrevMonth = () => {
    if (displayMonth === 0) {
      setDisplayMonth(11);
      setDisplayYear(prev => prev - 1);
    } else {
      setDisplayMonth(prev => prev - 1);
    }
  };
  
  const goToNextMonth = () => {
    if (displayMonth === 11) {
      setDisplayMonth(0);
      setDisplayYear(prev => prev + 1);
    } else {
      setDisplayMonth(prev => prev + 1);
    }
  };

  const daysInMonth = new Date(displayYear, displayMonth + 1, 0).getDate();
  const daysArray = Array.from({ length: daysInMonth }, (_, i) => {
    return new Date(displayYear, displayMonth, i + 1, 12, 0, 0); 
  });

  const firstDayOfWeek = new Date(displayYear, displayMonth, 1).getDay();
  const emptySlots = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

  const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';

  const handleDateClick = (dateObj) => {
    if (selectedDate && selectedDate.toDateString() === dateObj.toDateString()) {
      onSelectDate(null);
    } else {
      onSelectDate(dateObj);
    }
  };

  return (
    <GlassCard className="responsive-card dashboard-widget-card classic-calendar-widget" style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', boxSizing: 'border-box' }}>
      <div className="classic-calendar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button onClick={goToPrevMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-main)', display: 'flex', alignItems: 'center', padding: '4px' }} aria-label={tr('Previous month')}>
            <ChevronLeft size={16} />
          </button>
          <h3 style={{ fontSize: '15px', fontWeight: 600, minWidth: '120px', textAlign: 'center' }}>{monthName} {displayYear}</h3>
          <button onClick={goToNextMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-main)', display: 'flex', alignItems: 'center', padding: '4px' }} aria-label={tr('Next month')}>
            <ChevronRight size={16} />
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {selectedDate && (
            <button onClick={() => onSelectDate(null)} style={{ display: 'flex', alignItems: 'center', background: 'var(--btn-danger-bg)', color: 'var(--btn-danger-fg)', border: 'none', padding: '4px 8px', borderRadius: '10px', fontSize: '11px', cursor: 'pointer', fontWeight: 600 }}>
              <X size={12} style={{ marginRight: '2px' }} /> {tr('Clear')}
            </button>
          )}
          <button onClick={onToggleCalendar} className="neu-btn" style={{ flexShrink: 0, width: 'max-content', height: '34px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap' }}>
            <Eye size={14} style={{ flexShrink: 0 }} /> {tr('View')}
          </button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center', fontSize: '11px', fontWeight: 600 }}>
        {[tr('M##mon'), tr('T##tue'), tr('W##wed'), tr('T##thu'), tr('F##fri'), tr('S##sat'), tr('S##sun')].map((d, i) => <div key={i} style={{color: 'var(--text-muted)', paddingBottom: '2px'}}>{d}</div>)}
        {Array.from({ length: emptySlots }, (_, i) => <div key={`empty-${i}`} />)}
        {daysArray.map((dateObj, i) => {
          const isSelected = selectedDate && selectedDate.toDateString() === dateObj.toDateString();
          const isToday = today.toDateString() === dateObj.toDateString();
          
          return (
            <div key={i} onClick={() => handleDateClick(dateObj)} className="classic-calendar-cell" style={{
              padding: '1px 0',
              borderRadius: '50%',
              background: isSelected ? 'var(--btn-solid-bg)' : (isToday ? 'var(--card-bg)' : 'transparent'),
              color: isSelected ? 'var(--btn-solid-fg)' : 'var(--text-main)',
              boxShadow: isSelected ? 'var(--shadow-soft)' : (isToday ? 'var(--shadow-inner)' : 'none'),
              cursor: 'pointer',
              border: isToday && !isSelected ? '1px solid var(--accent-blue)' : 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <span style={{ fontSize: '11px', lineHeight: '14px', color: isToday && !isSelected ? 'var(--text-coral)' : 'inherit' }}>
                {dateObj.getDate()}
              </span>
              {(() => {
                const y2 = dateObj.getFullYear();
                const m2 = String(dateObj.getMonth() + 1).padStart(2, '0');
                const d2 = String(dateObj.getDate()).padStart(2, '0');
                const dateStr = `${y2}-${m2}-${d2}`;
                const hasTask = tasks.some(t => t.status !== doneStatus && isTaskOnDate(t, dateStr));
                return hasTask ? (
                  <div style={{ width: '3px', height: '3px', borderRadius: '50%', background: isSelected ? 'var(--btn-solid-fg)' : 'var(--accent-coral)', marginTop: '1px' }}></div>
                ) : null;
              })()}
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
};

export const WeeklyCalendarWidget = ({ tasks = [], statuses = [], selectedDate, onSelectDate, onToggleCalendar }) => {
  const [viewMode, setViewMode] = useState('weekly');
  const referenceDate = selectedDate || new Date();
  const currentMonthName = trMonth(referenceDate, 'long');
  const currentDateNum = referenceDate.getDate();

  const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';
  const taskDates = new Set(
    tasks.filter(t => t.deadline && t.status !== doneStatus).map(t => t.deadline)
  );

  const getDaysOfWeek = () => {
    const date = new Date(referenceDate);
    const startOfWindow = new Date(date);
    startOfWindow.setDate(date.getDate() - 3);
    
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(startOfWindow);
      d.setDate(d.getDate() + i);
      const isSelected = selectedDate ? d.toDateString() === selectedDate.toDateString() : d.toDateString() === new Date().toDateString();
      return {
        dateObj: d,
        day: trDate(d, { weekday: 'short' }),
        date: d.getDate(),
        active: isSelected,
        offset: i === 3 ? '-2px' : (i === 2 || i === 4 ? '0px' : (i === 1 || i === 5 ? '5px' : '15px'))
      };
    });
  };

  const weekDays = getDaysOfWeek();

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(referenceDate.getFullYear(), i, 1);
    return {
      index: i,
      month: trMonth(d, 'short'),
      active: referenceDate.getMonth() === i
    };
  });

  const handleDateClick = (d) => {
    if (onSelectDate) {
      if (selectedDate && selectedDate.toDateString() === d.toDateString()) {
        onSelectDate(null);
      } else {
        onSelectDate(d);
      }
    }
  };

  const handleMonthClick = (monthIndex) => {
    const newDate = new Date(referenceDate);
    newDate.setDate(1); // Fix month shift bug for 31st day
    newDate.setMonth(monthIndex);
    if (onSelectDate) onSelectDate(newDate);
    setViewMode('weekly'); // switch back to weekly to see the days of the selected month
  };
  return (
    <GlassCard className="responsive-card dashboard-widget-card classic-calendar-widget" style={{
      position: 'relative',
      borderRadius: 'var(--radius-card)',
      padding: '24px 28px', 
      display: 'flex', 
      flexDirection: 'column', 
      justifyContent: 'space-between',
      width: '100%', 
      boxSizing: 'border-box', 
      overflow: 'hidden',
    }}>
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', width: '100%' }}>
        {/* Section 1: Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ 
            display: 'flex', 
            background: 'var(--item-bg)', 
            borderRadius: 'var(--radius-card)',
            padding: '4px',
            width: '170px',
            maxWidth: '100%',
            boxShadow: 'var(--shadow-inner)'
          }}>
            <button 
              onClick={() => setViewMode('weekly')}
              style={{ 
              flex: 1,
              background: viewMode === 'weekly' ? 'var(--widget-view-bg, var(--btn-solid-bg))' : 'transparent',
              border: 'none', 
              borderRadius: 'var(--radius-card)',
              padding: '6px 0', 
              fontSize: '13px', 
              fontWeight: viewMode === 'weekly' ? 700 : 600, 
              color: viewMode === 'weekly' ? 'var(--widget-view-ink, var(--btn-solid-fg))' : 'var(--text-muted)',
              boxShadow: viewMode === 'weekly' ? 'var(--shadow-soft)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}>{tr('Weekly##view')}</button>
            <button 
              onClick={() => setViewMode('monthly')}
              style={{ 
              flex: 1,
              background: viewMode === 'monthly' ? 'var(--widget-view-bg, var(--btn-solid-bg))' : 'transparent',
              border: 'none', 
              borderRadius: 'var(--radius-card)',
              padding: '6px 0', 
              fontSize: '13px', 
              fontWeight: viewMode === 'monthly' ? 700 : 600, 
              color: viewMode === 'monthly' ? 'var(--widget-view-ink, var(--btn-solid-fg))' : 'var(--text-muted)',
              boxShadow: viewMode === 'monthly' ? 'var(--shadow-soft)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}>{tr('Monthly##view')}</button>
          </div>
          <button onClick={onToggleCalendar} className="neu-btn" style={{ flexShrink: 0, width: 'max-content', height: '36px', padding: '0 14px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap' }}>
            <Eye size={14} style={{ flexShrink: 0 }} /> {tr('View')}
          </button>
        </div>

        {/* Section 2: Date Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' }}>
          <h1 className="calendar-title" style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)', margin: 0, lineHeight: 1, letterSpacing: '-0.5px' }}>
            {viewMode === 'weekly' ? currentMonthName : referenceDate.getFullYear()}
          </h1>
          <h1 className="calendar-title" style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-coral)', margin: 0, lineHeight: 1, flexShrink: 0 }}>
            {viewMode === 'weekly' ? currentDateNum : currentMonthName.substring(0,3)}
          </h1>
        </div>

        {/* Section 3: Days/Months selector */}
        <div style={{ position: 'relative', height: viewMode === 'weekly' ? '82px' : 'auto', display: 'flex', alignItems: 'center' }}>
          {viewMode === 'weekly' ? (
            <>
              {/* Curved band SVG aligned behind dates */}
              <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ position: 'absolute', width: '100%', height: '100%', top: 0, left: 0, zIndex: 0, overflow: 'visible' }}>
                <path d="M 0 65 Q 200 17 400 65 L 400 105 Q 200 57 0 105 Z" fill="var(--item-bg-hover)" />
              </svg>

              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(7, 1fr)', 
                width: '100%',
                position: 'relative',
                zIndex: 1
              }}>
                {weekDays.map((item, idx) => (
                  <div key={idx} onClick={() => handleDateClick(item.dateObj)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', transform: `translateY(${item.offset})`, cursor: 'pointer' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: item.active ? 'var(--text-main)' : 'var(--text-muted)' }}>{item.day}</span>
                    <div style={{
                      position: 'relative',
                      width: item.active ? '34px' : '30px',
                      height: item.active ? '34px' : '30px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '50%',
                      fontSize: '14px',
                      fontWeight: 700,
                      background: item.active ? 'var(--btn-solid-bg)' : 'transparent',
                      color: item.active ? 'var(--btn-solid-fg)' : 'var(--text-main)',
                      marginTop: item.active ? '-2px' : '0'
                    }}>
                      {item.date}
                      {(() => {
                        const y2 = item.dateObj.getFullYear();
                        const m2 = String(item.dateObj.getMonth() + 1).padStart(2, '0');
                        const d2 = String(item.dateObj.getDate()).padStart(2, '0');
                        const dateStr = `${y2}-${m2}-${d2}`;
                        return taskDates.has(dateStr) ? (
                          <div style={{ position: 'absolute', bottom: '2px', width: '4px', height: '4px', borderRadius: '50%', background: item.active ? 'var(--btn-solid-fg)' : 'var(--accent-coral)' }}></div>
                        ) : null;
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(4, 1fr)', 
              gap: '8px',
              width: '100%',
              background: 'var(--item-bg)',
              borderRadius: 'var(--radius-card)',
              padding: '10px',
              boxShadow: 'var(--shadow-inner)'
            }}>
              {months.map((item, idx) => (
                <div key={idx} onClick={() => handleMonthClick(item.index)} className="classic-calendar-cell" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '6px 0',
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: item.active ? 'var(--btn-solid-bg)' : 'transparent',
                  color: item.active ? 'var(--btn-solid-fg)' : 'var(--text-main)',
                  transition: 'all 0.2s'
                }}>
                  {item.month}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </GlassCard>
  );
};

export const PomodoroWidget = () => {
  const [{ mode, timeLeft, isRunning, finished, finishedCount }, dispatch] = useReducer(pomodoroReducer, {
    mode: 'work', timeLeft: WORK_SECONDS, isRunning: false, finished: null, finishedCount: 0,
  });

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => clearInterval(interval);
  }, [isRunning]);

  // Уведомление о завершении режима (только побочный эффект, состояние не меняет)
  useEffect(() => {
    if (!finishedCount || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const body = finished === 'work' ? tr('Work time is over! Take a 5 minute break.') : tr('Break is over! Ready to work?');
    new Notification('nuri.life', { body, icon: '/favicon.ico' });
  }, [finishedCount, finished]);

  const toggleTimer = () => dispatch({ type: 'toggle' });
  const resetTimer = () => dispatch({ type: 'reset' });

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const timeString = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  const progress = mode === 'work' ? ((25 * 60 - timeLeft) / (25 * 60)) * 100 : ((5 * 60 - timeLeft) / (5 * 60)) * 100;

  return (
    <GlassCard className="responsive-card dashboard-widget-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '260px', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>{tr('Focus Timer')}</h3>
        <span style={{ fontSize: '11px', fontWeight: 700, color: mode === 'work' ? 'var(--text-coral)' : 'var(--accent-green)', background: mode === 'work' ? 'var(--pomodoro-work-chip, var(--h-panel))' : 'var(--pomodoro-rest-chip, var(--h-panel))', padding: '3px 8px', borderRadius: '10px' }}>
          {mode === 'work' ? tr('WORK') : tr('BREAK')}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: 'auto 0', gap: '14px' }}>
        <div style={{ position: 'relative', width: '110px', height: '110px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="110" height="110" viewBox="0 0 120 120" style={{ position: 'absolute', top: 0, left: 0, transform: 'rotate(-90deg)' }}>
            <circle cx="60" cy="60" r="54" fill="none" stroke="var(--card-border)" strokeWidth="8" />
            <circle cx="60" cy="60" r="54" fill="none" stroke={mode === 'work' ? 'var(--accent-coral)' : 'var(--accent-green)'} strokeWidth="8" strokeDasharray="339.3" strokeDashoffset={339.3 - (progress / 100) * 339.3} style={{ transition: 'stroke-dashoffset 1s linear' }} strokeLinecap="round" />
          </svg>
          <span style={{ fontSize: '26px', fontWeight: 700, color: 'var(--text-main)', zIndex: 1 }}>{timeString}</span>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button onClick={toggleTimer} className="pill-btn primary" style={{ width: '38px', height: '38px', minHeight: 0, borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: mode === 'work' ? 'var(--pomodoro-work, var(--btn-solid-bg))' : 'var(--pomodoro-rest, var(--btn-solid-bg))' }}>
            {isRunning ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button onClick={resetTimer} className="neu-icon-btn" style={{ width: '38px', height: '38px', borderRadius: '50%' }}>
            <RotateCcw size={18} />
          </button>
        </div>
      </div>
    </GlassCard>
  );
};
