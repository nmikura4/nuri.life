import { useEffect, useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { parseBlocks, parseInline } from '../../utils/miniMarkdown';
import { actionState } from '../../utils/allTasks';
import '../Tasks/TasksBoard.css';
import './AllTasks.css';
import { tr } from '../../i18n';

/**
 * «Notes» на странице задач (Veyvo, шеф 13.12): заметки из раздела «📝 Заметки» Veyvo/ЗАДАЧИ.md и вкладка «Rules»
 * (AGENTS.md, CLAUDE.md, ~/.claude/CLAUDE.md, память feedback-*). Данные - документы taskBoard/notes и taskBoard/rules,
 * их пишет служба tools/nuri-sync.py. Правка заметок уходит просьбой type: 'notes' с base = hash версии, которую
 * правили: если файл на компьютере успел измениться, служба откажет и ничего не перезапишет.
 */

const Inline = ({ text }) => parseInline(text).map((part, i) => (
  part.code ? <code key={i}>{part.text}</code> : part.bold ? <b key={i}>{part.text}</b> : <span key={i}>{part.text}</span>
));

export const Markdown = ({ text }) => {
  const blocks = useMemo(() => parseBlocks(text), [text]);
  return (
    <div className="bn-md">
      {blocks.map((b, i) => {
        if (b.type === 'h') {
          const Tag = `h${Math.min(6, b.level + 2)}`;
          return <Tag key={i}><Inline text={b.text} /></Tag>;
        }
        if (b.type === 'ul' || b.type === 'ol') {
          const List = b.type;
          return <List key={i}>{b.items.map((it, j) => <li key={j} style={it.depth ? { marginLeft: `${it.depth * 16}px` } : undefined}><Inline text={it.text} /></li>)}</List>;
        }
        if (b.type === 'table') {
          const [head, ...rows] = b.rows;
          return (
            <div key={i} className="bn-table">
              <table>
                {head && <thead><tr>{head.map((c, j) => <th key={j}><Inline text={c} /></th>)}</tr></thead>}
                <tbody>{rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}><Inline text={c} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
        if (b.type === 'quote') return <blockquote key={i}><Inline text={b.text} /></blockquote>;
        return <p key={i}><Inline text={b.text} /></p>;
      })}
    </div>
  );
};

const NotesTab = ({ notes, actions, onSend }) => {
  const [draft, setDraft] = useState(null); // null - просмотр, строка - правка
  const [base, setBase] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const last = actions.find(a => a.type === 'notes');
  const changedMeanwhile = draft !== null && notes && notes.hash !== base;

  const start = () => { setDraft(notes?.text ?? ''); setBase(notes?.hash ?? ''); setError(''); };
  const save = async () => {
    setSending(true);
    setError('');
    try {
      await onSend({ type: 'notes', notes: draft, base });
      setDraft(null);
    } catch (err) {
      setError(tr('Not sent: ') + (err.message || err.code || err));
    } finally {
      setSending(false);
    }
  };

  if (!notes) return <p className="tb-empty">{tr('No notes yet — the computer has not sent them.')}</p>;
  return (
    <section className="tb-panel bn-panel">
      <div className="bn-head">
        <h2>{tr('📝 Notes')} <span className="tb-muted">Veyvo/ЗАДАЧИ.md</span></h2>
        {draft === null && <button type="button" className="tb-btn" onClick={start}><Pencil size={14} /> {tr('Edit')}</button>}
      </div>
      {last && draft === null && (() => {
        const st = actionState(last);
        return <p className={`at-act at-act-${st.tone} bn-status`}><b>{tr('Last save')}</b> — {st.text}</p>;
      })()}
      {draft === null ? <Markdown text={notes.text} /> : (
        <div className="at-form">
          {changedMeanwhile && <p className="at-error" role="alert">{tr('The notes changed on the computer while you were editing. Saving will be refused — copy your text, reload and edit again.')}</p>}
          <label className="at-field"><span>{tr('Text (Markdown)')}</span>
            <textarea className="bn-edit" value={draft} onChange={(e) => setDraft(e.target.value)} rows={18} />
          </label>
          {error && <p className="at-error" role="alert">{error}</p>}
          <div className="at-dlg-actions">
            <button type="button" className="tb-btn" onClick={() => setDraft(null)} disabled={sending}>{tr('Cancel')}</button>
            <button type="button" className="tb-btn tb-btn-primary" onClick={save} disabled={sending || draft === notes.text}>{sending ? tr('Saving…') : tr('Save')}</button>
          </div>
        </div>
      )}
    </section>
  );
};

const RulesTab = ({ rules }) => {
  if (!rules) return <p className="tb-empty">{tr('No rules yet — the computer has not sent them.')}</p>;
  const memory = rules.memory || [];
  return (
    <>
      {(rules.files || []).map(f => (
        <details key={f.name} className="tb-panel bn-panel bn-file">
          <summary><b>{f.name}</b>{f.missing && <span className="tb-muted"> {tr('— file not found')}</span>}</summary>
          {!f.missing && <Markdown text={f.text} />}
        </details>
      ))}
      <section className="tb-panel bn-panel">
        <h2>{tr('Claude memory: feedback')} <span className="tb-cnt">{memory.length}</span></h2>
        <ul className="bn-memory">
          {memory.map(m => <li key={m.file}><b>{m.name}</b> — {m.description}</li>)}
        </ul>
      </section>
    </>
  );
};

const BoardNotes = ({ notes = null, rules = null, actions = [], loading = false, loadError = '', onSend, viewSwitch = null }) => {
  const [tab, setTab] = useState('notes');
  useEffect(() => {
    document.body.classList.add('tb-body');
    return () => document.body.classList.remove('tb-body');
  }, []);
  return (
    <div className="main-content tb bn">
      <div className="tb-top">
        <header className="tb-header">
          <h1>{tr('Notes')}</h1>
          {viewSwitch}
          <div className="tb-theme" role="tablist" aria-label={tr('Notes or rules')}>
            {[['notes', tr('Notes')], ['rules', tr('Rules')]].map(([k, label]) => (
              <button type="button" role="tab" key={k} aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
        </header>
      </div>
      {loadError && <p className="at-error" role="alert">{loadError}</p>}
      {loading && !notes && !rules ? <p className="tb-empty">{tr('Loading…')}</p>
        : tab === 'notes' ? <NotesTab notes={notes} actions={actions} onSend={onSend} /> : <RulesTab rules={rules} />}
    </div>
  );
};

export default BoardNotes;
