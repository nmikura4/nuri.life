import { isTaskOnDate } from './recurrence';

/**
 * Фильтрует и сортирует задачи для списка/календаря (вынесено из App.jsx).
 * @param {Array} tasks
 * @param {Object} opts
 * @param {boolean} opts.hideDone   скрыть задачи в последнем статусе ("готово")
 * @param {string[]} opts.statuses  статусы; последний считается "готово"
 * @param {Date|null} opts.selectedDate  показать задачи на эту дату (с учётом повторов)
 * @param {string} opts.sortBy      date_asc | date_desc | overdue | priority | created_desc | created_asc
 * @param {string} opts.searchQuery поиск по названию, описанию, проекту, тегам
 * @param {Date|number} [opts.now]  «сейчас» для фильтра просроченных (для тестов)
 */
export const filterAndSortTasks = (tasks, { hideDone = false, statuses = [], selectedDate = null, sortBy = '', searchQuery = '', now = Date.now() } = {}) => {
  let result = tasks;

  // Filter out Done tasks (the caller decides: hidden unless showDone or Kanban view)
  if (hideDone) {
    const doneStatus = statuses.length > 0 ? statuses[statuses.length - 1] : 'done';
    result = result.filter(t => t.status !== doneStatus);
  }

  // Filter by Date from Calendar
  if (selectedDate) {
    // Create local YYYY-MM-DD
    const y = selectedDate.getFullYear();
    const m = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const d = String(selectedDate.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;
    result = result.filter(t => isTaskOnDate(t, dateStr));
  }

  // Filter by Overdue
  if (sortBy === 'overdue') {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    result = result.filter(t => {
      if (!t.deadline) return false;
      const [y, m, d] = t.deadline.split('-');
      const deadlineDate = new Date(y, m - 1, d);
      return deadlineDate < today;
    });
  }

  // Filter by Search Query
  if (searchQuery) {
    const lowerQ = searchQuery.toLowerCase();
    // старые/импортированные задачи могут быть без названия или с не-строками - поиск не падает (N41)
    const has = (v) => typeof v === 'string' && v.toLowerCase().includes(lowerQ);
    result = result.filter(t =>
      has(t.title) || has(t.desc) || has(t.project) ||
      (Array.isArray(t.tags) && t.tags.some(has))
    );
  }

  // Sorting
  result = [...result].sort((a, b) => {
    const aCreated = a.createdAt || 0;
    const bCreated = b.createdAt || 0;
    
    if (sortBy === 'date_asc' || sortBy === 'overdue') {
      if (!a.deadline && !b.deadline) return bCreated - aCreated;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      const aDateStr = a.deadlineTime ? `${a.deadline}T${a.deadlineTime}:00` : `${a.deadline}T23:59:59`;
      const bDateStr = b.deadlineTime ? `${b.deadline}T${b.deadlineTime}:00` : `${b.deadline}T23:59:59`;
      const dateDiff = new Date(aDateStr) - new Date(bDateStr);
      return dateDiff !== 0 ? dateDiff : bCreated - aCreated;
    } else if (sortBy === 'date_desc') {
      if (!a.deadline && !b.deadline) return bCreated - aCreated;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      const aDateStr = a.deadlineTime ? `${a.deadline}T${a.deadlineTime}:00` : `${a.deadline}T23:59:59`;
      const bDateStr = b.deadlineTime ? `${b.deadline}T${b.deadlineTime}:00` : `${b.deadline}T23:59:59`;
      const dateDiff = new Date(bDateStr) - new Date(aDateStr);
      return dateDiff !== 0 ? dateDiff : bCreated - aCreated;
    } else if (sortBy === 'priority') {
      const pMap = { high: 3, medium: 2, low: 1 };
      const pDiff = (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
      return pDiff !== 0 ? pDiff : bCreated - aCreated;
    } else if (sortBy === 'created_desc') {
      const dateDiff = bCreated - aCreated;
      if (dateDiff !== 0) return dateDiff;
      const pMap = { high: 3, medium: 2, low: 1 };
      return (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
    } else if (sortBy === 'created_asc') {
      return aCreated - bCreated;
    }
    return bCreated - aCreated;
  });

  return result;
};
