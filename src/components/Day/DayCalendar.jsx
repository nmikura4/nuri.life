import { ChevronLeft, ChevronRight } from 'lucide-react';
import { tr, trDate, trMonth } from '../../i18n';
import { dateFromKey, MOODS, monthSummary, shiftDay } from '../../utils/dayRecords';
import { formatSleep, painLabel } from './dayText';
import GlassCard from '../UI/GlassCard';

const EXPRESSIONS = [
  'M8 17q4-5 8 0', 'M8.5 16q3.5-2 7 0', 'M8.5 15.5h7', 'M8.5 14.5q3.5 3 7 0', 'M7.5 13.5q4.5 6 9 0z',
];

export function Face({ mood }) {
  return <svg className={'day-face day-face-' + mood} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d={'M9 9v.8M15 9v.8' + EXPRESSIONS[mood]} />
  </svg>;
}

export default function DayCalendar({ month, dates, today, selected, records, loaded, weekly, mobile, onToggleMode, onSelect, onStep, canStepForward }) {
  const { sleep, good, topPain } = monthSummary(records, month, today);
  const weekdays = Array.from({ length: 7 }, (_, index) => dateFromKey(shiftDay('2026-01-05', index)));
  return (
    <GlassCard className="day-card">
      <div className="day-card-title">
        <h2>{trMonth(dateFromKey(month), 'long')} {dateFromKey(month).getFullYear()}</h2>
        {mobile && <button type="button" className="day-link" onClick={onToggleMode}>{weekly ? tr('Month') : tr('Week')}</button>}
        <button type="button" className="pill-btn day-square" onClick={() => onStep(-1)} aria-label={tr('Previous period')}><ChevronLeft /></button>
        <button type="button" className="pill-btn day-square" onClick={() => onStep(1)} aria-label={tr('Next period')} disabled={!canStepForward}><ChevronRight /></button>
      </div>
      <div className="day-calendar">
        {weekdays.map(date => <span key={date.getDay()}>{trDate(date, { weekday: 'short' })}</span>)}
        {dates.map(date => {
          const entry = records[date];
          const future = date > today;
          const mood = future ? null : entry?.mood;
          const pain = future ? [] : entry?.pain || [];
          const label = [trDate(dateFromKey(date), { month: 'long', day: 'numeric' }),
            mood == null ? '' : tr(MOODS[mood]), pain.length ? tr('Pain: {areas}', { areas: pain.map(painLabel).join(', ') }) : ''].filter(Boolean).join(', ');
          return (
            <button key={date} type="button" className="pill-btn day-calendar-date" disabled={future}
              aria-label={label} aria-pressed={date === selected} aria-current={date === today ? 'date' : undefined}
              onClick={() => onSelect(date)} style={{ gridColumn: (dateFromKey(date).getDay() + 6) % 7 + 1 }}>
              {dateFromKey(date).getDate()}
              {mood != null ? <Face mood={mood} /> : !future && <span className="day-calendar-empty" />}
              {pain.length > 0 && <span className="day-calendar-pain" />}
            </button>
          );
        })}
      </div>
      {!weekly && <div className="day-month-summary">
        <div><small>{tr('Average sleep')}</small><b>{formatSleep(sleep)}</b></div>
        <div><small>{tr('Good days')}</small><b>{loaded ? good : '-'}</b></div>
        <div className="day-top-pain">
          <small>{tr('Most frequent pain')}</small>
          <b>{topPain ? painLabel(topPain[0]) + ' - ' + tr('{n} days', { n: topPain[1] }) : '-'}</b>
        </div>
      </div>}
    </GlassCard>
  );
}
