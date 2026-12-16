import { useState, useEffect, useMemo, useRef } from 'react';
import MiaMark from '../UI/MiaMark';
import GlassCard from '../UI/GlassCard';
import { isTaskOnDate } from '../../utils/recurrence';
import { localDateStr } from '../../utils/localDate';
import { priorityTone } from '../../utils/tasksBoard';
import { layoutDayTasks, weekDates, formatMinutes, rescheduleFields, isRecurringTask, eventTimeText } from './calendarLayout';
import { useCalendarDrag, withPreview } from './useCalendarDrag';
import './WeekScheduleView.css';
import { tr, trDate, trMark } from '../../i18n';

// N56: расписание на неделю - колонки по дням, шкала часов слева, линия «сейчас».
const HOUR_PX = 60; // 1 px = 1 минута
const WEEKDAY_NAMES = [trMark('Пн'), trMark('Вт'), trMark('Ср'), trMark('Чт'), trMark('Пт'), trMark('Сб'), trMark('Вс')];
const TONE_VAR = { high: 'var(--accent-coral)', mid: 'var(--accent-peach)', low: 'var(--accent-blue)', none: 'var(--accent-blue)' };

const WeekScheduleView = ({ date = new Date(), tasks = [], statuses = [], onEditTask, onAddTask, onSelectDay, onMoveTask, startHour = 0, endHour = 23 }) => {
  const [now, setNow] = useState(() => new Date());
  const scrollRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const firstHour = typeof startHour === 'number' ? Math.max(0, Math.min(23, startHour)) : 0;
  const lastHour = typeof endHour === 'number' ? Math.max(firstHour, Math.min(23, endHour)) : 23;
  const startMin = firstHour * 60;
  const endMin = (lastHour + 1) * 60;
  const bodyHeight = ((endMin - startMin) / 60) * HOUR_PX;
  const hours = useMemo(() => Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i), [firstHour, lastHour]);

  // N60: карточку можно перетащить (время и день) и потянуть за нижний край (время конца)
  const { preview, startDrag, enabled: canDrag } = useCalendarDrag({ scrollRef, pxPerMin: HOUR_PX / 60, minM: startMin, maxM: endMin, onCommit: onMoveTask });
  const shownTasks = useMemo(() => withPreview(tasks, preview, rescheduleFields), [tasks, preview]);

  const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';
  const days = useMemo(() => {
    const todayStr = localDateStr(now);
    return weekDates(date).map(d => {
      const dateStr = localDateStr(d);
      const dayTasks = shownTasks.filter(t => isTaskOnDate(t, dateStr));
      return { date: d, dateStr, isToday: dateStr === todayStr, ...layoutDayTasks(dayTasks, { startMin, endMin, doneStatus }) };
    });
    // now меняется раз в 30 с - пересчёт ради смены «сегодня» в полночь
  }, [date, shownTasks, startMin, endMin, doneStatus, now]);

  const weekKey = days[0].dateStr;
  const todayIndex = days.findIndex(d => d.isToday);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = todayIndex !== -1 && nowMin >= startMin && nowMin < endMin;

  // При открытии недели: к текущему часу (или к первой задаче/8:00), на узком экране - к колонке сегодня
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const current = new Date();
    const firstTimed = Math.min(...days.flatMap(d => d.timed.map(t => t.startM)), Infinity);
    const target = todayIndex !== -1 ? current.getHours() * 60 + current.getMinutes() - 60
      : (Number.isFinite(firstTimed) ? firstTimed - 30 : 8 * 60);
    el.scrollTop = Math.max(0, ((target - startMin) / 60) * HOUR_PX);
    if (todayIndex > 0) {
      const col = el.querySelector(`[data-day-index="${todayIndex}"]`);
      const timeCol = el.querySelector('.wk-corner');
      if (col && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, col.offsetLeft - (timeCol?.offsetWidth || 0));
    }
    // Только при смене недели или часов - не при каждом изменении задач
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekKey, startMin]);

  const handleColumnClick = (e, dateStr) => {
    if (!onAddTask) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const minute = startMin + ((e.clientY - rect.top) / HOUR_PX) * 60;
    const start = Math.min(endMin - 30, Math.max(startMin, Math.floor(minute / 30) * 30));
    onAddTask(dateStr, formatMinutes(start), formatMinutes(Math.min(start + 60, 23 * 60 + 59)));
  };

  const hasAllDay = days.some(d => d.allDay.length > 0);

  return (
    <GlassCard className="week-schedule-card">
      <div className="wk-scroll custom-scroll" ref={scrollRef}>
        <div className="wk-grid" style={{ '--wk-body-h': `${bodyHeight}px` }}>
          {/* Шапка: дни недели */}
          <div className="wk-head-bg" aria-hidden="true" />
          <div className="wk-corner wk-head-row" />
          {days.map((d, i) => (
            <button
              key={d.dateStr}
              type="button"
              className={`wk-day-head${d.isToday ? ' is-today' : ''}`}
              style={{ gridColumn: i + 2 }}
              onClick={() => onSelectDay?.(d.date)}
              title={tr('Открыть день')}
            >
              <span className="wk-day-name">{tr(WEEKDAY_NAMES[i])}</span>
              <span className="wk-day-date">{trDate(d.date, { day: 'numeric', month: 'short' }, 'ru-RU').replace('.', '')}</span>
            </button>
          ))}

          {/* Задачи без времени */}
          {hasAllDay && (
            <>
              <div className="wk-corner wk-allday-label">{tr('весь день')}</div>
              {days.map((d, i) => (
                <div key={d.dateStr} className={`wk-allday-cell${d.isToday ? ' is-today' : ''}`} style={{ gridColumn: i + 2 }}>
                  {d.allDay.map(task => (
                    <button
                      key={task.id}
                      type="button"
                      className={`wk-chip${task.status === doneStatus ? ' is-done' : ''}`}
                      style={{ '--tone': TONE_VAR[priorityTone(task.priority)] }}
                      onClick={() => onEditTask?.(task)}
                      title={task.title}
                    >
                      <MiaMark item={task} before />{task.title}
                    </button>
                  ))}
                </div>
              ))}
            </>
          )}

          {/* Шкала часов */}
          <div className="wk-hours" aria-hidden="true">
            {hours.map(h => (
              <div key={h} className="wk-hour-label" style={{ top: (h * 60 - startMin) / 60 * HOUR_PX }}>
                {`${String(h).padStart(2, '0')}:00`}
              </div>
            ))}
          </div>

          {/* Колонки дней */}
          {days.map((d, i) => (
            <div
              key={d.dateStr}
              data-day-index={i}
              data-date={d.dateStr}
              className={`wk-day-col${d.isToday ? ' is-today' : ''}`}
              style={{ gridColumn: i + 2 }}
              onClick={(e) => handleColumnClick(e, d.dateStr)}
            >
              {d.timed.map(({ task, startM, endM, isDone, column, totalColumns }) => {
                const top = ((Math.max(startM, startMin) - startMin) / 60) * HOUR_PX;
                const height = Math.max(22, ((Math.min(endM, endMin) - Math.max(startM, startMin)) / 60) * HOUR_PX - 3);
                const width = 100 / totalColumns;
                const timeText = eventTimeText(task, startM, endM);
                const dragItem = { id: task.id, startM, endM, dateStr: d.dateStr, canChangeDay: !isRecurringTask(task) };
                const isDragging = preview?.id === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    className={`wk-event${isDone ? ' is-done' : ''}${height < 44 ? ' is-short' : ''}${totalColumns > 1 ? ' is-narrow' : ''}${canDrag ? ' cal-draggable' : ''}${isDragging ? ' is-dragging' : ''}`}
                    style={{
                      top: top + 1,
                      height,
                      left: `calc(${column * width}% + 3px)`,
                      width: `calc(${width}% - 6px)`,
                      '--tone': TONE_VAR[priorityTone(task.priority)],
                    }}
                    onClick={(e) => { e.stopPropagation(); onEditTask?.(task); }}
                    onPointerDown={canDrag ? (e) => startDrag(e, dragItem, 'move') : undefined}
                    title={`${task.title} (${timeText})`}
                  >
                    <span className="wk-event-title"><MiaMark item={task} before />{task.title}</span>
                    <span className="wk-event-time">{timeText}</span>
                    {task.project && height >= 76 && <span className="wk-event-project">{task.project}</span>}
                    {canDrag && (
                      <span
                        className="cal-resize-handle"
                        aria-hidden="true"
                        data-testid="resize-handle"
                        onPointerDown={(e) => startDrag(e, dragItem, 'resize')}
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Линия «сейчас» через всю неделю */}
          {showNow && (
            <div className="wk-now-layer" aria-hidden="true">
              <div className="wk-now" style={{ top: ((nowMin - startMin) / 60) * HOUR_PX }} data-testid="week-now-line">
                <span className="wk-now-label">{formatMinutes(nowMin)}</span>
                <span className="wk-now-dot" style={{ '--today-index': todayIndex }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </GlassCard>
  );
};

export default WeekScheduleView;
