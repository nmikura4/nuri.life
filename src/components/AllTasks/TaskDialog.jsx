import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { tr } from '../../i18n';

/**
 * Окно задачи в виде «New Task» (Veyvo №942): одно на добавление и правку.
 * Закрывается крестиком, Escape и щелчком по фону; фокус возвращается туда, где был.
 * Поля и отправку даёт вызывающий (children) - окно только оболочка.
 */
const TaskDialog = ({ title, onClose, children }) => {
  const box = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const before = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
    document.addEventListener('keydown', onKey);
    if (!box.current?.contains(document.activeElement)) box.current?.querySelector('input, textarea, select')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before && typeof before.focus === 'function' && document.contains(before)) before.focus();
    };
  }, []);

  // щелчок по фону: и нажатие, и отпускание - на фоне (выделение текста в поле с выходом за окно не закрывает)
  const downOnBackdrop = useRef(false);
  return createPortal(
    <div className="at-dlg-back" onMouseDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOnBackdrop.current && e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="at-dlg" role="dialog" aria-modal="true" aria-label={title}>
        <div className="at-dlg-head">
          <h2>{title}</h2>
          <button type="button" className="at-dlg-x" aria-label={tr('Close')} onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
};

export default TaskDialog;
