import { useState, useEffect, useRef } from 'react';
import { useChangedDuringRender } from '../../hooks/useChangedDuringRender';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import FocusBox from '../UI/FocusBox';
import GlassCard from '../UI/GlassCard';
import { X, Tag as TagIcon, ChevronDown, ChevronUp, CreditCard, Banknote } from 'lucide-react';
import CustomDatePicker from '../UI/CustomDatePicker';
import CustomSelect from '../UI/CustomSelect';
import FileUploader from '../UI/FileUploader';
import CategoryPickerModal from './CategoryPickerModal';
import { ICON_OPTIONS } from '../Settings/icons';
import { calculateNextDeadline } from '../../utils/recurrence';
import { readAccountJson, writeAccount } from '../../utils/accountStorage';
import { useUploadSession } from '../../hooks/useUploadSession';
import '../UI/UI.css';
import { localDateStr } from '../../utils/localDate';
import { tr, trMark, trOptions } from '../../i18n';
import { useAccess } from '../../context/AccessContext';

const WALLET_OPTIONS = [
  { 
    value: 'card', 
    label: trMark('Card'), 
    icon: <CreditCard size={15} color="var(--text-main)" /> 
  },
  { 
    value: 'cash', 
    label: trMark('Cash'), 
    icon: <Banknote size={15} color="var(--text-main)" /> 
  }
];

