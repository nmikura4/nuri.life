import { CreditCard, Banknote } from 'lucide-react';
import CustomSelect from '../../UI/CustomSelect';
import { CURRENCIES } from './currencies';
import { tr } from '../../../i18n';

// Поле начального остатка: сохраняется по уходу из поля и по Enter
const BalanceInput = ({ Icon, label, labelColor, value, onChange, onSave, currency }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
    <div style={{ 
      display: 'flex', 
      alignItems: 'center', 
      gap: '6px', 
      width: '95px', 
      flexShrink: 0, 
      fontSize: '13px', 
      fontWeight: 600, 
      color: labelColor 
    }}>
      <Icon size={16} /> {label}:
    </div>
    <div style={{ position: 'relative', flex: 1 }}>
      <input 
        type="number" 
        step="any"
        className="neu-input" 
        placeholder="0" 
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onSave}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSave(); } }}
        style={{ width: '100%', padding: '8px 48px 8px 14px', fontSize: '14px', boxSizing: 'border-box' }}
      />
      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', pointerEvents: 'none' }}>
        {currency}
      </span>
    </div>
  </div>
);

/** Валюта и начальные остатки карты и наличных. `fs` — результат useFinanceSettings. */
const FinanceGeneralSettings = ({ fs }) => (
  <div style={{ background: 'var(--item-bg)', padding: '20px', borderRadius: '20px', boxShadow: 'var(--shadow-soft)' }}>
    <div className="responsive-grid-2">
      {/* Currency Settings */}
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '6px' }}>{tr('Base Currency')}</h2>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 14px 0' }}>{tr('Currency for calculations and financial reports')}</p>
        <div style={{ maxWidth: '320px' }}>
          <CustomSelect 
            options={CURRENCIES.map(c => ({ label: tr(c.name), value: c.code }))}
            value={fs.currency}
            onChange={fs.handleCurrencyChange}
            searchable={true}
          />
        </div>
      </div>

      {/* Initial Balance Settings */}
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '6px' }}>{tr('Initial Balance')}</h2>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 14px 0' }}>{tr('Starting balance in accounts before tracking')}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '340px' }}>
          <BalanceInput Icon={CreditCard} label={tr('Card')} labelColor="var(--text-blue)" value={fs.initialCardBalanceInput} onChange={fs.setInitialCardBalanceInput} onSave={fs.handleSaveInitialBalances} currency={fs.currency} />
          <BalanceInput Icon={Banknote} label={tr('Cash')} labelColor="var(--text-ok, #10b981)" value={fs.initialCashBalanceInput} onChange={fs.setInitialCashBalanceInput} onSave={fs.handleSaveInitialBalances} currency={fs.currency} />

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2px' }}>
            <button 
              type="button" 
              onClick={fs.handleSaveInitialBalances} 
              className="pill-btn primary"
              style={{ padding: '8px 18px', fontSize: '13px' }}
            >
              {fs.isInitialBalanceSaved ? tr('Saved') : tr('Save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export default FinanceGeneralSettings;
