import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import IconPickerModal from '../UI/IconPickerModal';
import { ListManager } from './SettingsView';
import { useFinanceSettings } from './finance/useFinanceSettings';
import { useCategoryEditor } from './finance/useCategoryEditor';
import FinanceGeneralSettings from './finance/FinanceGeneralSettings';
import NewCategoryForm from './finance/NewCategoryForm';
import CategoryList from './finance/CategoryList';
import '../UI/UI.css';
import { tr } from '../../i18n';

/** Вкладка «Finances» в настройках: валюта и остатки, контрагенты, люди, категории с подкатегориями. */
const FinanceCategoriesManager = ({ user }) => {
  const fs = useFinanceSettings(user);
  const ed = useCategoryEditor(user);
  const [isOpen, setIsOpen] = useState(false);
  // Одно окно выбора значка на всю вкладку: { selectedIcon, onSelect, title }
  const [iconPickerState, setIconPickerState] = useState(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      <FinanceGeneralSettings fs={fs} />

      <ListManager 
        title={tr('Manage Counterparties')} 
        items={fs.counterparties} setItems={(arr) => fs.syncFinanceSettings({ counterparties: arr })} 
        onRename={fs.handleRenameCounterparty} onDelete={fs.handleDeleteCounterparty} 
        placeholder={tr('Enter new counterparty (e.g. Netflix)...')} 
      />

      <ListManager 
        title={tr('Manage Persons')} 
        items={fs.persons} setItems={(arr) => fs.syncFinanceSettings({ persons: arr })} 
        onRename={fs.handleRenamePerson} onDelete={fs.handleDeletePerson} 
        placeholder={tr('Enter new person (e.g. John)...')} 
      />

      {/* Categories Manager */}
      <div style={{ background: 'var(--item-bg)', padding: '16px 20px', borderRadius: '16px', boxShadow: 'var(--shadow-soft)' }}>
        <div 
          onClick={() => setIsOpen(!isOpen)} 
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
        >
          <h2 style={{ fontSize: '18px', fontWeight: 600 }}>{tr('Manage Categories')}</h2>
          <button style={{ background: 'none', border: 'none', color: 'var(--text-main)', display: 'flex', alignItems: 'center' }}>
            {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>
        
        {isOpen && (
          <div style={{ marginTop: '16px' }}>
            <NewCategoryForm ed={ed} openIconPicker={setIconPickerState} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '30px' }}>
              <CategoryList list={ed.expenses} title={tr('Expense Categories')} ed={ed} openIconPicker={setIconPickerState} />
              <CategoryList list={ed.incomes} title={tr('Income Categories')} ed={ed} openIconPicker={setIconPickerState} />
            </div>
          </div>
        )}
      </div>

      {/* Global Icon Picker Modal */}
      {iconPickerState && (
        <IconPickerModal
          isOpen={!!iconPickerState}
          onClose={() => setIconPickerState(null)}
          selectedIcon={iconPickerState.selectedIcon || 'Tag'}
          onSelect={(name) => {
            if (iconPickerState.onSelect) {
              iconPickerState.onSelect(name);
            }
          }}
          title={iconPickerState.title || tr('Select icon')}
        />
      )}
    </div>
  );
};

export default FinanceCategoriesManager;
