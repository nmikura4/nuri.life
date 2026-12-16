import { useEffect, useMemo, useState, useCallback } from 'react';
import { collection, addDoc, onSnapshot, query, orderBy, limit, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { readBoard, applyPending } from '../../utils/allTasks';
import AllTasksBoard from './AllTasksBoard';
import TodayBoard from './TodayBoard';
import BoardNotes from './BoardNotes';
import { tr } from '../../i18n';

/**
 * Данные для «All tasks»: снимок задач (users/{uid}/taskBoard, пишет служба на компьютере шефа)
 * и последние просьбы об изменении (users/{uid}/taskActions, пишет сайт, статус ставит служба).
 */
const AllTasksView = ({ user, viewSwitch = null, mode = 'projects' }) => {
  const uid = user?.uid;
  const [docs, setDocs] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actions, setActions] = useState([]);
  const [pending, setPending] = useState([]);

  useEffect(() => {
    // при выходе App показывает экран входа, этот экран размонтируется — сбрасывать состояние при смене uid не нужно
    if (!uid) return undefined;
    const unsubBoard = onSnapshot(collection(db, 'users', uid, 'taskBoard'), (snap) => {
      const next = {};
      snap.forEach(d => { next[d.id] = d.data(); });
      setDocs(next);
      setLoading(false);
    }, (err) => {
      setLoadError(tr('Task list did not load: ') + (err.message || err.code));
      setLoading(false);
    });
    const q = query(collection(db, 'users', uid, 'taskActions'), orderBy('createdAt', 'desc'), limit(20));
    const unsubActions = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      setActions(snap.docs.map(d => ({ id: d.id, ...d.data(), pending: d.metadata.hasPendingWrites })));
    }, (err) => {
      setLoadError(tr('Changes did not load: ') + (err.message || err.code));
    });
    // N62: все неприменённые просьбы (не только последние 20) - сайт показывает их сразу, не дожидаясь компьютера
    const pq = query(collection(db, 'users', uid, 'taskActions'), where('status', '==', 'new'));
    const unsubPending = onSnapshot(pq, (snap) => {
      setPending(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => {
      setLoadError(tr('Changes did not load: ') + (err.message || err.code));
    });
    return () => { unsubBoard(); unsubActions(); unsubPending(); };
  }, [uid]);

  const board = useMemo(() => {
    const read = readBoard(docs);
    return { ...read, tasks: applyPending(read.tasks, pending) };
  }, [docs, pending]);

  const onSend = useCallback(async (action) => {
    if (!uid) throw new Error(tr('Not signed in'));
    await addDoc(collection(db, 'users', uid, 'taskActions'), { ...action, status: 'new', createdAt: serverTimestamp() });
  }, [uid]);

  if (mode === 'notes') {
    return (
      <BoardNotes notes={board.notes} rules={board.rules} actions={actions}
        loading={loading} loadError={loadError} onSend={onSend} viewSwitch={viewSwitch} />
    );
  }
  if (mode === 'today') {
    return (
      <TodayBoard tasks={board.tasks} threads={board.threads} charts={board.charts} meta={board.meta}
        loading={loading} loadError={loadError} onSend={onSend} viewSwitch={viewSwitch} />
    );
  }
  return (
    <AllTasksBoard tasks={board.tasks} threads={board.threads} charts={board.charts} meta={board.meta} missing={board.missing}
      actions={actions} loading={loading} loadError={loadError} onSend={onSend} viewSwitch={viewSwitch} />
  );
};

export default AllTasksView;