const TransactionModal = ({ isOpen, onClose, transaction, onSave, onDelete, categories, counterparties = [], persons = [], uid }) => {
  const { canEdit, canDelete } = useAccess('finances');
  const [formData, setFormData] = useState({
    type: 'expense',
    paymentMethod: 'card',
    amount: '',
    date: localDateStr(),
    categoryId: '',
    subcategoryId: '',
    person: '',
    counterparty: '',
    comment: '',
    tags: [],
    file: null,
    recurrence: 'none',
    recurrenceEndDate: ''
  });
  
  const [tagInput, setTagInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const savingRef = useRef(false);
  const uploads = useUploadSession(isOpen); // файл формы, закрытой без сохранения, удаляется (N52)
  const [isCommentOpen, setIsCommentOpen] = useState(false);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [isSubcategoryPickerOpen, setIsSubcategoryPickerOpen] = useState(false);
  
  const commentRef = useRef(null);
  useEffect(() => {
    if (commentRef.current && isCommentOpen) {
      commentRef.current.style.height = 'auto';
      commentRef.current.style.height = commentRef.current.scrollHeight + 'px';
    }
  }, [formData.comment, isCommentOpen]);

  const transactionInitChanged = useChangedDuringRender([transaction, categories, isOpen]);
  if (transactionInitChanged) {
    if (transaction) {
      setFormData({
        ...transaction,
        paymentMethod: transaction.paymentMethod || 'card',
        date: transaction.date.substring(0, 10)
      });
      setIsCommentOpen(!!transaction.comment);
    } else {
      // Подсказки из прошлой операции этого аккаунта (N63: ключ с uid, чужому аккаунту не достаются)
      const last = readAccountJson(uid, 'lastTx', {});
      const lastDate = typeof last.date === 'string' && last.date ? last.date : localDateStr();
      const lastType = last.type === 'income' ? 'income' : 'expense';
      const lastCatId = typeof last.catId === 'string' ? last.catId : null;
      const lastCounterparty = typeof last.counterparty === 'string' ? last.counterparty : '';

      const fallbackCat = categories.find(c => c.type === lastType) || categories.find(c => c.type === 'expense');
      const validCat = lastCatId ? categories.find(c => c.id === lastCatId && c.type === lastType) : null;
      const initialCatId = validCat ? validCat.id : (fallbackCat ? fallbackCat.id : '');

      setFormData(prev => ({ 
        ...prev, 
        categoryId: initialCatId,
        subcategoryId: '',
        type: lastType,
        paymentMethod: 'card',
        amount: '',
        date: lastDate,
        person: '',
        counterparty: lastCounterparty,
        comment: '',
        tags: [],
        file: null,
        recurrence: 'none',
        recurrenceEndDate: ''
      }));
      setIsCommentOpen(false);
    }
  }

  useEscapeKey(() => {
    if (!isCategoryPickerOpen && !isSubcategoryPickerOpen) {
      onClose();
    }
  });

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => {
      const next = { ...prev, [name]: value };
      if (name === 'categoryId') next.subcategoryId = '';
      return next;
    });
  };

  const handleTypeChange = (type) => {
    setFormData(prev => {
      const filteredCats = categories.filter(c => c.type === type);
      return { 
        ...prev, 
        type, 
        categoryId: filteredCats.length > 0 ? filteredCats[0].id : '',
        subcategoryId: ''
      };
    });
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

  // Пока идёт удаление, сохранить нельзя: запись вернула бы удалённую операцию (N86)
  const handleDelete = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsDeleting(true);
    let deleted = false;
    try {
      deleted = await onDelete(transaction.id) !== false;
    } finally {
      savingRef.current = false;
      setIsDeleting(false);
    }
    if (deleted) onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    
    const numAmount = Number(formData.amount);
    if (!numAmount || numAmount <= 0) {
      alert(tr('Amount must be greater than 0'));
      return;
    }
    if (!formData.categoryId) {
      alert(tr('Category is required'));
      return;
    }

    if (formData.recurrence && formData.recurrence !== 'none' && formData.recurrenceEndDate) {
      if (formData.recurrenceEndDate <= formData.date) {
        alert(tr('Recurrence end date must be after the transaction date'));
        return;
      }
    }
    
    const finalTagInput = tagInput.trim();
    let finalTags = formData.tags;
    if (finalTagInput && !finalTags.includes(finalTagInput)) {
      finalTags = [...finalTags, finalTagInput];
      setTagInput('');
      setFormData(prev => ({ ...prev, tags: finalTags })); // при ошибке записи метка не пропадёт
    }

    const finalData = {
      ...formData,
      tags: finalTags,
      amount: numAmount,
      paymentMethod: formData.paymentMethod || 'card',
    };

    const sameSeries = transaction && transaction.recurrenceNextDate &&
      transaction.recurrence === finalData.recurrence && String(transaction.date).substring(0, 10) === finalData.date;
    if (finalData.recurrence && finalData.recurrence !== 'none') {
      // Правка суммы/категории не возвращает повтор к началу: иначе плашка снова провела бы уже проведённые даты (N40)
      finalData.recurrenceNextDate = sameSeries
        ? transaction.recurrenceNextDate
        : calculateNextDeadline(finalData.date, finalData.recurrence); // N38: без 31.01 → 03.03
    } else {
      finalData.recurrenceNextDate = null;
    }
    
    // Окно закрывается только после записи; при ошибке введённое остаётся (N51)
    savingRef.current = true;
    setIsSaving(true);
    uploads.saveStarted();
    let saved = false;
    try {
      saved = await onSave(finalData) !== false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
      uploads.saveFinished(saved, finalData.file);
    }
    if (!saved) return;
    if (!transaction) {
      writeAccount(uid, 'lastTx', { date: formData.date, type: formData.type, catId: formData.categoryId, counterparty: formData.counterparty });
    }
    onClose();
  };

  const filteredCategories = categories.filter(c => c.type === formData.type).sort((a, b) => (a.order || 0) - (b.order || 0));
  const selectedCategory = categories.find(c => c.id === formData.categoryId);
  const selectedSubcategory = selectedCategory?.subcategories?.find(s => s.id === formData.subcategoryId);
  const SelectedCatIcon = ICON_OPTIONS.find(i => i.name === selectedCategory?.iconName)?.icon || TagIcon;
  const SelectedSubcatIcon = selectedSubcategory ? (ICON_OPTIONS.find(i => i.name === selectedSubcategory.iconName)?.icon || TagIcon) : null;
  const subcategories = [...(selectedCategory?.subcategories || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

  return (
    <FocusBox className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={!canEdit ? tr('View only') : transaction ? tr('Edit Transaction') : tr('New Transaction')}>
      <div onClick={e => e.stopPropagation()} style={{ margin: 'auto', width: '100%', maxWidth: '500px' }}>
        <GlassCard className="responsive-card transaction-modal" style={{ padding: '24px', position: 'relative', background: 'var(--solid-card-bg)', maxHeight: '90vh', overflowY: 'auto' }}>
          <div className="transaction-modal-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
                {!canEdit ? tr('View only') : transaction ? tr('Edit Transaction') : tr('New Transaction')}
              </h2>
              <div className="finance-type-switch">
                <button type="button" onClick={() => handleTypeChange('expense')} className={formData.type === 'expense' ? 'pill-btn primary' : 'pill-btn'}>
                  {tr('Expense')}
                </button>
                <button type="button" onClick={() => handleTypeChange('income')} className={formData.type === 'income' ? 'pill-btn primary' : 'pill-btn'}>
                  {tr('Income')}
                </button>
              </div>
            </div>
            <button type="button" onClick={onClose} className="finance-icon-action" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            <div className="transaction-top-row">
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Amount')}</label>
                <input 
                  type="number" 
                  step="0.01" 
                  name="amount" 
                  required 
                  className="neu-input" 
                  value={formData.amount} 
                  onChange={handleChange} 
                  placeholder="0.00" 
                  style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Date')}</label>
                <CustomDatePicker 
                  value={formData.date} 
                  onChange={(val) => setFormData(prev => ({ ...prev, date: val }))} 
                  alignRight={false}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Wallet')}</label>
                <CustomSelect 
                  value={formData.paymentMethod || 'card'}
                  onChange={(val) => setFormData(prev => ({ ...prev, paymentMethod: val }))}
                  options={trOptions(WALLET_OPTIONS)}
                  innerStyle={{ padding: '12px 14px' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Category')}</label>

              <div 
                className="neu-input" 
                onClick={() => setIsCategoryPickerOpen(true)}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  padding: '6px 12px',
                  userSelect: 'none',
                  transition: 'all 0.2s ease',
                  minHeight: '38px',
                  boxSizing: 'border-box'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    background: selectedCategory ? 'var(--item-bg)' : 'var(--item-bg-hover)',
                    color: formData.type === 'expense' ? 'var(--text-coral)' : 'var(--text-blue)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: 'var(--shadow-soft)'
                  }}>
                    <SelectedCatIcon size={15} />
                  </div>

                  <span style={{ fontWeight: 700, fontSize: '13.5px', color: selectedCategory ? 'var(--text-main)' : 'var(--text-muted)' }}>
                    {selectedCategory ? selectedCategory.name : tr('Select a category...')}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
                  <ChevronDown size={15} />
                </div>
              </div>

              {filteredCategories.length === 0 && (
                <p style={{ fontSize: '12px', color: 'var(--text-coral)', marginTop: '8px' }}>{tr('Please create categories in Settings first.')}</p>
              )}

              {subcategories.length > 0 && (
                <div style={{ marginTop: '12px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Subcategory (Optional)')}</label>
                  <div 
                    className="neu-input" 
                    onClick={() => setIsSubcategoryPickerOpen(true)}
                    style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      padding: '6px 12px',
                      userSelect: 'none',
                      transition: 'all 0.2s ease',
                      minHeight: '38px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: selectedSubcategory ? 'var(--item-bg)' : 'var(--item-bg-hover)',
                        color: 'var(--text-blue)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        boxShadow: 'var(--shadow-soft)'
                      }}>
                        {SelectedSubcatIcon ? <SelectedSubcatIcon size={15} /> : <TagIcon size={15} />}
                      </div>

                      <span style={{ fontWeight: 600, fontSize: '13.5px', color: selectedSubcategory ? 'var(--text-main)' : 'var(--text-muted)' }}>
                        {selectedSubcategory ? selectedSubcategory.name : tr('None (No subcategory)')}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
                      <ChevronDown size={15} />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="responsive-grid-2" style={{ gap: '15px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Counterparty')}</label>
                <input type="text" name="counterparty" list="counterparty-list" className="neu-input" value={formData.counterparty || ''} onChange={handleChange} placeholder={tr('e.g. Netflix')} style={{ width: '100%', boxSizing: 'border-box' }} />
                <datalist id="counterparty-list">
                  {counterparties.map(c => <option key={c} value={c} />)}
                </datalist>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Person (Who)')}</label>
                <input type="text" name="person" list="person-list" className="neu-input" value={formData.person || ''} onChange={handleChange} placeholder={tr('e.g. John')} style={{ width: '100%', boxSizing: 'border-box' }} />
                <datalist id="person-list">
                  {persons.map(p => <option key={p} value={p} />)}
                </datalist>
              </div>
            </div>

            <div className="responsive-grid-2" style={{ gap: '20px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Tags (Press Enter)')}</label>
                <div className="neu-input" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '10px 16px', minHeight: '44px', alignItems: 'center' }}>
                  {formData.tags.map(tag => (
                    <span key={tag} style={{ background: 'var(--item-bg)', padding: '4px 10px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <TagIcon size={12} /> {tag}
                      <button type="button" onClick={() => removeTag(tag)} className="finance-icon-action" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}><X size={12} /></button>
                    </span>
                  ))}
                  <input 
                    type="text" 
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    placeholder={formData.tags.length === 0 ? tr('Add tags...') : ""}
                    className="transaction-tag-input"
                    style={{ border: 'none', background: 'transparent', flex: 1, minWidth: '80px', color: 'var(--text-main)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Attachment')}</label>
                <FileUploader 
                  fileData={formData.file} 
                  onChange={(val) => setFormData(prev => ({ ...prev, file: uploads.track(val) }))} 
                  folder="finances" 
                />
              </div>
            </div>

            <div style={{ background: 'var(--card-bg)', borderRadius: '12px', padding: '12px', boxShadow: 'var(--shadow-soft)' }}>
              <div 
                onClick={() => setIsCommentOpen(!isCommentOpen)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', marginBottom: isCommentOpen ? '12px' : '0' }}
              >
                <label style={{ fontSize: '14px', fontWeight: 600, cursor: 'pointer', margin: 0 }}>{tr('Comment / Note')}</label>
                {isCommentOpen ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
              </div>
              {isCommentOpen && (
                <textarea ref={commentRef} name="comment" value={formData.comment} onChange={handleChange} className="neu-textarea" placeholder={tr('Add details...')} rows="1" style={{ resize: 'none', overflow: 'hidden' }} />
              )}
            </div>

            <div className={formData.recurrence !== 'none' ? 'responsive-grid-2' : ''} style={{ gap: '20px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('Recurrence')}</label>
                <CustomSelect 
                  options={[
                    { label: tr('None'), value: 'none' },
                    { label: tr('Daily'), value: 'daily' },
                    { label: tr('Weekly'), value: 'weekly' },
                    { label: tr('Monthly'), value: 'monthly' },
                    { label: tr('Yearly'), value: 'yearly' },
                  ]}
                  value={formData.recurrence || 'none'}
                  onChange={(val) => setFormData(prev => ({ ...prev, recurrence: val }))}
                  menuPlacement="top"
                />
              </div>
              
              {formData.recurrence !== 'none' && (
                <div className="fade-in">
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>{tr('End Date (Optional)')}</label>
                  <CustomDatePicker 
                    value={formData.recurrenceEndDate || ''} 
                    onChange={(val) => setFormData(prev => ({ ...prev, recurrenceEndDate: val }))} 
                    alignRight={true}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', marginTop: '10px', flexWrap: 'wrap' }}>
              {transaction && canDelete && onDelete && (
                <button
                  type="button"
                  className="pill-btn danger"
                  style={{ marginRight: 'auto' }}
                  disabled={isSaving || isDeleting}
                  onClick={handleDelete}
                >
                  {tr('Delete')}
                </button>
              )}
              <button type="button" className="pill-btn" onClick={onClose}>{canEdit ? tr('Cancel') : tr('Close')}</button>
              {canEdit ? <button type="submit" className="pill-btn primary" disabled={!formData.amount || !formData.categoryId || isSaving || isDeleting}>
                {isSaving ? tr('Saving…') : transaction ? tr('Save Changes') : tr('Add Transaction')}
              </button> : null}
            </div>
          </form>
        </GlassCard>
      </div>

      {/* Category Picker Modal */}
      {isCategoryPickerOpen && (
        <CategoryPickerModal
          isOpen={isCategoryPickerOpen}
          onClose={() => setIsCategoryPickerOpen(false)}
          title=""
          options={filteredCategories}
          selectedId={formData.categoryId}
          type={formData.type}
          showTypeSwitch={true}
          onTypeChange={handleTypeChange}
          onSelect={(catId) => {
            setFormData(prev => ({
              ...prev,
              categoryId: catId,
              subcategoryId: ''
            }));
          }}
          placeholder={tr('Search...')}
        />
      )}

      {/* Subcategory Picker Modal */}
      {isSubcategoryPickerOpen && (
        <CategoryPickerModal
          isOpen={isSubcategoryPickerOpen}
          onClose={() => setIsSubcategoryPickerOpen(false)}
          title={selectedCategory?.name || ''}
          options={[
            ...subcategories,
            { id: '', name: tr('No subcategory'), iconName: 'Tag' }
          ]}
          selectedId={formData.subcategoryId}
          type={formData.type}
          showTypeSwitch={false}
          onSelect={(subId) => {
            setFormData(prev => ({
              ...prev,
              subcategoryId: subId
            }));
          }}
          placeholder={tr('Search...')}
        />
      )}
    </FocusBox>
  );
};

export default TransactionModal;

