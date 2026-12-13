import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, CalendarClock, CircleCheck, Image } from 'lucide-react';
import { TaskRow } from './AllTasksBoard';
import { useSubmit } from './useSubmit';
import { IconText } from './taskIcons';
import { answerAction, canAnswer } from '../../utils/allTasks';
import { decisions, dueTasks, doneToday, screenTasks, todayCounts } from '../../utils/today';
import { TodayKpis, DoneDaysChart, OverdueAgeChart } from './TodayCharts';
import '../Tasks/TasksBoard.css';
import './AllTasks.css';

const when = (at) => String(at || '').replace('T', ' ').slice(5, 16);

/** Один вопрос Claude: текст, кнопки вариантов «а / б / в» и свой ответ */
const Decision = ({ item, onSend }) => {
  const { task, last, options } = item;
  const [text, setText] = useState('');
  const [sent, setSent] = useState('');
  const { error, busy, submit } = useSubmit(onSend);
  const send = (answer) => submit(() => answerAction(task, answer), () => { setSent(answer); setText(''); });
  return (
    <article className="td-card">
      <header className="td-card-head">
        <span className="at-code">{task.code}-{task.num}</span>
        <b><IconText value={task.title} /></b>
        <small className="tb-muted">Claude · {when(last.at)}</small>
      </header>
      <p className="tb-pre td-question">{last.text}</p>
      {sent ? (
        <p className="td-sent" role="status">Sent: «{sent.length > 80 ? `${sent.slice(0, 80)}…` : sent}» — Claude will see it in the question.</p>
      ) : (
        <>
          {options.length > 0 && (
            <div className="td-options" role="group" aria-label="Options">
              {options.map(o => (
                <button key={o.key} type="button" className="tb-btn td-option" disabled={busy} title={o.text}
                  onClick={() => send(`${o.key}) ${o.text}`.slice(0, 300))}>
                  <b>{o.key})</b> {o.text.length > 70 ? `${o.text.slice(0, 70)}…` : o.text}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <textarea className="at-reply" rows={2} placeholder={options.length ? 'Or your own answer…' : 'Answer…'}
              aria-label={`Answer ${task.code}-${task.num}`} value={text} onChange={(e) => setText(e.target.value)} />
            {error && <p className="at-error" role="alert">{error}</p>}
            <div className="tb-box-actions">
              <button type="submit" className="tb-btn tb-btn-primary" disabled={busy}>Send</button>
            </div>
          </form>
        </>
      )}
    </article>
  );
};

const Section = ({ id, icon, title, count, children, empty }) => (
  <section id={id} className="tb-sec td-sec">
    <h2>{icon} {title} <span className="tb-cnt">{count}</span></h2>
    {count === 0 ? <p className="tb-muted td-empty">{empty}</p> : children}
  </section>
);

const Rows = ({ tasks, threads, onSend, extra }) => {
  const [expanded, setExpanded] = useState(() => new Set());
  const toggle = (id) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <div className="tb-panel tb-wrap">
      <table>
        <thead><tr><th>№</th><th>Task</th><th>Status</th><th>Who</th><th>{extra ? extra.label : 'Due'}</th></tr></thead>
        <tbody>
          {tasks.map(t => (
            <TaskRow key={t.id} task={extra ? { ...t, due: extra.value(t) } : t} thread={canAnswer(t) ? threads[t.num] : null}
              expanded={expanded.has(t.id)} onToggle={toggle} onSend={onSend} />
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** «Today» (Veyvo №900): что требует шефа сегодня — на одной странице */
const TodayBoard = ({ tasks = [], threads = {}, charts = null, meta = null, loading = false, loadError = '', onSend, viewSwitch = null, now = null }) => {
  useEffect(() => {
    document.body.classList.add('tb-body');
    return () => document.body.classList.remove('tb-body');
  }, []);

  const today = useMemo(() => now || new Date(), [now]);
  const queue = useMemo(() => decisions(tasks, threads), [tasks, threads]);
  const due = useMemo(() => dueTasks(tasks, today), [tasks, today]);
  const overdue = useMemo(() => new Map(due.map(d => [d.task.id, d.overdueDays])), [due]);
  const done = useMemo(() => doneToday(tasks, today), [tasks, today]);
  const screens = useMemo(() => screenTasks(tasks), [tasks]);
  const counts = useMemo(() => todayCounts({ queue, due, done, screens }), [queue, due, done, screens]);
  const synced = meta?.syncedAt ? String(meta.syncedAt).replace('T', ' ').slice(0, 16) : '';

  return (
    <div className="main-content tb at td">
      <div className="tb-top">
        <header className="tb-header">
          <h1>Tasks</h1>
          {viewSwitch}
          <div className="tb-header-actions">
            {synced && <span className="tb-muted at-synced" title="When the computer last sent the task list">Updated {synced}</span>}
          </div>
        </header>
      </div>

      {loadError && <p className="at-error" role="alert">{loadError}</p>}
      {loading && tasks.length === 0 && <p className="tb-empty">Loading…</p>}

      {(!loading || tasks.length > 0) && (
        <>
          <TodayKpis counts={counts} />
          <div className="td-charts">
            <DoneDaysChart chart={charts?.chart} now={today} />
            <OverdueAgeChart due={due} />
          </div>

          <Section id="td-sec-decisions" icon={<MessageCircle size={16} className="tb-ic" />} title="Waiting for your decision" count={queue.shown.length + queue.more}
            empty={queue.toClose > 0 ? `No open questions from Claude. ${queue.toClose} accepted answers can be closed in Projects.` : 'No open questions from Claude.'}>
            <div className="td-cards">
              {queue.shown.map(item => <Decision key={item.task.id} item={item} onSend={onSend} />)}
            </div>
            {queue.more > 0 && <p className="tb-note td-more">And {queue.more} older — in Projects (questions are marked with a bubble).</p>}
            {queue.toClose > 0 && <p className="tb-note td-more">{queue.toClose} answered questions Claude has accepted — close them in Projects when you are happy.</p>}
          </Section>

          <Section id="td-sec-due" icon={<CalendarClock size={16} className="tb-ic" />} title="Due today or overdue" count={due.length}
            empty="Nothing due today.">
            <Rows tasks={due.map(d => d.task)} threads={threads} onSend={onSend}
              extra={{ label: 'Due', value: (t) => (overdue.get(t.id) ? `${t.due} · ${overdue.get(t.id)} d late` : `${t.due} · today`) }} />
          </Section>

          <Section id="td-sec-screens" icon={<Image size={16} className="tb-ic" />} title="My screenshot edits" count={screens.length}
            empty="No open edits from screenshots.">
            <Rows tasks={screens} threads={threads} onSend={onSend} />
          </Section>

          <Section id="td-sec-done" icon={<CircleCheck size={16} className="tb-ic tb-ic-done" />} title="Done today" count={done.length}
            empty="Nothing closed today yet.">
            <Rows tasks={done} threads={threads} onSend={onSend} />
          </Section>
        </>
      )}
    </div>
  );
};

export default TodayBoard;
