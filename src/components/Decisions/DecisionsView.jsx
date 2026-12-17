import { useEffect, useId, useRef, useState } from 'react';
import { collection, deleteField, doc, onSnapshot, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check } from 'lucide-react';
import { db } from '../../firebase';
import { tr } from '../../i18n';
import { canReturnDecision, decisionDate, decisionTextParts, sortDecisions } from '../../utils/decisions';
import './DecisionsView.css';

const EMPTY_GROUPS = { questions: [], todos: [], resolved: [] };

function DecisionSection({ title, items, limit, renderItem, compact = false, showTotal = compact }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const headingId = useId();
  const visible = expanded ? items : items.slice(0, limit);
  return (
    <section className="decisions-section" aria-labelledby={headingId}>
      <h2 id={headingId}>{title} <small>{showTotal ? items.length : visible.length}</small></h2>
      <div className="decisions-list" id={listId}>{visible.map(renderItem)}</div>
      {items.length > limit && (
        <button type="button" className={compact ? 'decisions-more' : 'decisions-button decisions-expand'}
          aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(!expanded)}>
          {expanded ? tr('Collapse') : tr('Show {n} more', { n: items.length - limit })}
        </button>
      )}
    </section>
  );
}

function DecisionMeta({ item }) {
  const tag = [item.project, item.number].filter(Boolean).join(' · ');
  if (!tag && !item.due && !item.to) return null;
  return (
    <div className="decisions-meta">
      {tag && <span className="decisions-tag">{tag}</span>}
      {item.due && <span className="decisions-due"><span className="decisions-due-label">{tr('Due:')} </span><b>{item.due}</b></span>}
      {item.to && <span className="decisions-recipient">{tr('Answer: {name}', { name: item.to })}</span>}
    </div>
  );
}

function DecisionQuestion({ item, index, draft, setDraft, pending, error, onAnswer }) {
  const heading = useId();
  const option = draft?.revision === item.revision ? draft.option : '';
  const text = draft?.text ?? '';
  const hasAnswer = !!(option || text.trim());
  const label = item.options.length ? tr('Own answer…') : tr('Your answer…');
  const change = (changes) => setDraft(item.id, { option, text, revision: item.revision, ...changes });
  return (
    <article className={hasAnswer ? 'decisions-row decisions-selected' : 'decisions-row'} aria-labelledby={heading}>
      <div className="decisions-number">{index + 1}</div>
      <div>
        <h3 id={heading}>{item.title}</h3>
        {item.text && <p>{item.text}</p>}
        <div className="decisions-options">
          {item.options.map(value => (
            <button type="button" className="decisions-button" key={value} disabled={pending}
              aria-pressed={option === value} onClick={() => change({ option: option === value ? '' : value })}>
              {value}{value === item.advice && <span className="decisions-advice">{tr('advice')}</span>}
            </button>
          ))}
          <textarea
            className={item.options.length ? 'neu-input decisions-input' : 'neu-input decisions-input decisions-input-wide'}
            aria-label={label} placeholder={label} rows={1} maxLength={2000} value={text}
            disabled={pending} onChange={event => change({ text: event.target.value })}
          />
        </div>
        {hasAnswer && (
          <div className="decisions-send">
            <button type="button" className="decisions-button decisions-primary" disabled={pending}
              onClick={() => onAnswer(item.id, { option, text: text.trim() })}>{tr('Send answer')}</button>
            {item.to && <span>{tr('Will go to: {name}', { name: item.to })}</span>}
          </div>
        )}
        {error && <p className="decisions-error" role="alert">{tr('Could not save the answer.')}</p>}
      </div>
      <DecisionMeta item={item} />
    </article>
  );
}

function DecisionTodo({ item, pending, error, onAnswer }) {
  const heading = useId();
  return (
    <article className="decisions-row decisions-todo" aria-labelledby={heading}>
      <div>
        <h3 id={heading}>{item.title}</h3>
        {item.text && <p>{decisionTextParts(item.text).map((part, index) => part.href
          ? <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
          : part.text)}</p>}
        {error && <p className="decisions-error" role="alert">{tr('Could not save the answer.')}</p>}
      </div>
      <button type="button" className="decisions-button" disabled={pending}
        onClick={() => onAnswer(item.id, { option: 'done', text: '' })}>{tr('Done##decision')}</button>
      <DecisionMeta item={item} />
    </article>
  );
}

