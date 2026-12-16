import { Trash2, Edit2, Check, X, ChevronDown, ChevronRight } from 'lucide-react';
import FocusBox from '../../UI/FocusBox';
import MiaMark from '../../UI/MiaMark';
import { renderIcon } from './renderIcon';
import SubcategoryRow from './SubcategoryRow';
import { tr } from '../../../i18n';

// Шапка категории в режиме правки: значок, название, бюджет (у расходов)
const CategoryEditRow = ({ cat, ed, openIconPicker }) => (
  <FocusBox style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      <button 
        type="button"
        onClick={() => openIconPicker({
          selectedIcon: ed.editCatIcon,
          onSelect: (name) => ed.setEditCatIcon(name),
          title: tr('Category Icon')
        })}
        className="neu-icon-btn" 
        title={tr('Choose icon')}
        style={{ width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0 }}
      >
        {renderIcon(ed.editCatIcon)}
      </button>
      <input 
        type="text" 
        value={ed.editCatName}
        onChange={(e) => ed.setEditCatName(e.target.value)}
        className="neu-input"
        style={{ flex: 1, padding: '6px 10px', minHeight: '32px', fontSize: '14px' }}
      />
      {cat.type === 'expense' && (
        <input 
          type="number" 
          value={ed.editCatBudget}
          onChange={(e) => ed.setEditCatBudget(e.target.value)}
          className="neu-input"
          placeholder={tr('Budget')}
          style={{ width: '115px', padding: '6px 12px', minHeight: '32px', fontSize: '14px', boxSizing: 'border-box' }}
        />
      )}
      <button onClick={() => ed.saveEdit(cat)} style={{ background: 'none', border: 'none', color: 'var(--text-blue)', cursor: 'pointer', padding: '4px' }}>
        <Check size={18} />
      </button>
      <button onClick={() => ed.setEditingCatId(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}>
        <X size={18} />
      </button>
    </div>
  </FocusBox>
);

// Шапка категории: раскрытие, значок, название, число подкатегорий, кнопки правки и удаления
const CategoryHeader = ({ cat, ed }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flex: 1 }} onClick={() => ed.toggleCatExpand(cat.id)}>
      <div style={{ display: 'flex', alignItems: 'center', color: 'var(--text-muted)', width: '16px' }}>
        {ed.expandedCats[cat.id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </div>
      <div className="neu-icon-btn" style={{ width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer' }}>
        {renderIcon(cat.iconName)}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontWeight: 600, fontSize: '14px' }}>{cat.name}<MiaMark item={cat} /></span>
        {cat.subcategories && cat.subcategories.length > 0 && (
          <span style={{ background: 'var(--card-bg)', color: 'var(--text-muted)', padding: '1px 6px', borderRadius: '10px', fontSize: '11px', fontWeight: 600, boxShadow: 'var(--shadow-soft)' }}>
            {cat.subcategories.length}
          </span>
        )}
      </div>
    </div>
    <div style={{ display: 'flex', gap: '2px' }}>
      <button onClick={() => ed.startEdit(cat)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px' }}>
        <Edit2 size={15} />
      </button>
      <button onClick={() => ed.handleDelete(cat.id)} style={{ background: 'none', border: 'none', color: 'var(--text-coral)', cursor: 'pointer', padding: '6px' }}>
        <Trash2 size={15} />
      </button>
    </div>
  </div>
);

// Форма новой подкатегории внутри раскрытой категории
const NewSubcategoryForm = ({ cat, ed, openIconPicker }) => (
  <form onSubmit={(e) => ed.handleAddSubcat(e, cat)} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      <button 
        type="button"
        onClick={() => openIconPicker({
          selectedIcon: ed.newSubcatIcon[cat.id] || 'Tag',
          onSelect: (name) => ed.setNewSubcatIcon(p => ({ ...p, [cat.id]: name })),
          title: tr('Subcategory Icon ({name})', { name: cat.name })
        })}
        className="neu-icon-btn"
        title={tr('Choose icon')}
        style={{ width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0, background: 'var(--solid-card-bg)' }}
      >
        {renderIcon(ed.newSubcatIcon[cat.id] || 'Tag')}
      </button>
      <input 
        type="text" 
        className="neu-input" 
        placeholder={tr('Add subcategory...')} 
        value={ed.newSubcatName[cat.id] || ''}
        onChange={(e) => ed.setNewSubcatName(p => ({ ...p, [cat.id]: e.target.value }))}
        style={{ flex: 1, padding: '8px 12px', minHeight: '32px', fontSize: '14px' }}
      />
      <button type="submit" className="pill-btn primary" style={{ padding: '6px 12px', fontSize: '13px' }}>
        {tr('Add')}
      </button>
    </div>
  </form>
);

/** Строка категории в настройках: шапка или правка, а под ней (если раскрыта) подкатегории. */
const CategoryItem = ({ cat, list, ed, openIconPicker }) => (
  <div 
    className="settings-item" 
    {...ed.catDragProps(cat, list)}
    style={{
      display: 'flex', flexDirection: 'column',
      background: ed.draggingCatId === cat.id ? 'var(--card-bg)' : 'var(--item-bg-hover)',
      opacity: ed.draggingCatId === cat.id ? 0.5 : 1,
      borderTop: ed.dragOverCatTargetId === cat.id ? '2px solid var(--accent-blue)' : '2px solid transparent',
      padding: '8px 14px', borderRadius: '12px',
      boxShadow: 'var(--shadow-inner)',
      transition: 'all 0.2s ease',
      cursor: 'grab'
  }}>
    {ed.editingCatId === cat.id
      ? <CategoryEditRow cat={cat} ed={ed} openIconPicker={openIconPicker} />
      : <CategoryHeader cat={cat} ed={ed} />}

    {ed.expandedCats[cat.id] && !ed.editingCatId && (
      <div style={{ marginTop: '10px', paddingLeft: '32px', borderLeft: '2px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {(cat.subcategories || []).sort((a, b) => (a.order || 0) - (b.order || 0)).map(sub => (
          <SubcategoryRow key={sub.id} sub={sub} cat={cat} ed={ed} openIconPicker={openIconPicker} />
        ))}
        <NewSubcategoryForm cat={cat} ed={ed} openIconPicker={openIconPicker} />
      </div>
    )}
  </div>
);

/** Список категорий одного типа (расходы или доходы) с заголовком. */
const CategoryList = ({ list, title, ed, openIconPicker }) => (
  <div style={{ marginBottom: '24px' }}>
    <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '12px', color: 'var(--text-muted)' }}>{title}</h3>
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {list.length === 0 ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{tr('No categories yet.')}</p>
      ) : (
        list.map(cat => (
          <CategoryItem key={cat.id} cat={cat} list={list} ed={ed} openIconPicker={openIconPicker} />
        ))
      )}
    </div>
  </div>
);

export default CategoryList;
