import { lazy } from 'react';

const retryKey = 'nuri_chunk_retry';
const chunkError = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|failed to load module script|unable to preload css/i;
let reloading = false;

export async function loadChunk(name, load) {
  let module;
  try {
    module = await load();
  } catch (error) {
    if (!reloading && globalThis.navigator?.onLine !== false && chunkError.test(error?.message || '')) {
      try {
        // Метка переживает перезагрузку и снимается только после загрузки того же куска.
        const storage = window.sessionStorage;
        if (!storage.getItem(retryKey)) {
          storage.setItem(retryKey, name);
          reloading = true;
          window.location.reload();
        }
      } catch {
        // Если браузер закрыл sessionStorage, ошибку покажет ErrorBoundary или вызывающий экран.
      }
    }
    throw error;
  }

  try {
    const storage = window.sessionStorage;
    if (!reloading && storage.getItem(retryKey) === name) storage.removeItem(retryKey);
  } catch {
    // Загрузка кода уже завершилась.
  }
  return module;
}

export const lazyChunk = (name, load) => lazy(() => loadChunk(name, load));
