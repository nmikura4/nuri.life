import { useState } from 'react';
import FocusBox from '../UI/FocusBox';
import GlassCard from '../UI/GlassCard';
import { Plus, Trash2, Edit2, Check, X, ChevronDown, ChevronUp, ArrowUp, ArrowDown, Clock } from 'lucide-react';
import CustomSelect from '../UI/CustomSelect';
import '../UI/UI.css';
import FinanceCategoriesManager from './FinanceCategoriesManager';
import DashboardSettings from './DashboardSettings';
import PeopleSettings from './PeopleSettings';
import { useConfirm } from '../../hooks/useConfirm';
import { useAlert } from '../../hooks/useAlert';
import { collection, getDocs, getDoc, doc, writeBatch } from 'firebase/firestore';
import DOMPurify from 'dompurify';
import { db } from '../../firebase';
import { parseImportFile, exportRow, MAX_IMPORT_BYTES } from '../../utils/importData';
import { localDateStr } from '../../utils/localDate';
import { getLanguage, tr, trMark, trValue } from '../../i18n';

const LANGUAGE_NAMES = { ru: 'Русский', en: 'English' };

/** Язык интерфейса (N69). Пока не выбран - русский */
const LanguageSettings = ({ onChange }) => (
  <div style={{ background: 'var(--item-bg)', padding: 'clamp(16px, 2.5vw, 24px)', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' }}>
    <h2 id="settings-language" style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Язык / Language</h2>
    <div role="group" aria-labelledby="settings-language" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
      {Object.entries(LANGUAGE_NAMES).map(([code, name]) => (
        <button key={code} type="button" lang={code} className={`pill-btn${getLanguage() === code ? ' primary' : ''}`}
          aria-pressed={getLanguage() === code} onClick={() => onChange(code)}>{name}</button>
      ))}
    </div>
    <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '12px 0 0' }}>
      {tr('Changes the interface only. Your tasks, notes and your own names stay as you wrote them.')}
    </p>
  </div>
);

/** Списки файла выгрузки для сообщений импорта */
const IMPORT_NAMES = {
  tasks: trMark('tasks##import'), notes: trMark('notes##import'), habits: trMark('habits##import'), categories: trMark('categories##import'),
  transactions: trMark('transactions##import'), settings: trMark('settings##import'), ai_chat: trMark('ai_chat##import'),
};

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => ({
  value: i,
  label: `${String(i).padStart(2, '0')}:00`
}));

