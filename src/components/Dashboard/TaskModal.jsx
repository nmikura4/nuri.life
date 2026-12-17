import { useState, useEffect, useRef } from 'react';
import { useChangedDuringRender } from '../../hooks/useChangedDuringRender';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import FocusBox from '../UI/FocusBox';
import GlassCard from '../UI/GlassCard';
import CustomSelect from '../UI/CustomSelect';
import CustomDatePicker from '../UI/CustomDatePicker';
import { X, Edit2, ChevronDown, ChevronUp, Tag as TagIcon } from 'lucide-react';
import { useConfirm } from '../../hooks/useConfirm';
import FileUploader from '../UI/FileUploader';
import { useAccess } from '../../context/AccessContext';
import { formatDisplayDate } from '../../utils/recurrence';
import { useUploadSession } from '../../hooks/useUploadSession';
import '../UI/UI.css';
import { tr, trValue } from '../../i18n';

const SubtaskModal = ({ subtask, onClose, onSave, priorities = [], statuses = [] }) => {
  const [formData, setFormData] = useState({
    ...subtask,
    // срок - только выбранный у самой подзадачи, срок задачи не подставляется (N66)
    deadline: subtask.deadline || '',
    deadlineTime: subtask.deadlineTime || ''
  });

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  useEscapeKey(onClose);

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <FocusBox className="modal-overlay" onClick={handleBackdropClick} role="dialog" aria-modal="true" aria-label={tr('Edit Subtask')}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: '500px' }}>
        <GlassCard className="responsive-card" style={{ padding: '12px 24px 18px 24px', position: 'relative', background: 'var(--solid-card-bg)', maxHeight: 'min(90vh, calc(100dvh - 30px))', overflow: 'visible', overscrollBehavior: 'contain' }}>
          <button 
            type="button" 
            onClick={onClose} 
            style={{ 
              position: 'absolute', 
              top: '10px', 
              right: '20px', 
              background: 'none', 
              border: 'none', 
              cursor: 'pointer', 
              color: 'var(--text-muted)', 
              display: 'flex',
              padding: '4px',
              zIndex: 10
            }}
            aria-label={tr('Close')}
          >
            <X size={20} />
          </button>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 600 }}>{tr('Title')}</label>
              <input 
                type="text" 
                value={formData.title || ''}
                onChange={(e) => handleChange('title', e.target.value)}
                className="neu-input"
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
            
            <div className="responsive-grid-2">
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 600 }}>{tr('Deadline')}</label>
                <CustomDatePicker 
                  value={formData.deadline || ''} 
                  onChange={(val) => handleChange('deadline', val)} 
                  enableTime={true}
                  timeValue={formData.deadlineTime}
                  onTimeChange={(val) => handleChange('deadlineTime', val)}
                  alignRight={true}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 600 }}>{tr('Priority')}</label>
                <CustomSelect 
                  value={formData.priority || priorities[0] || 'low'} 
                  onChange={(val) => handleChange('priority', val)}
                  options={priorities.map(p => ({ value: p, label: trValue(p) }))}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 600 }}>{tr('Status')}</label>
              <CustomSelect 
                value={formData.status || statuses[0] || 'todo'} 
                onChange={(val) => handleChange('status', val)}
                options={statuses.map(s => ({ value: s, label: trValue(s) }))}
                menuPlacement="top"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '6px' }}>
              <button type="button" className="pill-btn" onClick={onClose} style={{ padding: '8px 16px', fontSize: '13px' }}>{tr('Cancel')}</button>
              <button type="submit" className="pill-btn primary" style={{ padding: '8px 18px', fontSize: '13px' }}>{tr('Save Subtask')}</button>
            </div>
          </form>
        </GlassCard>
      </div>
    </FocusBox>
  );
};

