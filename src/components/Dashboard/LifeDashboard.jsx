import { useMemo, useState } from 'react';
import MiaMark from '../UI/MiaMark';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarClock, CalendarDays, Check, CheckSquare, Flag, LayoutGrid, Activity, Wallet, StickyNote, Plus, X, Target, Zap,
} from 'lucide-react';
import GlassCard from '../UI/GlassCard';
import { useConfirm } from '../../hooks/useConfirm';
import { useDashboardData } from '../../hooks/useDashboardData';
import { localDateStr } from '../../utils/localDate';
import { isTaskDone } from '../../utils/tasksBoard';
import { makeFormatMoney } from '../Finances/dashboard/formatMoney';
import {
  weekDates, sphereColorIndex, sphereVar, dayPlan, backlog, sphereWeekStats, weekGrid,
  GOAL_HORIZONS, groupGoals, monthSummary, safePhotoUrl, greeting,
} from '../../utils/lifeDashboard';
import './LifeDashboard.css';
import { tr, trDate, trMark } from '../../i18n';

const WEEKDAYS = [trMark('Пн'), trMark('Вт'), trMark('Ср'), trMark('Чт'), trMark('Пт'), trMark('Сб'), trMark('Вс')];

/** Срок строкой «14.12.26» */
const shortDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}`;

const CardTitle = ({ icon: Icon, children, to, toLabel }) => (
  <div className="ld-card-title">
    <Icon size={18} aria-hidden="true" />
    <h2>{children}</h2>
    {to && <Link to={to} className="ld-more">{toLabel}</Link>}
  </div>
);

const SphereTag = ({ project, color }) => project ? (
  <span className="ld-tag" style={{ '--c': sphereVar(color) }}>{project}</span>
) : null;

const Checkbox = ({ checked, onClick, label, disabled }) => (
  <button
    type="button"
    className={`ld-check${checked ? ' is-on' : ''}`}
    onClick={onClick}
    disabled={disabled}
    aria-pressed={checked}
    aria-label={label}
    title={label}
  >
    {checked && <Check size={13} strokeWidth={3} aria-hidden="true" />}
  </button>
);

const BACKLOG_SHOWN = 5;

/** Часть карточки «Просрочено и без срока»: первые строки и кнопка, раскрывающая остальные */
const BacklogGroup = ({ title, tasks, late, colorOf, onToggleTask, onEditTask }) => {
  const [showAll, setShowAll] = useState(false);
  if (tasks.length === 0) return null;
  return (
    <section className="ld-backlog-group" aria-label={title}>
      <h3>{title} <small>{tasks.length}</small></h3>
      <ul className="ld-list">
        {(showAll ? tasks : tasks.slice(0, BACKLOG_SHOWN)).map(t => (
          <li key={t.id} className="ld-plan-row">
            <Checkbox checked={false} onClick={(e) => onToggleTask(t.id, e)} label={tr('Отметить выполненной')} />
            {late && <span className="ld-time is-late">{shortDate(t.deadline)}</span>}
            <button type="button" className="ld-plan-title" onClick={() => onEditTask(t)}><MiaMark item={t} before />{t.title || tr('Без названия')}</button>
            <SphereTag project={t.project} color={colorOf(t.project)} />
          </li>
        ))}
      </ul>
      {tasks.length > BACKLOG_SHOWN && (
        <button type="button" className="ld-link-btn ld-backlog-more" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? tr('Свернуть') : tr('Показать все ({n})', { n: tasks.length })}
        </button>
      )}
    </section>
  );
};

/**
 * Главная («/», N59): шапка с фото и цитатой, сферы жизни (проекты задач), план дня, неделя по сферам,
 * привычки, финансы месяца, цели, последние заметки и быстрое добавление.
 * Прежняя главная - /home/classic (DashboardPage).
 */
const LifeDashboard = ({
  user, tasks = [], notes = [], projects = [], statuses = [], dashboard = {},
  onToggleTask, onEditTask, onAddTask, onAddNote, onEditNote, now: nowProp,
}) => {
  const now = useMemo(() => nowProp || new Date(), [nowProp]);
  const today = localDateStr(now);
  const week = useMemo(() => weekDates(now), [now]);
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { goals, habits, transactions, addGoal, toggleGoal, deleteGoal, toggleHabit } = useDashboardData(user);

  const colorOf = (project) => sphereColorIndex(project, projects, dashboard.sphereColors);
  const spheres = useMemo(() => sphereWeekStats(tasks, projects, statuses, week), [tasks, projects, statuses, week]);
  const plan = useMemo(() => dayPlan(tasks, today), [tasks, today]);
  const rest = useMemo(() => backlog(tasks, statuses, today), [tasks, statuses, today]);
  const grid = useMemo(() => weekGrid(tasks, projects, statuses, week), [tasks, projects, statuses, week]);
  const goalGroups = useMemo(() => groupGoals(goals), [goals]);
  const activeHabits = useMemo(() => habits.filter(h => !h.archived)
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''))), [habits]);
  const month = today.slice(0, 7);
  const money = useMemo(() => monthSummary(transactions, month), [transactions, month]);
  const formatMoney = makeFormatMoney(dashboard.currency);
  const recentNotes = notes.slice(0, 5);

  const [goalTitle, setGoalTitle] = useState('');
  const [goalHorizon, setGoalHorizon] = useState('short');
  const [goalSphere, setGoalSphere] = useState('');

  const photo = safePhotoUrl(dashboard.photoUrl);
  const name = (user?.displayName || '').split(' ')[0];
  const dateRaw = trDate(now, { weekday: 'long', day: 'numeric', month: 'long' }, 'ru-RU');
  const dateLabel = dateRaw.charAt(0).toUpperCase() + dateRaw.slice(1);

  const submitGoal = async (e) => {
    e.preventDefault();
    if (await addGoal({ title: goalTitle, horizon: goalHorizon, sphere: goalSphere })) setGoalTitle('');
  };

  const removeGoal = async (goal) => {
    if (await confirm(tr('Удалить цель «{title}»?', { title: goal.title }))) deleteGoal(goal);
  };

  const quick = [
    { label: tr('Задача'), icon: CheckSquare, onClick: onAddTask },
    { label: tr('Заметка'), icon: StickyNote, onClick: () => onAddNote() },
    { label: tr('Цель'), icon: Flag, onClick: () => document.getElementById('ld-goal-input')?.focus() },
    { label: tr('Операция'), icon: Wallet, onClick: () => navigate('/finances') },
    { label: tr('Привычка'), icon: Activity, onClick: () => navigate('/habits') },
  ];

  return (
    <div className="main-content life-dashboard">
      <header className={`ld-hero${photo ? ' has-photo' : ''}`}>
        {photo && <img className="ld-hero-photo" src={photo} alt="" referrerPolicy="no-referrer" />}
        <div className="ld-hero-shade" />
        {dashboard.quote && <blockquote className="ld-quote">{dashboard.quote}</blockquote>}
        <div className="ld-hero-text">
          <h1>{greeting(now.getHours())}{name ? `, ${name}` : ''}</h1>
          <p>{dateLabel}</p>
        </div>
        {!photo && !dashboard.quote && (
          <Link to="/settings" className="ld-hero-setup">{tr('Фото и цитата - в настройках')}</Link>
        )}
      </header>

      <GlassCard className="ld-card ld-spheres-card">
        <CardTitle icon={LayoutGrid} to="/settings" toLabel={tr('Настроить')}>{tr('Сферы жизни · неделя')}</CardTitle>
        {spheres.length === 0 ? (
          <p className="ld-empty">{tr('Сферы - это проекты задач. Добавьте их в настройках.')}</p>
        ) : (
          <div className="ld-spheres">
            {spheres.map(s => {
              const c = colorOf(s.project);
              const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
              return (
                <div key={s.project} className="ld-sphere" style={{ '--c': sphereVar(c) }}>
                  <div className="ld-sphere-name"><span className="ld-dot" />{s.project}</div>
                  <div className="ld-sphere-bar">
                    <div className="ld-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={s.project}>
                      <span style={{ width: `${pct}%` }} />
                    </div>
                    <span className="ld-count">{s.done}/{s.total}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      <div className="ld-grid">
        <div className="ld-col ld-col-main">
          <GlassCard className="ld-card ld-plan">
            <CardTitle icon={CalendarDays} to="/calendar" toLabel={tr('Календарь')}>{tr('План на сегодня')}</CardTitle>
            {plan.length === 0 ? (
              <div className="ld-empty">
                {tr('На сегодня задач нет.')}
                <button type="button" className="ld-link-btn" onClick={onAddTask}>{tr('Добавить задачу')}</button>
              </div>
            ) : (
              <ul className="ld-list">
                {plan.map(t => {
                  const done = isTaskDone(t, statuses);
                  const time = t.startTime ? `${t.startTime}${t.deadlineTime ? `–${t.deadlineTime}` : ''}` : (t.deadlineTime || '');
                  return (
                    <li key={t.id} className={`ld-plan-row${done ? ' is-done' : ''}`}>
                      <Checkbox checked={done} onClick={(e) => onToggleTask(t.id, e)} label={done ? tr('Вернуть в работу') : tr('Отметить выполненной')} />
                      <span className="ld-time">{time || '—'}</span>
                      <button type="button" className="ld-plan-title" onClick={() => onEditTask(t)}><MiaMark item={t} before />{t.title || tr('Без названия')}</button>
                      <SphereTag project={t.project} color={colorOf(t.project)} />
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassCard>

          {rest.overdue.length + rest.undated.length > 0 && (
            <GlassCard className="ld-card ld-backlog">
              <CardTitle icon={CalendarClock} to="/tasks" toLabel={tr('Все задачи')}>{tr('Просрочено и без срока')}</CardTitle>
              <BacklogGroup title={tr('Просрочено')} late tasks={rest.overdue} colorOf={colorOf} onToggleTask={onToggleTask} onEditTask={onEditTask} />
              <BacklogGroup title={tr('Без срока')} tasks={rest.undated} colorOf={colorOf} onToggleTask={onToggleTask} onEditTask={onEditTask} />
            </GlassCard>
          )}

          <GlassCard className="ld-card ld-habits">
            <CardTitle icon={Activity} to="/habits" toLabel={tr('Все привычки')}>{tr('Привычки')}</CardTitle>
            {activeHabits.length === 0 ? (
              <div className="ld-empty">
                {tr('Привычек пока нет.')}
                <Link to="/habits" className="ld-link-btn">{tr('Добавить привычку')}</Link>
              </div>
            ) : (
              <table className="ld-table">
                <thead>
                  <tr>
                    <th scope="col"><span className="ld-sr">{tr('Привычка')}</span></th>
                    {week.map((d, i) => <th key={d} scope="col" className={d === today ? 'is-today' : ''}>{tr(WEEKDAYS[i])}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {activeHabits.map(h => (
                    <tr key={h.id}>
                      <th scope="row">{h.name}</th>
                      {week.map(d => (
                        <td key={d}>
                          <Checkbox
                            checked={!!h.logs?.[d]}
                            disabled={d > today}
                            onClick={() => toggleHabit(h, d)}
                            label={`${h.name}, ${d}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </GlassCard>

          <div className="ld-pair">
            <GlassCard className="ld-card ld-money">
              <CardTitle icon={Wallet} to="/finances" toLabel={tr('Финансы')}>{tr('Финансы · месяц')}</CardTitle>
              <div className="ld-money-tiles">
                <div><span>{tr('Доходы')}</span><strong className="is-income">{formatMoney(money.income)}</strong></div>
                <div><span>{tr('Расходы')}</span><strong className="is-expense">{formatMoney(money.expense)}</strong></div>
                <div><span>{tr('Остаток')}</span><strong>{formatMoney(money.rest)}</strong></div>
              </div>
              {money.recent.length === 0 ? (
                <p className="ld-empty ld-empty-sm">{tr('В этом месяце операций нет.')}</p>
              ) : (
                <ul className="ld-list ld-tx">
                  {money.recent.map(t => (
                    <li key={t.id}>
                      <span className="ld-tx-date">{String(t.date).slice(8, 10)}.{String(t.date).slice(5, 7)}</span>
                      <span className="ld-tx-name"><MiaMark item={t} before />{t.comment || t.counterparty || (t.type === 'income' ? tr('Доход') : tr('Расход'))}</span>
                      <strong className={t.type === 'income' ? 'is-income' : 'is-expense'}>
                        {t.type === 'income' ? '+' : '−'}{formatMoney(Number(t.amount) || 0)}
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>

            <GlassCard className="ld-card ld-notes">
              <CardTitle icon={StickyNote} to="/notes" toLabel={tr('Все заметки')}>{tr('Последние заметки')}</CardTitle>
              {recentNotes.length === 0 ? (
                <p className="ld-empty">{tr('Заметок пока нет.')}</p>
              ) : (
                <ul className="ld-list">
                  {recentNotes.map(n => (
                    <li key={n.id}>
                      <button type="button" className="ld-note" onClick={() => onEditNote(n)}>
                        <span><MiaMark item={n} before />{n.title || tr('Без названия')}</span>
                        {n.updatedAt && <small>{trDate(new Date(n.updatedAt), { day: 'numeric', month: 'short' }, 'ru-RU')}</small>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>

          </div>
        </div>
        <div className="ld-col ld-col-side">
          <GlassCard className="ld-card ld-week">
            <CardTitle icon={LayoutGrid} to="/calendar" toLabel={tr('Неделя')}>{tr('Неделя по сферам')}</CardTitle>
            {grid.length === 0 ? (
              <p className="ld-empty">{tr('На этой неделе задач со сферой нет.')}</p>
            ) : (
              <table className="ld-table">
                <thead>
                  <tr>
                    <th scope="col"><span className="ld-sr">{tr('Сфера')}</span></th>
                    {week.map((d, i) => (
                      <th key={d} scope="col" className={d === today ? 'is-today' : ''}>{tr(WEEKDAYS[i])}<small>{Number(d.slice(8))}</small></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.map(row => (
                    <tr key={row.project} style={{ '--c': sphereVar(colorOf(row.project)) }}>
                      <th scope="row">{row.project}</th>
                      {row.days.map((s, i) => (
                        <td key={week[i]}>
                          <span className={`ld-week-dot is-${s}`} title={s === 'none' ? tr('нет задач') : s === 'done' ? tr('всё сделано') : tr('есть невыполненные')} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </GlassCard>

          <GlassCard className="ld-card ld-goals">
            <CardTitle icon={Target}>{tr('Цели')}</CardTitle>
            <form className="ld-goal-form" onSubmit={submitGoal}>
              <input
                id="ld-goal-input"
                className="neu-input"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder={tr('Новая цель…')}
                aria-label={tr('Новая цель')}
                maxLength={200}
              />
              <div className="ld-goal-form-row">
                <select className="neu-select" value={goalHorizon} onChange={(e) => setGoalHorizon(e.target.value)} aria-label={tr('Срок цели')}>
                  {GOAL_HORIZONS.map(h => <option key={h.key} value={h.key}>{tr(h.label)}</option>)}
                </select>
                <select className="neu-select" value={goalSphere} onChange={(e) => setGoalSphere(e.target.value)} aria-label={tr('Сфера цели')}>
                  <option value="">{tr('Без сферы')}</option>
                  {projects.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                <button type="submit" className="ld-icon-btn" disabled={!goalTitle.trim()} aria-label={tr('Добавить цель')} title={tr('Добавить цель')}>
                  <Plus size={16} />
                </button>
              </div>
            </form>
            <div className="ld-goal-cols">
              {GOAL_HORIZONS.map(h => (
                <section key={h.key} className="ld-goal-col">
                  <h3>{tr(h.label)} <small>{tr(h.hint)}</small></h3>
                  {goalGroups[h.key].length === 0 ? (
                    <p className="ld-empty ld-empty-sm">{tr('Пока пусто')}</p>
                  ) : (
                    <ul className="ld-list">
                      {goalGroups[h.key].map(g => (
                        <li key={g.id} className={`ld-goal${g.done ? ' is-done' : ''}`}>
                          <Checkbox checked={!!g.done} onClick={() => toggleGoal(g)} label={g.done ? tr('Снять отметку') : tr('Цель достигнута')} />
                          <span className="ld-goal-title">{g.title}<MiaMark item={g} /></span>
                          {g.sphere && <span className="ld-dot" style={{ '--c': sphereVar(colorOf(g.sphere)) }} title={g.sphere} />}
                          <button type="button" className="ld-del" onClick={() => removeGoal(g)} aria-label={tr('Удалить цель «{title}»', { title: g.title })} title={tr('Удалить')}>
                            <X size={14} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="ld-card ld-quick">
            <CardTitle icon={Zap}>{tr('Быстро добавить')}</CardTitle>
            <div className="ld-quick-grid">
              {quick.map(q => (
                <button key={q.label} type="button" className="ld-quick-btn" onClick={q.onClick}>
                  <q.icon size={16} aria-hidden="true" />{q.label}
                </button>
              ))}
            </div>
            <Link to="/home/classic" className="ld-classic">{tr('Прежняя главная')}</Link>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};

export default LifeDashboard;
