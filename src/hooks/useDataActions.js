import { doc, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { fileToRelease } from '../utils/attachments';
import { removeStoredFile } from '../utils/removeStoredFile';
import { useAlert } from './useAlert';
import { calculateNextDeadline, seriesDay } from '../utils/recurrence';
import { statusKind } from '../utils/tasksBoard';

/**
 * Запись задач, заметок и списков настроек (проекты, приоритеты, статусы) в Firestore.
 * Принимает данные из useUserData; ничего не хранит сам.
 */
export function useDataActions({ user, tasks, notes, projects, priorities, statuses, syncSettings }) {
  const showAlert = useAlert();

  // Сохранение задачи/заметки возвращает true после записи в Firestore, false при ошибке (ошибка показана).
  // Окно закрывается только после true, иначе введённое теряется молча (N37, внешний аудит 13.12 B01/B13).
  const handleSaveTask = async (taskData) => {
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

      // Bidirectional sync for linkedNotes
      if (updatedTask.linkedNotes && Array.isArray(updatedTask.linkedNotes)) {
        updatedTask.linkedNotes.forEach(noteId => {
          const note = notes.find(n => n.id === noteId);
          if (note) {
            const currentLinkedTasks = Array.isArray(note.linkedTasks) ? note.linkedTasks : [];
            if (!currentLinkedTasks.includes(id)) {
              setDoc(doc(db, "users", user.uid, "notes", noteId.toString()), {
                ...note,
                linkedTasks: [...currentLinkedTasks, id]
              });
            }
          }
        });
      }
      return true;
    } catch (e) {
      console.error(e);
      showAlert("The task was not saved: " + e.message);
      return false;
    }
  };

  const handleDeleteTask = async (id) => {
    const taskToDelete = tasks.find(t => t.id === id);
    await deleteDoc(doc(db, "users", user?.uid, "tasks", id.toString()));
    // файл - после удаления записи и только если на него не ссылаются копии-повторы (N44)
    if (taskToDelete) await removeStoredFile(fileToRelease(taskToDelete, null, [tasks, notes]));
  };

  const handleReorderTasks = async (reorderedTasks) => {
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
      alert("Error saving task order.");
    }
  };

  const handleSaveNote = async (noteData) => {
    if (!user) return false;
    try {
      const id = noteData.id || crypto.randomUUID();
      const updatedNote = { ...noteData, id };
      const previous = notes.find(n => n.id === noteData.id);
      await setDoc(doc(db, "users", user.uid, "notes", id.toString()), updatedNote);
      if (previous) await removeStoredFile(fileToRelease(previous, updatedNote, [tasks, notes]));

      // Bidirectional sync for linkedTasks
      if (updatedNote.linkedTasks && Array.isArray(updatedNote.linkedTasks)) {
        updatedNote.linkedTasks.forEach(taskId => {
          const task = tasks.find(t => t.id === taskId);
          if (task) {
            const currentLinkedNotes = Array.isArray(task.linkedNotes) ? task.linkedNotes : [];
            if (!currentLinkedNotes.includes(id)) {
              setDoc(doc(db, "users", user.uid, "tasks", taskId.toString()), {
                ...task,
                linkedNotes: [...currentLinkedNotes, id]
              });
            }
          }
        });
      }
      return true;
    } catch (e) {
      console.error("Error saving note: ", e);
      showAlert("The note was not saved: " + e.message);
      return false;
    }
  };

  const handleDeleteNote = async (id) => {
    if (!user) return;
    try {
      const noteToDelete = notes.find(n => n.id === id);
      await deleteDoc(doc(db, "users", user.uid, "notes", id.toString()));
      if (noteToDelete) await removeStoredFile(fileToRelease(noteToDelete, null, [tasks, notes]));
    } catch (e) {
      console.error("Error deleting note: ", e);
    }
  };

  const updateTaskStatus = async (id, newStatus) => {
    const task = tasks.find(t => t.id === id || t.id.toString() === id.toString());
    if (!task || task.status === newStatus) return;

    const isBecomingDone = newStatus === (statuses.length > 0 ? statuses[statuses.length - 1] : 'done');

    if (isBecomingDone && task.subtasks && task.subtasks.some(s => !s.isCompleted)) {
      showAlert('There is an unfinished subtask!');
      return;
    }

    await setDoc(doc(db, "users", user?.uid, "tasks", id.toString()), { ...task, status: newStatus, completedAt: isBecomingDone ? Date.now() : null });

    if (isBecomingDone && task.recurrence && task.recurrence !== 'none') {
      const anchorDay = seriesDay(task);
      const nextDeadline = calculateNextDeadline(task.deadline, task.recurrence, anchorDay);
      if (nextDeadline && (!task.recurrenceEndDate || nextDeadline <= task.recurrenceEndDate)) {
        const newId = crypto.randomUUID();
        await setDoc(doc(db, "users", user?.uid, "tasks", newId.toString()), {
          ...task,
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

  // Списки настроек: переименование меняет поле у задач, удаление ставит запасное значение
  const saveTaskField = (t, field, value) =>
    setDoc(doc(db, "users", user?.uid, "tasks", t.id.toString()), { ...t, [field]: value });

  const handleRenameProject = (oldName, newName) => {
    if (projects.includes(newName)) return;
    const updated = projects.map(p => p === oldName ? newName : p);
    syncSettings({ projects: updated });
    tasks.filter(t => t.project === oldName).forEach(t => saveTaskField(t, 'project', newName));
  };

  const handleDeleteProject = (proj) => {
    const updated = projects.filter(p => p !== proj);
    syncSettings({ projects: updated });
    tasks.filter(t => t.project === proj).forEach(t => saveTaskField(t, 'project', ''));
  };

  const handleRenamePriority = (oldName, newName) => {
    if (priorities.includes(newName)) return;
    const updated = priorities.map(p => p === oldName ? newName : p);
    syncSettings({ priorities: updated });
    tasks.filter(t => t.priority === oldName).forEach(t => saveTaskField(t, 'priority', newName));
  };

  const handleDeletePriority = (pri) => {
    const updated = priorities.filter(p => p !== pri);
    const fallback = updated[0] || 'low';
    syncSettings({ priorities: updated });
    tasks.filter(t => t.priority === pri).forEach(t => saveTaskField(t, 'priority', fallback));
  };

  const handleRenameStatus = (oldName, newName) => {
    if (statuses.includes(newName)) return;
    const updated = statuses.map(s => s === oldName ? newName : s);
    syncSettings({ statuses: updated });
    tasks.filter(t => t.status === oldName).forEach(t => saveTaskField(t, 'status', newName));
  };

  const handleDeleteStatus = (stat) => {
    const updated = statuses.filter(s => s !== stat);
    const fallback = updated[0] || 'todo';
    syncSettings({ statuses: updated });
    tasks.filter(t => t.status === stat).forEach(t => saveTaskField(t, 'status', fallback));
  };

  return {
    handleSaveTask, handleDeleteTask, handleReorderTasks,
    handleSaveNote, handleDeleteNote,
    updateTaskStatus, handleToggleTaskStatus,
    handleRenameProject, handleDeleteProject,
    handleRenamePriority, handleDeletePriority,
    handleRenameStatus, handleDeleteStatus,
  };
}
