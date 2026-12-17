// N75: приглашённый работает с данными шефа только в открытых ему разделах. Запрещает сервер (firestore.rules), здесь - показ.
// У шефа user - аккаунт Firebase; у приглашённого user = { uid: <uid шефа>, email, guest: { name, access } }:
// пути к данным у всех одинаковые - users/{user.uid}/...

export const SECTIONS = ['tasks', 'notes', 'finances', 'habits'];

/** uid владельца программы назван отпечатком SHA-256, как в firestore.rules: репозиторий публичный */
const OWNER_SHA256 = import.meta.env.VITE_OWNER_SHA256 || '7711563f0ca5ead905113f32df18f19baa9bd661adf21a64e20b78568475112f';

export async function isOwnerUid(uid) {
  if (!globalThis.crypto?.subtle) return true; // страница по http в домашней сети: отпечаток не посчитать, решает сервер
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('') === OWNER_SHA256;
}

/** Только известные разделы и уровни; остальное в документе не значит ничего */
export const cleanAccess = (access) => Object.fromEntries(
  SECTIONS.filter(s => access?.[s] === 'view' || access?.[s] === 'edit').map(s => [s, access[s]]));

/** Пользователь программы для приглашённого; null - доступа нет (не приглашён, закрыт или ничего не открыто) */
export const guestUser = (account, data) => {
  const access = cleanAccess(data?.access);
  if (typeof data?.owner !== 'string' || !data.owner || Object.keys(access).length === 0) return null;
  return { uid: data.owner, email: account.email, guest: { name: data.name || '', access } };
};

export const canView = (user, section) => !user?.guest || !!user.guest.access[section];
export const canEdit = (user, section) => !user?.guest || user.guest.access[section] === 'edit';

/** Первая страница: у приглашённого главной нет, открывается его первый раздел */
export const homePath = (user) => (user?.guest ? '/' + SECTIONS.find(s => canView(user, s)) : '/');

/** Списки из настроек, без которых экраны разделов не работают. Ключ AI, фото и цитата сюда не попадают */
const pick = (data, keys) => Object.fromEntries(keys.filter(k => data[k] !== undefined).map(k => [k, data[k]]));
export const sharedLists = (settings) => ({
  tasks: pick(settings, ['projects', 'priorities', 'statuses', 'calendarStartHour', 'calendarEndHour']),
  finances: pick(settings, ['currency', 'counterparties', 'persons', 'initialBalance', 'initialCardBalance', 'initialCashBalance']),
});

/** Из чего делать копию повтора: приглашённый не может создать запись с файлом или пометкой «Мия» - копия без них */
export const copySource = (user, record) => {
  if (!user?.guest) return record;
  const copy = { ...record };
  delete copy.file;
  delete copy.mia;
  return copy;
};
