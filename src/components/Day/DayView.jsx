import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CheckSquare, Wallet } from 'lucide-react';
import { numberLocale, tr, trDate } from '../../i18n';
import { localDateStr } from '../../utils/localDate';
import { boardProgress, dateFromKey, firstOfMonth, firstOfWeek, personalProgress, shiftDay, shiftMonth, watchToday } from '../../utils/dayRecords';
import GlassCard from '../UI/GlassCard';
import DayCalendar from './DayCalendar';
import DayEditor from './DayEditor';
import { newDayWriter, useDayData, useDaySidebar } from './useDayData';
import './Day.css';

const onResize = (listener) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};
const isMobile = () => window.innerWidth <= 900;

function DaySidebar({ uid, selected, tasks, statuses, currency }) {
  const { board, pending, categories, transactions } = useDaySidebar(uid, selected);
  const projects = boardProgress(board.data, pending.data);
  const personal = tasks && personalProgress(tasks, statuses);
  const costs = transactions.data?.filter(transaction => transaction.type === 'expense');
  const code = (typeof currency === 'string' ? currency : currency?.code) || 'USD';
  const formatCost = (amount) => new Intl.NumberFormat(numberLocale(), { maximumFractionDigits: 2 }).format(amount) + ' ' + code;
  const total = costs?.reduce((sum, transaction) => sum + (Number(transaction.amount) || 0), 0);
  const groupedCosts = costs && Array.from(costs.reduce((map, transaction) => {
    const category = categories.data?.find(item => item.id === transaction.categoryId);
    const name = category?.name || tr('Uncategorized');
    map.set(name, (map.get(name) || 0) + (Number(transaction.amount) || 0));
    return map;
  }, new Map())).sort((a, b) => b[1] - a[1]);

  const showProject = ({ name, done, total, percent }) => (
    <div key={name} className="day-project">
      <b>{tr(name)}</b><small>{tr('{done} of {total}', { done, total })}</small><strong>{percent}%</strong>
      <progress aria-label={tr(name)} max={100} value={percent} />
    </div>
  );

  return <div className="day-sidebar day-column">
    <GlassCard className="day-card">
      <div className="day-card-title"><CheckSquare aria-hidden="true" /><h2>{tr('Projects')}</h2><small>{tr('Excluding paused tasks')}</small></div>
      <div className="day-rows">
        {projects ? projects.map(showProject) : <small>{tr(board.failed || pending.failed || (board.data && pending.data) ? 'Project board unavailable' : 'Loading projects...')}</small>}
        {personal && showProject(personal)}
      </div>
    </GlassCard>
    <GlassCard className="day-card">
      <div className="day-card-title">
        <Wallet aria-hidden="true" /><h2>{tr('Expenses##day')}</h2>
        {costs && <small>{formatCost(total)}</small>}
      </div>
      <div className="day-rows">
        {groupedCosts?.map(([name, amount]) => (
          <div className="day-cost" key={name}><span>{name}</span>
            <b>{formatCost(amount)}</b>
          </div>
        ))}
        {!costs?.length && <small>{tr(transactions.failed ? 'Expenses unavailable' : costs ? 'No expenses' : 'Loading...')}</small>}
      </div>
    </GlassCard>
  </div>;
}

export default function DayView({ uid, tasks, statuses, currency }) {
  const mobile = useSyncExternalStore(onResize, isMobile);
  const [today, setToday] = useState(localDateStr);
  const [selected, setSelected] = useState(localDateStr);
  const [anchor, setAnchor] = useState(localDateStr);
  const [fullMonth, setFullMonth] = useState(false);
  const [writer] = useState(() => newDayWriter(uid));
  const heading = useRef(null);
  useSyncExternalStore(writer.subscribe, writer.getRevision);

  useEffect(() => watchToday(date => {
    if (date !== today) {
      setToday(date);
      setSelected(current => current > date ? date : current);
      setAnchor(date);
    }
  }), [today]);
  useEffect(() => {
    writer.open(selected);
    const onHidden = () => {
      if (document.visibilityState === 'hidden') void writer.flush(selected);
    };
    const onPageHide = () => { void writer.flush(selected); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      void writer.flush(selected);
    };
  }, [writer, selected]);

  const weekly = mobile && !fullMonth;
  const month = firstOfMonth(anchor);
  const weekStart = firstOfWeek(anchor);
  const weekEnd = shiftDay(weekStart, 6);
  const monthEnd = shiftDay(shiftMonth(month, 1), -1);
  const start = weekly && weekStart < month ? weekStart : month;
  const end = [weekly && weekEnd > monthEnd ? weekEnd : monthEnd, today].sort()[0];
  const { month: snapshot, selectedDay, custom } = useDayData(uid, start, end, selected);
  const dates = Array.from({ length: weekly ? 7 : dateFromKey(monthEnd).getDate() },
    (_, index) => shiftDay(weekly ? weekStart : month, index));
  const loadedDates = [];
  for (let date = start; date <= end; date = shiftDay(date, 1)) loadedDates.push(date);
  const records = Object.fromEntries(loadedDates.map(date => [date, writer.record(date, snapshot.data?.[date])]));
  const entry = writer.record(selected, selectedDay);
  if (selected >= start && selected <= end) records[selected] = entry;

  const select = (date) => {
    if (date > today) return;
    if (date !== selected) void writer.flush(selected);
    setSelected(date);
    setAnchor(date);
  };
  const canStepForward = weekly ? shiftDay(weekStart, 7) <= today : shiftMonth(month, 1) <= today;
  const step = (direction) => {
    if (direction > 0 && !canStepForward) return;
    if (weekly) {
      const date = shiftDay(anchor, direction * 7);
      select(date <= today ? date : today);
    } else setAnchor(shiftMonth(month, direction));
  };

  const title = trDate(dateFromKey(selected), { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <main className="day-page">
      <header className="day-heading">
        <h1 ref={heading} tabIndex={-1}>{title.charAt(0).toUpperCase() + title.slice(1)}</h1>
        {selected !== today && <button type="button" className="day-link" onClick={() => {
          select(today);
          heading.current.focus({ preventScroll: true });
        }}>{tr('Back to today')}</button>}
      </header>
      <div className="day-layout">
        <div className="day-calendar-panel">
          <DayCalendar month={month} dates={dates} today={today} selected={selected} records={records} loaded={!!snapshot.data}
            weekly={weekly} mobile={mobile} onToggleMode={() => setFullMonth(!fullMonth)}
            onSelect={select} onStep={step} canStepForward={canStepForward} />
        </div>
        <DayEditor uid={uid} selected={selected} entry={entry} remote={selectedDay} custom={[...custom, ...writer.custom(selected)]} writer={writer} />
        <DaySidebar uid={uid} selected={selected} tasks={tasks} statuses={statuses} currency={currency} />
      </div>
    </main>
  );
}
