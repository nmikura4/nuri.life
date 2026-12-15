/**
 * Данные аккаунта в браузере (N63): подсказки новой операции, аватар, черновики заметок.
 * - Ключ всегда содержит uid: другой аккаунт чужое значение прочитать не может.
 * - Вход без «Remember me» - всё лежит в sessionStorage (живёт, пока открыта вкладка), на диск текст не попадает.
 * - При любой смене или пропаже uid чужие записи стираются (clearAccountStorage).
 */
const PREFIX = 'nuri_acct:';
export const NOTE_DRAFT_PREFIX = 'nuri_note_draft:'; // черновики заметок (N54): `${prefix}${uid}:${noteId}`
const SESSION_ONLY_KEY = 'nuri_session_only';
// Общие ключи до N63 - без uid, доставались следующему аккаунту; больше не читаются и удаляются
const LEGACY_KEYS = ['lastTxDate', 'lastTxType', 'lastTxCatId', 'lastTxCounterparty', 'lastTxPaymentMethod', 'nuri_avatar'];

const storageOf = (name) => {
  try { return typeof window !== 'undefined' ? window[name] || null : null; } catch { return null; }
};

/** Экран входа отмечает, запоминать ли аккаунт; метка живёт в sessionStorage - столько же, сколько временный вход. */
export const markSessionOnly = (sessionOnly) => {
  try {
    if (sessionOnly) storageOf('sessionStorage')?.setItem(SESSION_ONLY_KEY, '1');
    else storageOf('sessionStorage')?.removeItem(SESSION_ONLY_KEY);
  } catch { /* хранилище недоступно */ }
};

const isSessionOnly = () => {
  try {
    const session = storageOf('sessionStorage');
    if (!session) return false;
    // второе условие - временный вход, сделанный до появления метки: Firebase держит его в sessionStorage
    return session.getItem(SESSION_ONLY_KEY) === '1' || Object.keys(session).some(k => k.startsWith('firebase:authUser:'));
  } catch {
    return false;
  }
};

/** Хранилище данных аккаунта для текущего входа. */
const accountStore = () => storageOf(isSessionOnly() ? 'sessionStorage' : 'localStorage');

export const readAccountKey = (key, fallback = null) => {
  try {
    const val = accountStore()?.getItem(key);
    return val !== null && val !== undefined ? val : fallback;
  } catch {
    return fallback;
  }
};

export const writeAccountKey = (key, value) => {
  try { accountStore()?.setItem(key, value); } catch (e) { console.warn(`[accountStorage] Failed to save key "${key}":`, e); }
};

export const removeAccountKey = (key) => {
  ['localStorage', 'sessionStorage'].forEach(name => { try { storageOf(name)?.removeItem(key); } catch { /* недоступно */ } });
};

const keyFor = (uid, name) => (uid ? `${PREFIX}${uid}:${name}` : null);

/** Значение аккаунта uid; без uid - всегда fallback. */
export const readAccount = (uid, name, fallback = null) => {
  const key = keyFor(uid, name);
  return key ? readAccountKey(key, fallback) : fallback;
};

export const writeAccount = (uid, name, value) => {
  const key = keyFor(uid, name);
  if (!key) return;
  if (value === null || value === undefined || value === '') removeAccountKey(key);
  else writeAccountKey(key, typeof value === 'string' ? value : JSON.stringify(value));
};

/** То же для объекта (JSON); испорченная запись читается как fallback. */
export const readAccountJson = (uid, name, fallback = null) => {
  try {
    const parsed = JSON.parse(readAccount(uid, name, 'null'));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
};

/**
 * Стирает данные аккаунтов из браузера - все, кроме keepUid (без него - вообще все), и старые общие ключи.
 * Вызывается при выходе и при каждой смене состояния входа.
 */
export const clearAccountStorage = (keepUid = null) => {
  const own = keepUid ? [`${PREFIX}${keepUid}:`, `${NOTE_DRAFT_PREFIX}${keepUid}:`] : [];
  ['localStorage', 'sessionStorage'].forEach(name => {
    try {
      const storage = storageOf(name);
      if (!storage) return;
      Object.keys(storage)
        .filter(k => LEGACY_KEYS.includes(k) || ((k.startsWith(PREFIX) || k.startsWith(NOTE_DRAFT_PREFIX)) && !own.some(p => k.startsWith(p))))
        .forEach(k => storage.removeItem(k));
    } catch { /* хранилище недоступно - данных в нём и нет */ }
  });
};
