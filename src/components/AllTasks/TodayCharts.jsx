import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, AlarmClock, CalendarClock, CircleCheck, Image } from 'lucide-react';
import { recentDays, overdueByAge, AGE_WHO } from '../../utils/today';
import { tr, trDate, trMark } from '../../i18n';

/**
 * Графики «Today» (Veyvo №940, шеф 13.12.2026: а + б + в): цифры дня сверху, «Done in 14 days» и «Overdue by age».
 * Палитра и панели — как у графиков «Projects» (ProjectCharts.jsx), числа — из utils/today.js.
 */
const MONTHS = [trMark('Jan'), trMark('Feb'), trMark('Mar'), trMark('Apr'), trMark('May'), trMark('Jun'), trMark('Jul'), trMark('Aug'), trMark('Sep'), trMark('Oct'), trMark('Nov'), trMark('Dec')];
const WHO_NAMES = { claude: 'Claude', both: trMark('Together'), you: trMark('You'), other: trMark('No owner') };

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** а) Цифры дня; нажатие ведёт к своему разделу */
export const TodayKpis = ({ counts }) => {
  const items = [
    ['decisions', tr('Waiting for you'), counts.decisions, MessageCircle, 'td-sec-decisions'],
    ['overdue', tr('Overdue'), counts.overdue, AlarmClock, 'td-sec-due'],
    ['dueToday', tr('Due today'), counts.dueToday, CalendarClock, 'td-sec-due'],
    ['doneToday', tr('Done today'), counts.doneToday, CircleCheck, 'td-sec-done'],
    ['screens', tr('Screenshot edits'), counts.screens, Image, 'td-sec-screens'],
  ];
  return (
    <nav className="td-kpis" aria-label={tr('Today in numbers')}>
      {items.map(([key, label, value, Icon, target]) => (
        <button key={key} type="button" className={`tb-panel td-kpi td-kpi-${key}${value ? '' : ' is-zero'}`}
          onClick={() => scrollTo(target)} aria-label={`${label}: ${value}`}>
          <span className="td-kpi-label"><Icon size={14} aria-hidden="true" /> {label}</span>
          <b className="td-kpi-num">{value}</b>
        </button>
      ))}
    </nav>
  );
};

/** б) Сделано за 14 дней: столбики по дням + точки «запланировано» */
const SERIES = [
  ['done', 'td-bar-done', trMark('Tasks done'), 'tb-lg-done'],
  ['helper', 'td-bar-hlp', trMark('Helper edits'), 'pc-lg-hlp'],
  ['designer', 'td-bar-des', trMark('Designer edits'), 'pc-lg-des'],
];

