import { useEffect, useRef } from 'react';
import { removeStoredFile } from '../utils/removeStoredFile';

/**
 * Файлы, загруженные в форму за одно её открытие (N52).
 * Форму закрыли без сохранения - загруженные файлы удаляются (на них не ссылается ни одна запись: путь новый).
 * Сохранили - удаляются загруженные и убранные/заменённые до сохранения; файл, попавший в запись, остаётся.
 * Окно закрыли, пока запись ещё идёт (например, нет сети), - файлы не трогаем: запись может дойти позже.
 */
export function useUploadSession(isOpen) {
  const uploaded = useRef(new Set());
  const saving = useRef(false);

  const discard = (keepPath) => {
    const paths = [...uploaded.current].filter(p => p !== keepPath);
    uploaded.current = new Set();
    paths.forEach(p => removeStoredFile(p));
  };

  useEffect(() => {
    if (!isOpen) return;
    const session = uploaded;
    return () => {
      if (saving.current) { session.current = new Set(); return; }
      discard(null);
    };
  }, [isOpen]);

  return {
    /** Обёртка onChange загрузчика: запоминает путь только что загруженного файла. */
    track: (file) => { if (file && file.path) uploaded.current.add(file.path); return file; },
    /** Перед записью. */
    saveStarted: () => { saving.current = true; },
    /** После записи: true - запись прошла, файл записи `savedFile` остаётся, остальные загруженные удаляются. */
    saveFinished: (ok, savedFile) => {
      saving.current = false;
      if (ok) discard(savedFile && savedFile.path);
    },
  };
}
