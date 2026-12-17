import { useFinance } from './financeContext';
import { Plus, Download, CreditCard, Banknote } from 'lucide-react';
import CustomMonthPicker from '../UI/CustomMonthPicker';
import CustomSelect from '../UI/CustomSelect';
import { tr, trMark, trOptions } from '../../i18n';
import { useAccess } from '../../context/AccessContext';

const FILTER_OPTIONS = [
  { value: 'all', label: trMark('All Types') },
  { value: 'income', label: trMark('Income') },
  { value: 'expense', label: trMark('Expense') },
  { value: 'card', label: trMark('Card'), icon: <CreditCard size={15} color="var(--text-main)" /> },
  { value: 'cash', label: trMark('Cash'), icon: <Banknote size={15} color="var(--text-main)" /> }
];

const TransactionsToolbar = () => {
  const { transactions, categories, selectedMonth, setSelectedMonth, filterType, setFilterType, openNewTransaction } = useFinance();
  const { canEdit } = useAccess('finances');

  const handleExportCSV = () => {
    if (!transactions || transactions.length === 0) {
      alert(tr('No transactions to export for this period.'));
      return;
    }
    
    let csv = 'Date,Type,PaymentMethod,Category,Subcategory,Amount,Currency,Counterparty,Person,Tags,Comment\n';
    
    transactions.forEach(t => {
      const cat = categories.find(c => c.id === t.categoryId)?.name || '';
      const subcat = categories.find(c => c.id === t.categoryId)?.subcategories?.find(s => s.id === t.subcategoryId)?.name || '';
      const amount = t.amount || 0;
      const type = t.type || 'expense';
      const paymentMethod = t.paymentMethod || 'card';
      const counterparty = t.counterparty || '';
      const person = t.person || '';
      const tags = Array.isArray(t.tags) ? t.tags.join(';') : (t.tags || '');
      const comment = (t.comment || '').replace(/"/g, '""');
      
      csv += `${t.date},${type},"${paymentMethod}","${cat}","${subcat}",${amount},"${t.currency || ''}","${counterparty}","${person}","${tags}","${comment}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `transactions_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', width: '100%' }}>
      
      {canEdit && <button 
        onClick={openNewTransaction} 
        className="pill-btn primary" 
        style={{ 
          height: '40px',
          display: 'flex', 
          alignItems: 'center', 
          gap: '6px', 
          padding: '0 18px', 
          fontSize: '14px', 
          whiteSpace: 'nowrap',
          boxSizing: 'border-box' 
        }}
      >
        <Plus size={18} /> {tr('New')}
      </button>}

      <div style={{ flexShrink: 0, minWidth: '130px' }}>
        <CustomSelect 
          value={filterType}
          onChange={setFilterType}
          options={trOptions(FILTER_OPTIONS)}
          innerStyle={{ 
            height: '40px',
            padding: '0 14px', 
            fontSize: '13px', 
            borderRadius: '16px',
            boxSizing: 'border-box'
          }}
        />
      </div>

      <div style={{ flexShrink: 0, display: 'flex', gap: '10px' }}>
        <CustomMonthPicker 
          value={selectedMonth}
          onChange={setSelectedMonth}
          style={{ width: '185px' }}
        />
        <button 
          onClick={handleExportCSV} 
          className="neu-icon-btn" 
          style={{ 
            width: '40px',
            height: '40px', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: 'var(--text-muted)',
            borderRadius: '16px',
            boxSizing: 'border-box',
            flexShrink: 0
          }}
          title={tr('Export CSV')}
        >
          <Download size={16} />
        </button>
      </div>

    </div>
  );
};

export default TransactionsToolbar;
