import { useState, useMemo, useRef } from 'react';
import MiaMark from '../UI/MiaMark';
import GlassCard from '../UI/GlassCard';
import { ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon, Clock, Columns3 } from 'lucide-react';
import DayHourlyView from './DayHourlyView';
import WeekScheduleView from './WeekScheduleView';
import { isTaskOnDate } from '../../utils/recurrence';
import { localDateStr } from '../../utils/localDate';
import { addDays, formatWeekRange, rescheduleFields } from './calendarLayout';
import { tr, trDate, trMark } from '../../i18n';
import { useAccess } from '../../context/AccessContext';

const WEEKDAYS = [
  { full: trMark('Пн'), short: trMark('П##Пн') },
  { full: trMark('Вт'), short: trMark('В##Вт') },
  { full: trMark('Ср'), short: trMark('С##Ср') },
  { full: trMark('Чт'), short: trMark('Ч##Чт') },
  { full: trMark('Пт'), short: trMark('П##Пт') },
  { full: trMark('Сб'), short: trMark('С##Сб') },
  { full: trMark('Вс'), short: trMark('В##Вс') }
];

// N56: календарь всегда открывается на неделе (шеф 14.12: «по дефолту неделя»)
const VIEW_MODES = [
  { id: 'week', label: trMark('Неделя'), Icon: Columns3 },
  { id: 'day', label: trMark('День'), Icon: Clock },
  { id: 'month', label: trMark('Месяц'), Icon: CalendarIcon },
];

