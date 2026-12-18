import { dayWithChanges } from '../../utils/dayRecords';
import { readAccountJson, writeAccount } from '../../utils/accountStorage';

const draftKey = (date) => 'day-draft:' + date;

/** Acknowledgements clear only the exact edits sent in that write. Each date has its own timer and draft. */
export function createDayWriter(uid, { save, canWrite, delay = 600 }) {
  const days = new Map();
  const listeners = new Set();
  let revision = 0;
  let lastWrite = 0;
  const notify = () => {
    revision++;
    listeners.forEach(listener => listener());
  };
  const getDay = (date) => {
    if (!days.has(date)) {
      days.set(date, {
        edits: readAccountJson(uid, draftKey(date), {}),
        sending: new Map(),
        failed: new Set(),
        saved: {},
        timer: undefined,
      });
    }
    return days.get(date);
  };

  const persist = (date, update) => {
    if (!canWrite()) return;
    const draft = readAccountJson(uid, draftKey(date), {});
    update(draft);
    writeAccount(uid, draftKey(date), Object.keys(draft).length ? draft : null);
  };

  const flush = async (date) => {
    const day = getDay(date);
    clearTimeout(day.timer);
    if (!canWrite()) return;
    const sent = Object.entries(day.edits).filter(([, edit]) => !day.sending.has(edit.token));
    if (!sent.length) return;
    for (const [key, edit] of sent) day.sending.set(edit.token, key);
    const values = Object.fromEntries(sent.map(([key, edit]) => [key, edit.value]));
    lastWrite = Math.max(Date.now(), lastWrite + 1);
    const updatedAt = new Date(lastWrite).toISOString();
    const patch = dayWithChanges({ id: date, updatedAt }, values);
    try {
      await save(date, patch, values.custom);
      for (const [key, edit] of sent) {
        if (!day.saved[key] || day.saved[key].updatedAt < updatedAt) day.saved[key] = { ...edit, updatedAt };
      }
      persist(date, draft => {
        for (const [key, edit] of sent) {
          if (draft[key]?.token === edit.token) delete draft[key];
        }
      });
      for (const [key, edit] of sent) {
        day.failed.delete(edit.token);
        if (day.edits[key] === edit) delete day.edits[key];
      }
    } catch {
      for (const [key, edit] of sent) {
        if (day.edits[key] === edit) day.failed.add(edit.token);
      }
    } finally {
      for (const [, edit] of sent) day.sending.delete(edit.token);
      notify();
    }
  };

  const acknowledged = (day, remote) => Object.fromEntries(Object.entries(day.saved)
    .filter(([, edit]) => !remote.updatedAt || edit.updatedAt > remote.updatedAt));
  const defaultValue = (key) => key === 'mood' || key === 'feel' ? null : key === 'pain' ? [] : '';

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getRevision: () => revision,
    hold(date, changes, immediate = false, remote = {}) {
      const day = getDay(date);
      const saved = acknowledged(day, remote);
      const sending = new Set(day.sending.values());
      const cancelled = {};
      const edits = {};
      for (const [key, value] of Object.entries(changes)) {
        const previous = day.edits[key];
        day.failed.delete(previous?.token);
        const stored = key.startsWith('food.') ? remote.food?.[key.slice(5)] : remote[key];
        const base = saved[key] ? saved[key].value : (stored ?? defaultValue(key));
        if (!sending.has(key) && JSON.stringify(value) === JSON.stringify(base)) {
          if (previous) cancelled[key] = previous.token;
          delete day.edits[key];
        } else {
          edits[key] = { value, token: crypto.randomUUID() };
        }
      }
      Object.assign(day.edits, edits);
      persist(date, draft => {
        for (const [key, token] of Object.entries(cancelled)) {
          if (draft[key]?.token === token) delete draft[key];
        }
        Object.assign(draft, edits);
      });
      clearTimeout(day.timer);
      if (immediate) void flush(date);
      else if (Object.keys(day.edits).length) day.timer = setTimeout(() => flush(date), delay);
      notify();
    },
    open(date) {
      getDay(date);
      notify();
      void flush(date);
    },
    flush,
    record(date, remote = {}) {
      const day = days.get(date);
      if (!day) return remote;
      // A write may be acknowledged before the relevant month listener has delivered its snapshot.
      const values = Object.fromEntries(Object.entries({ ...acknowledged(day, remote), ...day.edits }).map(([key, edit]) => [key, edit.value]));
      return dayWithChanges(remote, values);
    },
    custom(date) {
      return days.get(date)?.edits.custom?.value || [];
    },
    status(date, includes = () => true) {
      const day = days.get(date);
      if (!day) return '';
      const pending = Object.entries(day.edits).filter(([key]) => includes(key));
      if (pending.some(([, edit]) => day.failed.has(edit.token))) return 'error';
      if (!pending.length && Object.keys(day.saved).some(includes)) return 'saved';
      return '';
    },
  };
}
