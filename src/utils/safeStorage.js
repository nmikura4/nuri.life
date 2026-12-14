/**
 * Safe wrapper for working with localStorage / sessionStorage.
 * Prevents critical errors in Safari Private Browsing and restricted environments.
 */

export const safeStorage = {
  getItem: (key, fallback = null) => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return fallback;
      const val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (e) {
      console.warn(`[safeStorage] Failed to read key "${key}":`, e);
      return fallback;
    }
  },

  setItem: (key, value) => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(key, typeof value === 'string' ? value : String(value));
    } catch (e) {
      console.warn(`[safeStorage] Failed to save key "${key}":`, e);
    }
  },

  // localStorage хранит только строки (N48): «false» и «12» - строки, а не false и 12
  getBool: (key, fallback = false) => {
    const val = safeStorage.getItem(key, null);
    return val === 'true' ? true : val === 'false' ? false : fallback;
  },

  /** Число из разрешённых `allowed`, иначе fallback. */
  getChoice: (key, allowed, fallback) => {
    const val = Number(safeStorage.getItem(key, null));
    return allowed.includes(val) ? val : fallback;
  },

  removeItem: (key) => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.removeItem(key);
    } catch (e) {
      console.warn(`[safeStorage] Failed to remove key "${key}":`, e);
    }
  }
};

// Подсказки формы операции из прошлых записей (контрагент, категория...) - данные аккаунта, при выходе стираются (N48)
export const ACCOUNT_STORAGE_KEYS = ['lastTxDate', 'lastTxType', 'lastTxCatId', 'lastTxCounterparty', 'lastTxPaymentMethod', 'nuri_avatar'];

// Черновики заметок (N54) - текст заметок аккаунта, при выходе стираются
export const NOTE_DRAFT_PREFIX = 'nuri_note_draft:';

export const clearAccountStorage = () => {
  ACCOUNT_STORAGE_KEYS.forEach(key => safeStorage.removeItem(key));
  try {
    Object.keys(window.localStorage).filter(k => k.startsWith(NOTE_DRAFT_PREFIX)).forEach(k => safeStorage.removeItem(k));
  } catch { /* хранилище недоступно - черновиков в нём и нет */ }
};

export default safeStorage;