export const DoneDaysChart = ({ chart, now }) => {
  const list = useMemo(() => recentDays(chart, 14, now || new Date()), [chart, now]);
  const plotRef = useRef(null);
  const [width, setWidth] = useState(560);
  const hasData = list.length > 0;
  useEffect(() => {
    // ширина рисунка = ширина блока: на телефоне подписи остаются 10 px, а не сжимаются вместе с картинкой
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasData]);
  if (!hasData) {
    return (
      <section className="tb-panel tb-chart td-chart" aria-label={tr('Done in 14 days')}>
        <div className="tb-chart-head"><h2>{tr('Done in 14 days')}</h2></div>
        <p className="tb-muted td-empty">{tr('No numbers from the computer yet.')}</p>
      </section>
    );
  }
  const W = width, H = 200, L = 26, R = 6, T = 14, B = 34;
  const maxV = Math.max(4, ...list.map(p => Math.max(p.done, p.helper, p.designer, p.planned)));
  const step = Math.max(1, Math.ceil(maxV / 4)), top = step * 4;
  const slot = (W - L - R) / list.length;
  const bw = Math.max(3, Math.min(9, (slot - 6) / SERIES.length));
  const yv = v => T + (H - T - B) * (1 - v / top);
  const sum = list.reduce((s, p) => s + p.done, 0);

  return (
    <section className="tb-panel tb-chart td-chart" aria-label={tr('Done in 14 days')}>
      <div className="tb-chart-head">
        <h2>{tr('Done in 14 days')} <span className="tb-cnt">{sum}</span></h2>
        <div className="tb-legend">
          {SERIES.map(([k, , label, cls]) => <span key={k} className={`tb-lg ${cls}`}>{tr(label)}</span>)}
          <span className="tb-lg td-lg-plan">{tr('Planned')}</span>
        </div>
      </div>
      <div className="td-plot" ref={plotRef}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Tasks done, helper and designer edits for the last 14 days')}>
          {[0, 1, 2, 3, 4].map(i => (
            <g key={i}>
              <line className="tb-grid" x1={L} x2={W - R} y1={yv(step * i)} y2={yv(step * i)} />
              <text className="tb-ax" x={L - 5} y={yv(step * i) + 3} textAnchor="end">{step * i}</text>
            </g>
          ))}
          {list.map((p, i) => {
            const x0 = L + slot * i + (slot - bw * SERIES.length) / 2;
            const cx = L + slot * (i + 0.5);
            const last = i === list.length - 1;
            return (
              <g key={p.key} className={last ? 'td-day-today' : undefined}>
                <title>{`${trDate(new Date(`${p.key}T12:00:00`), { day: 'numeric', month: 'short' }, 'en-GB')} — ${tr('done {done}, helper {helper}, designer {designer}, planned {planned}', p)}`}</title>
                <rect x={L + slot * i} y={T} width={slot} height={H - T - B} className="td-hit" />
                {SERIES.map(([k, cls], j) => p[k] > 0 && (
                  <rect key={k} x={x0 + bw * j} y={yv(p[k])} width={bw - 1} height={yv(0) - yv(p[k])} rx={1.5} className={cls} />
                ))}
                {p.planned > 0 && <circle cx={cx} cy={yv(p.planned)} r={2.6} className="td-plan-dot" />}
                {(slot >= 18 || (list.length - 1 - i) % 2 === 0) && <text className="tb-ax" x={cx} y={H - B + 13} textAnchor="middle">{p.day}</text>}
                {(i === 0 || p.day === 1) && !last && <text className="tb-ax" x={cx} y={H - B + 25} textAnchor="middle">{tr(MONTHS[p.month])}</text>}
                {last && <text className="tb-ax td-ax-today" x={cx} y={H - B + 25} textAnchor="middle">{tr('today')}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="tb-note">{tr('“Tasks done” — tasks closed that day; edits — commits of the helper and the designer; “Planned” — open tasks due that day. Counted on the computer, as in Projects.')}</p>
    </section>
  );
};

/** в) Просрочка по давности: горизонтальные полосы, цветом — чья задача */
export const OverdueAgeChart = ({ due }) => {
  const rows = useMemo(() => overdueByAge(due), [due]);
  const total = rows.reduce((s, r) => s + r.total, 0);
  const max = Math.max(1, ...rows.map(r => r.total));
  const used = AGE_WHO.filter(w => rows.some(r => r.by[w] > 0));
  return (
    <section className="tb-panel tb-chart td-chart" aria-label={tr('Overdue by age')}>
      <div className="tb-chart-head">
        <h2>{tr('Overdue by age')} <span className="tb-cnt">{total}</span></h2>
        {used.length > 0 && (
          <div className="tb-legend">{used.map(w => <span key={w} className={`tb-lg td-lg-${w}`}>{tr(WHO_NAMES[w])}</span>)}</div>
        )}
      </div>
      {total === 0 ? <p className="tb-muted td-empty">{tr('Nothing due today or overdue.')}</p> : (
        <ul className="td-age">
          {rows.map(r => (
            <li key={r.key} className="td-age-row">
              <span className="td-age-label">{tr(r.label)}</span>
              <span className="td-age-track">
                {AGE_WHO.filter(w => r.by[w] > 0).map(w => (
                  <span key={w} className={`td-age-seg td-who-${w}`} style={{ width: `${(r.by[w] / max) * 100}%` }}
                    title={`${tr(WHO_NAMES[w])}: ${r.by[w]}`} />
                ))}
              </span>
              <b className="td-age-num">{r.total}</b>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
