// Вложения (N44): один файл в хранилище может быть у нескольких записей - повторы задач и операций копируют объект file.
// Файл удаляется, только когда на его путь не ссылается ни одна другая запись, и только после записи в базу.

/** Путь файла записи в хранилище или null. */
export const attachmentPath = (item) =>
  (item && item.file && typeof item.file.path === 'string' && item.file.path) || null;

/** Ссылается ли на путь какая-то запись, кроме записи с id `exceptId`. */
export const isPathUsed = (path, lists, exceptId) =>
  lists.some(list => (Array.isArray(list) ? list : []).some(it =>
    it && String(it.id) !== String(exceptId) && attachmentPath(it) === path));

/**
 * Путь файла, который был у записи `before` и которого нет у `after` (убран, заменён, запись удалена - after null),
 * если больше никто на него не ссылается; иначе null.
 */
export function fileToRelease(before, after, lists) {
  const path = attachmentPath(before);
  if (!path || path === attachmentPath(after)) return null;
  return isPathUsed(path, lists, before.id) ? null : path;
}
