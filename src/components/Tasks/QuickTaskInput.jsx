import { useEffect, useId, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAccess } from '../../context/AccessContext';
import { tr, trDate } from '../../i18n';
import { parseQuickTask } from '../../utils/quickTask';
import { taskDefaults } from '../../utils/taskDefaults';
import './QuickTaskInput.css';

const deadlineLabel = ({ deadline, deadlineTime, relative }) => {
  if (!deadline) return '';
  const date = [
    tr('Today'), tr('Tomorrow'), tr('Day after tomorrow'),
  ][relative] || trDate(new Date(`${deadline}T12:00`), { day: 'numeric', month: 'long', year: 'numeric' });
  return deadlineTime ? `${date}, ${deadlineTime}` : date;
};

const QuickTaskInput = ({ statuses, onSaveTask, onOpenTask }) => {
  const { canEdit } = useAccess('tasks');
  const [value, setValue] = useState('');
  const [added, setAdded] = useState(null);
  const [saving, setSaving] = useState(false);
  const input = useRef(null);
  const pending = useRef(false);
  const revision = useRef(0);
  const hintId = useId();

  useEffect(() => {
    if (!added) return;
    const timeout = setTimeout(() => setAdded(null), 6000);
    return () => clearTimeout(timeout);
  }, [added]);

  if (!canEdit || !onSaveTask) return null;
  const preview = parseQuickTask(value, new Date());
  const hint = deadlineLabel(preview);

  const changeValue = (next) => {
    revision.current += 1;
    setValue(next);
  };

  const submit = async (event) => {
    event.preventDefault();
    const { title, deadline, deadlineTime } = parseQuickTask(value, new Date());
    if (!title || pending.current) return;

    const submittedRevision = revision.current;
    const task = {
      ...taskDefaults({ statuses, deadline, deadlineTime }),
      title,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
    };
    input.current?.focus();
    pending.current = true;
    setSaving(true);
    try {
      if (await onSaveTask(task)) {
        if (revision.current === submittedRevision) setValue('');
        setAdded(task);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <form className="quick-task" onSubmit={submit}>
      <div className="quick-task-row">
        <input
          ref={input}
          className="neu-input quick-task-input"
          aria-label={tr('Add a task…')}
          aria-describedby={hint ? hintId : undefined}
          placeholder={tr('Add a task…')}
          enterKeyHint="done"
          value={value}
          onChange={(event) => changeValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              changeValue('');
            }
          }}
        />
        <button type="submit" className="pill-btn quick-task-button" aria-label={tr('Add task')} disabled={!preview.title || saving}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="quick-task-feedback">
        {hint && <span id={hintId} aria-live="polite">{hint}</span>}
        {added && (
          <span className="quick-task-added">
            <span role="status">{tr('Added')}</span>
            <button type="button" className="pill-btn" onClick={() => { onOpenTask(added); setAdded(null); }}>
              {tr('Open##task-action')}
            </button>
          </span>
        )}
      </div>
    </form>
  );
};

export default QuickTaskInput;
