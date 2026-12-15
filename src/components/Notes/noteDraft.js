import { auth } from '../../firebase';
import { NOTE_DRAFT_PREFIX, readAccountKey, writeAccountKey, removeAccountKey } from '../../utils/accountStorage';

/**
 * Черновик открытой заметки в браузере (N54): текст не теряется, если вкладку закрыли,
 * страница перезагрузилась или телефон выгрузил её. Ключ привязан к аккаунту: без входа черновиков нет,
 * при выходе и смене аккаунта они стираются (clearAccountStorage). При входе без «Remember me» черновик
 * лежит в sessionStorage и на диске не остаётся (N63).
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
    const draft = JSON.parse(readAccountKey(key, 'null'));
    if (!draft || typeof draft.formData !== 'object' || !draft.formData) return null;
    if ((draft.baseUpdatedAt || null) !== (note?.updatedAt || null)) {
      removeAccountKey(key);
      return null;
    }
    return draft;
  } catch {
    removeAccountKey(key);
    return null;
  }
}

/** Готовит запись черновика сейчас (ключ берётся при входе), а пишет потом - write(). */
export function prepareNoteDraft(note, formData, tagInput) {
  const key = keyFor(note?.id);
  if (!key) return null;
  const value = JSON.stringify({ formData, tagInput, baseUpdatedAt: note?.updatedAt || null, savedAt: Date.now() });
  // после выхода из аккаунта не пишем: черновик пережил бы выход
  return { write: () => { if (keyFor(note?.id) === key) writeAccountKey(key, value); } };
}

export function removeNoteDraft(note) {
  const key = keyFor(note?.id);
  if (key) removeAccountKey(key);
}
