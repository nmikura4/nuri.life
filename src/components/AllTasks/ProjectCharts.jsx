import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import CustomSelect from '../UI/CustomSelect';
import safeStorage from '../../utils/safeStorage';
import { smoothPath } from '../../utils/tasksBoard';
import { projectChartMonths, projectChartSeries, projectHourDays, projectHourBuckets } from '../../utils/projectCharts';
import { tr, trDate, trMark } from '../../i18n';

/**
 * Графики вида «Projects» (Veyvo №913, шеф 11.12.2026) — как на странице задач на компьютере:
 * «Tasks by day» (запланировано, сделано, правки помощника и дизайнера) и «Done by hour».
 * Числа приходят готовыми в taskBoard/charts (см. utils/projectCharts.js).
 */
const MONTHS = [trMark('January'), trMark('February'), trMark('March'), trMark('April'), trMark('May'), trMark('June'), trMark('July'), trMark('August'), trMark('September'), trMark('October'), trMark('November'), trMark('December')];
const DAY_OPEN_KEY = 'projects_chart_open';
const HOURS_OPEN_KEY = 'projects_hours_open';
const MONTH_KEY = 'projects_chart_month';
const pad2 = (n) => String(n).padStart(2, '0');
const dayLabel = (iso) => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };

const useOpen = (key, defaultOpen) => {
  const [open, setOpenState] = useState(() => {
    const saved = safeStorage.getItem(key, '');
    return saved === '1' ? true : saved === '0' ? false : defaultOpen;
  });
  const setOpen = (v) => { setOpenState(v); safeStorage.setItem(key, v ? '1' : '0'); };
  return [open, setOpen];
};