/** showItem - показ значения на языке интерфейса (статусы и приоритеты сайта); само значение видно рядом */
export const ListManager = ({ title, items, setItems, onRename, onDelete, placeholder, showItem = (v) => v }) => {
  const confirm = useConfirm();
  const [isOpen, setIsOpen] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [editValue, setEditValue] = useState('');

  const handleAdd = (e) => {
    e.preventDefault();
    if (newItem.trim() && !items.includes(newItem.trim())) {
      setItems([...items, newItem.trim()]);
      setNewItem('');
    }
  };

  const startEdit = (item) => {
    setEditingItem(item);
    setEditValue(item);
  };

  const cancelEdit = () => {
    setEditingItem(null);
    setEditValue('');
  };

  const saveEdit = (oldName) => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== oldName) {
      if (!items.includes(trimmed)) {
        onRename(oldName, trimmed);
      }
    }
    setEditingItem(null);
  };

  const moveItem = (index, direction) => {
    const newItems = [...items];
    if (direction === 'up' && index > 0) {
      [newItems[index - 1], newItems[index]] = [newItems[index], newItems[index - 1]];
      setItems(newItems);
    } else if (direction === 'down' && index < newItems.length - 1) {
      [newItems[index], newItems[index + 1]] = [newItems[index + 1], newItems[index]];
      setItems(newItems);
    }
  };

  return (
    <div style={{ background: 'var(--item-bg)', padding: '16px 20px', borderRadius: '16px', boxShadow: 'var(--shadow-soft)' }}>
      <div 
        onClick={() => setIsOpen(!isOpen)} 
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
      >
        <h2 style={{ fontSize: '18px', fontWeight: 600 }}>{title}</h2>
        <button style={{ background: 'none', border: 'none', color: 'var(--text-main)', display: 'flex', alignItems: 'center' }}>
          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      </div>
      
      {isOpen && (
        <div style={{ marginTop: '16px' }}>
          <form className="settings-item" onSubmit={handleAdd} style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
            <input 
              type="text" 
              className="neu-input" 
              placeholder={placeholder} 
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              style={{ flex: 1, padding: '8px 14px', minHeight: '36px', fontSize: '14px' }}
            />
            <button type="submit" className="pill-btn primary" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13px' }}>
              <Plus size={16} /> {tr('Add')}
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {items.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{tr('No items available.')}</p>
            ) : (
              items.map((item, index) => (
                <div className="settings-item" key={item} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  background: 'var(--item-bg-hover)', padding: '8px 14px', borderRadius: '12px',
                  boxShadow: 'var(--shadow-inner)'
                }}>
                  {editingItem === item ? (
                    <FocusBox onKeyDown={(e) => { if (e.key === 'Escape') cancelEdit(); }} style={{ display: 'flex', gap: '8px', flex: 1, marginRight: '12px', alignItems: 'center' }}>
                      <input 
                        type="text" 
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(item); }}
                        className="neu-input"
                        style={{ flex: 1, padding: '6px 12px', minHeight: '32px', fontSize: '14px' }}
                      />
                      <button onClick={() => saveEdit(item)} style={{ background: 'none', border: 'none', color: 'var(--text-blue)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}>
                        <Check size={18} />
                      </button>
                      <button onClick={cancelEdit} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}>
                        <X size={18} />
                      </button>
                    </FocusBox>
                  ) : (
                    <>
                      <span style={{ fontWeight: 600, fontSize: '14px' }}>{showItem(item)}{showItem(item) !== item && <small style={{ color: 'var(--text-muted)', fontWeight: 500 }}> · {item}</small>}</span>
                      <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                        <button 
                          onClick={() => moveItem(index, 'up')}
                          disabled={index === 0}
                          style={{ background: 'none', border: 'none', color: index === 0 ? 'transparent' : 'var(--text-muted)', cursor: index === 0 ? 'default' : 'pointer', padding: '6px', minWidth: '30px', minHeight: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          title={tr('Move up')}
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button 
                          onClick={() => moveItem(index, 'down')}
                          disabled={index === items.length - 1}
                          style={{ background: 'none', border: 'none', color: index === items.length - 1 ? 'transparent' : 'var(--text-muted)', cursor: index === items.length - 1 ? 'default' : 'pointer', padding: '6px', minWidth: '30px', minHeight: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          title={tr('Move down')}
                        >
                          <ArrowDown size={15} />
                        </button>
                        <button 
                          onClick={() => startEdit(item)}
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px', minWidth: '30px', minHeight: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          title={tr('Edit')}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button 
                          onClick={async () => { if (await confirm(tr('Delete "{name}"?', { name: showItem(item) }))) onDelete(item); }}
                          style={{ background: 'none', border: 'none', color: 'var(--text-coral)', cursor: 'pointer', padding: '6px', minWidth: '30px', minHeight: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          title={tr('Delete')}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const SettingsView = ({ 
  user,
  projects = [], setProjects, onRenameProject, onDeleteProject,
  priorities = [], setPriorities, onRenamePriority, onDeletePriority,
  statuses = [], setStatuses, onRenameStatus, onDeleteStatus,
  avatarUrl, setAvatarUrl,
  geminiApiKey, setGeminiApiKey,
  calendarStartHour = 0, setCalendarStartHour,
  calendarEndHour = 23, setCalendarEndHour,
  dashboard, onSaveDashboard, onLanguageChange
}) => {
  const confirm = useConfirm();
  const showAlert = useAlert();
  const [importing, setImporting] = useState(false);


  const handleAvatarUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        // Compress image via canvas to avoid exceeding Firestore limit (1MB)
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const size = 200; // 200x200 is sufficient for avatar
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          // Crop centered square
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const compressed = canvas.toDataURL('image/jpeg', 0.7);
          setAvatarUrl(compressed);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl(null);
  };

  const [activeSettingsTab, setActiveSettingsTab] = useState('general');

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <GlassCard className="responsive-card" style={{ padding: 'clamp(20px, 3.5vw, 40px)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
          <h1 style={{ fontSize: '26px', fontWeight: 700 }}>{tr('Settings')}</h1>
          <div style={{ display: 'flex', gap: '6px', background: 'var(--item-bg)', padding: '4px', borderRadius: '20px', boxShadow: 'var(--shadow-inner)', flexWrap: 'wrap' }}>
            <button 
              onClick={() => setActiveSettingsTab('general')}
              style={{ padding: '7px 14px', borderRadius: '16px', border: 'none', cursor: 'pointer', background: activeSettingsTab === 'general' ? 'var(--solid-card-bg)' : 'transparent', fontWeight: activeSettingsTab === 'general' ? 600 : 400, color: 'var(--text-main)', boxShadow: activeSettingsTab === 'general' ? 'var(--shadow-card)' : 'none', transition: 'all 0.3s ease', fontSize: '13px' }}
            >
              {tr('General')}
            </button>
            <button 
              onClick={() => setActiveSettingsTab('tasks')}
              style={{ padding: '7px 14px', borderRadius: '16px', border: 'none', cursor: 'pointer', background: activeSettingsTab === 'tasks' ? 'var(--solid-card-bg)' : 'transparent', fontWeight: activeSettingsTab === 'tasks' ? 600 : 400, color: 'var(--text-main)', boxShadow: activeSettingsTab === 'tasks' ? 'var(--shadow-card)' : 'none', transition: 'all 0.3s ease', fontSize: '13px' }}
            >
              {tr('Tasks')}
            </button>
            <button 
              onClick={() => setActiveSettingsTab('finances')}
              style={{ padding: '7px 14px', borderRadius: '16px', border: 'none', cursor: 'pointer', background: activeSettingsTab === 'finances' ? 'var(--solid-card-bg)' : 'transparent', fontWeight: activeSettingsTab === 'finances' ? 600 : 400, color: 'var(--text-main)', boxShadow: activeSettingsTab === 'finances' ? 'var(--shadow-card)' : 'none', transition: 'all 0.3s ease', fontSize: '13px' }}
            >
              {tr('Finances')}
            </button>
            <button 
              onClick={() => setActiveSettingsTab('people')}
              style={{ padding: '7px 14px', borderRadius: '16px', border: 'none', cursor: 'pointer', background: activeSettingsTab === 'people' ? 'var(--solid-card-bg)' : 'transparent', fontWeight: activeSettingsTab === 'people' ? 600 : 400, color: 'var(--text-main)', boxShadow: activeSettingsTab === 'people' ? 'var(--shadow-card)' : 'none', transition: 'all 0.3s ease', fontSize: '13px' }}
            >
              {tr('People')}
            </button>
          </div>
        </div>
        
        {activeSettingsTab === 'general' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {onLanguageChange && <LanguageSettings onChange={onLanguageChange} />}

            {onSaveDashboard && <DashboardSettings projects={projects} dashboard={dashboard} onSave={onSaveDashboard} />}

            <div style={{ background: 'var(--item-bg)', padding: 'clamp(16px, 2.5vw, 24px)', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '20px' }}>{tr('Profile Avatar')}</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt={tr('Avatar Preview')} style={{ width: '80px', height: '80px', borderRadius: '50%', objectFit: 'cover', boxShadow: 'var(--shadow-inner)' }} />
                ) : (
                  <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'var(--accent-coral)', boxShadow: 'var(--shadow-inner)' }}></div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <label className="pill-btn primary" style={{ cursor: 'pointer', textAlign: 'center', padding: '8px 16px', fontSize: '13px' }}>
                    {tr('Upload Photo')}
                    <input type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }} />
                  </label>
                  {avatarUrl && (
                    <button onClick={handleRemoveAvatar} className="pill-btn danger" style={{ padding: '8px 16px', fontSize: '13px' }}>
                      {tr('Remove')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--item-bg)', padding: '20px 30px', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '20px' }}>{tr('AI Coach Integration')}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600 }}>Google Gemini API Key</label>
                <input 
                  type="password" 
                  value={geminiApiKey} 
                  onChange={(e) => setGeminiApiKey(e.target.value)} 
                  className="neu-input" 
                  placeholder={tr('Paste your Gemini API Key here...')}
                />
                <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{tr('Get your free key at')} <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" style={{ color: 'var(--text-blue)' }}>Google AI Studio</a>{tr('. The key is saved in your account. When you chat, Google receives your message, the last 20 chat messages and the number of open tasks and active habits; with a free key Google may use this data to improve its products.')}</p>
              </div>
            </div>

            <div style={{ background: 'var(--item-bg)', padding: '20px 30px', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '20px' }}>{tr('Data Management')}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: 0 }}>{tr('Export your tasks, notes, habits, finances, categories, settings and AI chat (the AI key, attached files and links to them are not included; importing keeps the attachments already in your account).')}</p>
                <button 
                  className="pill-btn primary"
                  style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px' }}
                  onClick={async () => {
                    if (!user) return;
                    try {
                      // Полная выгрузка в формате импорта (аудит F17); ключ AI в файл не попадает
                      const exportData = {};
                      for (const colName of ['tasks', 'notes', 'habits', 'categories', 'transactions']) {
                        const snap = await getDocs(collection(db, 'users', user.uid, colName));
                        exportData[colName] = snap.docs.map(d => exportRow({ ...d.data(), id: d.id }));
                      }
                      const settingsSnap = await getDoc(doc(db, 'users', user.uid, 'settings', 'global'));
                      if (settingsSnap.exists()) {
                        const { geminiApiKey: _key, ...settings } = settingsSnap.data();
                        exportData.settings = settings;
                      }
                      const chatSnap = await getDoc(doc(db, 'users', user.uid, 'ai_chat', 'history'));
                      if (chatSnap.exists()) exportData.ai_chat = { history: { messages: chatSnap.data().messages || [] } };
                      const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' }));
                      const downloadAnchorNode = document.createElement('a');
                      downloadAnchorNode.setAttribute("href", blobUrl);
                      downloadAnchorNode.setAttribute("download", "nuri_life_export_" + localDateStr() + ".json");
                      document.body.appendChild(downloadAnchorNode);
                      downloadAnchorNode.click();
                      downloadAnchorNode.remove();
                      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
                    } catch (e) {
                      alert(tr('Error exporting data: ') + e.message);
                    }
                  }}
                >
                  <ArrowDown size={18} /> {tr('Export Data (JSON)')}
                </button>
                <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '10px 0 0 0' }}>
                  {tr('Import a JSON export into this account{email}. Items with the same id are overwritten; nothing is deleted. The file is checked first; the AI key, foreign links and unsafe HTML are not imported. Up to 20 MB.', { email: user?.email ? ` (${user.email})` : '' })}
                </p>
                <label
                  className="pill-btn"
                  style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px', opacity: importing ? 0.6 : 1, pointerEvents: importing ? 'none' : 'auto' }}
                >
                  <ArrowUp size={18} /> {importing ? tr('Importing…') : tr('Import Data (JSON)')}
                  <input
                    type="file"
                    accept="application/json,.json"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files && e.target.files[0];
                      e.target.value = '';
                      if (!file || !user) return;
                      if (file.size > MAX_IMPORT_BYTES) {
                        showAlert(tr('Cannot read this file: it is larger than 20 MB.'));
                        return;
                      }
                      let parsed;
                      try {
                        parsed = parseImportFile(await file.text(), { sanitizeHtml: (html) => DOMPurify.sanitize(html) });
                      } catch (err) {
                        showAlert(tr('Cannot read this file: ') + err.message);
                        return;
                      }
                      const summary = Object.entries(parsed.counts).map(([k, v]) => `${tr(IMPORT_NAMES[k] || k)}: ${v}`).join(', ');
                      if (!(await confirm(tr('Import into {account}? {summary}.', { account: user.email || tr('this account'), summary })))) return;
                      setImporting(true);
                      let written = 0;
                      try {
                        for (let i = 0; i < parsed.writes.length; i += 400) {
                          const batch = writeBatch(db);
                          parsed.writes.slice(i, i + 400).forEach(w => {
                            const ref = doc(db, 'users', user.uid, ...w.path);
                            if (w.mergeFields) batch.set(ref, w.data, { mergeFields: w.mergeFields });
                            else if (w.merge) batch.set(ref, w.data, { merge: true });
                            else batch.set(ref, w.data);
                          });
                          await batch.commit();
                          written = Math.min(i + 400, parsed.writes.length);
                        }
                        showAlert(tr('Imported: {summary}.', { summary }));
                      } catch (err) {
                        // Записи идут частями по 400: при сбое часть уже записана. Повторный импорт того же файла безопасен —
                        // записи с теми же id перезапишутся
                        showAlert(tr('Import failed after {written} of {total} items were saved: {error}. Importing the same file again is safe.', { written, total: parsed.writes.length, error: err.message }));
                      } finally {
                        setImporting(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {activeSettingsTab === 'tasks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
            <div style={{ background: 'var(--item-bg)', padding: '20px 30px', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <Clock size={20} color="var(--text-blue)" />
                <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>{tr('Calendar Display Hours')}</h2>
              </div>
              <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '0 0 20px 0' }}>
                {tr('Specify the hour range for the daily task schedule (start hour and end hour).')}
              </p>
              
              <div className="responsive-grid-2" style={{ maxWidth: '500px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Day Start (From)')}</label>
                  <CustomSelect 
                    value={calendarStartHour}
                    onChange={(val) => {
                      const newStart = Number(val);
                      if (setCalendarStartHour) setCalendarStartHour(newStart);
                      if (newStart >= calendarEndHour && setCalendarEndHour) {
                        setCalendarEndHour(Math.min(23, newStart + 1));
                      }
                    }}
                    options={HOUR_OPTIONS.filter(opt => opt.value < calendarEndHour)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Day End (To)')}</label>
                  <CustomSelect 
                    value={calendarEndHour}
                    onChange={(val) => {
                      const newEnd = Number(val);
                      if (setCalendarEndHour) setCalendarEndHour(newEnd);
                      if (newEnd <= calendarStartHour && setCalendarStartHour) {
                        setCalendarStartHour(Math.max(0, newEnd - 1));
                      }
                    }}
                    options={HOUR_OPTIONS.filter(opt => opt.value > calendarStartHour)}
                  />
                </div>
              </div>
            </div>

            <ListManager 
              title={tr('Manage Projects')} 
              items={projects} setItems={setProjects} onRename={onRenameProject} onDelete={onDeleteProject} 
              placeholder={tr('Enter new project name...')} 
            />
            <ListManager 
              title={tr('Manage Priorities')} 
              items={priorities} setItems={setPriorities} onRename={onRenamePriority} onDelete={onDeletePriority} showItem={trValue}
              placeholder={tr('Enter new priority name (e.g. Urgent)...')} 
            />
            <ListManager 
              title={tr('Manage Statuses')} 
              items={statuses} setItems={setStatuses} onRename={onRenameStatus} onDelete={onDeleteStatus} showItem={trValue}
              placeholder={tr('Enter new status (e.g. Review)...')} 
            />
          </div>
        )}

        {activeSettingsTab === 'finances' && (
          <FinanceCategoriesManager user={user} />
        )}

        {activeSettingsTab === 'people' && <PeopleSettings user={user} />}
      </GlassCard>
    </div>
  );
};

export default SettingsView;
