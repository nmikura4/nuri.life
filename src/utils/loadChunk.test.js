import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let entries;
let reload;

beforeEach(() => {
  vi.resetModules();
  entries = new Map();
  reload = vi.fn();
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (key) => entries.get(key),
      setItem: (key, value) => entries.set(key, value),
      removeItem: (key) => entries.delete(key),
    },
    location: { reload },
  });
});

afterEach(() => vi.unstubAllGlobals());

const missing = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));

it('перезагружает один раз при пропавшем куске, даже если параллельно упал другой', async () => {
  const { loadChunk } = await import('./loadChunk');
  const results = await Promise.allSettled([loadChunk('Calendar', missing), loadChunk('Notes', missing)]);
  expect(results.map(result => result.status)).toEqual(['rejected', 'rejected']);
  expect(reload).toHaveBeenCalledTimes(1);

  vi.resetModules();
  const afterReload = await import('./loadChunk');
  await expect(afterReload.loadChunk('Calendar', missing)).rejects.toThrow('Failed to fetch');
  expect(reload).toHaveBeenCalledTimes(1);
});

it('без сети оставляет открытый сайт и сохраняет попытку перезагрузки до возврата сети', async () => {
  const navigator = { onLine: false };
  vi.stubGlobal('navigator', navigator);
  const { loadChunk } = await import('./loadChunk');
  const error = new TypeError('Failed to fetch dynamically imported module');
  await expect(loadChunk('Calendar', () => Promise.reject(error))).rejects.toBe(error);
  expect(reload).not.toHaveBeenCalled();
  expect(entries.size).toBe(0);

  navigator.onLine = true;
  await expect(loadChunk('Calendar', missing)).rejects.toThrow('Failed to fetch');
  expect(reload).toHaveBeenCalledTimes(1);
});

it('разрешает следующий автоматический повтор после успешной загрузки пропавшего куска', async () => {
  const { loadChunk } = await import('./loadChunk');
  await expect(loadChunk('Calendar', missing)).rejects.toThrow();
  vi.resetModules();
  const afterReload = await import('./loadChunk');
  await afterReload.loadChunk('Notes', async () => ({}));
  expect(entries.size).toBe(1);
  await afterReload.loadChunk('Calendar', async () => ({}));
  expect(entries.size).toBe(0);
  await expect(afterReload.loadChunk('Notes', missing)).rejects.toThrow();
  expect(reload).toHaveBeenCalledTimes(2);
});

it('передаёт ошибку дальше при ошибке исполнения модуля или запрете sessionStorage', async () => {
  const { loadChunk } = await import('./loadChunk');
  const runtimeError = new Error('Cannot evaluate module');
  await expect(loadChunk('Calendar', () => Promise.reject(runtimeError))).rejects.toBe(runtimeError);
  vi.stubGlobal('window', {
    get sessionStorage() { throw new Error('Storage is unavailable'); },
    location: { reload },
  });
  await expect(loadChunk('Calendar', missing)).rejects.toThrow('Failed to fetch');
  expect(reload).not.toHaveBeenCalled();
});

it('догружает разделы заранее: ошибка одного не мешает другим, остановка прекращает загрузку', async () => {
  vi.useFakeTimers();
  try {
    const { lazyChunk, preloadChunks } = await import('./loadChunk');
    const last = vi.fn(async () => ({ default: () => null }));
    const broken = vi.fn(missing);
    lazyChunk('Broken', broken);
    lazyChunk('Last', last);
    preloadChunks(10)();
    await vi.advanceTimersByTimeAsync(50);
    expect(broken).not.toHaveBeenCalled();

    preloadChunks(10);
    await vi.advanceTimersByTimeAsync(50);
    expect(broken).toHaveBeenCalledTimes(1);
    expect(last).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});
