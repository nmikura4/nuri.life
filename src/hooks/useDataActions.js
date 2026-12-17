import { doc, setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, arrayRemove } from 'firebase/firestore';
import { db } from '../firebase';
import { fileToRelease } from '../utils/attachments';
import { linkChanges } from '../utils/links';
import { removeStoredFile } from '../utils/removeStoredFile';
import { useAlert } from './useAlert';
import { calculateNextDeadline, seriesDay } from '../utils/recurrence';
import { statusKind } from '../utils/tasksBoard';
import { tr } from '../i18n';
import { canEdit, copySource } from '../utils/access';

/**
 * Запись задач, заметок и списков настроек (проекты, приоритеты, статусы) в Firestore.
 * Принимает данные из useUserData; ничего не хранит сам.
 */
export function useDataActions({ user, tasks, notes, projects, priorities, statuses, syncSettings }) {
  const showAlert = useAlert();

  // Приглашённый с просмотром (N75) видит понятное сообщение, а не отказ базы
  const viewOnly = (section) => {
    if (canEdit(user, section)) return false;
    showAlert(tr('You can only view this section.'));
    return true;
  };

  // Обратные связи (N47): добавить новые и снять убранные одной пачкой, меняя только поле связей у другой записи.
  // Ошибка пачки - ошибка сохранения (окно остаётся открытым, повтор безопасен).
  const syncBackLinks = async (id, linkedIds, others, otherCol, backField) => {
    if (!canEdit(user, otherCol)) return; // приглашённому другой раздел закрыт или только для просмотра (N75)
    const { add, remove } = linkChanges(id, linkedIds, others, backField);
    if (add.length === 0 && remove.length === 0) return;
    const batch = writeBatch(db);
    add.forEach(oid => batch.update(doc(db, "users", user.uid, otherCol, oid.toString()), { [backField]: arrayUnion(id) }));
    remove.forEach(oid => batch.update(doc(db, "users", user.uid, otherCol, oid.toString()), { [backField]: arrayRemove(id) }));
    await batch.commit();
  };

  // Сохранение задачи/заметки возвращает true после записи в Firestore, false при ошибке (ошибка показана).
  // Окно закрывается только после true, иначе введённое теряется молча (N37, внешний аудит 13.12 B01/B13).
  const handleSaveTask = async (taskData) => {
    if (viewOnly('tasks')) return false;
    if (!user) return false;
    try {
      const id = taskData.id || crypto.randomUUID();
      const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';
      const previous = tasks.find(t => t.id === taskData.id);
      const updatedTask = {
        ...taskData,
        id,
        status: taskData.status || statuses[0] || 'todo', // задача от AI приходит без статуса (N45)
        createdAt: taskData.createdAt || Date.now(),
        // дата выполнения: сохраняем прежнюю, ставим при переходе в «готово», убираем при возврате
        completedAt: taskData.status === doneStatus ? (taskData.completedAt || previous?.completedAt || Date.now()) : null
      };
      await setDoc(doc(db, "users", user.uid, "tasks", id.toString()), updatedTask);
      // файл, убранный или заменённый в форме, - после записи и если он больше ни у кого (N44)
      if (previous) await removeStoredFile(fileToRelease(previous, updatedTask, [tasks, notes]));

      await syncBackLinks(id, updatedTask.linkedNotes, notes, 'notes', 'linkedTasks');
      return true;
    } catch (e) {
      console.error(e);
      showAlert(tr('The task was not saved: ') + e.message);
      return false;
    }
  };

  const handleDeleteTask = async (id) => {
    if (!user) return;
    const taskToDelete = tasks.find(t => t.id === id);
    try {
      await deleteDoc(doc(db, "users", user.uid, "tasks", id.toString()));
    } catch (e) {
      // задача остаётся в списке - сказать, что не удалена (N53)
      console.error("Error deleting task: ", e);
      showAlert(tr('The task was not deleted: ') + e.message);
      return;
    }
    // файл - после удаления записи и только если на него не ссылаются копии-повторы (N44)
    if (taskToDelete) await removeStoredFile(fileToRelease(taskToDelete, null, [tasks, notes]));
    // ссылки на удалённую задачу в заметках снимаются (N47); запись уже удалена - ошибка только в консоль
    await syncBackLinks(id, [], notes, 'notes', 'linkedTasks').catch(e => console.error('Error unlinking notes: ', e));
  };

  // N60: календарь - только время и день (updateDoc: не затирает правку из другой вкладки, не воскрешает удалённую)
  const handleRescheduleTask = async (id, fields) => {
    if (viewOnly('tasks')) return false;
    if (!user) return false;
    try {
      await updateDoc(doc(db, "users", user.uid, "tasks", id.toString()), fields);
      return true;
    } catch (e) {
      console.error("Error moving task:", e);
      showAlert(tr('The new task time was not saved: ') + e.message);
      return false;
    }
  };

  const handleReorderTasks = async (reorderedTasks) => {
    if (viewOnly('tasks')) return false;
    if (!user) return;
    try {
      const batch = writeBatch(db);
      reorderedTasks.forEach(t => {
        // только порядок: статус меняет updateTaskStatus, остальные поля - форма (N45)
        batch.set(doc(db, "users", user.uid, "tasks", t.id.toString()), { order: t.order }, { merge: true });
      });
      await batch.commit();
    } catch (e) {
      console.error("Error saving task order:", e);
      alert(tr('Error saving task order.'));
    }
  };

  const handleSaveNote = async (noteData) => {
    if (viewOnly('notes')) return false;
    if (!user) return false;
    try {
      const id = noteData.id || crypto.randomUUID();
      const updatedNote = { ...noteData, id };
      const previous = notes.find(n => n.id === noteData.id);
      await setDoc(doc(db, "users", user.uid, "notes", id.toString()), updatedNote);
      if (previous) await removeStoredFile(fileToRelease(previous, updatedNote, [tasks, notes]));

      await syncBackLinks(id, updatedNote.linkedTasks, tasks, 'tasks', 'linkedNotes');
      return true;
    } catch (e) {
      console.error("Error saving note: ", e);
      showAlert(tr('The note was not saved: ') + e.message);
      return false;
    }
  };

  const handleDeleteNote = async (id) => {
    if (!user) return;
    const noteToDelete = notes.find(n => n.id === id);
    try {
      await deleteDoc(doc(db, "users", user.uid, "notes", id.toString()));
    } catch (e) {
      // заметка остаётся в списке - сказать, что не удалена (N53)
      console.error("Error deleting note: ", e);
      showAlert(tr('The note was not deleted: ') + e.message);
      return;
    }
    if (noteToDelete) await removeStoredFile(fileToRelease(noteToDelete, null, [tasks, notes]));
    await syncBackLinks(id, [], tasks, 'tasks', 'linkedNotes').catch(e => console.error('Error unlinking tasks: ', e));
  };

  const updateTaskStatus = async (id, newStatus) => {
    if (viewOnly('tasks')) return false;
    const task = tasks.find(t => t.id === id || t.id.toString() === id.toString());
    if (!task || task.status === newStatus) return;

    const isBecomingDone = newStatus === (statuses.length > 0 ? statuses[statuses.length - 1] : 'done');

    if (isBecomingDone && task.subtasks && task.subtasks.some(s => !s.isCompleted)) {
      showAlert(tr('There is an unfinished subtask!'));
      return;
    }

    // только статус и дата выполнения (N52): целиком задача из памяти затёрла бы правку из другой вкладки;
    // updateDoc не создаёт заново задачу, удалённую в другой вкладке
    try {
      await updateDoc(doc(db, "users", user?.uid, "tasks", id.toString()), { status: newStatus, completedAt: isBecomingDone ? Date.now() : null });
    } catch (e) {
      console.error("Error saving task status:", e);
      showAlert(tr('The task status was not saved: ') + e.message);
      return;
    }

    if (isBecomingDone && task.recurrence && task.recurrence !== 'none') {
      const anchorDay = seriesDay(task);
      const nextDeadline = calculateNextDeadline(task.deadline, task.recurrence, anchorDay);
      if (nextDeadline && (!task.recurrenceEndDate || nextDeadline <= task.recurrenceEndDate)) {
        const newId = crypto.randomUUID();
        await setDoc(doc(db, "users", user?.uid, "tasks", newId.toString()), {
          ...copySource(user, task),
          id: newId,
          status: statuses[0] || 'todo',
          completedAt: null,
          deadline: nextDeadline,
          recurrence: task.recurrence,
          recurrenceEndDate: task.recurrenceEndDate || '',
          recurrenceDay: anchorDay, // 31.01 → 28.02 → 31.03, а не 28-е навсегда (N38)
          subtasks: task.subtasks ? task.subtasks.map(s => ({ ...s, isCompleted: false })) : []
        });
      }
    }
  };

  const handleToggleTaskStatus = (id, e) => {
    if (e) e.stopPropagation();
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    const isCurrentlyDone = statusKind(task.status, statuses) === 'done'; // учитывает старые 'Done', 'completed'
    const newStatus = isCurrentlyDone ? (statuses[0] || 'todo') : (statuses[statuses.length - 1] || 'done');
    updateTaskStatus(id, newStatus);
  };

  // Списки настроек: переименование меняет поле у задач, удаление ставит запасное значение.
  // Пишется только это поле (N52), ошибки - одним сообщением на всё переименование.
  const saveTaskField = (list, field, value) =>
    Promise.all(list.map(t => updateDoc(doc(db, "users", user?.uid, "tasks", t.id.toString()), { [field]: value })))
      .catch(e => {
        console.error("Error updating tasks:", e);
        showAlert(tr('Some tasks were not updated: ') + e.message);
      });

  const handleRenameProject = (oldName, newName) => {
    if (projects.includes(newName)) return;
    const updated = projects.map(p => p === oldName ? newName : p);
    syncSettings({ projects: updated });
    return saveTaskField(tasks.filter(t => t.project === oldName), 'project', newName);
  };

  const handleDeleteProject = (proj) => {
    const updated = projects.filter(p => p !== proj);
    syncSettings({ projects: updated });
    return saveTaskField(tasks.filter(t => t.project === proj), 'project', '');
  };

  const handleRenamePriority = (oldName, newName) => {
    if (priorities.includes(newName)) return;
    const updated = priorities.map(p => p === oldName ? newName : p);
    syncSettings({ priorities: updated });
    return saveTaskField(tasks.filter(t => t.priority === oldName), 'priority', newName);
  };

  const handleDeletePriority = (pri) => {
    const updated = priorities.filter(p => p !== pri);
    const fallback = updated[0] || 'low';
    syncSettings({ priorities: updated });
    return saveTaskField(tasks.filter(t => t.priority === pri), 'priority', fallback);
  };

  const handleRenameStatus = (oldName, newName) => {
    if (statuses.includes(newName)) return;
    const updated = statuses.map(s => s === oldName ? newName : s);
    syncSettings({ statuses: updated });
    return saveTaskField(tasks.filter(t => t.status === oldName), 'status', newName);
  };

  const handleDeleteStatus = (stat) => {
    const updated = statuses.filter(s => s !== stat);
    const fallback = updated[0] || 'todo';
    syncSettings({ statuses: updated });
    return saveTaskField(tasks.filter(t => t.status === stat), 'status', fallback);
  };

  return {
    handleSaveTask, handleDeleteTask,
    handleReorderTasks, handleRescheduleTask,
    handleSaveNote, handleDeleteNote,
    updateTaskStatus, handleToggleTaskStatus,
    handleRenameProject, handleDeleteProject,
    handleRenamePriority, handleDeletePriority,
    handleRenameStatus, handleDeleteStatus,
  };
}
