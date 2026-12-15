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

// Данные аккаунта (подсказки операций, аватар, черновики заметок) здесь не хранить - для них accountStorage.js (N63)

export default safeStorage;
