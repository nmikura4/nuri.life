const pad = (n) => String(n).padStart(2, '0');
const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Понедельник недели даты d, местное время, 00:00. */
const mondayOf = (d) => {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
};

/**
 * * Серия привычки (N39). Отметка - ключ «ГГГГ-ММ-ДД» в logs с истинным значением; снятая отметка (false) не считается.
 * Ежедневная: подряд идущие дни до сегодня; еженедельная: подряд идущие недели (пн-вс) с хотя бы одной отметкой.
 * Текущий день/неделя без отметки серию не обнуляют - считается от предыдущих.
 */
export const calculateStreak = (logs, frequency, now = new Date()) => {
  if (!logs || typeof logs !== 'object') return 0;
  const done = Object.keys(logs).filter(k => logs[k]).sort(); // как в отметках и карте: снятая (false) не считается
  let streak = 0;

  if (frequency === 'weekly') {
    const monday = mondayOf(now);
    for (let first = true; ; first = false) {
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
      const from = toStr(monday), to = toStr(sunday);
      if (done.some(k => k >= from && k <= to)) streak++;
      else if (!(first && streak === 0)) break;
      monday.setDate(monday.getDate() - 7);
    }
  } else {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const set = new Set(done);
    for (let first = true; ; first = false) {
      if (set.has(toStr(d))) streak++;
      else if (!(first && streak === 0)) break;
      d.setDate(d.getDate() - 1);
    }
  }
  return streak;
};
