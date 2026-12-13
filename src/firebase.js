import { initializeApp } from "firebase/app";
import { initializeFirestore, memoryLocalCache } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCCpkHCbaqcZUxM902OOQo6WNOZxLPsz3Q",
  authDomain: "nurimika-bc85f.firebaseapp.com",
  projectId: "nurimika-bc85f",
  storageBucket: "nurimika-bc85f.firebasestorage.app",
  messagingSenderId: "666404503756",
  appId: "1:666404503756:web:5451c4b955a926c6ebc269"
};

const app = initializeApp(firebaseConfig);

// Кэш Firestore только в памяти вкладки: после выхода и закрытия вкладки на диске не остаётся данных (аудит F04).
// Раньше кэш хранился в IndexedDB — старую базу удаляем, если она осталась в браузере.
export const db = initializeFirestore(app, { localCache: memoryLocalCache() });
try {
  globalThis.indexedDB?.deleteDatabase(`firestore/[DEFAULT]/${firebaseConfig.projectId}/main`);
} catch { /* браузер без IndexedDB */ }
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const storage = getStorage(app);
