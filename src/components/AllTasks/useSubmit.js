import { useState } from 'react';
import { tr } from '../../i18n';

/** Отправка с ошибкой проверки на месте (поля пусты, слишком длинно) */
export const useSubmit = (onSend) => {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (build, after) => {
    setError('');
    let action;
    try {
      action = build();
    } catch (e) {
      setError(e.message);
      return;
    }
    if (!action) { after?.(); return; }
    setBusy(true);
    try {
      await onSend(action);
      after?.();
    } catch (e) {
      setError(tr('Not sent: ') + (e.message || e));
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, submit };
};
