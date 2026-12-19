import { useMemo, useState, useRef, useEffect } from 'react';
import MiaMark from '../UI/MiaMark';
import ThemeSwitch from '../UI/ThemeSwitch';
import { Link } from 'react-router-dom';
import { ChevronRight, ChevronDown, ListFilter, CircleCheck, CircleDashed, RefreshCw, Plus, Repeat, Pencil, RotateCcw, History, Sun, Moon } from 'lucide-react';
import CustomSelect from '../UI/CustomSelect';
import safeStorage from '../../utils/safeStorage';
import { formatDisplayDate } from '../../utils/recurrence';
import {
  DEFAULT_BOARD_FILTERS, filterBoardTasks, sortBoardTasks, buildSections, boardStats, statusKind,
  priorityTone, daysLeft, leftLabel, chartMonths, chartSeries, smoothPath, localDateStr, completionDays, hourBuckets,
} from '../../utils/tasksBoard';
import './TasksBoard.css';
import { tr, trDate, trMark, trRecurrence, trValue } from '../../i18n';
import { useAccess } from '../../context/AccessContext';

const FILTERS_KEY = 'tasks_board_filters';
const MONTH_KEY = 'tasks_board_month';
const CHART_OPEN_KEY = 'tasks_board_chart_open';
const HOURS_OPEN_KEY = 'tasks_board_hours_open';
const MONTHS = [trMark('January'), trMark('February'), trMark('March'), trMark('April'), trMark('May'), trMark('June'), trMark('July'), trMark('August'), trMark('September'), trMark('October'), trMark('November'), trMark('December')];

const loadFilters = () => {
  try {
    const saved = JSON.parse(safeStorage.getItem(FILTERS_KEY, 'null'));
    return saved && typeof saved === 'object' ? { ...DEFAULT_BOARD_FILTERS, ...saved } : DEFAULT_BOARD_FILTERS;
  } catch {
    return DEFAULT_BOARD_FILTERS;
  }
};

const StatusIcon = ({ kind, size = 17 }) => {
  if (kind === 'done') return <CircleCheck size={size} className="tb-ic tb-ic-done" />;
  if (kind === 'progress') return <RefreshCw size={size} className="tb-ic tb-ic-progress" />;
  return <CircleDashed size={size} className="tb-ic tb-ic-todo" />;
};

const Dot = ({ tone, title }) => <span className={`tb-dot tb-dot-${tone}`} title={title} aria-label={title} />;

const capitalize = (s) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : '');

/** Срок в формате таблицы задач: 21.11.26 */
const shortDate = (iso) => {
  const [y, m, d] = String(iso).split('-');
  return y && m && d ? `${d}.${m}.${y.slice(2)}` : iso;
};

/** Постоянный цвет плашки проекта (один из трёх тонов) */
const projectTone = (name) => `t${([...String(name)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 3) + 1}`;

/** Обёртка CustomSelect: подсвечивается, когда фильтр отличается от значения по умолчанию */
const FilterSelect = ({ label, isSet, minWidth, ...props }) => (
  <label className="tb-label">{label}
    <span className={`tb-sel${isSet ? ' is-set' : ''}`} style={{ minWidth }}><CustomSelect {...props} /></span>
  </label>
);

/** Открыт ли сворачиваемый блок; выбор запоминается на этом устройстве (как в таблице задач Veyvo) */
const useOpen = (key, defaultOpen) => {
  const [open, setOpenState] = useState(() => {
    const saved = safeStorage.getItem(key, '');
    return saved === '1' ? true : saved === '0' ? false : defaultOpen;
  });
  const setOpen = (v) => { setOpenState(v); safeStorage.setItem(key, v ? '1' : '0'); };
  return [open, setOpen];
};

