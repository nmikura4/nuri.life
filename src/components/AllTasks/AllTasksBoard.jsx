import { useEffect, useId, useMemo, useState } from 'react';
import { useSubmit } from './useSubmit';
import { ChevronRight, CircleCheck, CircleDashed, RefreshCw, Pause, Pencil, Plus, MessageCircle, Clock } from 'lucide-react';
import {
  ADD_PROJECTS, PROJECT_LABELS, PROJECT_ORDER, WHO_LABELS, fileWord, PRIORITY_SECTIONS, filterTasks, groupSections, projectCounts, cell,
  priorityKey, taskLabel, canAnswer, editAction, closeAction, answerAction, closeThreadAction, addAction, ADD_STATUSES, actionState, describeAction,
} from '../../utils/allTasks';
import '../Tasks/TasksBoard.css';
import './AllTasks.css';
import ProjectCharts from './ProjectCharts';
import TaskDialog from './TaskDialog';
import { IconText, SectionTitle, WhoCell } from './taskIcons';
import { splitEmoji } from '../../utils/taskEmoji';
import { tr } from '../../i18n';
import { OWNER_SECTION, boldParts, parseSections, splitEntries } from '../../utils/taskText';

const PAGE = 150; // строк на раздел до «Show more»: в файле Veyvo сотни закрытых задач

const StatusIcon = ({ kind }) => {
  if (kind === 'done') return <CircleCheck size={16} className="tb-ic tb-ic-done" aria-label={tr('Done')} />;
  if (kind === 'progress') return <RefreshCw size={16} className="tb-ic tb-ic-progress" aria-label={tr('In progress')} />;
  if (kind === 'paused') return <Pause size={16} className="tb-ic tb-ic-todo" aria-label={tr('Paused')} />;
  return <CircleDashed size={16} className="tb-ic tb-ic-todo" aria-label={tr('Not started')} />;
};

const SKIP_IN_DETAILS = new Set(['№', 'Задача']);

const isLong = (v) => String(v).length > 40 || String(v).includes('\n');

/** №944: длинные «Что входит» и «Комментарий» в открытой задаче свёрнуты до 2 строк, раскрываются нажатием */
const FOLD_COLUMNS = new Set(['Что входит', 'Комментарий']);
const COLLAPSED_ENTRIES = 2;
const shouldFold = (label, value) => FOLD_COLUMNS.has(label) && (String(value).length > 140 || String(value).split('\n').length > 2
  || (label === 'Что входит' && !!parseSections(value)) || (label === 'Комментарий' && splitEntries(value).length > COLLAPSED_ENTRIES));

const Rich = ({ text }) => boldParts(text).map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <span key={i}>{p.text}</span>));

/** №944 п.2б: «Что входит» по меткам; «Осталось шефу» выделено и видно первым даже в свёрнутом виде */
const SectionsView = ({ sections, open }) => {
  const owner = sections[0].label === OWNER_SECTION ? sections[0] : null;
  const rest = owner ? sections.slice(1) : sections;
  const shown = open ? rest : rest.slice(0, 1);
  return (
    <div className="at-secs">
      {owner && <div className="at-sec at-sec-owner"><span className="at-sec-label">{fileWord(owner.label)}</span><p className="tb-pre"><Rich text={owner.text} /></p></div>}
      {shown.map((s, i) => (
        <div key={i} className="at-sec">
          {s.label && <span className="at-sec-label">{fileWord(s.label)}</span>}
          <p className={`tb-pre${open ? '' : ' at-clamp'}`}><Rich text={s.text} /></p>
        </div>
      ))}
      {!open && rest.length > shown.length && <p className="at-more">+{rest.length - shown.length}: {rest.slice(shown.length).map(s => fileWord(s.label) || '…').join(', ')}</p>}
    </div>
  );
};

/** №944 п.2а: «Комментарий» записями по « · », новые сверху; свёрнуто - последние 2 */
const EntriesView = ({ entries, open }) => {
  const shown = open ? entries : entries.slice(0, COLLAPSED_ENTRIES);
  return (
    <div className="at-entries">
      {shown.map((e, i) => <p key={i} className={`tb-pre at-entry${open ? '' : ' at-clamp'}`}><Rich text={e} /></p>)}
      {!open && entries.length > shown.length && <p className="at-more">+{tr('{n} earlier', { n: entries.length - shown.length })}</p>}
    </div>
  );
};

