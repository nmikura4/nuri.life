import { useMemo, useState } from 'react';
import { CheckCircle, Clock } from 'lucide-react';
import GlassCard from '../../UI/GlassCard';
import { useAlert } from '../../../hooks/useAlert';
import { localDateStr } from '../../../utils/localDate';
import { tr } from '../../../i18n';

/**
 * Плашка «есть повторяющиеся операции к проведению». По кнопке создаёт копии операции на каждую
 * пропущенную дату до сегодня и сдвигает у исходной дату следующего повтора (utils/financeRecurring.js).
 */
const RecurringDueBanner = ({ allTransactions, onProcessRecurring }) => {
  const showAlert = useAlert();
  const [isProcessingRecurring, setIsProcessingRecurring] = useState(false);

  const dueRecurring = useMemo(() => {
    const today = localDateStr();
    return allTransactions ? allTransactions.filter(t => 
      t.recurrence && t.recurrence !== 'none' && 
      t.recurrenceNextDate && t.recurrenceNextDate <= today &&
      (!t.recurrenceEndDate || t.recurrenceNextDate <= t.recurrenceEndDate)
    ) : [];
  }, [allTransactions]);

  const processRecurring = async () => {
    if (dueRecurring.length === 0 || isProcessingRecurring) return;
    setIsProcessingRecurring(true);
    try {
      await onProcessRecurring(dueRecurring, localDateStr());
    } catch (e) {
      // пачки идут по порядку, исходная операция сдвигается последней - повтор допишет то, что не записалось (N40)
      console.error('Recurring transactions failed', e);
      showAlert(tr('Not all recurring transactions were added: ') + e.message + tr('. Press the button again - nothing will be doubled.'));
    } finally {
      setIsProcessingRecurring(false);
    }
  };

  if (dueRecurring.length === 0) return null;

  return (
    <GlassCard style={{ padding: '20px', background: 'var(--accent-cream)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
        <Clock size={24} color="var(--text-coral)" />
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>{tr('Recurring Transactions Due')}</h3>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>{tr('You have {n} recurring transaction(s) pending for today or earlier.', { n: dueRecurring.length })}</p>
        </div>
      </div>
      <button 
        onClick={processRecurring} 
        disabled={isProcessingRecurring}
        className="pill-btn primary" 
        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
      >
        <CheckCircle size={18} />
        {isProcessingRecurring ? tr('Processing...') : tr('Process {n} transaction(s)', { n: dueRecurring.length })}
      </button>
    </GlassCard>
  );
};

export default RecurringDueBanner;