const RecurrenceModal = ({ recurrence, recurrenceEndDate, onClose, onSave }) => {
  const [selectedRecurrence, setSelectedRecurrence] = useState(recurrence && recurrence !== 'none' ? recurrence : 'daily');
  const [endDate, setEndDate] = useState(recurrenceEndDate || '');

  useEscapeKey(onClose);

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleApply = (e) => {
    e.preventDefault();
    onSave({
      recurrence: selectedRecurrence,
      recurrenceEndDate: endDate
    });
    onClose();
  };

  const handleDisable = () => {
    onSave({
      recurrence: 'none',
      recurrenceEndDate: ''
    });
    onClose();
  };

  return (
    <FocusBox className="modal-overlay" onClick={handleBackdropClick} role="dialog" aria-modal="true" aria-label={tr('Repeat Task')} style={{ zIndex: 1100 }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: '400px', margin: 'auto' }}>
        <GlassCard className="responsive-card" style={{ padding: '24px', background: 'var(--solid-card-bg)', position: 'relative', boxShadow: 'var(--shadow-card)', borderRadius: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
              {tr('Repeat Task')}
            </h3>
            <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleApply} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Frequency')}</label>
              <CustomSelect 
                value={selectedRecurrence} 
                onChange={(val) => setSelectedRecurrence(val)}
                options={[
                  { value: 'daily', label: tr('Daily (Every day)') },
                  { value: 'weekly', label: tr('Weekly (Every week)') },
                  { value: 'monthly', label: tr('Monthly (Every month)') },
                  { value: 'yearly', label: tr('Yearly (Every year)') }
                ]}
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('End Date (Optional)')}</label>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 8px 0' }}>
                {tr('Repeat indefinitely or stop after this date.')}
              </p>
              <CustomDatePicker 
                value={endDate} 
                onChange={(val) => setEndDate(val)} 
                alignRight={true}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
              {recurrence && recurrence !== 'none' ? (
                <button type="button" onClick={handleDisable} className="pill-btn danger" style={{ fontSize: '13px', padding: '6px 14px' }}>
                  {tr('Disable')}
                </button>
              ) : <div />}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="pill-btn" onClick={onClose}>{tr('Cancel')}</button>
                <button type="submit" className="pill-btn primary">{tr('Apply')}</button>
              </div>
            </div>
          </form>
        </GlassCard>
      </div>
    </FocusBox>
  );
};

