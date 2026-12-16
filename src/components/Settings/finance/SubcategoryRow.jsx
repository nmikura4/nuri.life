import { Trash2, Edit2, Check, X } from 'lucide-react';
import FocusBox from '../../UI/FocusBox';
import { renderIcon } from './renderIcon';
import { tr } from '../../../i18n';

/** Подкатегория: значок и название или поля правки; перетаскивается внутри своей категории. */
const SubcategoryRow = ({ sub, cat, ed, openIconPicker }) => (
  <div 
    {...ed.subcatDragProps(sub, cat)}
    style={{ 
      display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
      background: ed.draggingSubcatId === sub.id ? 'var(--item-bg)' : 'var(--solid-card-bg)', 
      opacity: ed.draggingSubcatId === sub.id ? 0.5 : 1,
      borderTop: ed.dragOverSubcatTargetId === sub.id ? '2px solid var(--accent-blue)' : '2px solid transparent',
      padding: '6px 12px', borderRadius: '10px', boxShadow: 'var(--shadow-soft)',
      transition: 'all 0.2s ease', cursor: 'grab'
    }}
  >
    {ed.editingSubcatId === sub.id ? (
      <FocusBox style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
          <button 
            type="button"
            onClick={() => openIconPicker({
              selectedIcon: ed.editSubcatIcon,
              onSelect: (name) => ed.setEditSubcatIcon(name),
              title: tr('Subcategory Icon')
            })}
            className="neu-icon-btn" 
            title={tr('Choose icon')}
            style={{ width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0 }}
          >
            {renderIcon(ed.editSubcatIcon)}
          </button>
          <input 
            type="text" 
            value={ed.editSubcatName}
            onChange={(e) => ed.setEditSubcatName(e.target.value)}
            className="neu-input"
            style={{ flex: 1, padding: '6px 12px', minHeight: '32px' }}
          />
          <button onClick={() => ed.saveEditSubcat(cat, sub.id)} style={{ background: 'none', border: 'none', color: 'var(--text-blue)', cursor: 'pointer' }}>
            <Check size={18} />
          </button>
          <button onClick={() => ed.setEditingSubcatId(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>
      </FocusBox>
    ) : (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div className="neu-icon-btn" style={{ width: '32px', height: '32px', borderRadius: '8px', cursor: 'default', background: 'var(--item-bg)' }}>
            {renderIcon(sub.iconName)}
          </div>
          <span style={{ fontSize: '14px', fontWeight: 500 }}>{sub.name}</span>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button onClick={() => ed.startEditSubcat(sub)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px' }}>
            <Edit2 size={14} />
          </button>
          <button onClick={() => ed.handleDeleteSubcat(cat, sub.id)} style={{ background: 'none', border: 'none', color: 'var(--text-coral)', cursor: 'pointer', padding: '6px' }}>
            <Trash2 size={14} />
          </button>
        </div>
      </>
    )}
  </div>
);

export default SubcategoryRow;
