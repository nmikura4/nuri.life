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

const loaders = [];

export const lazyChunk = (name, load) => {
  loaders.push(load);
  return lazy(() => loadChunk(name, load));
};

// Разделы догружаются по одному, когда сайт уже открыт: потом они открываются без сети и после новой выкладки.
export function preloadChunks(delay = 3000) {
  let stopped = false;
  const timeout = setTimeout(async () => {
    // Список растёт по ходу: загруженный раздел может объявить свои куски.
    for (let i = 0; i < loaders.length && !stopped; i++) {
      try {
        await loaders[i]();
      } catch {
        // Не вышло заранее - раздел загрузится при открытии.
      }
    }
  }, delay);
  return () => {
    stopped = true;
    clearTimeout(timeout);
  };
}