const FoldRow = ({ label, value }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  const sections = useMemo(() => (label === 'Что входит' ? parseSections(value) : null), [label, value]);
  const entries = useMemo(() => (label === 'Комментарий' ? splitEntries(value) : []), [label, value]);
  let body = <p className="tb-pre at-plain">{value}</p>;
  if (sections) body = <SectionsView sections={sections} open={open} />;
  else if (entries.length > 1) body = <EntriesView entries={entries} open={open} />;
  return (
    <div className={`tb-box-row at-fold${open ? ' is-open' : ''}`}>
      <button type="button" className="at-fold-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <b>{fileWord(label)}</b><ChevronRight size={14} className="at-fold-caret" aria-hidden="true" />
      </button>
      <div id={id} className="at-fold-body" onClick={() => { if (!open) setOpen(true); }}>
        {body}
      </div>
    </div>
  );
};

const DialogActions = ({ error, busy, label, onCancel }) => (
  <>
    {error && <p className="at-error" role="alert">{error}</p>}
    <div className="at-dlg-actions">
      <button type="button" className="tb-btn" onClick={onCancel}>{tr('Отмена')}</button>
      <button type="submit" className="tb-btn tb-btn-primary" disabled={busy}>{label}</button>
    </div>
  </>
);

/** Правка: колонки задачи как есть («Задача» - заголовок, длинные - на всю ширину) + раздел приоритета */
const EditForm = ({ task, onSend, onDone }) => {
  const columns = task.head.filter(c => c !== '№' && c !== 'Задача');
  const hasTitle = task.head.includes('Задача');
  const [values, setValues] = useState(() => Object.fromEntries(task.head.filter(c => c !== '№').map(c => [c, cell(task, c)])));
  const here = priorityKey(task);
  const [move, setMove] = useState(here);
  const { error, busy, submit } = useSubmit(onSend);
  const set = (c) => (e) => setValues(v => ({ ...v, [c]: e.target.value }));
  return (
    <TaskDialog title={tr('Правка {task}', { task: taskLabel(task) })} onClose={onDone}>
      <form className="at-dlg-form" onSubmit={(e) => { e.preventDefault(); submit(() => editAction(task, values, move), onDone); }}>
        {hasTitle && (
          <label className="at-field at-dlg-title"><span>{tr('Задача')}</span>
            <textarea rows={1} value={values['Задача']} onChange={set('Задача')} placeholder={tr('Что нужно сделать?')} /></label>
        )}
        <div className="at-dlg-grid">
          {here && (
            <label className="at-field at-dlg-m-wide">
              <span>{tr('Раздел приоритета')}</span>
              <select value={move} onChange={(e) => setMove(e.target.value)}>
                {Object.entries(PRIORITY_SECTIONS).map(([k, v]) => <option key={k} value={k}>{fileWord(splitEmoji(v).text)}</option>)}
              </select>
            </label>
          )}
          {columns.map(c => (
            <label key={c} className={`at-field${isLong(values[c]) ? ' at-wide' : ''}`}>
              <span>{fileWord(c)}</span>
              <textarea rows={isLong(values[c]) ? 3 : 1} value={values[c]} onChange={set(c)} />
            </label>
          ))}
        </div>
        <DialogActions error={error} busy={busy} label={tr('Сохранить')} onCancel={onDone} />
      </form>
    </TaskDialog>
  );
};

const CloseForm = ({ task, onSend, onDone }) => {
  const [result, setResult] = useState('');
  const { error, busy, submit } = useSubmit(onSend);
  return (
    <form className="at-form" onSubmit={(e) => { e.preventDefault(); submit(() => closeAction(task, result), onDone); }}>
      <label className="at-field">
        <span>{tr('Result (optional)')}</span>
        <textarea rows={2} value={result} onChange={(e) => setResult(e.target.value)} />
      </label>
      {error && <p className="at-error" role="alert">{error}</p>}
      <div className="tb-box-actions">
        <button type="submit" className="tb-btn tb-btn-primary" disabled={busy}><CircleCheck size={14} /> {tr('Close task')}</button>
        <button type="button" className="tb-btn" onClick={onDone}>{tr('Cancel')}</button>
      </div>
    </form>
  );
};

