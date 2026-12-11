import { useMemo, useState } from 'react';
import { CheckCircle, Clock } from 'lucide-react';
import GlassCard from '../../UI/GlassCard';

/**
 * Плашка «есть повторяющиеся операции к проведению». По кнопке создаёт копии операции на каждую
 * пропущенную дату до сегодня и сдвигает у исходной дату следующего повтора.
 */
const RecurringDueBanner = ({ allTransactions, handleSaveTransaction }) => {
  const [isProcessingRecurring, setIsProcessingRecurring] = useState(false);

  const dueRecurring = useMemo(() => {
    const today = new Date().toISOString().substring(0, 10);
    return allTransactions ? allTransactions.filter(t => 
      t.recurrence && t.recurrence !== 'none' && 
      t.recurrenceNextDate && t.recurrenceNextDate <= today &&
      (!t.recurrenceEndDate || t.recurrenceNextDate <= t.recurrenceEndDate)
    ) : [];
  }, [allTransactions]);

  const processRecurring = async () => {
    if (dueRecurring.length === 0) return;
    setIsProcessingRecurring(true);
    for (const t of dueRecurring) {
      const dateParts = t.recurrenceNextDate.split('-');
      if (dateParts.length !== 3) continue;
      let nextDateStr = t.recurrenceNextDate;
      let d = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
      let clonedTransactions = [];
      const today = new Date().toISOString().substring(0, 10);

      while (nextDateStr <= today) {
        let clonedTx = { 
          ...t, 
          id: crypto.randomUUID(), 
          date: nextDateStr, 
          createdAt: new Date().toISOString(),
          recurrence: 'none',
          recurrenceNextDate: null,
          recurrenceEndDate: null
        };
        clonedTransactions.push(clonedTx);
        
        if (t.recurrence === 'daily') d.setDate(d.getDate() + 1);
        else if (t.recurrence === 'weekly') d.setDate(d.getDate() + 7);
        else if (t.recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
        else if (t.recurrence === 'yearly') d.setFullYear(d.getFullYear() + 1);
        
        const ny = d.getFullYear();
        const nm = String(d.getMonth() + 1).padStart(2, '0');
        const nd = String(d.getDate()).padStart(2, '0');
        nextDateStr = `${ny}-${nm}-${nd}`;

        if (t.recurrenceEndDate && nextDateStr > t.recurrenceEndDate) {
          break;
        }
      }

      const updatedOriginal = { ...t, recurrenceNextDate: nextDateStr };
      
      if (t.recurrenceEndDate && nextDateStr > t.recurrenceEndDate) {
        updatedOriginal.recurrence = 'none';
        updatedOriginal.recurrenceNextDate = null;
      }

      await handleSaveTransaction(updatedOriginal);
      for (const ctx of clonedTransactions) {
        await handleSaveTransaction(ctx);
      }
    }
    setIsProcessingRecurring(false);
  };

  if (dueRecurring.length === 0) return null;

  return (
    <GlassCard style={{ padding: '20px', background: 'var(--accent-cream)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
        <Clock size={24} color="var(--accent-coral)" />
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>Recurring Transactions Due</h3>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>You have {dueRecurring.length} recurring transaction(s) pending for today or earlier.</p>
        </div>
      </div>
      <button 
        onClick={processRecurring} 
        disabled={isProcessingRecurring}
        className="pill-btn primary" 
        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
      >
        <CheckCircle size={18} />
        {isProcessingRecurring ? 'Processing...' : `Process ${dueRecurring.length} transaction(s)`}
      </button>
    </GlassCard>
  );
};

export default RecurringDueBanner;