const Fold = ({ open, onToggle }) => (
  <button type="button" className="tb-fold" aria-expanded={open} title={open ? tr('Collapse') : tr('Expand')} onClick={onToggle}>
    {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
  </button>
);

const Select = ({ label, minWidth, ...props }) => (
  <label className="tb-label">{label}
    <span className="tb-sel" style={{ minWidth }}><CustomSelect {...props} /></span>
  </label>
);

const LEGEND = [
  ['done', trMark('Сделано'), 'tb-lg-done'],
  ['planned', trMark('Planned'), 'tb-lg-plan'],
  ['helper', trMark('Helper'), 'pc-lg-hlp'],
  ['designer', trMark('Designer'), 'pc-lg-des'],
];
const LINES = [
  ['planned', 'tb-line-plan'],
  ['done', 'tb-line-done'],
  ['helper', 'pc-line-hlp'],
  ['designer', 'pc-line-des'],
];

const DayChart = ({ chart }) => {
  const [open, setOpen] = useOpen(DAY_OPEN_KEY, true);
  const months = useMemo(() => projectChartMonths(chart), [chart]);
  const current = (chart?.today || '').slice(0, 7);
  const [month, setMonth] = useState(() => safeStorage.getItem(MONTH_KEY, ''));
  const shown = months.includes(month) ? month : (months.includes(current) ? current : months[months.length - 1] || '');
  const plotRef = useRef(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(320, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const list = useMemo(() => projectChartSeries(chart, shown), [chart, shown]);
  if (!list.length) return null;
  const W = width, H = 230, L = 34, R = 10, T = 14, B = 24;
  const n = list.length;
  const maxV = Math.max(4, ...list.map(p => Math.max(p.planned, p.done || 0, p.helper || 0, p.designer || 0)));
  const step = Math.max(1, Math.ceil(maxV / 4)), top = step * 4;
  const x = d => L + (W - L - R) * (n === 1 ? 0.5 : (d - 1) / (n - 1));
  const yv = v => T + (H - T - B) * (1 - v / top);
  const todayPoint = list.find(p => p.key === chart.today);
  const onMove = (e) => {
    const r = plotRef.current.getBoundingClientRect();
    const px = (e.clientX - r.left) * (W / r.width);
    setHover(list.reduce((a, b) => (Math.abs(x(b.day) - px) < Math.abs(x(a.day) - px) ? b : a), list[0]));
  };

  return (
    <section className={`tb-panel tb-chart${open ? '' : ' is-collapsed'}`} aria-label={tr('Tasks by day')}>
      <div className="tb-chart-head">
        <Fold open={open} onToggle={() => setOpen(!open)} />
        <h2>{tr('Tasks by day')}</h2>
        {open && <>
          <div className="tb-legend">{LEGEND.map(([k, label, cls]) => <span key={k} className={`tb-lg ${cls}`}>{tr(label)}</span>)}</div>
          <Select label={tr('Month')} minWidth={150} value={shown}
            onChange={(v) => { setMonth(v); safeStorage.setItem(MONTH_KEY, v); }}
            options={months.map(m => ({ value: m, label: `${tr(MONTHS[Number(m.slice(5, 7)) - 1])} ${m.slice(0, 4)}` }))} />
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
            {LINES.map(([k, cls]) => (
              <path key={k} d={smoothPath(list.filter(p => p[k] !== null).map(p => [x(p.day), yv(p[k])]))} className={`tb-line ${cls}`} />
            ))}
            {hover && <line x1={x(hover.day)} x2={x(hover.day)} y1={T} y2={H - B} className="tb-cursor" />}
          </svg>
          {hover && (
            <div className="tb-tip" style={{ '--tip-x': `${(x(hover.day) / W) * 100}%`, top: `${(yv(Math.max(hover.planned, hover.done || 0)) / H) * 100}%` }}>
              <b>{trDate(new Date(`${hover.key}T12:00:00`), { day: 'numeric', month: 'long' })}</b><br />{tr('Planned')}: {hover.planned}<br />{tr('Сделано')}: {hover.done ?? '—'}
              <br />{tr('Helper edits')}: {hover.helper ?? '—'}<br />{tr('Designer edits')}: {hover.designer ?? '—'}
            </div>
          )}
        </div>
        <p className="tb-note">{tr('Veyvo task file (with nuri.life and personal tasks). “Planned” — open tasks due that day; “Done” — tasks closed that day; edits — commits of the helper and the designer. Counted on the computer, as on its task page.')}</p>
      </>}
    </section>
  );
};

const HoursChart = ({ hours }) => {
  const [open, setOpen] = useOpen(HOURS_OPEN_KEY, false);
  const days = useMemo(() => projectHourDays(hours), [hours]);
  const [pickedDay, setPickedDay] = useState('');
  const [pickedHour, setPickedHour] = useState(null);
  const today = (() => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; })();
  const day = days.some(d => d.day === pickedDay) ? pickedDay : (days.find(d => d.day === today) || days[0])?.day || '';
  const buckets = useMemo(() => (day ? projectHourBuckets(hours, day) : []), [hours, day]);
  const counts = buckets.map(b => b.length);
  const busiest = counts.length ? counts.indexOf(Math.max(...counts)) : 0;
  const hour = pickedHour !== null && counts[pickedHour] ? pickedHour : busiest;
  const items = buckets[hour] || [];
  const W = 720, H = 160, B = 22, T = 14, bw = W / 24;
  const max = Math.max(1, ...counts);

  return (
    <section className={`tb-panel tb-chart${open ? '' : ' is-collapsed'}`} aria-label={tr('Done by hour')}>
      <div className="tb-chart-head">
        <Fold open={open} onToggle={() => setOpen(!open)} />
        <h2>{tr('Done by hour')}</h2>
        {open && days.length > 0 && (
          <Select label={tr('Day')} minWidth={150} value={day}
            onChange={(v) => { setPickedDay(v); setPickedHour(null); }}
            options={days.map(d => ({ value: d.day, label: `${dayLabel(d.day)} — ${d.count}` }))} />
        )}
      </div>
      {open && (days.length === 0 ? (
        <p className="tb-note">{tr('No closed tasks with commits yet.')}</p>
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
            {items.map((t, i) => (
              <li key={`${t.num}-${i}`}><span><b>№{t.num}</b> {t.title}</span><span className="tb-muted" title={tr('Time spent on the task')}>{t.spent || '—'}</span></li>
            ))}
          </ul>
          <p className="tb-note">{tr('Closing time is the time of the task’s last commit (releases excluded). Click a bar to see its tasks.')}</p>
        </div>
      ))}
    </section>
  );
};

const ProjectCharts = ({ charts }) => {
  if (!charts || typeof charts !== 'object' || !charts.chart) return null;
  return <>
    <DayChart chart={charts.chart} />
    <HoursChart hours={charts.hours} />
  </>;
};

export default ProjectCharts;
