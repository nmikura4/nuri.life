import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import DOMPurify from 'dompurify';
import FocusBox from '../UI/FocusBox';
import GlassCard from '../UI/GlassCard';
import CustomSelect from '../UI/CustomSelect';
import { X, Smile, Meh, Frown, Zap, Coffee, CloudRain, Tag as TagIcon } from 'lucide-react';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { useConfirm } from '../../hooks/useConfirm';
import { useAlert } from '../../hooks/useAlert';
import FileUploader from '../UI/FileUploader';
import { useAccess } from '../../context/AccessContext';
import safeStorage from '../../utils/safeStorage';
import { useUploadSession } from '../../hooks/useUploadSession';
import '../UI/UI.css';
import { PEN_SIZE_KEY, PEN_SIZE_MIN, PEN_SIZE_MAX, initialPenSize, planDrawingSave } from './drawingScene';
import { readNoteDraft, prepareNoteDraft, removeNoteDraft } from './noteDraft';
import { tr, trMark } from '../../i18n';

// Холст рисунка - отдельным куском, грузится только при открытии рисунка
const DrawingCanvas = lazy(() => import('./DrawingCanvas'));


const COLORS = [
  { id: 'default', value: 'transparent', label: trMark('Default') },
  { id: 'blue', value: 'rgba(111, 168, 220, 0.2)', label: trMark('Blue') },
  { id: 'peach', value: 'rgba(244, 194, 194, 0.2)', label: trMark('Peach') },
  { id: 'green', value: 'rgba(143, 185, 168, 0.2)', label: trMark('Green') },
  { id: 'yellow', value: 'rgba(255, 230, 153, 0.2)', label: trMark('Yellow') },
  { id: 'lavender', value: 'rgba(182, 168, 220, 0.2)', label: trMark('Lavender') },
  { id: 'mint', value: 'rgba(168, 220, 182, 0.2)', label: trMark('Mint') },
  { id: 'gray', value: 'rgba(150, 150, 150, 0.2)', label: trMark('Gray') }
];

const colorOptions = () => COLORS.map(c => ({
  value: c.id,
  label: (
    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span style={{ 
        width: '14px', height: '14px', borderRadius: '50%', 
        background: c.value === 'transparent' ? 'var(--text-muted)' : c.value,
      }}></span> 
      {tr(c.label)}
    </span>
  )
}));

const moodOptions = () => [
  { value: 'happy', label: <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Smile size={14} /> {tr('Happy')}</span> },
  { value: 'neutral', label: <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Meh size={14} /> {tr('Neutral')}</span> },
  { value: 'sad', label: <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Frown size={14} /> {tr('Sad')}</span> },
  { value: 'energetic', label: <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Zap size={14} /> {tr('Energetic')}</span> },
  { value: 'relaxed', label: <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Coffee size={14} /> {tr('Relaxed')}</span> },
  { value: 'gloomy', label: <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><CloudRain size={14} /> {tr('Gloomy')}</span> },
];


// Пустой текст редактора: Quill оставляет «<p><br></p>» и подобное
const isEmptyHtml = (html) => !String(html || '').replace(/<(?!img|iframe|video)[^>]*>/gi, '').replace(/&nbsp;/g, ' ').trim() && !/<(img|iframe|video)/i.test(html || '');