function ResolvedDecision({ item, pending, error, onReturn }) {
  const { answer } = item;
  return (
    <div className="decisions-resolved">
      <Check size={18} aria-hidden="true" />
      <span className="decisions-resolved-title">{item.title}</span>
      <b>{item.kind === 'todo' ? tr('done##decision') : [answer.option, answer.text].filter(Boolean).join(' - ')}</b>
      <small>{decisionDate(answer.at)}</small>
      {item.canReturn && (
        <button type="button" className="decisions-button decisions-return" disabled={pending}
          onClick={() => onReturn(item.id)}>{tr('Return to open')}</button>
      )}
      {error && <p className="decisions-error" role="alert">{tr('Could not return the item.')}</p>}
    </div>
  );
}

function OwnerDecisions({ uid }) {
  const [view, setView] = useState({ status: 'loading', groups: EMPTY_GROUPS, drafts: new Map() });
  const [operations, setOperations] = useState(() => new Map());
  const writing = useRef(new Set());

  useEffect(() => {
    let latest = new Map();
    return onSnapshot(collection(db, 'users', uid, 'decisions'), { includeMetadataChanges: true }, snapshot => {
      const documents = snapshot.docs.map(entry => ({
        id: entry.id,
        data: entry.metadata.hasPendingWrites && latest.has(entry.id) ? latest.get(entry.id) : entry.data(),
      }));
      latest = new Map(documents.map(({ id, data }) => [id, data]));
      const groups = sortDecisions(documents);
      setView(previous => {
        const drafts = new Map(previous.drafts);
        for (const item of groups.questions) {
          const draft = drafts.get(item.id);
          if (draft && draft.revision !== item.revision) {
            drafts.set(item.id, { ...draft, option: '', revision: item.revision });
          }
        }
        return { status: 'ready', groups, drafts };
      });
    }, () => setView(previous => ({ ...previous, status: 'error' })));
  }, [uid]);

  function setDraft(id, draft) {
    setView(previous => ({ ...previous, drafts: new Map(previous.drafts).set(id, draft) }));
  }

  async function write(id, save) {
    if (writing.current.has(id)) return;
    writing.current.add(id);
    setOperations(previous => new Map(previous).set(id, { pending: true }));
    try {
      await save(doc(db, 'users', uid, 'decisions', id));
      setView(previous => {
        const drafts = new Map(previous.drafts);
        drafts.delete(id);
        return { ...previous, drafts };
      });
      setOperations(previous => {
        const next = new Map(previous);
        next.delete(id);
        return next;
      });
    } catch {
      setOperations(previous => new Map(previous).set(id, { error: true }));
    } finally {
      writing.current.delete(id);
    }
  }

  const writeAnswer = (id, answer) => write(id, ref => updateDoc(ref, { answer: { ...answer, at: serverTimestamp() } }));

  // Ответ могли забрать, пока экран показывал прежнее: проверяем по базе в той же транзакции
  const returnItem = (id) => write(id, ref => runTransaction(db, async transaction => {
    const snapshot = await transaction.get(ref);
    if (!canReturnDecision(snapshot.data())) throw new Error('already taken');
    transaction.update(ref, { answer: deleteField() });
  }));

  const { status, groups: { questions, todos, resolved }, drafts } = view;
  return (
    <div className="decisions-page">
      <header className="decisions-header">
        <h1>{tr('Decisions')}</h1>
        {status === 'ready' && <span>{tr('Waiting for your answer: {n}', { n: questions.length })}</span>}
      </header>
      {status === 'loading' && <p className="decisions-section" role="status">{tr('Loading…')}</p>}
      {status === 'error' && <p className="decisions-section decisions-error" role="alert">{tr('Could not load decisions.')}</p>}
      {status === 'ready' && <>
        {questions.length ? (
          <DecisionSection title={tr('Main questions')} items={questions} limit={5}
            renderItem={(item, index) => <DecisionQuestion key={item.id} item={item} index={index} draft={drafts.get(item.id)}
              setDraft={setDraft} {...operations.get(item.id)} onAnswer={writeAnswer} />} />
        ) : <p className="decisions-section">{tr('Nothing to decide right now')}</p>}
        {!!todos.length && <DecisionSection title={tr('To do##decisions')} items={todos} limit={5} showTotal
          renderItem={item => <DecisionTodo key={item.id} item={item} {...operations.get(item.id)} onAnswer={writeAnswer} />} />}
        {!!resolved.length && <DecisionSection title={tr('Resolved##decisions')} items={resolved} limit={3} compact
          renderItem={item => <ResolvedDecision key={item.id} item={item} {...operations.get(item.id)} onReturn={returnItem} />} />}
      </>}
    </div>
  );
}

export default function DecisionsView({ user }) {
  if (!user?.uid || user.guest) return null;
  return <OwnerDecisions key={user.uid} uid={user.uid} />;
}