const CalendarView = ({ tasks = [], statuses = [], onEditTask, onAddTask, onRescheduleTask, startHour = 0, endHour = 23 }) => {
  const { canEdit } = useAccess('tasks');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState('week');
  const [selectedDate, setSelectedDate] = useState(new Date());

  const getDaysInMonth = (date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days = [];

    // Add empty slots for days before the first day of the month
    let startDayOfWeek = firstDay.getDay(); // 0 is Sunday
    if (startDayOfWeek === 0) startDayOfWeek = 7; // Convert to 1-7 (Mon-Sun)
    
    for (let i = 1; i < startDayOfWeek; i++) {
      days.push(null);
    }

    // Add days of the month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }

    return days;
  };

  const days = useMemo(() => getDaysInMonth(currentDate), [currentDate]);

  const handlePrev = () => {
    if (viewMode === 'month') {
      setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    } else {
      setSelectedDate(addDays(selectedDate, viewMode === 'week' ? -7 : -1));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
    } else {
      setSelectedDate(addDays(selectedDate, viewMode === 'week' ? 7 : 1));
    }
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDate(today);
  };

  const handleSelectDay = (day) => {
    setSelectedDate(day);
    setViewMode('day');
  };

  const handleViewModeChange = (mode) => {
    if (mode === 'month') setCurrentDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setViewMode(mode);
  };

  // Переход к дате из поля выбора: неделя/день с этой датой, месяц с этим месяцем
  const handlePickDate = (value) => {
    const [y, m, d] = String(value).split('-').map(Number);
    if (!y || !m || !d) return;
    const picked = new Date(y, m - 1, d);
    setSelectedDate(picked);
    setCurrentDate(new Date(y, m - 1, 1));
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';
  const activeTasks = useMemo(() => {
    const isTaskCompleted = (t) => t.status === doneStatus || t.status === 'done' || t.completed === true;
    return tasks.filter(t => !isTaskCompleted(t));
  }, [tasks, doneStatus]);

  // N60: новое место видно сразу; ошибка сохранения - карточка возвращается (ошибку показывает onRescheduleTask)
  const [pending, setPending] = useState({});
  const seqRef = useRef(0);
  const shownTasks = useMemo(() => {
    if (Object.keys(pending).length === 0) return activeTasks;
    return activeTasks.map(t => (pending[t.id] ? { ...t, ...pending[t.id].fields } : t));
  }, [activeTasks, pending]);

  const handleMoveTask = onRescheduleTask ? (item, place) => {
    const task = tasks.find(t => t.id === item.id);
    if (!task) return;
    const fields = rescheduleFields(task, place);
    const seq = ++seqRef.current;
    setPending(p => ({ ...p, [task.id]: { fields, seq } }));
    const drop = () => setPending(p => {
      if (p[task.id]?.seq !== seq) return p;
      const next = { ...p };
      delete next[task.id];
      return next;
    });
    Promise.resolve()
      .then(() => onRescheduleTask(task.id, fields))
      .catch(() => false)
      .then(drop);
  } : undefined;

  const formatHeaderTitle = () => {
    if (viewMode === 'month') {
      return trDate(currentDate, { month: 'long', year: 'numeric' });
    }
    if (viewMode === 'week') return formatWeekRange(selectedDate);
    return trDate(selectedDate, { 
      weekday: 'long', 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric' 
    });
  };

  return (
    <div className="calendar-page" style={{ display: 'flex', flexDirection: 'column', gap: '20px', flex: 1, minHeight: 'calc(100vh - 100px)' }}>
      {/* Calendar Header */}
      <GlassCard className="calendar-header-card" style={{ padding: '18px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <h2 className="calendar-title" style={{ fontSize: '22px', fontWeight: 700, margin: 0, color: 'var(--text-main)', textTransform: viewMode === 'week' ? 'none' : 'capitalize' }}>
            {formatHeaderTitle()}
          </h2>

          {/* View Mode Toggle */}
          <div role="group" aria-label={tr('Вид календаря')} style={{ 
            display: 'flex', 
            background: 'var(--item-bg)', 
            padding: '4px', 
            borderRadius: '24px', 
            boxShadow: 'var(--shadow-inner)',
            gap: '4px'
          }}>
            {VIEW_MODES.map(({ id, label, Icon }) => (
              <button 
                key={id}
                type="button"
                onClick={() => handleViewModeChange(id)} 
                aria-pressed={viewMode === id}
                className={viewMode === id ? 'pill-btn primary' : 'pill-btn'}
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  background: viewMode === id ? 'var(--btn-solid-bg)' : 'transparent',
                  color: viewMode === id ? 'var(--btn-solid-fg)' : 'var(--text-muted)'
                }}
              >
                <Icon size={14} />
                <span>{tr(label)}</span>
              </button>
            ))}
          </div>
        </div>
        
        {/* Navigation Controls */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="date"
            className="calendar-date-picker"
            aria-label={tr('Перейти к дате')}
            value={localDateStr(viewMode === 'month' ? currentDate : selectedDate)}
            onChange={(e) => handlePickDate(e.target.value)}
            style={{ height: '38px', padding: '0 10px', borderRadius: '19px', border: '1px solid var(--card-border)', background: 'var(--item-bg)', color: 'var(--text-main)', boxShadow: 'var(--shadow-inner)', font: 'inherit', fontSize: '13px' }}
          />
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button onClick={handlePrev} className="neu-icon-btn" style={{ width: '38px', height: '38px', borderRadius: '50%' }} aria-label={viewMode === 'week' ? tr('Предыдущая неделя') : viewMode === 'day' ? tr('Предыдущий день') : tr('Предыдущий месяц')}>
            <ChevronLeft size={18} />
          </button>
          <button onClick={handleToday} className="pill-btn secondary" style={{ padding: '8px 16px', fontSize: '13px' }}>
            {tr('Сегодня')}
          </button>
          <button onClick={handleNext} className="neu-icon-btn" style={{ width: '38px', height: '38px', borderRadius: '50%' }} aria-label={viewMode === 'week' ? tr('Следующая неделя') : viewMode === 'day' ? tr('Следующий день') : tr('Следующий месяц')}>
            <ChevronRight size={18} />
          </button>
          </div>
        </div>
      </GlassCard>

      {/* Main Content: Month Grid or Day Hourly View */}
      {viewMode === 'week' ? (
        <WeekScheduleView
          date={selectedDate}
          tasks={shownTasks}
          statuses={statuses}
          onEditTask={onEditTask}
          onAddTask={onAddTask}
          onMoveTask={handleMoveTask}
          onSelectDay={handleSelectDay}
          startHour={startHour}
          endHour={endHour}
        />
      ) : viewMode === 'day' ? (
        <DayHourlyView 
          date={selectedDate}
          tasks={shownTasks}
          statuses={statuses}
          onEditTask={onEditTask}
          onAddTask={onAddTask}
          onMoveTask={handleMoveTask}
          startHour={startHour}
          endHour={endHour}
        />
      ) : (
        <GlassCard className="calendar-grid-card" style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div className="calendar-weekdays" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px', marginBottom: '10px', textAlign: 'center', fontWeight: 600, color: 'var(--text-muted)' }}>
            {WEEKDAYS.map((d, i) => (
              <div key={i}>
                <span className="weekday-full">{tr(d.full)}</span>
                <span className="weekday-short">{tr(d.short)}</span>
              </div>
            ))}
          </div>
          
          <div className="calendar-month-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px', flex: 1, gridAutoRows: 'minmax(110px, 1fr)' }}>
            {days.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} className="calendar-cell-empty" style={{ background: 'var(--item-bg)', opacity: 0.3, borderRadius: '12px' }}></div>;
              
              const isToday = day.getTime() === today.getTime();
              const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
              const dayTasks = activeTasks.filter(t => isTaskOnDate(t, dateStr));

              return (
                <div 
                  key={dateStr} 
                  className="calendar-day-cell" 
                  onClick={() => handleSelectDay(day)}
                  style={{ 
                    background: isToday ? 'rgba(164, 201, 229, 0.15)' : 'var(--item-bg)', 
                    border: isToday ? '2px solid var(--accent-blue)' : '2px solid transparent',
                    borderRadius: '12px', 
                    padding: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    position: 'relative',
                    transition: 'all 0.2s ease',
                    minWidth: 0,
                    overflow: 'hidden',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span 
                      className="calendar-day-number" 
                      style={{ 
                        fontSize: '14px', 
                        fontWeight: isToday ? 700 : 600, 
                        color: isToday ? 'var(--text-blue)' : 'var(--text-main)', 
                        width: '24px', 
                        height: '24px', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        borderRadius: '50%', 
                        background: isToday ? 'var(--solid-card-bg)' : 'transparent', 
                        boxShadow: isToday ? 'var(--shadow-soft)' : 'none' 
                      }}
                    >
                      {day.getDate()}
                    </span>
                    
                    {canEdit && <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddTask(dateStr);
                      }} 
                      className="calendar-add-task-btn" 
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px', opacity: 0.6 }} 
                      title={tr('Add task')}
                    >
                      <Plus size={14} />
                    </button>}
                  </div>
                  
                  <div className="calendar-tasks-list custom-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '3px', overflowY: 'auto', flex: 1, minWidth: 0 }}>
                    {dayTasks.map(task => (
                      <div 
                        key={task.id} 
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTask(task);
                        }}
                        className="calendar-task-item"
                        title={task.startTime && task.deadlineTime ? `${task.startTime} - ${task.deadlineTime}: ${task.title}` : (task.startTime || task.deadlineTime ? `${task.startTime || task.deadlineTime}: ${task.title}` : task.title)}
                        style={{ 
                          fontSize: '11px', 
                          padding: '3px 6px', 
                          background: 'var(--solid-card-bg)', 
                          borderRadius: '6px', 
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          boxShadow: 'var(--shadow-inner)',
                          textDecoration: task.status === doneStatus ? 'line-through' : 'none',
                          opacity: task.status === doneStatus ? 0.6 : 1,
                          borderLeft: `3px solid ${task.priority === 'high' ? 'var(--accent-coral)' : task.priority === 'medium' ? 'var(--accent-peach)' : 'var(--accent-blue)'}`,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        {task.startTime && task.deadlineTime ? (
                          <span style={{ fontSize: '10px', opacity: 0.8, fontWeight: 700, flexShrink: 0 }}>{task.startTime}-{task.deadlineTime}</span>
                        ) : (task.startTime || task.deadlineTime) ? (
                          <span style={{ fontSize: '10px', opacity: 0.8, fontWeight: 700, flexShrink: 0 }}>{task.startTime || task.deadlineTime}</span>
                        ) : null}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}><MiaMark item={task} before />{task.title}</span>
                      </div>
                    ))}
                  </div>

                  {/* Mobile Tasks Dots Indicator */}
                  {dayTasks.length > 0 && (
                    <div className="calendar-tasks-dots-mobile" style={{ display: 'none' }}>
                      {dayTasks.slice(0, 3).map((task, dotIdx) => (
                        <span 
                          key={dotIdx} 
                          style={{
                            width: '5px',
                            height: '5px',
                            borderRadius: '50%',
                            background: task.priority === 'high' ? 'var(--accent-coral)' : (task.priority === 'medium' ? 'var(--accent-peach)' : 'var(--accent-blue)'),
                            display: 'inline-block'
                          }} 
                        />
                      ))}
                      {dayTasks.length > 3 && (
                        <span style={{ fontSize: '8px', fontWeight: 700, color: 'var(--text-muted)', lineHeight: 1 }}>+</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}
    </div>
  );
};

export default CalendarView;
