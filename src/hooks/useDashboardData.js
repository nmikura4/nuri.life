import { useState, useEffect } from 'react';
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAlert } from './useAlert';
import { tr } from '../i18n';

/**
 * Данные главной-дашборда (N59), которых нет в useUserData: цели, привычки, операции и категории.
 * Цели - users/{uid}/goals/{id} = {id, title, horizon: 'short'|'mid'|'long', sphere, done, createdAt, updatedAt}.
 * Привычка отмечается так же, как в HabitsView: logs.<YYYY-MM-DD>.
 */
export function useDashboardData(user) {
  const showAlert = useAlert();
  const [goals, setGoals] = useState([]);
  const [habits, setHabits] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loaded, setLoaded] = useState({ goals: false, habits: false, transactions: false });

  useEffect(() => {
    if (!user) return undefined;
    const sub = (name, setter) => onSnapshot(
      collection(db, 'users', user.uid, name),
      (snap) => {
        setter(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoaded(l => (l[name] ? l : { ...l, [name]: true }));
      },
      (e) => console.error(`Error reading ${name}:`, e),
    );
    const unsubs = [sub('goals', setGoals), sub('habits', setHabits), sub('transactions', setTransactions)];
    return () => unsubs.forEach(u => u());
  }, [user]);

  const goalRef = (id) => doc(db, 'users', user.uid, 'goals', String(id));

  // true - записано, false - ошибка показана (как у задач, N51)
  const addGoal = async ({ title, horizon, sphere }) => {
    const text = title.trim();
    if (!user || !text) return false;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      await setDoc(goalRef(id), { id, title: text, horizon, sphere: sphere || '', done: false, createdAt: now, updatedAt: now });
      return true;
    } catch (e) {
      console.error('Error saving goal:', e);
      showAlert(tr('Цель не сохранилась: ') + e.message);
      return false;
    }
  };

  const toggleGoal = async (goal) => {
    if (!user) return;
    try {
      await updateDoc(goalRef(goal.id), { done: !goal.done, updatedAt: new Date().toISOString() });
    } catch (e) {
      console.error('Error saving goal:', e);
      showAlert(tr('Отметка цели не сохранилась: ') + e.message);
    }
  };

  const deleteGoal = async (goal) => {
    if (!user) return;
    try {
      await deleteDoc(goalRef(goal.id));
    } catch (e) {
      console.error('Error deleting goal:', e);
      showAlert(tr('Цель не удалилась: ') + e.message);
    }
  };

  const toggleHabit = async (habit, dateStr) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'habits', String(habit.id)), { [`logs.${dateStr}`]: !habit.logs?.[dateStr] });
    } catch (e) {
      console.error('Error saving habit mark:', e);
      showAlert(tr('Отметка привычки не сохранилась: ') + e.message);
    }
  };

  return { goals, habits, transactions, loaded, addGoal, toggleGoal, deleteGoal, toggleHabit };
}
