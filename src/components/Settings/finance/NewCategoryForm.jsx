import { Plus } from 'lucide-react';
import CustomSelect from '../../UI/CustomSelect';
import { renderIcon } from './renderIcon';
import { tr } from '../../../i18n';

/** Форма новой категории: значок, название, тип, бюджет (только у расходов). `ed` — useCategoryEditor. */
const NewCategoryForm = ({ ed, openIconPicker }) => (
  <form onSubmit={ed.handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', background: 'var(--item-bg-hover)', padding: '12px 16px', borderRadius: '14px', boxShadow: 'var(--shadow-inner)' }}>
    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
      <button 
        type="button"
        onClick={() => openIconPicker({
          selectedIcon: ed.newCatIcon,
          onSelect: (name) => ed.setNewCatIcon(name),
          title: tr('Category Icon')
        })}
        className="neu-icon-btn"
        title={tr('Choose icon')}
        style={{ flexShrink: 0 }}
      >
        {renderIcon(ed.newCatIcon)}
      </button>
      <input 
        type="text" 
        className="neu-input" 
        placeholder={tr('New category name...')} 
        value={ed.newCatName}
        onChange={(e) => ed.setNewCatName(e.target.value)}
        style={{ width: '50%', maxWidth: '250px' }}
      />
      <div style={{ width: '150px' }}>
        <CustomSelect 
          options={[{ label: tr('Expense'), value: 'expense' }, { label: tr('Income'), value: 'income' }]}
          value={ed.newCatType}
          onChange={(val) => ed.setNewCatType(val)}
        />
      </div>
      {ed.newCatType === 'expense' && (
        <input 
          type="number" 
          className="neu-input" 
          placeholder={tr('Monthly Budget')} 
          value={ed.newCatBudget}
          onChange={(e) => ed.setNewCatBudget(e.target.value)}
          style={{ width: '165px', padding: '10px 14px', boxSizing: 'border-box' }}
        />
      )}
      <button type="submit" className="pill-btn primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
        <Plus size={18} /> {tr('Add')}
      </button>
    </div>
  </form>
);

export default NewCategoryForm;
