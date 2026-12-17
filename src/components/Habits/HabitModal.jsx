import { useState, useRef } from 'react';
import { useChangedDuringRender } from '../../hooks/useChangedDuringRender';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import FocusBox from '../UI/FocusBox';
import GlassCard from '../UI/GlassCard';
import CustomSelect from '../UI/CustomSelect';
import { X, Activity } from 'lucide-react';
import { useConfirm } from '../../hooks/useConfirm';
import '../UI/UI.css';
import { useAccess } from '../../context/AccessContext';
import { tr } from '../../i18n';

const HabitModal = ({ isOpen, onClose, onSave, onDelete, habit = null }) => {
  useEscapeKey(onClose);
  const confirm = useConfirm();
  const access = useAccess('habits');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [color, setColor] = useState('default');
  const [archived, setArchived] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  // Окно закрывается только после записи; при ошибке введённое остаётся (N51, как N37)
  const saveAndClose = async (data) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    let saved;
    try {
      saved = await onSave(data) !== false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
    if (saved) onClose();
  };

  const habitInitChanged = useChangedDuringRender([isOpen, habit]);
  if (habitInitChanged) {
    if (isOpen) {
      if (habit) {
        setName(habit.name || '');
        setDesc(habit.desc || '');
        setFrequency(habit.frequency || 'daily');
        setColor(habit.color || 'default');
        setArchived(habit.archived || false);
      } else {
        setName('');
        setDesc('');
        setFrequency('daily');
        setColor('default');
        setArchived(false);
      }
    }
  }

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target.classList.contains('modal-overlay')) {
      onClose();
    }
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      alert(tr('Name is required'));
      return;
    }
    saveAndClose({
      ...(habit || {}),
      name,
      desc,
      frequency,
      color,
      archived,
      createdAt: habit?.createdAt || new Date().toISOString(),
      logs: habit?.logs || {}
    });
  };

  return (
    <FocusBox className="modal-overlay" onClick={handleBackdropClick} role="dialog" aria-modal="true" aria-label={habit ? tr('Edit Habit') : tr('New Habit')}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: '500px', margin: 'auto' }}>
        <GlassCard style={{ padding: '30px', position: 'relative', background: 'var(--solid-card-bg)', maxHeight: '90vh', overflowY: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Activity size={24} color="var(--text-coral)" />
              {habit ? tr('Edit Habit') : tr('New Habit')}
            </h2>
            <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
              <X size={24} />
            </button>
          </div>

          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Habit Name')}</label>
              <input 
                type="text" 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                className="neu-input" 
                placeholder={tr('e.g. Drink Water')}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Description (Optional)')}</label>
              <textarea 
                value={desc} 
                onChange={(e) => setDesc(e.target.value)} 
                className="neu-textarea" 
                placeholder={tr('Why are you doing this?')}
                style={{ minHeight: '80px', resize: 'vertical', width: '100%', boxSizing: 'border-box' }}
              />
            </div>

            <div className="responsive-grid-2">
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Frequency')}</label>
                <CustomSelect 
                  value={frequency}
                  onChange={(val) => setFrequency(val)}
                  options={[
                    { value: 'daily', label: tr('Daily') },
                    { value: 'weekly', label: tr('Weekly') }
                  ]}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Color Tag')}</label>
                <CustomSelect 
                  value={color}
                  onChange={(val) => setColor(val)}
                  options={[
                    { value: 'default', label: tr('Default') },
                    { value: 'blue', label: tr('Blue') },
                    { value: 'green', label: tr('Green') },
                    { value: 'peach', label: tr('Peach') },
                    { value: 'lavender', label: tr('Lavender') }
                  ]}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', marginTop: '10px' }}>
              {habit && access.canEdit && (
                <>
                  {access.canDelete && <button 
                    type="button"
                    className="pill-btn danger" 
                    style={{ marginRight: 'auto' }}
                    onClick={async () => {
                      if (await confirm(tr('Are you sure you want to delete this habit?'))) {
                        onDelete(habit.id);
                        onClose();
                      }
                    }}
                  >
                    {tr('Delete')}
                  </button>}
                  <button 
                    type="button"
                    className="pill-btn secondary"
                    disabled={isSaving}
                    onClick={() => saveAndClose({ ...(habit || {}), name, desc, frequency, color, archived: !archived, createdAt: habit?.createdAt || new Date().toISOString(), logs: habit?.logs || {} })}
                  >
                    {archived ? tr('Unarchive') : tr('Archive')}
                  </button>
                </>
              )}
              <button type="button" className="pill-btn" onClick={onClose}>{tr('Cancel')}</button>
              {access.canEdit
                ? <button type="submit" className="pill-btn primary" disabled={isSaving}>{isSaving ? tr('Saving…') : tr('Save Habit')}</button>
                : <span style={{ fontSize: '13px', color: 'var(--text-muted)', alignSelf: 'center' }}>{tr('View only')}</span>}
            </div>
          </form>
        </GlassCard>
      </div>
    </FocusBox>
  );
};

export default HabitModal;
