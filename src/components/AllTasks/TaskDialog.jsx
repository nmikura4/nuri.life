import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import FocusBox from '../UI/FocusBox';
import { tr } from '../../i18n';

/**
 * Окно задачи в виде «New Task» (Veyvo №942): одно на добавление и правку.
 * Закрывается крестиком, Escape и щелчком по фону; фокус ставит и возвращает FocusBox.
 * Поля и отправку даёт вызывающий (children) - окно только оболочка.
 */
const TaskDialog = ({ title, onClose, children }) => {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // щелчок по фону: и нажатие, и отпускание - на фоне (выделение текста в поле с выходом за окно не закрывает)
  const downOnBackdrop = useRef(false);
  return createPortal(
    <div className="modal-overlay at-dlg-back" onMouseDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOnBackdrop.current && e.target === e.currentTarget) onClose(); }}>
      <FocusBox className="at-dlg" role="dialog" aria-modal="true" aria-label={title}>
        <div className="at-dlg-head">
          <h2>{title}</h2>
          <button type="button" className="at-dlg-x" aria-label={tr('Close')} onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </FocusBox>
    </div>,
    document.body,
  );
};

export default TaskDialog;