const Thread = ({ task, thread, onSend }) => {
  const [text, setText] = useState('');
  const { error, busy, submit } = useSubmit(onSend);
  const messages = thread?.messages || [];
  // №944 п.2в: закрытое обсуждение свёрнуто по умолчанию
  const closedAt = thread?.closed && messages.length > 0;
  const [open, setOpen] = useState(!closedAt);
  const bodyId = useId();
  const asked = String(messages[0]?.at || thread?.closed || '').slice(0, 10).split('-');
  const header = closedAt && (
    <button type="button" className="at-fold-btn at-thread-head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(o => !o)}>
      <span>{tr('Question from {date}, closed', { date: asked.length === 3 ? `${asked[2]}.${asked[1]}` : '—' })}</span>
      <ChevronRight size={14} className="at-fold-caret" aria-hidden="true" />
    </button>
  );
  if (closedAt && !open) return <div className="at-thread at-fold">{header}</div>;
  return (
    <div className={`at-thread${closedAt ? ' at-fold is-open' : ''}`}>
      {header}
      <div id={bodyId} className="at-thread-body">
        {messages.map((m, i) => (
          <div key={i} className={`at-msg at-msg-${m.from === 'owner' ? 'me' : 'them'}`}>
            <small>{m.from === 'owner' ? tr('You') : 'Claude'} · {String(m.at || '').replace('T', ' ').slice(0, 16)}</small>
            <p className="tb-pre">{m.text}</p>
          </div>
        ))}
        {thread?.closed && <p className="tb-muted">{tr('Question closed {date}', { date: String(thread.closed).slice(0, 10) })}</p>}
        <form onSubmit={(e) => { e.preventDefault(); submit(() => answerAction(task, text), () => setText('')); }}>
          <textarea className="at-reply" rows={2} placeholder={tr('Answer…')} aria-label={tr('Answer')} value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="at-error" role="alert">{error}</p>}
          <div className="tb-box-actions">
            <button type="submit" className="tb-btn tb-btn-primary" disabled={busy}>{tr('Send')}</button>
            {messages.length > 0 && (
              <button type="button" className="tb-btn" disabled={busy}
                onClick={() => submit(() => closeThreadAction(task, !thread?.closed))}>
                {thread?.closed ? tr('Reopen question') : tr('Close question')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export const TaskRow = ({ task, thread, expanded, onToggle, onSend }) => {
  const [mode, setMode] = useState('');
  const toggle = () => onToggle(task.id);
  const details = task.head.filter(c => !SKIP_IN_DETAILS.has(c)).map(c => [c, cell(task, c)]).filter(([, v]) => v && v !== '—' && v !== '-');
  const openThread = thread && thread.messages?.length > 0 && !thread.closed;
  return (
    <>
      <tr className={`tb-row${task.done ? ' is-done' : ''}`} tabIndex={0} aria-expanded={expanded}
        onClick={toggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
        <td className="at-code">{taskLabel(task)}</td>
        <td className="tb-t">
          <span className="tb-caret"><ChevronRight size={13} /></span>
          {task.title ? <IconText value={task.title} /> : tr('Untitled')}
          {openThread && <MessageCircle size={13} className="at-q" aria-label={tr('Open question')} />}
          {task.pending && <Clock size={13} className="at-pending" aria-label={task.pendingNote} title={task.pendingNote} />}
        </td>
        <td className="tb-st"><StatusIcon kind={task.status} /></td>
        <td className="at-who">{WHO_LABELS[task.who] ? <WhoCell who={task.who} label={tr(WHO_LABELS[task.who])} /> : <span className="tb-muted">—</span>}</td>
        <td className="tb-due">{task.due && task.due !== '-' && task.due !== '—' ? <span className="at-due" title={task.due}>{task.due}</span> : <span className="tb-muted">—</span>}</td>
      </tr>
      {expanded && (
        <tr className="tb-detail">
          <td colSpan={5}>
            <div className="tb-box">
              {mode === 'edit' && <EditForm task={task} onSend={onSend} onDone={() => setMode('')} />}
              {mode === 'close' && <CloseForm task={task} onSend={onSend} onDone={() => setMode('')} />}
              {mode !== 'close' && (
                <>
                  {task.pending && <p className="tb-note at-pending-note">{task.pendingNote}</p>}
                  {details.length ? details.map(([label, value]) => (shouldFold(label, value)
                    ? <FoldRow key={label} label={label} value={value} />
                    : <div key={label} className="tb-box-row"><b>{fileWord(label)}</b><div><p className="tb-pre">{fileWord(value)}</p></div></div>
                  )) : <p className="tb-muted">{tr('No details.')}</p>}
                  {task.editable ? (
                    <div className="tb-box-actions">
                      <button type="button" className="tb-btn" onClick={() => setMode('edit')}><Pencil size={14} /> {tr('Edit')}</button>
                      <button type="button" className="tb-btn" onClick={() => setMode('close')}><CircleCheck size={14} /> {tr('Close')}</button>
                    </div>
                  ) : <p className="tb-note">{task.done ? tr('Closed task — view only.') : tr('{project} tasks are view only for now.', { project: task.project })}</p>}
                  {canAnswer(task) && !task.done && <Thread task={task} thread={thread} onSend={onSend} />}
                </>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
};

/** «Кто» в окне - как в столбце ЗАДАЧИ.md (Veyvo №942: подписи окон по-русски) */
const ADD_WHO = { claude: '🤖 Claude', both: '🤝 Вместе', you: '👤 Вы' };

/** Новая задача (№942 вариант «а»): поля addAction; служба кладёт их в столбцы ЗАДАЧИ.md по названиям, пустое - «—» */
const AddForm = ({ onSend, onDone }) => {
  const [form, setForm] = useState({ title: '', description: '', project: 'Veyvo', section: 'mid', who: 'claude', due: '',
    critical: '', status: 'todo', need: '', comment: '' });
  const veyvoFile = form.project !== 'Yuvam'; // у Yuvam нет столбцов «Кто», «Критичность», «Что нужно от вас»
  const { error, busy, submit } = useSubmit(onSend);
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  return (
    <TaskDialog title={tr('Новая задача')} onClose={onDone}>
      <form className="at-dlg-form" onSubmit={(e) => { e.preventDefault(); submit(() => addAction(form), onDone); }}>
        <label className="at-field at-dlg-title"><span>{tr('Задача')}</span>
          <input value={form.title} onChange={set('title')} maxLength={200} placeholder={tr('Что нужно сделать?')} /></label>
        <div className="at-dlg-grid">
          <label className="at-field"><span>{tr('Проект')}</span>
            <select value={form.project} onChange={set('project')}>{ADD_PROJECTS.map(p => <option key={p}>{p}</option>)}</select></label>
          <label className="at-field"><span>{tr('Срок')}</span><input type="date" value={form.due} onChange={set('due')} /></label>
          <label className="at-field at-dlg-m-wide"><span>{tr('Раздел приоритета')}</span>
            <select value={form.section} onChange={set('section')}>
              {Object.entries(PRIORITY_SECTIONS).map(([k, v]) => <option key={k} value={k}>{fileWord(splitEmoji(v).text)}</option>)}
            </select></label>
          {veyvoFile && (
            <label className="at-field at-dlg-m-wide"><span>{tr('Кто')}</span>
              <select value={form.who} onChange={set('who')}>
                {Object.entries(ADD_WHO).map(([k, v]) => <option key={k} value={k}>{fileWord(v)}</option>)}
              </select></label>
          )}
          <label className="at-field"><span>{tr('Статус')}</span>
            <select value={form.status} onChange={set('status')}>
              {Object.entries(ADD_STATUSES).map(([k, v]) => <option key={k} value={k}>{fileWord(v)}</option>)}
            </select></label>
          {veyvoFile && (
            <label className="at-field"><span>{tr('Критичность (0-100)')}</span>
              <input type="number" inputMode="numeric" min={0} max={100} step={1} value={form.critical} onChange={set('critical')} placeholder="—" /></label>
          )}
          <label className="at-field at-wide"><span>{tr('Что входит')}</span>
            <textarea rows={3} value={form.description} onChange={set('description')} maxLength={2000} placeholder={tr('Что входит в задачу')} /></label>
          {veyvoFile && (
            <label className="at-field at-wide"><span>{tr('Что нужно от вас')}</span>
              <textarea rows={2} value={form.need} onChange={set('need')} maxLength={2000} placeholder={tr('Решение, доступ, проверка…')} /></label>
          )}
          <label className="at-field at-wide"><span>{tr('Комментарий')}</span>
            <textarea rows={2} value={form.comment} onChange={set('comment')} maxLength={2000} /></label>
        </div>
        <DialogActions error={error} busy={busy} label={tr('Добавить')} onCancel={onDone} />
      </form>
    </TaskDialog>
  );
};

const AllTasksBoard = ({ tasks = [], threads = {}, charts = null, meta = null, missing = [], actions = [], loading = false, loadError = '', onSend, viewSwitch = null }) => {
  const [project, setProject] = useState('');
  const [show, setShow] = useState('open');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(() => new Set());
  const [adding, setAdding] = useState(false);
  const [limits, setLimits] = useState({});

  // палитра доски задач на всю страницу, как у /tasks
  useEffect(() => {
    document.body.classList.add('tb-body');
    return () => document.body.classList.remove('tb-body');
  }, []);

  const counts = useMemo(() => projectCounts(tasks, show), [tasks, show]);
  const sections = useMemo(() => groupSections(filterTasks(tasks, { project, show, query })), [tasks, project, show, query]);
  const toggle = (id) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const recent = actions.slice(0, 8);
  const synced = meta?.syncedAt ? String(meta.syncedAt).replace('T', ' ').slice(0, 16) : '';

  return (
    <div className="main-content tb at">
      <div className="tb-top">
        <header className="tb-header">
          <h1>{viewSwitch ? tr('Tasks') : tr('All tasks')}</h1>
          {viewSwitch}
          <div className="tb-header-actions">
            {synced && <span className="tb-muted at-synced" title={tr('When the computer last sent the task list')}>{tr('Updated {when}', { when: synced })}</span>}
            <button type="button" className="tb-btn tb-btn-primary" onClick={() => setAdding(true)}>
              <Plus size={15} /> {tr('New task')}
            </button>
          </div>
        </header>
      </div>

      {adding && <AddForm onSend={onSend} onDone={() => setAdding(false)} />}

      {recent.length > 0 && (
        <ul className="at-actions" aria-label={tr('Recent changes')}>
          {recent.map(a => {
            const st = actionState(a);
            return <li key={a.id} className={`at-act at-act-${st.tone}`}><b>{describeAction(a)}</b> — {st.text}</li>;
          })}
        </ul>
      )}

      {loadError && <p className="at-error" role="alert">{loadError}</p>}
      {meta?.problems?.length > 0 && <p className="at-error">{tr('Computer reports: {text}', { text: meta.problems.join('; ') })}</p>}
      {missing.length > 0 && <p className="tb-note">{tr('Still loading: {list}', { list: missing.join(', ') })}</p>}

      <ProjectCharts charts={charts} />

      <nav className="tb-toc" aria-label={tr('Projects')}>
        <button type="button" className={project === '' ? 'on' : ''} aria-pressed={project === ''} onClick={() => setProject('')}>
          {tr('All')} <span>{Object.values(counts).reduce((s, n) => s + n, 0)}</span>
        </button>
        {PROJECT_ORDER.filter(code => counts[code] || project === code).map(code => (
          <button type="button" key={code} className={project === code ? 'on' : ''} aria-pressed={project === code} onClick={() => setProject(code)}>
            {fileWord(PROJECT_LABELS[code])} <span>{counts[code] || 0}</span>
          </button>
        ))}
      </nav>

      <div className="tb-bar">
        <input className="tb-search" type="search" placeholder={tr('Search or V-806…')} aria-label={tr('Search')}
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="tb-theme" role="group" aria-label={tr('Show')}>
          {[['open', tr('Open')], ['shef', tr('Waiting for you')], ['done', tr('Done')], ['all', tr('All')]].map(([k, label]) => (
            <button type="button" key={k} className={show === k ? 'on' : ''} aria-pressed={show === k} onClick={() => setShow(k)}>{label}</button>
          ))}
        </div>
      </div>

      {loading && tasks.length === 0 && <p className="tb-empty">{tr('Loading…')}</p>}
      {!loading && tasks.length === 0 && !loadError && (
        <p className="tb-empty">{tr('No task list yet — the computer has not sent it.')}</p>
      )}
      {tasks.length > 0 && sections.length === 0 && <p className="tb-empty">{tr('Nothing found.')}</p>}

      {sections.map(sec => {
        const limit = limits[sec.key] || PAGE;
        return (
          <section key={sec.key} className={`tb-sec${sec.title.startsWith('✅') ? ' is-done' : ''}`}>
            <h2>{sec.project} · <SectionTitle title={sec.title} /> <span className="tb-cnt">{sec.tasks.length}</span></h2>
            <div className="tb-panel tb-wrap" tabIndex={0}>
              <table>
                <thead><tr><th>№</th><th>{tr('Task')}</th><th>{tr('Status')}</th><th>{tr('Who')}</th><th>{tr('Due')}</th></tr></thead>
                <tbody>
                  {sec.tasks.slice(0, limit).map(t => (
                    <TaskRow key={t.id} task={t} thread={canAnswer(t) ? threads[t.num] : null}
                      expanded={expanded.has(t.id)} onToggle={toggle} onSend={onSend} />
                  ))}
                </tbody>
              </table>
            </div>
            {sec.tasks.length > limit && (
              <button type="button" className="tb-btn at-more" onClick={() => setLimits(l => ({ ...l, [sec.key]: limit + PAGE }))}>
                {tr('Show more ({n})', { n: sec.tasks.length - limit })}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default AllTasksBoard;
