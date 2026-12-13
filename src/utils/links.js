// Связи задача ↔ заметка (N47): у задачи linkedNotes, у заметки linkedTasks - обе стороны должны совпадать.

const ids = (v) => (Array.isArray(v) ? v.map(String) : []);

/**
 * Какие записи другой стороны поправить после сохранения записи `id` со связями `linkedIds`:
 * add - связаны, но у другой записи нет обратной ссылки; remove - не связаны, а обратная ссылка осталась
 * (связь сняли в форме). Только записи из `others`: удалённые не трогаем, запись в них упала бы.
 */
export function linkChanges(id, linkedIds, others, backField) {
  const linked = new Set(ids(linkedIds));
  const add = [], remove = [];
  for (const other of Array.isArray(others) ? others : []) {
    if (!other) continue;
    const hasBack = ids(other[backField]).includes(String(id));
    if (linked.has(String(other.id))) { if (!hasBack) add.push(other.id); }
    else if (hasBack) remove.push(other.id);
  }
  return { add, remove };
}