const NoteModal = ({ isOpen, onClose, onSave, onDelete, note = null, tasks = [], onOpenTask, zIndex }) => {
  const confirm = useConfirm();
  const access = useAccess('notes');
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    color: 'default',
    mood: 'neutral',
    tags: [],
    linkedTasks: [],
    type: 'text',
    strokeColor: '#000000'
  });
  
  const [file, setFile] = useState(null);
  const [tagInput, setTagInput] = useState('');
  const [drawingHandle, setDrawingHandle] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  // N54: есть ли правки с открытия окна; закрытие мимо кнопок (Escape, клик мимо, крестик) их сохраняет
  const [isDirty, setIsDirty] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftRef = useRef(null); // последний черновик, ещё не записанный в localStorage
  const confirmOpenRef = useRef(false);
  const closeRef = useRef(null); // мягкое закрытие текущего рендера - для Escape
  const uploads = useUploadSession(isOpen); // файл формы, закрытой без сохранения, удаляется (N52)
  const showAlert = useAlert();
  const onDrawingReady = useCallback((h) => setDrawingHandle(() => h), []);
  const [penSize, setPenSize] = useState(() => initialPenSize(key => safeStorage.getItem(key, null)));
  const changePenSize = (val) => {
    setPenSize(val);
    safeStorage.setItem(PEN_SIZE_KEY, val);
  };

  const quillModules = useMemo(() => ({
    toolbar: [
      ['bold', 'italic', 'underline', 'strike'],
      [{ 'list': 'ordered'}, { 'list': 'bullet' }, { 'list': 'check' }],
      [{ 'color': [] }, { 'background': [] }],
      ['clean']
    ]
  }), []);

  // Dragging state
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const [prevNote, setPrevNote] = useState(null);
  const [prevIsOpen, setPrevIsOpen] = useState(false);

  // Synchronously update formData when the note prop changes or modal opens
  if (note !== prevNote || (isOpen && !prevIsOpen)) {
    let initialContent = note ? note.content || '' : '';
    if (initialContent && !/<[a-z][\s\S]*>/i.test(initialContent)) {
      initialContent = initialContent.split('\n').map(line => `<p>${line || '<br/>'}</p>`).join('');
    }
    
    const initial = {
      title: note ? note.title || '' : '',
      content: initialContent,
      color: note ? note.color || 'default' : 'default',
      mood: note ? note.mood || 'neutral' : 'neutral',
      tags: note ? note.tags || [] : [],
      linkedTasks: note ? note.linkedTasks || [] : [],
      type: note ? note.type || 'text' : 'text',
      strokeColor: note ? note.strokeColor || '#000000' : '#000000',
      canvasBg: note ? note.canvasBg || '#ffffff' : '#ffffff',
      bgPattern: note ? note.bgPattern || 'none' : 'none'
    };
    // черновик с прошлого раза (вкладку закрыли, страница перезагрузилась) - возвращаем текст (N54)
    const draft = isOpen && initial.type !== 'drawing' ? readNoteDraft(note) : null;
    setFormData(draft ? { ...initial, ...draft.formData, type: initial.type } : initial);
    setTagInput(draft?.tagInput || '');
    setIsDirty(Boolean(draft));
    setDraftRestored(Boolean(draft));
    setPrevNote(note);
    setPrevIsOpen(isOpen);
    setFile(note ? note.file || null : null);
    // Reset position when opened
    setPosition({ x: 0, y: 0 });
  } else if (!isOpen && prevIsOpen) {
    setPrevIsOpen(isOpen);
  }


  // Черновик в localStorage через паузу после правки; при закрытии/скрытии вкладки - сразу (N54)
  useEffect(() => {
    if (!isOpen || !isDirty || formData.type === 'drawing') { draftRef.current = null; return; }
    const draft = prepareNoteDraft(note, formData, tagInput);
    draftRef.current = draft;
    if (!draft) return;
    const timer = setTimeout(() => { if (draftRef.current === draft) draft.write(); }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, isDirty, formData, tagInput, note]);

  useEffect(() => {
    if (!isOpen) return;
    const flush = () => draftRef.current?.write();
    const onBeforeUnload = (e) => {
      if (!draftRef.current) return;
      flush();
      e.preventDefault();
      e.returnValue = '';
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    // В рисунке Escape нужен холсту (закончить текст, снять выделение) и не должен закрывать его без сохранения (Veyvo №945):
    // выход - только кнопками Cancel / Save & Exit
    if (formData.type === 'drawing') return;
    const handleKeyDown = (e) => {
      // Escape в открытом вопросе (удалить? выбросить?) относится к вопросу, а не к заметке
      if (e.key === 'Escape' && !confirmOpenRef.current) closeRef.current?.();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, formData.type]);

  const dropDraft = () => {
    draftRef.current = null;
    removeNoteDraft(note);
    setIsDirty(false);
    setDraftRestored(false);
  };

  const askConfirm = async (message) => {
    confirmOpenRef.current = true;
    try { return await confirm(message); } finally { confirmOpenRef.current = false; }
  };

  // правка любого поля заметки
  const edit = (updater) => {
    setFormData(updater);
    setIsDirty(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    edit(prev => ({ ...prev, [name]: value }));
  };

  const handleAddTag = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const newTag = tagInput.trim();
      if (newTag && !formData.tags.includes(newTag)) {
        edit(prev => ({ ...prev, tags: [...prev.tags, newTag] }));
      }
      setTagInput('');
    }
  };

  const removeTag = (tagToRemove) => {
    edit(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tagToRemove) }));
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    // пустую заметку не записываем - ни кнопкой Save, ни закрытием окна (N54: без мусорных заметок)
    if (!formData.title.trim() && isEmptyHtml(formData.content) && !tagInput.trim() && formData.type !== 'drawing') {
      dropDraft();
      onClose();
      return;
    }
    
    let canvasImage = note?.canvasImage || null;
    let inkScene = note?.inkScene;

    if (formData.type === 'drawing' && drawingHandle) {
      try {
        const snap = await drawingHandle.getSnapshot();
        if (snap) {
          const plan = planDrawingSave({ count: snap.count, json: snap.json, hadScene: Boolean(note?.inkScene || note?.excalidrawScene), oldImage: note?.canvasImage, newImage: snap.image });
          canvasImage = plan.canvasImage;
          inkScene = plan.inkScene;
        }
      } catch (e) {
        // без снимка сохранился бы старый рисунок и новые штрихи пропали бы молча - окно не закрываем (N37)
        console.error("Canvas export failed", e);
        showAlert(tr('The drawing could not be read, nothing was saved. Try Save again.'));
        return;
      }
    }

    const finalTags = [...formData.tags];
    if (tagInput.trim() && !finalTags.includes(tagInput.trim())) {
      finalTags.push(tagInput.trim());
    }
    
    // Окно закрывается только после записи в Firestore; при ошибке текст и рисунок остаются в окне (N37)
    savingRef.current = true;
    setIsSaving(true);
    uploads.saveStarted();
    let saved = false;
    try {
      saved = await onSave({
      ...note,
      ...formData,
      // HTML из редактора очищается перед сохранением: у Quill 2.0.3 есть бюллетень XSS, исправления пока нет (аудит F19)
      content: DOMPurify.sanitize(formData.content || ''),
      tags: finalTags,
      file: file,
      canvasImage,
      ...(inkScene !== undefined ? { inkScene } : {}),
      updatedAt: new Date().toISOString()
      }) !== false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
      uploads.saveFinished(saved, file);
    }
    if (saved) {
      dropDraft();
      onClose();
    }
  };

  // Escape, клик мимо окна, крестик: правки сохраняются, без правок окно просто закрывается (N54).
  // Если запись не прошла - окно остаётся открытым с текстом (как у Save).
  const handleSoftClose = () => {
    if (savingRef.current) return;
    if (isDirty && access.canEdit) handleSave();
    else { if (!access.canEdit) dropDraft(); onClose(); }
  };
  useEffect(() => { closeRef.current = handleSoftClose; });

  // Cancel - выбросить правки, но только после вопроса
  const handleCancel = async () => {
    if (isDirty && access.canEdit && !(await askConfirm(tr('Discard your changes to this note?')))) return;
    dropDraft();
    onClose();
  };

  const handlePointerDown = (e) => {
    if (e.button === 2) { // Right click
      e.preventDefault();
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e) => {
    if (isDragging) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
    }
  };

  const handlePointerUp = (e) => {
    if (isDragging) {
      setIsDragging(false);
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  if (!isOpen) return null;

  const currentColorValue = COLORS.find(c => c.id === formData.color)?.value || 'transparent';

  if (formData.type === 'drawing') {
    return (
      <div className="drawing-modal-container" style={{ background: 'var(--bg-main)' }}>
        <div className="drawing-modal-header">
          <input 
            type="text" 
            name="title" 
            placeholder={tr('Drawing Title...')} 
            value={formData.title} 
            onChange={handleChange} 
            style={{ border: 'none', background: 'transparent', fontSize: '18px', fontWeight: 600, color: 'var(--text-main)', outline: 'none', flex: '1 1 200px' }}
          />
          <div className="drawing-modal-controls">
            <div className="drawing-modal-options">
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>{tr('Background:')}</span>
              <button type="button" onClick={() => setFormData(p => ({...p, canvasBg: '#ffffff'}))} style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#ffffff', border: formData.canvasBg === '#ffffff' ? '2px solid var(--accent-blue)' : '1px solid #ddd', cursor: 'pointer', transition: 'all 0.2s' }} title={tr('White')}></button>
              <button type="button" onClick={() => setFormData(p => ({...p, canvasBg: '#fffdf0'}))} style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#fffdf0', border: formData.canvasBg === '#fffdf0' ? '2px solid var(--accent-blue)' : '1px solid #ddd', cursor: 'pointer', transition: 'all 0.2s' }} title={tr('Paper')}></button>
              <button type="button" onClick={() => setFormData(p => ({...p, canvasBg: '#f0f8ff'}))} style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#f0f8ff', border: formData.canvasBg === '#f0f8ff' ? '2px solid var(--accent-blue)' : '1px solid #ddd', cursor: 'pointer', transition: 'all 0.2s' }} title={tr('Light Blue')}></button>
              <button type="button" onClick={() => setFormData(p => ({...p, canvasBg: '#f0fff4'}))} style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#f0fff4', border: formData.canvasBg === '#f0fff4' ? '2px solid var(--accent-blue)' : '1px solid #ddd', cursor: 'pointer', transition: 'all 0.2s' }} title={tr('Mint')}></button>
            </div>
            
            <div className="drawing-modal-options">
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>{tr('Pattern:')}</span>
              <CustomSelect 
                value={formData.bgPattern || 'none'} 
                onChange={(pat) => {
                  setFormData(p => ({...p, bgPattern: pat}));
                }}
                style={{ width: '120px' }}
                innerStyle={{
                  padding: '8px 12px',
                }}
                options={[
                  {value: 'none', label: tr('None##pattern')},
                  {value: 'dots', label: tr('Dots')},
                  {value: 'lines', label: tr('Lines')},
                  {value: 'grid', label: tr('Grid')}
                ]}
              />
            </div>

            <label className="drawing-modal-options">
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>{tr('Thickness:')}</span>
              <input
                type="range"
                min={PEN_SIZE_MIN} max={PEN_SIZE_MAX} step="1"
                value={penSize}
                onChange={(e) => changePenSize(e.target.value)}
                className="pen-size-slider"
                aria-label={tr('Pen thickness')}
                style={{ '--slider-percent': `${((Number(penSize) - PEN_SIZE_MIN) / (PEN_SIZE_MAX - PEN_SIZE_MIN)) * 100}%` }}
              />
              <span className="pen-size-value">{penSize}</span>
            </label>

            <div className="drawing-modal-actions">
              {note && access.canDelete && (
                <button 
                  type="button" 
                  onClick={async () => {
                    if(await confirm(tr('Delete this drawing?'))) {
                      onDelete(note.id);
                      onClose();
                    }
                  }} 
                  className="pill-btn danger"
                >
                  {tr('Delete')}
                </button>
              )}
              <button type="button" onClick={onClose} className="pill-btn">{tr('Cancel')}</button>
              {access.canEdit
                ? <button type="button" onClick={handleSave} className="pill-btn primary" disabled={isSaving}>{isSaving ? tr('Saving…') : tr('Save & Exit')}</button>
                : <span style={{ fontSize: '13px', color: 'var(--text-muted)', alignSelf: 'center' }}>{tr('View only')}</span>}
            </div>
          </div>
        </div>
        <div style={{ flex: 1, position: 'relative', touchAction: 'none', background: formData.canvasBg || '#ffffff', transition: 'background 0.3s ease' }}>
          <Suspense fallback={<div className="drawing-canvas-loading">{tr('Loading canvas…')}</div>}>
            <DrawingCanvas sceneJson={note?.inkScene} legacySceneJson={note?.excalidrawScene} background={formData.canvasBg} pattern={formData.bgPattern || 'none'} penSize={penSize} onReady={onDrawingReady} />
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <FocusBox className="modal-overlay" onClick={handleSoftClose} role="dialog" aria-modal="true" aria-label={note ? tr('Edit Note') : tr('New Note')} style={{ zIndex }}>
      <GlassCard 
        style={{ 
          margin: 'auto',
          width: '100%', 
          maxWidth: '600px', 
          position: 'relative', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '16px',
          padding: '16px 24px 24px',
          background: `linear-gradient(${currentColorValue}, ${currentColorValue}), var(--solid-card-bg)`,
          boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
          transition: isDragging ? 'none' : 'background 0.3s ease',
          transform: `translate(${position.x}px, ${position.y}px)`,
          cursor: isDragging ? 'grabbing' : 'auto'
        }} 
        onClick={e => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={e => e.preventDefault()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '24px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
            {note ? tr('Edit Note') : tr('New Note')}
          </h2>
          <button 
            onClick={handleSoftClose} 
            aria-label={tr('Close')}
            style={{ 
              background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
              padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <X size={24} />
          </button>
        </div>

        {draftRestored && (
          <div role="status" style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '-8px' }}>
            {tr('Unsaved text from last time is restored. Save it or press Cancel to discard.')}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
          <div>
            <input 
              type="text" 
              name="title" 
              placeholder={tr('What\'s on your mind?')} 
              value={formData.title} 
              onChange={handleChange} 
              className="neu-input" 
            />
          </div>
          
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Content')}</label>
            <ReactQuill 
              theme="snow"
              value={formData.content}
              onChange={(value, _delta, source) => {
                // Quill сам приводит HTML при открытии (source 'api') - это не правка
                if (source === 'user') edit(prev => ({ ...prev, content: value }));
                else setFormData(prev => ({ ...prev, content: value }));
              }}
              modules={quillModules}
              placeholder={tr('Type your thoughts here...')}
              className="neu-quill-editor"
            />
          </div>

          <div className="responsive-grid-2">
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Color')}</label>
              <CustomSelect 
                value={formData.color} 
                onChange={(val) => edit(prev => ({...prev, color: val}))}
                options={colorOptions()}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Mood')}</label>
              <CustomSelect 
                value={formData.mood} 
                onChange={(val) => edit(prev => ({ ...prev, mood: val }))}
                options={moodOptions()}
              />
            </div>
          </div>

          <div className="responsive-grid-2">
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Attachment')}</label>
              <FileUploader 
                fileData={file} 
                onChange={(val) => { setFile(uploads.track(val)); setIsDirty(true); }} 
                folder="notes" 
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Tags (Press Enter)')}</label>
              <div className="neu-input" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '10px 16px', minHeight: '44px', alignItems: 'center' }}>
                {formData.tags.map(tag => (
                  <span key={tag} style={{ background: 'var(--item-bg)', padding: '4px 10px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <TagIcon size={12} /> {tag}
                    <button type="button" onClick={() => removeTag(tag)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}><X size={12} /></button>
                  </span>
                ))}
                <input 
                  type="text" 
                  value={tagInput}
                  onChange={(e) => { setTagInput(e.target.value); setIsDirty(true); }}
                  onKeyDown={handleAddTag}
                  placeholder={formData.tags.length === 0 ? tr('Add tags...') : ""}
                  style={{ border: 'none', background: 'transparent', outline: 'none', flex: 1, minWidth: '80px', color: 'var(--text-main)', fontSize: '14px' }}
                />
              </div>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Linked Tasks')}</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {formData.linkedTasks.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {formData.linkedTasks.map(taskId => {
                    const linkedTask = tasks.find(t => t.id === taskId);
                    if (!linkedTask) return null;
                    return (
                      <span key={taskId} style={{ background: 'var(--item-bg)', padding: '4px 10px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span 
                          style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer', textDecoration: 'underline' }}
                          onClick={() => onOpenTask && onOpenTask(taskId)}
                        >
                          {linkedTask.title || tr('Untitled Task')}
                        </span>
                        <button type="button" onClick={() => edit(prev => ({ ...prev, linkedTasks: prev.linkedTasks.filter(id => id !== taskId) }))} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}><X size={12} /></button>
                      </span>
                    );
                  })}
                </div>
              )}
              <CustomSelect 
                value=""
                placeholder={tr('Attach a task...')}
                onChange={(val) => {
                  if (val && !formData.linkedTasks.includes(val)) {
                    edit(prev => ({ ...prev, linkedTasks: [...prev.linkedTasks, val] }));
                  }
                }}
                style={{ width: '100%' }}
                options={tasks.filter(t => !formData.linkedTasks.includes(t.id)).map(t => ({
                  value: t.id,
                  label: t.title || tr('Untitled Task')
                }))}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: '10px', flexWrap: 'nowrap', gap: '10px' }}>
          {note && access.canDelete && (
            <button 
              type="button" 
              onClick={async () => {
                if(await askConfirm(tr('Delete this note?'))) {
                  dropDraft();
                  onDelete(note.id);
                  onClose();
                }
              }} 
              className="pill-btn danger"
              style={{ marginRight: 'auto' }}
            >
              {tr('Delete')}
            </button>
          )}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={handleCancel} className="pill-btn">{tr('Cancel')}</button>
            {access.canEdit
              ? <button type="button" onClick={handleSave} className="pill-btn primary" disabled={isSaving}>{isSaving ? tr('Saving…') : tr('Save')}</button>
              : <span style={{ fontSize: '13px', color: 'var(--text-muted)', alignSelf: 'center' }}>{tr('View only')}</span>}
          </div>
        </div>
      </GlassCard>
    </FocusBox>
  );
};

export default NoteModal;
