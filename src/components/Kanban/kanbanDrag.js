import { arrayMove } from '@dnd-kit/sortable';

/**
 * Перенос карточки над задачей или колонкой (N45): новый массив и новый объект задачи,
 * состояние React и задачи из props не меняются.
 */
export function moveOnBoard(prev, activeId, overId, { isOverTask, isOverColumn }) {
  const activeIndex = prev.findIndex(t => t.id === activeId);
  if (activeIndex === -1) return prev;
  const activeTask = prev[activeIndex];
  const withStatus = (status) => {
    if (activeTask.status === status) return prev;
    const copy = [...prev];
    copy[activeIndex] = { ...activeTask, status };
    return copy;
  };
  if (isOverTask) {
    const overIndex = prev.findIndex(t => t.id === overId);
    if (overIndex === -1) return prev;
    return arrayMove(withStatus(prev[overIndex].status), activeIndex, overIndex);
  }
  if (isOverColumn && activeTask.status !== overId) {
    return arrayMove(withStatus(overId), activeIndex, prev.length - 1);
  }
  return prev;
}

/**
 * Конец перетаскивания (N45): порядок всех карточек и смена статуса перенесённой.
 * Статус меняется через updateTaskStatus (проверка подзадач, дата выполнения, следующий повтор),
 * поэтому в порядке у перенесённой задачи остаётся прежний статус - до ответа updateTaskStatus.
 */
export function planDragEnd(tasks, boardTasks, activeId) {
  const original = tasks.find(t => t.id === activeId);
  const moved = boardTasks.find(t => t.id === activeId);
  const statusChange = original && moved && original.status !== moved.status ? { id: activeId, status: moved.status } : null;
  const reordered = boardTasks.map((t, index) => ({
    ...t,
    status: statusChange && t.id === activeId ? original.status : t.status,
    order: index,
  }));
  return { reordered, statusChange };
}
