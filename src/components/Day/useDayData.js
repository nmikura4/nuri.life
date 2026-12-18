import { useEffect, useMemo, useState } from 'react';
import { arrayUnion, collection, doc, documentId, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { createDayWriter } from './dayWriter';

const path = (uid, name) => collection(db, 'users', uid, name);
const rows = (snapshot) => snapshot.docs.map(row => ({ ...row.data(), id: row.id }));
const byId = (snapshot) => Object.fromEntries(rows(snapshot).map(row => [row.id, row]));
const ownDoc = (snapshot) => snapshot.data() || {};
const EMPTY = { data: null, failed: false };

function useSnapshot(source, read = rows) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!source) return;
    return onSnapshot(source,
      snapshot => setResult({ source, data: read(snapshot), failed: false }),
      () => setResult({ source, data: null, failed: true }));
  }, [source, read]);
  return result?.source === source ? result : EMPTY;
}

export function useDayData(uid, start, end, selected) {
  const range = useMemo(() => query(path(uid, 'days'), where(documentId(), '>=', start), where(documentId(), '<=', end)), [uid, start, end]);
  const outside = selected < start || selected > end ? selected : null;
  const selectedDoc = useMemo(() => outside ? doc(path(uid, 'days'), outside) : null, [uid, outside]);
  const customDoc = useMemo(() => doc(path(uid, 'days'), 'custom'), [uid]);
  const month = useSnapshot(range, byId);
  const single = useSnapshot(selectedDoc, ownDoc);
  const custom = useSnapshot(customDoc, ownDoc);
  return { month, selectedDay: outside ? single.data : month.data?.[selected], custom: custom.data?.pain || [] };
}

export function useDaySidebar(uid, selected) {
  const boardQuery = useMemo(() => path(uid, 'taskBoard'), [uid]);
  const pendingQuery = useMemo(() => query(path(uid, 'taskActions'), where('status', '==', 'new')), [uid]);
  const categoriesQuery = useMemo(() => path(uid, 'categories'), [uid]);
  const transactionsQuery = useMemo(() => query(path(uid, 'transactions'), where('date', '==', selected)), [uid, selected]);
  const board = useSnapshot(boardQuery, byId);
  const pending = useSnapshot(pendingQuery);
  const categories = useSnapshot(categoriesQuery);
  const transactions = useSnapshot(transactionsQuery);
  return { board, pending, categories, transactions };
}

export function useDayHabits(uid) {
  return useSnapshot(useMemo(() => path(uid, 'habits'), [uid]));
}

export function newDayWriter(uid) {
  return createDayWriter(uid, {
    canWrite: () => auth.currentUser?.uid === uid,
    save(date, patch, custom) {
      const days = path(uid, 'days');
      if (!custom?.length) return setDoc(doc(days, date), patch, { merge: true });
      const batch = writeBatch(db);
      batch.set(doc(days, date), patch, { merge: true });
      batch.set(doc(days, 'custom'), { id: 'custom', pain: arrayUnion(...custom) }, { merge: true });
      return batch.commit();
    },
  });
}
