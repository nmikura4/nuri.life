/**
 * Пометка ассистента «Мия» (N65): запись, которую она добавила или правила своим входом, несёт поле
 * mia = { added: bool, at: время сервера }. Поле ставят правила Firestore - подделать или убрать его она не может.
 * Возвращает null, если пометки нет, иначе { added, when } (when - 'ДД.ММ ЧЧ:ММ' или '').
 */
export function miaInfo(item) {
  const mark = item?.mia;
  if (!mark || typeof mark !== 'object') return null;
  const at = mark.at;
  // Timestamp из Firestore, {seconds} после JSON (черновик, выгрузка), строка ISO
  const date = typeof at?.toDate === 'function' ? at.toDate()
    : typeof at?.seconds === 'number' ? new Date(at.seconds * 1000)
      : typeof at === 'string' || typeof at === 'number' ? new Date(at) : null;
  const two = (n) => String(n).padStart(2, '0');
  const when = date && !Number.isNaN(date.getTime())
    ? `${two(date.getDate())}.${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}` : '';
  return { added: mark.added === true, when };
}
