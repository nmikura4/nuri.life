import { doc, writeBatch } from 'firebase/firestore';
import { calculateNextDeadline } from './recurrence';

// Firestore: до 500 записей в одной пачке
const BATCH_LIMIT = 450;

/** id копии повторяющейся операции на дату: одна и та же копия с любой вкладки и при повторе (N40). */
export const recurringCopyId = (originalId, date) => `${originalId}_r_${date}`;

/**
 * Что провести по повторяющейся операции t до today (включительно): копии на каждую дату
 * и исходная операция с новой датой следующего повтора. Ничего не пишет.
 */
export function planRecurring(t, today, nowIso = new Date().toISOString()) {
  const clones = [];
  let next = t.recurrenceNextDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next || '')) return { clones, updatedOriginal: null };
  const anchorDay = Number(String(t.date || next).split('-')[2]); // день серии - из исходной операции (N38)

  while (next && next <= today && (!t.recurrenceEndDate || next <= t.recurrenceEndDate)) {
    clones.push({
      ...t,
      id: recurringCopyId(t.id, next),
      date: next,
      createdAt: nowIso,
      recurrence: 'none',
      recurrenceNextDate: null,
      recurrenceEndDate: null,
      recurringFrom: t.id,
    });
    next = calculateNextDeadline(next, t.recurrence, anchorDay);
  }

  const updatedOriginal = { ...t, recurrenceNextDate: next };
  if (!next || (t.recurrenceEndDate && next > t.recurrenceEndDate)) {
    updatedOriginal.recurrence = 'none';
    updatedOriginal.recurrenceNextDate = null;
  }
  return { clones, updatedOriginal };
}

/**
 * Проводит повторяющиеся операции (N40). Копии - пачками, исходная операция - в последней пачке:
 * пока её дата не сдвинута, повтор после обрыва пишет те же копии (те же id), ничего не теряется и не двоится.
 */
export async function writeRecurring(db, uid, due, today, nowIso = new Date().toISOString()) {
  const path = (id) => doc(db, 'users', uid, 'transactions', String(id));
  for (const t of due) {
    const { clones, updatedOriginal } = planRecurring(t, today, nowIso);
    if (!updatedOriginal) continue;
    for (let i = 0; i < clones.length; i += BATCH_LIMIT) {
      const part = clones.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      part.forEach(c => batch.set(path(c.id), c));
      if (i + BATCH_LIMIT >= clones.length) batch.set(path(t.id), updatedOriginal, { merge: true });
      await batch.commit();
    }
    if (clones.length === 0) {
      const batch = writeBatch(db);
      batch.set(path(t.id), updatedOriginal, { merge: true });
      await batch.commit();
    }
  }
}
