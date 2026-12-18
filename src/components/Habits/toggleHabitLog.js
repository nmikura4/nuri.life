import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';

export function toggleHabitLog(uid, habit, date) {
  return updateDoc(doc(db, 'users', uid, 'habits', String(habit.id)), { [`logs.${date}`]: !habit.logs?.[date] });
}
