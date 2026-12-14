import { auth } from '../../firebase';
import safeStorage, { NOTE_DRAFT_PREFIX } from '../../utils/safeStorage';

/**
 * Черновик открытой заметки в localStorage (N54): текст не теряется, если вкладку закрыли,
 * страница перезагрузилась или телефон выгрузил её. Ключ привязан к аккаунту: без входа черновиков нет,
 * при выходе они стираются (clearAccountStorage).
 */
const keyFor = (noteId) => {
  const uid = auth.currentUser?.uid;
  return uid ? `${NOTE_DRAFT_PREFIX}${uid}:${noteId || 'new'}` : null;
};

/** Черновик для заметки; если заметку с тех пор меняли (другое updatedAt) - не подходит. */
export function readNoteDraft(note) {
  const key = keyFor(note?.id);
  if (!key) return null;
  try {
    const draft = JSON.parse(safeStorage.getItem(key, 'null'));
    if (!draft || typeof draft.formData !== 'object' || !draft.formData) return null;
    if ((draft.baseUpdatedAt || null) !== (note?.updatedAt || null)) {
      safeStorage.removeItem(key);
      return null;
    }
    return draft;
  } catch {
    safeStorage.removeItem(key);
    return null;
  }
}

/** Готовит запись черновика сейчас (ключ берётся при входе), а пишет потом - write(). */
export function prepareNoteDraft(note, formData, tagInput) {
  const key = keyFor(note?.id);
  if (!key) return null;
  const value = JSON.stringify({ formData, tagInput, baseUpdatedAt: note?.updatedAt || null, savedAt: Date.now() });
  // после выхода из аккаунта не пишем: черновик пережил бы выход
  return { write: () => { if (keyFor(note?.id) === key) safeStorage.setItem(key, value); } };
}

export function removeNoteDraft(note) {
  const key = keyFor(note?.id);
  if (key) safeStorage.removeItem(key);
}
