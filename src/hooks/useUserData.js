import { useState, useEffect } from 'react';
import { collection, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../firebase';
import safeStorage from '../utils/safeStorage';
import { readAccount, writeAccount, clearAccountStorage } from '../utils/accountStorage';
import { setLanguage, tr } from '../i18n';
import { useChangedDuringRender } from './useChangedDuringRender';

/**
 * Вход и данные пользователя: аккаунт, настройки (`settings/global`), задачи и заметки из Firestore.
 * Тема и часы календаря дублируются в localStorage, чтобы при загрузке не мигали значения по умолчанию.
 */
export function useUserData() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [projects, setProjects] = useState(['Work', 'Personal', 'Shopping']);
  const [priorities, setPriorities] = useState(['low', 'medium', 'high']);
  const [statuses, setStatuses] = useState(['todo', 'progress', 'done']);
  const [theme, setTheme] = useState(() => safeStorage.getItem('nuri_theme', 'light'));
  // Аватар до входа неизвестен; копия в браузере привязана к uid и читается, когда аккаунт известен (N63)
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [calendarStartHour, setCalendarStartHour] = useState(() => Number(safeStorage.getItem('nuri_cal_start_hour', 0)));
  const [calendarEndHour, setCalendarEndHour] = useState(() => Number(safeStorage.getItem('nuri_cal_end_hour', 23)));
  // Главная-дашборд (N59): фото и цитата шапки, цвета сфер; валюта - для сводки финансов
  const [dashboard, setDashboard] = useState({ photoUrl: '', quote: '', sphereColors: {}, currency: 'USD' });

  // Класс dark-theme на body ставит эффект ниже (classList): className здесь не перезаписывать —
  // иначе стираются классы страниц, например tb-body с палитрой доски задач
  useEffect(() => {
    safeStorage.setItem('nuri_theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      // Любая смена или пропажа аккаунта (не только кнопка выхода) стирает из браузера чужие данные (N63)
      clearAccountStorage(currentUser?.uid || null);
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // При смене аккаунта сразу во время рендера сбрасываем данные прошлого (аудит F11),
  // чтобы до первого ответа Firestore не мелькали его задачи, заметки и ключ AI
  const userChanged = useChangedDuringRender([user?.uid]);
  if (userChanged) {
    if (tasks.length > 0) setTasks([]);
    if (notes.length > 0) setNotes([]);
    if (geminiApiKey) setGeminiApiKey('');
    const cachedAvatar = readAccount(user?.uid, 'avatar', null);
    if (avatarUrl !== cachedAvatar) setAvatarUrl(cachedAvatar);
    if (dashboard.photoUrl || dashboard.quote || Object.keys(dashboard.sphereColors).length) setDashboard({ photoUrl: '', quote: '', sphereColors: {}, currency: 'USD' });
  }

  useEffect(() => {
    if (!user) return;

    const unsubSettings = onSnapshot(doc(db, "users", user.uid, "settings", "global"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.projects) setProjects(data.projects);
        if (data.priorities) setPriorities(data.priorities);
        if (data.statuses) setStatuses(data.statuses);
        if (data.theme) {
          setTheme(data.theme);
          safeStorage.setItem('nuri_theme', data.theme);
        }
        // язык выбирают в настройках (N69); пока поля нет - русский или прежний выбор в этом браузере
        if (data.language) setLanguage(data.language);
        // поля может не быть вовсе - тогда аватара нет (а не «остался от прошлого аккаунта», N63)
        const avatar = typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : null;
        setAvatarUrl(avatar);
        writeAccount(user.uid, 'avatar', avatar);
        if (data.geminiApiKey !== undefined) setGeminiApiKey(data.geminiApiKey);
        if (data.calendarStartHour !== undefined) {
          const sh = Number(data.calendarStartHour);
          setCalendarStartHour(sh);
          safeStorage.setItem('nuri_cal_start_hour', sh);
        }
        setDashboard({
          photoUrl: typeof data.dashboardPhotoUrl === 'string' ? data.dashboardPhotoUrl : '',
          quote: typeof data.dashboardQuote === 'string' ? data.dashboardQuote : '',
          sphereColors: data.sphereColors && typeof data.sphereColors === 'object' ? data.sphereColors : {},
          currency: data.currency || 'USD',
        });
        if (data.calendarEndHour !== undefined) {
          const eh = Number(data.calendarEndHour);
          setCalendarEndHour(eh);
          safeStorage.setItem('nuri_cal_end_hour', eh);
        }
      } else {
        setDoc(doc(db, "users", user.uid, "settings", "global"), {
          projects: ['Work', 'Personal', 'Shopping'],
          priorities: ['low', 'medium', 'high'],
          statuses: ['todo', 'progress', 'done'],
          theme: 'light',
          avatarUrl: null,
          geminiApiKey: '',
          calendarStartHour: 0,
          calendarEndHour: 23
        });
      }
    });

    const unsubTasks = onSnapshot(collection(db, "users", user.uid, "tasks"), (snapshot) => {
      const loadedTasks = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTasks(loadedTasks);
    }, (error) => {
      alert(tr('Error loading tasks: ') + error.message);
      console.error(error);
    });

    const unsubNotes = onSnapshot(collection(db, "users", user.uid, "notes"), (snapshot) => {
      const loadedNotes = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      loadedNotes.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      setNotes(loadedNotes);
    }, (error) => {
      console.error("Error loading notes:", error);
    });

    return () => {
      unsubSettings();
      unsubTasks();
      unsubNotes();
    };
  }, [user]);

  useEffect(() => {
    if (theme === 'dark') {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  }, [theme]);

  const syncSettings = (updates) => {
    if (!user) return;
    setDoc(doc(db, "users", user.uid, "settings", "global"), updates, { merge: true }).catch(console.error);
  };

  return {
    user, authLoading,
    tasks, setTasks, notes,
    projects, priorities, statuses,
    theme, avatarUrl,
    geminiApiKey, setGeminiApiKey,
    calendarStartHour, setCalendarStartHour,
    calendarEndHour, setCalendarEndHour,
    dashboard,
    syncSettings,
  };
}