const FoldButton = ({ open, onToggle }) => (
  <button type="button" className="tb-fold" aria-expanded={open} title={open ? tr('Collapse') : tr('Expand')} onClick={onToggle}>
    {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
  </button>
);

/* ---------- График «Tasks by day» ---------- */
const TasksChart = ({ tasks }) => {
  const [open, setOpen] = useOpen(CHART_OPEN_KEY, true);
  const [now] = useState(() => Date.now()); // «сегодня» фиксируется при открытии страницы
  const months = useMemo(() => chartMonths(tasks, now), [tasks, now]);
  const current = localDateStr(now).slice(0, 7);
  const [month, setMonth] = useState(() => {
    const saved = safeStorage.getItem(MONTH_KEY, '');
    return /^\d{4}-\d{2}$/.test(saved) ? saved : current;
  });
  const shownMonth = months.includes(month) ? month : current;
  const plotRef = useRef(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(320, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const list = useMemo(() => chartSeries(tasks, shownMonth, now), [tasks, shownMonth, now]);
  const today = localDateStr(now);
  const W = width, H = 230, L = 34, R = 10, T = 14, B = 24;
  const n = list.length;
  const maxV = Math.max(4, ...list.map(p => Math.max(p.planned, p.done || 0)));
  const step = Math.max(1, Math.ceil(maxV / 4)), top = step * 4;
  const x = d => L + (W - L - R) * (n === 1 ? 0.5 : (d - 1) / (n - 1));
  const yv = v => T + (H - T - B) * (1 - v / top);
  const plan = list.map(p => [x(p.day), yv(p.planned)]);
  const done = list.filter(p => p.done !== null).map(p => [x(p.day), yv(p.done)]);
  const todayPoint = list.find(p => p.key === today);

  const onMove = (e) => {
    const r = plotRef.current.getBoundingClientRect();
    const px = (e.clientX - r.left) * (W / r.width);
    setHover(list.reduce((a, b) => (Math.abs(x(b.day) - px) < Math.abs(x(a.day) - px) ? b : a), list[0]));
  };

  return (
    <section className={`tb-panel tb-chart${open ? '' : ' is-collapsed'}`} aria-label={tr('Tasks by day')}>
      <div className="tb-chart-head">
        <FoldButton open={open} onToggle={() => setOpen(!open)} />
        <h2>{tr('Tasks by day')}</h2>
        {open && <>
        <div className="tb-legend"><span className="tb-lg tb-lg-plan">{tr('Planned for the day')}</span><span className="tb-lg tb-lg-done">{tr('Done that day')}</span></div>
        <FilterSelect
          label={tr('Month')} minWidth={150}
          value={shownMonth}
          onChange={(v) => { setMonth(v); safeStorage.setItem(MONTH_KEY, v); }}
          options={months.map(m => ({ value: m, label: `${tr(MONTHS[Number(m.slice(5, 7)) - 1])} ${m.slice(0, 4)}` }))}
        />
        </>}
      </div>
      {open && <>
      <div className="tb-plot" ref={plotRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Planned and done tasks by day')}>
          {[0, 1, 2, 3, 4].map(i => (
            <g key={i}>
              <line className="tb-grid" x1={L} x2={W - R} y1={yv(step * i)} y2={yv(step * i)} />
              <text className="tb-ax" x={L - 6} y={yv(step * i) + 3} textAnchor="end">{step * i}</text>
            </g>
          ))}
          {list.filter(p => n <= 20 || (p.day - 1) % 3 === 0).map(p => (
            <text key={p.day} className="tb-ax" x={x(p.day)} y={H - 6} textAnchor="middle">{p.day}</text>
          ))}
          {todayPoint && (
            <g>
              <line x1={x(todayPoint.day)} x2={x(todayPoint.day)} y1={T} y2={H - B} className="tb-today-line" />
              <text className="tb-ax" x={x(todayPoint.day)} y={T - 3} textAnchor="middle">{tr('today')}</text>
            </g>
          )}
          <path d={smoothPath(plan)} className="tb-line tb-line-plan" />
          <path d={smoothPath(done)} className="tb-line tb-line-done" />
          {hover && <line x1={x(hover.day)} x2={x(hover.day)} y1={T} y2={H - B} className="tb-cursor" />}
        </svg>
        {hover && (
          <div className="tb-tip" style={{ '--tip-x': `${(x(hover.day) / W) * 100}%`, top: `${(yv(Math.max(hover.planned, hover.done || 0)) / H) * 100}%` }}>
            <b>{trDate(new Date(`${hover.key}T12:00:00`), { day: 'numeric', month: 'long' })}</b><br />{tr('Planned')}: {hover.planned}<br />{tr('Done')}: {hover.done ?? '—'}
          </div>
        )}
      </div>
      <p className="tb-note">{tr('“Planned” — tasks with a deadline on that day. “Done” — tasks completed that day; the completion date is recorded for tasks finished from now on.')}</p>
      </>}
    </section>
  );
};

/* ---------- «Done by hour»: задачи, выполненные в выбранный день, по часам ---------- */
const pad2 = (n) => String(n).padStart(2, '0');
const dayLabel = (iso) => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };

const HoursChart = ({ tasks }) => {
  const [open, setOpen] = useOpen(HOURS_OPEN_KEY, false);
  const days = useMemo(() => completionDays(tasks), [tasks]);
  const [now] = useState(() => Date.now());
  const today = localDateStr(now);
  const [pickedDay, setPickedDay] = useState('');
  const day = days.some(d => d.day === pickedDay) ? pickedDay : (days.find(d => d.day === today) || days[0])?.day || '';
  const buckets = useMemo(() => (day ? hourBuckets(tasks, day) : []), [tasks, day]);
  const counts = buckets.map(b => b.length);
  const busiest = counts.length ? counts.indexOf(Math.max(...counts)) : 0;
  const [pickedHour, setPickedHour] = useState(null);
  const hour = pickedHour !== null && counts[pickedHour] ? pickedHour : busiest;
  const items = buckets[hour] || [];
  const W = 720, H = 160, B = 22, T = 14, bw = W / 24;
  const max = Math.max(1, ...counts);

  return (
    <section className={`tb-panel tb-chart${open ? '' : ' is-collapsed'}`} aria-label={tr('Done by hour')}>
      <div className="tb-chart-head">
        <FoldButton open={open} onToggle={() => setOpen(!open)} />
        <h2>{tr('Done by hour')}</h2>
        {open && days.length > 0 && (
          <FilterSelect label={tr('Day')} minWidth={150} value={day}
            onChange={(v) => { setPickedDay(v); setPickedHour(null); }}
            options={days.map(d => ({ value: d.day, label: `${dayLabel(d.day)} — ${d.count}` }))} />
        )}
      </div>
      {open && (days.length === 0 ? (
        <p className="tb-note">{tr('No tasks with a completion time yet. The time is recorded for tasks finished from now on.')}</p>
      ) : (
        <div className="tb-hours">
          <div className="tb-hour-plot" tabIndex={0}>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Tasks done by hour on {day}', { day: dayLabel(day) })}>
              {counts.map((c, h) => {
                const bh = ((H - B - T) * c) / max, x = h * bw + 3, y = H - B - bh;
                return (
                  <g key={h}>
                    <rect className={`tb-hbar${c ? '' : ' is-empty'}${c && h === hour ? ' is-on' : ''}`} x={x} y={c ? y : H - B - 1}
                      width={bw - 6} height={c ? bh : 1} rx={3} onClick={() => c && setPickedHour(h)}>
                      <title>{`${pad2(h)}:00 — ${c}`}</title>
                    </rect>
                    {c > 0 && <text className="tb-ax" x={x + (bw - 6) / 2} y={y - 3} textAnchor="middle">{c}</text>}
                    {h % 3 === 0 && <text className="tb-ax" x={x + (bw - 6) / 2} y={H - 6} textAnchor="middle">{pad2(h)}</text>}
                  </g>
                );
              })}
            </svg>
          </div>
          <ul className="tb-hlist">
            <li className="tb-hl-head">{pad2(hour)}:00–{pad2(hour)}:59 · {items.length}</li>
            {items.map(t => (
              <li key={t.id}><span>{t.title || tr('Untitled')}</span><span className="tb-muted">{new Date(t.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
};

/* ---------- Строка задачи ---------- */
const TaskRow = ({ task, statuses, expanded, onToggleExpand, onToggleStatus, onEditTask }) => {
  const kind = statusKind(task.status, statuses);
  const left = kind === 'done' ? null : daysLeft(task.deadline);
  const leftCls = left === null ? '' : left < 0 ? 'late' : left === 0 ? 'today' : left <= 7 ? 'soon' : '';
  const tone = priorityTone(task.priority);
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  const tags = Array.isArray(task.tags) ? task.tags : (task.tags ? [task.tags] : []);
  const details = [
    task.desc && [tr('Description'), <p className="tb-pre">{task.desc}</p>],
    tags.length > 0 && [tr('Tags'), <p>{tags.map(t => <span key={t} className="tb-tag">#{t}</span>)}</p>],
    subtasks.length > 0 && [tr('Subtasks'), (
      <div>
        <p className="tb-muted">{tr('{done} of {total} done', { done: subtasks.filter(s => s.isCompleted).length, total: subtasks.length })}</p>
        <ul className="tb-subtasks">{subtasks.map((s, i) => <li key={s.id || i} className={s.isCompleted ? 'is-done' : ''}>{s.title || s.text || tr('Subtask')}</li>)}</ul>
      </div>
    )],
    (task.startTime || task.deadlineTime) && [tr('Time'), <p>{[task.startTime, task.deadlineTime].filter(Boolean).join(' – ')}</p>],
    task.recurrence && task.recurrence !== 'none' && [tr('Repeats'), <p>{trRecurrence(task.recurrence)}{task.recurrenceEndDate ? ` ${tr('until {date}', { date: formatDisplayDate(task.recurrenceEndDate) })}` : ''}</p>],
    task.createdAt && [tr('Created'), <p>{formatDisplayDate(new Date(task.createdAt))}</p>],
    task.completedAt && [tr('Completed'), <p>{formatDisplayDate(new Date(task.completedAt))}</p>],
  ].filter(Boolean);

  const toggle = () => onToggleExpand(task.id);
  return (
    <>
      <tr className={`tb-row${kind === 'done' ? ' is-done' : ''}`} tabIndex={0} aria-expanded={expanded}
        onClick={toggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
        <td className="tb-t">
          <span className="tb-caret"><ChevronRight size={13} /></span>
          {task.title || tr('Untitled')}<MiaMark item={task} />
          {task.recurrence && task.recurrence !== 'none' && <Repeat size={12} className="tb-repeat" aria-label={tr('Repeats')} />}
        </td>
        <td className="tb-proj">{task.project ? <span className={`tb-badge ${projectTone(task.project)}`}>{task.project}</span> : <span className="tb-muted">—</span>}</td>
        <td className="tb-st">
          <button type="button" className="tb-status-btn"
            title={`${capitalize(trValue(task.status))} — ${kind === 'done' ? tr('click to reopen') : tr('click to mark as done')}`}
            aria-label={kind === 'done' ? tr('Reopen') : tr('Mark as done')}
            onClick={(e) => { e.stopPropagation(); onToggleStatus(task.id, e); }}>
            <StatusIcon kind={kind} />
          </button>
        </td>
        <td className="tb-pr"><Dot tone={tone} title={capitalize(trValue(task.priority)) || tr('No priority')} /></td>
        <td className="tb-due">{task.deadline ? shortDate(task.deadline) : <span className="tb-muted">—</span>}</td>
        <td className="tb-left">{left !== null && <span className={`tb-pill ${leftCls}`}>{leftLabel(left)}</span>}</td>
      </tr>
      {expanded && (
        <tr className="tb-detail">
          <td colSpan={6}>
            <div className="tb-box">
              {details.length ? details.map(([label, node]) => (
                <div key={label} className="tb-box-row"><b>{label}</b><div>{node}</div></div>
              )) : <p className="tb-muted">{tr('No details yet.')}</p>}
              <div className="tb-box-actions">
                <button type="button" className="tb-btn" onClick={() => onEditTask(task)}><Pencil size={14} /> {tr('Edit')}</button>
                <button type="button" className="tb-btn" onClick={(e) => onToggleStatus(task.id, e)}>
                  {kind === 'done' ? <><RotateCcw size={14} /> {tr('Reopen')}</> : <><CircleCheck size={14} /> {tr('Mark as done')}</>}
                </button>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
};

/* ---------- Страница ---------- */
const TasksBoardView = ({ tasks = [], statuses = [], priorities = [], projects = [], theme, look, onThemeChange, onEditTask, onToggleStatus, onAddTask, viewSwitch = null }) => {
  const access = useAccess('tasks');
  const [filters, setFiltersState] = useState(loadFilters);
  const [expanded, setExpanded] = useState(() => new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRef = useRef(null);
  const filterBtnRef = useRef(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const panel = filterRef.current;
    const menu = document.querySelector('.sidebar-mobile');
    if (!panel || !menu) return;
    const overflow = panel.getBoundingClientRect().bottom - menu.getBoundingClientRect().top + 8;
    if (overflow > 0) window.scrollBy({ top: overflow, behavior: 'smooth' });
  }, [filtersOpen]);

  // Панель фильтров закрывается кликом мимо неё и клавишей Escape
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onDown = (e) => {
      if (filterRef.current?.contains(e.target) || filterBtnRef.current?.contains(e.target)) return;
      if (e.target.closest?.('.custom-select-dropdown')) return; // выпадающий список внутри панели
      setFiltersOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') { setFiltersOpen(false); filterBtnRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [filtersOpen]);
  const sectionRefs = useRef({});
  const rootRef = useRef(null);
  const topRef = useRef(null);

  // Палитра страницы задач действует, пока страница открыта (фон, сайдбар, модалки)
  useEffect(() => {
    document.body.classList.add('tb-body');
    return () => document.body.classList.remove('tb-body');
  }, []);

  // Высота липкой шапки — чтобы панель фильтров прилипала сразу под ней
  useEffect(() => {
    const top = topRef.current, root = rootRef.current;
    if (!top || !root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => root.style.setProperty('--tb-top-h', `${top.offsetHeight}px`));
    ro.observe(top);
    return () => ro.disconnect();
  }, []);

  const setFilters = (patch) => {
    setFiltersState(prev => {
      const next = { ...prev, ...patch };
      safeStorage.setItem(FILTERS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const stats = useMemo(() => boardStats(tasks, statuses), [tasks, statuses]);
  const allSections = useMemo(() => buildSections(tasks, { priorities, statuses }), [tasks, priorities, statuses]);
  const visible = useMemo(
    () => sortBoardTasks(filterBoardTasks(tasks, filters, statuses, priorities), filters.sort),
    [tasks, filters, statuses, priorities]
  );
  const sections = useMemo(() => buildSections(visible, { priorities, statuses }), [visible, priorities, statuses]);

  const isDefault = Object.keys(DEFAULT_BOARD_FILTERS).every(k => filters[k] === DEFAULT_BOARD_FILTERS[k]);
  const setCount = ['project', 'status', 'priority', 'sort'].filter(k => filters[k] !== DEFAULT_BOARD_FILTERS[k]).length;
  const allExpanded = visible.length > 0 && visible.every(t => expanded.has(t.id));

  const toggleExpand = (id) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const jumpTo = (key) => {
    if (!sections.some(s => s.key === key)) setFilters({ ...DEFAULT_BOARD_FILTERS, status: '' });
    requestAnimationFrame(() => sectionRefs.current[key]?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const projectOptions = [{ value: '', label: tr('All') }, ...[...new Set([...projects, ...tasks.map(t => t.project).filter(Boolean)])].map(p => ({ value: p, label: p })), { value: '__none__', label: tr('No project') }];
  const statusOptions = [{ value: 'open', label: tr('Open') }, ...statuses.map(s => ({ value: s, label: capitalize(trValue(s)) })), { value: '', label: tr('All') }];
  const priorityOptions = [{ value: '', label: tr('All') }, ...[...priorities].reverse().map(p => ({ value: p, label: capitalize(trValue(p)) }))];
  const sortOptions = [{ value: '', label: tr('Newest first') }, { value: 'asc', label: tr('Deadline: soonest') }, { value: 'desc', label: tr('Deadline: latest') }];

  return (
    <div className="main-content tb" ref={rootRef}>
      <div className="tb-top" ref={topRef}>
        <header className="tb-header">
          <h1>{tr('Tasks')}</h1>
          {viewSwitch}
          <details className="tb-info">
            <summary title={tr('Legend')} aria-label={tr('Legend')}>i</summary>
            <ul>
              <li><b>{tr('Status:')}</b> <StatusIcon kind="todo" size={14} /> {tr('not started ·')} <StatusIcon kind="progress" size={14} /> {tr('in progress ·')} <StatusIcon kind="done" size={14} /> {tr('done. Click the icon to mark a task done or reopen it.')}</li>
              <li><b>{tr('Priority:')}</b> <Dot tone="high" title={tr('High')} /> {tr('high ·')} <Dot tone="mid" title={tr('Medium')} /> {tr('medium ·')} <Dot tone="low" title={tr('Low')} /> {tr('low.')}</li>
              <li><b>{tr('Left:')}</b> {tr('days until the deadline; due within a week is highlighted, overdue is red.')}</li>
              <li>{tr('Click a row to see description, subtasks and actions. Filters are remembered on this device.')}</li>
            </ul>
          </details>
          <div className="tb-header-actions">
            {onThemeChange && (look === 'new' ? <ThemeSwitch theme={theme} onThemeChange={onThemeChange} /> : (
              <div className="tb-theme" role="group" aria-label={tr('Theme')}>
                <button type="button" className={theme !== 'dark' ? 'on' : ''} title={tr('Light')} aria-label={tr('Light theme')} onClick={() => onThemeChange('light')}><Sun size={14} /></button>
                <button type="button" className={theme === 'dark' ? 'on' : ''} title={tr('Dark')} aria-label={tr('Dark theme')} onClick={() => onThemeChange('dark')}><Moon size={14} /></button>
              </div>
            ))}
            {!access.isGuest && <Link to="/tasks/classic" className="tb-btn" title={tr('The previous task page')}><History size={14} /> {tr('Classic view')}</Link>}
            {access.canEdit && <button type="button" className="tb-btn tb-btn-primary" onClick={onAddTask}><Plus size={15} /> {tr('New task')}</button>}
          </div>
        </header>
        <div className="tb-stats">
          <div className="tb-card tb-card-accent"><b>{stats.open}</b><small>{tr('open tasks')}</small></div>
          <div className="tb-card"><b>{stats.high}</b><small><Dot tone="high" title={tr('High')} /> {tr('high priority')}</small></div>
          <div className="tb-card"><b>{stats.progress}</b><small><StatusIcon kind="progress" size={13} /> {tr('in progress')}</small></div>
          <div className="tb-card tb-card-split">
            <div><b className={stats.overdue ? 'is-late' : ''}>{stats.overdue}</b><small>{tr('overdue')}</small></div>
            <div><b>{stats.today}</b><small>{tr('today')}</small></div>
            <div><b>{stats.week}</b><small>{tr('this week')}</small></div>
          </div>
          <div className="tb-card"><b>{stats.done}</b><small><StatusIcon kind="done" size={13} /> {tr('done')}</small></div>
        </div>
      </div>

      <nav className="tb-toc" aria-label={tr('Sections')}>
        {allSections.map(s => (
          <button type="button" key={s.key} onClick={() => jumpTo(s.key)}>
            {s.tone === 'done' ? <StatusIcon kind="done" size={13} /> : <Dot tone={s.tone} title={s.title} />}
            {s.title} <span>{s.tasks.length}</span>
          </button>
        ))}
      </nav>

      <div className="tb-bar">
        <input className="tb-search" type="search" placeholder={tr('Search…')} aria-label={tr('Search')}
          value={filters.query} onChange={(e) => setFilters({ query: e.target.value })} />
        <div className="tb-fwrap">
          <button type="button" ref={filterBtnRef} className={`tb-btn${filtersOpen || setCount ? ' tb-btn-primary' : ''}`}
            aria-expanded={filtersOpen} aria-controls="tb-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            <ListFilter size={14} /> {tr('Filter')}{setCount > 0 && <span className="tb-fcount">{setCount}</span>}
          </button>
          {filtersOpen && (
            <div className="tb-fpanel" id="tb-filters" ref={filterRef} role="dialog" aria-label={tr('Filters')}>
              <FilterSelect label={tr('Project')} minWidth={110} isSet={filters.project !== DEFAULT_BOARD_FILTERS.project}
                value={filters.project} onChange={(v) => setFilters({ project: v })} options={projectOptions} searchable={projectOptions.length > 8} />
              <FilterSelect label={tr('Status')} minWidth={110} isSet={filters.status !== DEFAULT_BOARD_FILTERS.status}
                value={filters.status} onChange={(v) => setFilters({ status: v })} options={statusOptions} />
              <FilterSelect label={tr('Priority')} minWidth={100} isSet={filters.priority !== DEFAULT_BOARD_FILTERS.priority}
                value={filters.priority} onChange={(v) => setFilters({ priority: v })} options={priorityOptions} />
              <FilterSelect label={tr('Sort')} minWidth={150} isSet={filters.sort !== DEFAULT_BOARD_FILTERS.sort}
                value={filters.sort} onChange={(v) => setFilters({ sort: v })} options={sortOptions} />
            </div>
          )}
        </div>
        {!isDefault && <button type="button" className="tb-btn tb-btn-primary" onClick={() => setFilters(DEFAULT_BOARD_FILTERS)}>{tr('✕ Reset')}</button>}
        <button type="button" className="tb-btn" onClick={() => setExpanded(allExpanded ? new Set() : new Set(visible.map(t => t.id)))}>
          {allExpanded ? tr('Collapse all') : tr('Expand all')}
        </button>
      </div>

      {sections.length === 0 && (
        <p className="tb-empty">{tasks.length === 0 ? tr('No tasks yet — create the first one.') : tr('Nothing found — press “Reset”.')}</p>
      )}

      {sections.map(sec => (
        <section key={sec.key} className={`tb-sec${sec.key === 'done' ? ' is-done' : ''}`} ref={el => { sectionRefs.current[sec.key] = el; }}>
          <h2>
            {sec.tone === 'done' ? <StatusIcon kind="done" size={16} /> : <Dot tone={sec.tone} title={sec.title} />}
            {sec.title} <span className="tb-cnt">{sec.tasks.length}</span>
          </h2>
          <div className="tb-panel tb-wrap" tabIndex={0}>
            <table className="tb-priority-table">
              <colgroup>
                <col />
                <col className="tb-priority-project" />
                <col className="tb-priority-status" />
                <col className="tb-priority-level" />
                <col className="tb-priority-deadline" />
                <col className="tb-priority-left" />
              </colgroup>
              <thead>
                <tr><th>{tr('Task')}</th><th>{tr('Project')}</th><th>{tr('Status')}</th><th>{tr('Priority')}</th><th>{tr('Deadline')}</th><th>{tr('Left')}</th></tr>
              </thead>
              <tbody>
                {sec.tasks.map(t => (
                  <TaskRow key={t.id} task={t} statuses={statuses} expanded={expanded.has(t.id)}
                    onToggleExpand={toggleExpand} onToggleStatus={onToggleStatus} onEditTask={onEditTask} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {/* Графики - под списком: первая задача видна без прокрутки (N66) */}
      <TasksChart tasks={tasks} />
      <HoursChart tasks={tasks} />
    </div>
  );
};

export default TasksBoardView;
