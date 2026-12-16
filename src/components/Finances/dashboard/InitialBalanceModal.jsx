import { useState } from 'react';
import { CreditCard, Banknote, X, Check } from 'lucide-react';
import FocusBox from '../../UI/FocusBox';
import GlassCard from '../../UI/GlassCard';
import { tr } from '../../../i18n';

const AmountInput = ({ Icon, label, labelColor, value, onChange, currencyCode }) => (
  <div>
    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontSize: '13.5px', fontWeight: 600, color: labelColor }}>
      <Icon size={15} /> {label}
    </label>
    <div style={{ position: 'relative' }}>
      <input 
        type="number" 
        step="any"
        className="neu-input" 
        placeholder="0" 
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: '100%', padding: '10px 52px 10px 16px', fontSize: '15px', boxSizing: 'border-box' }}
      />
      <span style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)', pointerEvents: 'none' }}>
        {currencyCode}
      </span>
    </div>
  </div>
);

/**
 * Окно начальных остатков карты и наличных. Показывается только открытым, поэтому поля берут
 * текущие значения при каждом открытии; старый общий initialBalance считается остатком карты.
 */
const InitialBalanceModal = ({ initialBalance, initialCardBalance, initialCashBalance, currency, updateInitialBalances, onClose }) => {
  const [cardStartInput, setCardStartInput] = useState(() => {
    const cStart = initialCardBalance !== undefined ? initialCardBalance : initialBalance;
    return cStart === 0 ? '' : String(cStart);
  });
  const [cashStartInput, setCashStartInput] = useState(() => {
    const kStart = initialCashBalance !== undefined ? initialCashBalance : 0;
    return kStart === 0 ? '' : String(kStart);
  });
  const [isSavedInitial, setIsSavedInitial] = useState(false);
  const currencyCode = typeof currency === 'string' ? currency : (currency?.code || 'AZN');

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (updateInitialBalances) {
      await updateInitialBalances(cardStartInput, cashStartInput);
    }
    setIsSavedInitial(true);
    setTimeout(() => {
      setIsSavedInitial(false);
      onClose();
    }, 600);
  };

  return (
    <FocusBox className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={tr('Initial Balance')}>
      <div onClick={e => e.stopPropagation()} style={{ margin: 'auto', width: '100%', maxWidth: '400px', padding: '16px' }}>
        <GlassCard style={{ padding: '24px', background: 'var(--solid-card-bg)', position: 'relative' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>{tr('Initial Balance')}</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>{tr('Starting amount across accounts before tracking')}</p>
            </div>
            <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <AmountInput Icon={CreditCard} label={tr('Card')} labelColor="var(--text-blue)" value={cardStartInput} onChange={setCardStartInput} currencyCode={currencyCode} />
            <AmountInput Icon={Banknote} label={tr('Cash')} labelColor="var(--text-ok, #10b981)" value={cashStartInput} onChange={setCashStartInput} currencyCode={currencyCode} />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
              <button type="button" className="pill-btn" onClick={onClose}>
                {tr('Cancel')}
              </button>
              <button type="submit" className="pill-btn primary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {isSavedInitial ? <><Check size={16} /> {tr('Saved')}</> : tr('Save')}
              </button>
            </div>
          </form>
        </GlassCard>
      </div>
    </FocusBox>
  );
};

export default InitialBalanceModal;