const TaskModal = ({ isOpen, onClose, onSave, onDelete, task = null, projects = [], priorities = [], statuses = [], notes = [], onOpenNote, zIndex, initialStatus, initialDeadline, initialStartTime, initialDeadlineTime }) => {
  useEscapeKey(onClose);
  const overlayRef = useRef(null);
  useKeyboardInset(overlayRef, isOpen);
  const access = useAccess('tasks');
  const confirm = useConfirm();
  const defaultStatus = initialStatus || (statuses.length > 0 ? statuses[0] : 'todo');

  
  const [formData, setFormData] = useState({
    title: '',
    desc: '',
    status: defaultStatus,
    priority: 'low',
    project: '',
    tags: '',
    deadline: initialDeadline || '',
    startTime: initialStartTime || '',
    deadlineTime: initialDeadlineTime || '',
    recurrence: 'none',
    recurrenceEndDate: '',
    subtasks: [],
    linkedNotes: [],
    file: null
  });

  const titleRef = useRef(null);
  useEffect(() => {
    if (titleRef.current) {
      titleRef.current.style.height = 'auto';
      titleRef.current.style.height = titleRef.current.scrollHeight + 'px';
    }
  }, [formData.title, isOpen]);

  const [newSubtask, setNewSubtask] = useState('');
  const [editingSubtask, setEditingSubtask] = useState(null);
  const [isDescOpen, setIsDescOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [isRecurrenceModalOpen, setIsRecurrenceModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const uploads = useUploadSession(isOpen); // файл формы, закрытой без сохранения, удаляется (N52)

  const taskInitChanged = useChangedDuringRender([task, isOpen, statuses, defaultStatus, initialDeadline, initialStartTime, initialDeadlineTime]);
  if (taskInitChanged) {
    // Пустой срок остаётся пустым: сегодняшний день не подставляется (N66)
    if (task) {
      setFormData({
        title: task.title || '',
        desc: task.desc || '',
        status: task.status || defaultStatus,
        priority: task.priority || 'low',
        project: task.project || '',
        tags: Array.isArray(task.tags) ? [...task.tags] : (task.tags ? [task.tags] : []),
        deadline: task.deadline || '',
        startTime: task.startTime || '',
        deadlineTime: task.deadlineTime || '',
        recurrence: task.recurrence || 'none',
        recurrenceEndDate: task.recurrenceEndDate || '',
        subtasks: task.subtasks || [],
        linkedNotes: task.linkedNotes || [],
        file: task.file || null
      });
      setIsDescOpen(!!task.desc);
    } else {
      setFormData({
        title: '',
        desc: '',
        status: defaultStatus,
        priority: 'low',
        project: '',
        tags: [],
        deadline: initialDeadline || '',
        startTime: initialStartTime || '',
        deadlineTime: initialDeadlineTime || '',
        recurrence: 'none',
        recurrenceEndDate: '',
        subtasks: [],
        linkedNotes: [],
        file: null
      });
      setIsDescOpen(false);
    }
  }

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target.classList.contains('modal-overlay')) {
      onClose();
    }
  };

  const handleAddSubtask = (e) => {
    e.preventDefault();
    if (newSubtask.trim()) {
      setFormData(prev => ({
        ...prev,
        subtasks: [...prev.subtasks, { id: crypto.randomUUID(), title: newSubtask.trim(), isCompleted: false, deadline: '', deadlineTime: '' }]
      }));
      setNewSubtask('');
    }
  };

  const handleToggleSubtask = (id) => {
    setFormData(prev => ({
      ...prev,
      subtasks: prev.subtasks.map(s => s.id === id ? { ...s, isCompleted: !s.isCompleted } : s)
    }));
  };

  const handleDeleteSubtask = async (id) => {
    const subtask = formData.subtasks.find(s => s.id === id);
    const title = subtask?.title ? ` "${subtask.title}"` : '';
    const isConfirmed = await confirm(tr('Are you sure you want to delete subtask{title}?', { title }));
    if (isConfirmed) {
      setFormData(prev => ({
        ...prev,
        subtasks: prev.subtasks.filter(s => s.id !== id)
      }));
    }
  };

  const handleSaveSubtask = (updatedSubtask) => {
    setFormData(prev => ({
      ...prev,
      subtasks: prev.subtasks.map(s => s.id === updatedSubtask.id ? updatedSubtask : s)
    }));
    setEditingSubtask(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleAddTag = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const newTag = tagInput.trim();
      if (newTag && !formData.tags.includes(newTag)) {
        setFormData(prev => ({ ...prev, tags: [...prev.tags, newTag] }));
      }
      setTagInput('');
    }
  };

  const removeTag = (tagToRemove) => {
    setFormData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tagToRemove) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!formData.title.trim()) {
      alert(tr('Task title is required'));
      return;
    }
    // Без даты повтор не сработает, а время негде показать - молча такое не сохранять (N66)
    if (!formData.deadline && formData.recurrence !== 'none') {
      alert(tr('A repeating task needs a deadline date. Pick a date or set Recurrence to None.'));
      return;
    }
    if (!formData.deadline && (formData.startTime || formData.deadlineTime)) {
      alert(tr('The time is set without a date. Pick a deadline date or clear the time.'));
      return;
    }
    
    let tagsArray;
    if (typeof formData.tags === 'string') {
      tagsArray = formData.tags.split(',').map(t => t.trim()).filter(t => t);
    } else {
      tagsArray = formData.tags;
    }

    const finalTagInput = tagInput.trim();
    if (finalTagInput && !tagsArray.includes(finalTagInput)) {
      tagsArray = [...tagsArray, finalTagInput];
    }
    
    // Окно закрывается только после записи; при ошибке всё введённое остаётся (N37)
    savingRef.current = true;
    setIsSaving(true);
    uploads.saveStarted();
    let saved = false;
    try {
      saved = await onSave({ 
        ...task, 
        ...formData, 
        tags: tagsArray,
        id: task?.id || crypto.randomUUID() 
      }) !== false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
      uploads.saveFinished(saved, formData.file);
    }
    if (!saved) return;
    if (finalTagInput) setTagInput('');
    onClose();
  };

  return (
    <>
      <FocusBox ref={overlayRef} className="modal-overlay" onClick={handleBackdropClick} role="dialog" aria-modal="true" aria-label={task ? tr('Edit Task') : tr('New Task')} style={{ zIndex }}>
        <div onClick={e => e.stopPropagation()} style={{ margin: 'auto', width: '100%', maxWidth: '500px' }}>
          <GlassCard className="responsive-card task-form-card" style={{ padding: '16px 24px 24px 24px', position: 'relative', background: 'var(--solid-card-bg)', maxHeight: 'min(90vh, calc(var(--visible-h, 100dvh) - 30px))', overflowY: 'auto', overscrollBehavior: 'contain' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>
                {task ? tr('Edit Task') : tr('New Task')}
              </h2>
              <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Task Title')}</label>
                <textarea 
                  ref={titleRef}
                  name="title" 
                  value={formData.title} 
                  onChange={handleChange} 
                  className="neu-input" 
                  placeholder={tr('What needs to be done?')} 
                  style={{ width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden', minHeight: '45px', lineHeight: '1.5', padding: '12px 20px', fontFamily: 'inherit' }} 
                  rows={1}
                />
              </div>

              <div className="responsive-grid-2">
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Project')}</label>
                  <CustomSelect 
                    value={formData.project} 
                    onChange={(val) => setFormData(prev => ({ ...prev, project: val }))}
                    options={[
                      { value: '', label: tr('No Project') },
                      ...projects.map(p => ({ value: p, label: p }))
                    ]}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Deadline')}</label>
                  <CustomDatePicker 
                    value={formData.deadline} 
                    onChange={(val) => setFormData(prev => ({ ...prev, deadline: val }))} 
                    enableTime={true}
                    startTimeValue={formData.startTime}
                    onStartTimeChange={(val) => setFormData(prev => ({ ...prev, startTime: val }))}
                    timeValue={formData.deadlineTime}
                    onTimeChange={(val) => setFormData(prev => ({ ...prev, deadlineTime: val }))}
                    alignRight={true}
                  />
                </div>
              </div>

              <div className="responsive-grid-2">
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Priority')}</label>
                  <CustomSelect 
                    value={formData.priority} 
                    onChange={(val) => setFormData(prev => ({ ...prev, priority: val }))}
                    options={priorities.map(p => ({ value: p, label: trValue(p) }))}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Status')}</label>
                  <CustomSelect 
                    value={formData.status} 
                    onChange={(val) => setFormData(prev => ({ ...prev, status: val }))}
                    options={statuses.map(s => ({ value: s, label: trValue(s) }))}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Subtasks')}</label>
                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                  <input 
                    type="text" 
                    value={newSubtask} 
                    onChange={(e) => setNewSubtask(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSubtask(e))}
                    className="neu-input" 
                    style={{ width: '100%', boxSizing: 'border-box' }} 
                    placeholder={tr('Add a step...')} 
                  />
                  <button type="button" onClick={handleAddSubtask} className="pill-btn" style={{ padding: '8px 12px' }}>{tr('Add')}</button>
                </div>
                {formData.subtasks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                    {formData.subtasks.map(sub => (
                      <div key={sub.id} style={{ display: 'flex', flexDirection: 'column', background: 'var(--item-bg)', padding: '8px 12px', borderRadius: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                            <div 
                              onClick={() => handleToggleSubtask(sub.id)}
                              style={{
                                width: '18px', height: '18px', minWidth: '18px', minHeight: '18px', borderRadius: '4px',
                                border: `2px solid ${sub.isCompleted ? 'var(--btn-solid-bg)' : 'var(--accent-blue)'}`,
                                background: sub.isCompleted ? 'var(--btn-solid-bg)' : 'transparent',
                                boxShadow: 'var(--shadow-inner)',
                                cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
                                flexShrink: 0
                              }}>
                                {sub.isCompleted && (
                                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                )}
                            </div>
                            <span 
                              onClick={() => setEditingSubtask(sub)} 
                              style={{ fontSize: '13px', textDecoration: sub.isCompleted ? 'line-through' : 'none', color: sub.isCompleted ? 'var(--text-muted)' : 'inherit', cursor: 'pointer', flex: 1 }}
                            >
                              {sub.title}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <button type="button" onClick={() => setEditingSubtask(sub)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                               <Edit2 size={16} />
                            </button>
                            <button type="button" onClick={() => handleDeleteSubtask(sub.id)} style={{ background: 'none', border: 'none', color: 'var(--text-coral)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}><X size={14}/></button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="responsive-grid-2">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>{tr('Recurrence')}</label>
                    {formData.recurrence && formData.recurrence !== 'none' && (
                      <button
                        type="button"
                        onClick={() => setIsRecurrenceModalOpen(true)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-blue)', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                      >
                        {formData.recurrenceEndDate ? tr('Until {date}', { date: formatDisplayDate(formData.recurrenceEndDate) }) : tr('Set End Date')}
                      </button>
                    )}
                  </div>
                  <CustomSelect 
                    value={formData.recurrence || 'none'} 
                    onChange={(val) => {
                      if (val === 'none') {
                        setFormData(prev => ({ ...prev, recurrence: 'none', recurrenceEndDate: '' }));
                      } else {
                        setFormData(prev => ({ ...prev, recurrence: val }));
                        setIsRecurrenceModalOpen(true);
                      }
                    }}
                    options={[
                      { value: 'none', label: tr('None') },
                      { value: 'daily', label: tr('Daily') },
                      { value: 'weekly', label: tr('Weekly') },
                      { value: 'monthly', label: tr('Monthly') },
                      { value: 'yearly', label: tr('Yearly') }
                    ]}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Tags (Press Enter)')}</label>
                  <div className="neu-input" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '10px 16px', minHeight: '44px', alignItems: 'center' }}>
                    {Array.isArray(formData.tags) && formData.tags.map(tag => (
                      <span key={tag} style={{ background: 'var(--item-bg)', padding: '4px 10px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <TagIcon size={12} /> {tag}
                        <button type="button" onClick={() => removeTag(tag)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}><X size={12} /></button>
                      </span>
                    ))}
                    <input 
                      type="text" 
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={handleAddTag}
                      placeholder={(!formData.tags || formData.tags.length === 0) ? tr('Add tags...') : ""}
                      style={{ border: 'none', background: 'transparent', outline: 'none', flex: 1, minWidth: '80px', color: 'var(--text-main)', fontSize: '14px' }}
                    />
                  </div>
                </div>
              </div>

              <div className="responsive-grid-2">
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Linked Notes')}</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {formData.linkedNotes.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {formData.linkedNotes.map(noteId => {
                          const linkedNote = notes.find(n => n.id === noteId);
                          if (!linkedNote) return null;
                          return (
                            <span key={noteId} style={{ background: 'var(--item-bg)', padding: '4px 8px', borderRadius: '12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span 
                                style={{ maxWidth: '90px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer', textDecoration: 'underline' }}
                                onClick={() => onOpenNote && onOpenNote(noteId)}
                              >
                                {linkedNote.title || tr('Untitled Note')}
                              </span>
                              <button type="button" onClick={() => setFormData(prev => ({ ...prev, linkedNotes: prev.linkedNotes.filter(id => id !== noteId) }))} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: 0 }}><X size={11} /></button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <CustomSelect 
                      placeholder={tr('Attach a note...')}
                      value=""
                      onChange={(val) => {
                        if (val && !formData.linkedNotes.includes(val)) {
                          setFormData(prev => ({ ...prev, linkedNotes: [...prev.linkedNotes, val] }));
                        }
                      }}
                      options={notes.filter(n => !formData.linkedNotes.includes(n.id)).map(n => ({
                        value: n.id,
                        label: n.title || tr('Untitled Note')
                      }))}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Attachment')}</label>
                  <FileUploader 
                    fileData={formData.file} 
                    onChange={(val) => setFormData(prev => ({ ...prev, file: uploads.track(val) }))} 
                    folder="tasks" 
                  />
                </div>
              </div>

              <div style={{ background: 'var(--card-bg)', borderRadius: '12px', padding: '12px', boxShadow: 'var(--shadow-soft)' }}>
                <div 
                  onClick={() => setIsDescOpen(!isDescOpen)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', marginBottom: isDescOpen ? '12px' : '0' }}
                >
                  <label style={{ fontSize: '14px', fontWeight: 600, cursor: 'pointer', margin: 0 }}>{tr('Description')}</label>
                  {isDescOpen ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
                </div>
                {isDescOpen && (
                  <textarea name="desc" value={formData.desc} onChange={handleChange} className="neu-textarea" placeholder={tr('Add details...')} rows="3" style={{ resize: 'none', fieldSizing: 'content', width: '100%', boxSizing: 'border-box' }} />
                )}
              </div>

              <div className="task-form-actions">
                {task && access.canDelete && (
                  <button type="button" className="pill-btn danger" onClick={async () => { if (await confirm(tr('Are you sure you want to delete this task? This action cannot be undone.'))) { onDelete(task.id); onClose(); } }} style={{ marginRight: 'auto' }}>
                    {tr('Delete')}
                  </button>
                )}
                <button type="button" className="pill-btn" onClick={onClose}>{tr('Cancel')}</button>
                {access.canEdit
                  ? <button type="submit" className="pill-btn primary" disabled={isSaving}>{isSaving ? tr('Saving…') : tr('Save Task')}</button>
                  : <span style={{ fontSize: '13px', color: 'var(--text-muted)', alignSelf: 'center' }}>{tr('View only')}</span>}
              </div>
            </form>
          </GlassCard>
        </div>

        {editingSubtask && (
          <SubtaskModal 
            subtask={editingSubtask} 
            onClose={() => setEditingSubtask(null)} 
            onSave={handleSaveSubtask} 
            priorities={priorities} 
            statuses={statuses} 
          />
        )}

        {isRecurrenceModalOpen && (
          <RecurrenceModal
            recurrence={formData.recurrence}
            recurrenceEndDate={formData.recurrenceEndDate}
            onClose={() => setIsRecurrenceModalOpen(false)}
            onSave={(result) => {
              setFormData(prev => ({
                ...prev,
                recurrence: result.recurrence,
                recurrenceEndDate: result.recurrenceEndDate
              }));
            }}
          />
        )}
      </FocusBox>
    </>
  );
};

export default TaskModal;
