import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { collection, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../firebase';
import safeStorage from '../utils/safeStorage';
import { readAccount, writeAccount, clearAccountStorage } from '../utils/accountStorage';
import { setLanguage, tr } from '../i18n';
import { canView, guestUser, isOwnerUid, sharedLists } from '../utils/access';
import { useChangedDuringRender } from './useChangedDuringRender';

const normalizeLook = (value) => value === 'new' ? 'new' : 'classic';

/**
 * Вход и данные пользователя: аккаунт, настройки (`settings/global`), задачи и заметки из Firestore.
 * Тема, вид и часы календаря дублируются в localStorage, чтобы при загрузке не мигали значения по умолчанию.
 */
export function useUserData() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [noAccess, setNoAccess] = useState(false); // вошёл, но не шеф и не приглашён (N75)
  const sharedSent = useRef({});
  const [tasks, setTasks] = useState([]);
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [notes, setNotes] = useState([]);
  const [projects, setProjects] = useState(['Work', 'Personal', 'Shopping']);
  const [priorities, setPriorities] = useState(['low', 'medium', 'high']);
  const [statuses, setStatuses] = useState(['todo', 'progress', 'done']);
  const [theme, setTheme] = useState(() => safeStorage.getItem('nuri_theme', 'light'));
  const [ownerLook, setOwnerLook] = useState(() => normalizeLook(safeStorage.getItem('nuri_look')));
  const look = user?.guest ? 'new' : ownerLook;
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

  useLayoutEffect(() => {
    document.body.classList.toggle('look-classic', look === 'classic');
    if (user && !user.guest) safeStorage.setItem('nuri_look', look);
  }, [look, user]);

  useEffect(() => {
    let account = null; // последний аккаунт: ответ про прежний не должен открыть программу следующему
    let unsubGuest = () => {};
    const show = (nextUser, denied) => { setUser(nextUser); setNoAccess(denied); setAuthLoading(false); };
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      account = currentUser;
      unsubGuest();
      unsubGuest = () => {};
      // Любая смена или пропажа аккаунта (не только кнопка выхода) стирает из браузера чужие данные (N63)
      clearAccountStorage(currentUser?.uid || null);
      if (!currentUser) { show(null, false); return; }
      const owner = await isOwnerUid(currentUser.uid);
      if (account !== currentUser) return;
      if (owner) { show(currentUser, false); return; }
      // Приглашённый (N75): что ему открыто, написано в guests/{его uid}; шеф поменял или закрыл - экран меняется сразу
      setUser(null);
      setAuthLoading(true);
      unsubGuest = onSnapshot(doc(db, 'guests', currentUser.uid), (snap) => {
        if (account !== currentUser) return;
        const guest = snap.exists() ? guestUser(currentUser, snap.data()) : null;
        show(guest, !guest);
      }, (error) => {
        console.error('Error loading access:', error);
        if (account === currentUser) show(null, true);
      });
    });
    return () => { account = null; unsubGuest(); unsubscribe(); };
  }, []);

  // При смене аккаунта сразу во время рендера сбрасываем данные прошлого (аудит F11),
  // чтобы до первого ответа Firestore не мелькали его задачи, заметки и ключ AI
  const userChanged = useChangedDuringRender([user?.uid, JSON.stringify(user?.guest?.access)]);
  if (userChanged) {
    if (tasks.length > 0) setTasks([]);
    if (tasksLoaded) setTasksLoaded(false);
    if (notes.length > 0) setNotes([]);
    if (geminiApiKey) setGeminiApiKey('');
    const cachedAvatar = readAccount(user?.uid, 'avatar', null);
    if (avatarUrl !== cachedAvatar) setAvatarUrl(cachedAvatar);
    if (dashboard.photoUrl || dashboard.quote || Object.keys(dashboard.sphereColors).length) setDashboard({ photoUrl: '', quote: '', sphereColors: {}, currency: 'USD' });
  }

  useEffect(() => {
    if (!user) return;

    const guest = !!user.guest;
    // Приглашённому закрыты настройки шефа (в них ключ AI): списки задач он берёт из копии shared/tasks (N75)
    const unsubSettings = guest && !canView(user, 'tasks') ? () => {} : guest ? onSnapshot(doc(db, "users", user.uid, "shared", "tasks"), (docSnap) => {
      const data = docSnap.exists() ? docSnap.data() : {};
      if (data.projects) setProjects(data.projects);
      if (data.priorities) setPriorities(data.priorities);
      if (data.statuses) setStatuses(data.statuses);
      if (data.calendarStartHour !== undefined) setCalendarStartHour(Number(data.calendarStartHour));
      if (data.calendarEndHour !== undefined) setCalendarEndHour(Number(data.calendarEndHour));
    }, (error) => console.error('Error loading lists:', error)) : onSnapshot(doc(db, "users", user.uid, "settings", "global"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setOwnerLook(normalizeLook(data.look));
        // Есть приглашённые (N75) - держать для них свежую копию нужных списков
        if (data.sharing) {
          for (const [section, lists] of Object.entries(sharedLists(data))) {
            const text = JSON.stringify(lists);
            if (sharedSent.current[section] === text) continue;
            sharedSent.current[section] = text;
            setDoc(doc(db, "users", user.uid, "shared", section), lists).catch((e) => { sharedSent.current[section] = null; console.error(e); });
          }
        }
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
        setOwnerLook('new');
        setDoc(doc(db, "users", user.uid, "settings", "global"), {
          projects: ['Work', 'Personal', 'Shopping'],
          priorities: ['low', 'medium', 'high'],
          statuses: ['todo', 'progress', 'done'],
          theme: 'light',
          look: 'classic',
          avatarUrl: null,
          geminiApiKey: '',
          calendarStartHour: 0,
          calendarEndHour: 23
        });
      }
    });

    const unsubTasks = !canView(user, 'tasks') ? () => {} : onSnapshot(collection(db, "users", user.uid, "tasks"), (snapshot) => {
      const loadedTasks = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTasks(loadedTasks);
      setTasksLoaded(true);
    }, (error) => {
      console.error(error);
      if (guest) return; // доступ закрыли, пока страница открыта: экран уже сменился
      alert(tr('Error loading tasks: ') + error.message);
    });

    const unsubNotes = !canView(user, 'notes') ? () => {} : onSnapshot(collection(db, "users", user.uid, "notes"), (snapshot) => {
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

  useLayoutEffect(() => {
    if (theme === 'dark') {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  }, [theme]);

  const syncSettings = (updates, { immediateTheme = false } = {}) => {
    if (!user) return;
    if (user.guest) { // настройки шефа приглашённый не меняет; тема - только в его браузере (N75)
      if (updates.theme) setTheme(updates.theme);
      return;
    }
    if (immediateTheme && updates.theme) setTheme(updates.theme);
    if (Object.hasOwn(updates, 'look')) {
      const nextLook = normalizeLook(updates.look);
      setOwnerLook(nextLook);
      updates = { ...updates, look: nextLook };
    }
    setDoc(doc(db, "users", user.uid, "settings", "global"), updates, { merge: true }).catch(console.error);
  };

  return {
    user, authLoading, noAccess,
    tasks, setTasks, tasksLoaded, notes,
    projects, priorities, statuses,
    theme, look, avatarUrl,
    geminiApiKey, setGeminiApiKey,
    calendarStartHour, setCalendarStartHour,
    calendarEndHour, setCalendarEndHour,
    dashboard,
    syncSettings,
  };
}
