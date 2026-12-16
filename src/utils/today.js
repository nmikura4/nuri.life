/**
 * «Today» (Veyvo №900): одна страница на день — решения, которые ждут шефа, срок сегодня или просрочено,
 * что закрыто сегодня, правки по скриншотам шефа. Всё считается из того же снимка, что и «Projects».
 */
import { cell } from './allTasks';
import { trMark } from '../i18n';

export const DECISIONS_MAX = 10;

const pad = (n) => String(n).padStart(2, '0');
/** Дата дня в виде ДД.ММ.ГГГГ — так даты записаны в ЗАДАЧИ.md */
export const dayKey = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;

/**
 * Срок задачи → Date (полночь) или null. Берётся только полная дата в начале ячейки: «12.12.2026», «≈ 04.12.2026».
 * Дата без года («08.12 частично…») — заметка, не срок: так же считает Veyvo/tools/claude/session-start.py
 * (блок «Напоминаю»), иначе страница и напоминание расходятся. «после выпуска 11.12», «⏸ …», «—» — не срок.
 */
export function parseDue(value) {
  const m = String(value || '').trim().match(/^≈?\s*(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\d.])/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Открытые задачи со сроком сегодня или раньше: самые просроченные первыми */
export function dueTasks(tasks, today = new Date()) {
  const t0 = midnight(today).getTime();
  return tasks
    .filter(t => !t.done)
    .map(t => ({ task: t, date: parseDue(t.due) }))
    .filter(x => x.date && x.date.getTime() <= t0)
    .sort((a, b) => a.date - b.date || a.task.order - b.task.order)
    .map(({ task, date }) => ({ task, overdueDays: Math.round((t0 - date.getTime()) / 86400000) }));
}

/** Закрыто сегодня: дата в «Когда» (Veyvo) или в «Статус» (Yuvam: «✅ 12.12.2026») */
export function doneToday(tasks, today = new Date()) {
  const key = dayKey(today);
  return tasks.filter(t => t.done && ['Когда', 'Статус'].some(c => cell(t, c).includes(key)));
}

/** Правки по скриншотам шефа: в строке есть пометка «скрин ДД.ММ» */
export const SCREEN_MARK = /скрин\s+\d{1,2}\.\d{1,2}/i;
export const screenTasks = (tasks) => tasks.filter(t => !t.done && (t.cells || []).some(c => SCREEN_MARK.test(String(c))));

/**
 * Варианты ответа из сообщения Claude: строки «а) …», «б) …» (или a), b)). Нужно не меньше двух подряд идущих
 * букв с «а»/«a», иначе это не выбор, а просто текст со скобкой.
 */
const LETTERS = [['а', 'б', 'в', 'г', 'д', 'е'], ['a', 'b', 'c', 'd', 'e', 'f']];
export function parseOptions(text) {
  const found = [];
  for (const line of String(text || '').split('\n')) {
    const m = line.match(/^\s*\**\s*([а-еa-f])\)\s*(.+)$/i);
    if (m) found.push({ key: m[1].toLowerCase(), text: m[2].trim() });
  }
  for (const alphabet of LETTERS) {
    const options = [];
    for (const letter of alphabet) {
      const o = found.find(f => f.key === letter);
      if (!o) break;
      options.push(o);
    }
    if (options.length >= 2) return options;
  }
  return [];
}

/**
 * Решения, которые ждут шефа: вопрос открыт, последнее слово за Claude, задача не закрыта, и Claude не написал
 * «принял» (accept: ответ шефа принят, вопрос осталось только закрыть) и не «делаю» (working: ход за Claude).
 * Принятые считаются отдельно (toClose) — их закрывает шеф. Новые первыми; на страницу — не больше DECISIONS_MAX.
 */
export function decisions(tasks, threads) {
  const byNum = new Map(tasks.filter(t => t.project === 'Veyvo').map(t => [t.num, t]));
  const all = [];
  let toClose = 0;
  for (const [num, thread] of Object.entries(threads || {})) {
    const messages = thread?.messages || [];
    const last = messages[messages.length - 1];
    const task = byNum.get(num);
    if (!task || task.done || thread.closed || !last || last.from === 'owner' || last.working) continue;
    if (last.accept) { toClose += 1; continue; }
    all.push({ task, thread, last, options: parseOptions(last.text) });
  }
  all.sort((a, b) => String(b.last.at || '').localeCompare(String(a.last.at || '')));
  return { shown: all.slice(0, DECISIONS_MAX), more: Math.max(0, all.length - DECISIONS_MAX), toClose };
}

/* ---------- Графики Today (Veyvo №940, шеф 13.12: а + б + в) ---------- */

const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (map, key) => {
  const v = map && typeof map === 'object' ? map[key] : 0;
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** а) Цифры сверху: ждут решения, просрочено, срок сегодня, сделано сегодня, правки по скринам */
export function todayCounts({ queue, due, done, screens }) {
  const late = due.filter(d => d.overdueDays > 0).length;
  return {
    decisions: (queue?.shown?.length || 0) + (queue?.more || 0),
    overdue: late,
    dueToday: due.length - late,
    doneToday: done.length,
    screens: screens.length,
  };
}

/**
 * б) Последние n дней до «сегодня» включительно из taskBoard/charts (считает компьютер, как на Projects):
 * done — задачи, закрытые в этот день; helper/designer — правки (коммиты) помощника и дизайнера; planned — задачи
 * со сроком на этот день. «Сегодня» — chart.today, если он есть, иначе дата устройства.
 */
export function recentDays(chart, n = 14, now = new Date()) {
  if (!chart || typeof chart !== 'object') return [];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.today || '');
  const end = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : midnight(now);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (n - 1 - i));
    const key = isoDay(d);
    return {
      key, day: d.getDate(), month: d.getMonth(), weekday: d.getDay(),
      done: num(chart.doneByDay, key), helper: num(chart.helperByDay, key),
      designer: num(chart.designerByDay, key), planned: num(chart.plannedByDay, key),
    };
  });
}

/** в) Просрочка по давности: корзины дней × «Кто» (claude / both / you; неизвестное — other) */
export const AGE_BUCKETS = [
  { key: 'today', label: trMark('Due today'), min: 0, max: 0 },
  { key: 'd1', label: trMark('1–3 days late'), min: 1, max: 3 },
  { key: 'd4', label: trMark('4–7 days late'), min: 4, max: 7 },
  { key: 'd8', label: trMark('8–14 days late'), min: 8, max: 14 },
  { key: 'd15', label: trMark('15+ days late'), min: 15, max: Infinity },
];
export const AGE_WHO = ['claude', 'both', 'you', 'other'];
export function overdueByAge(due) {
  const rows = AGE_BUCKETS.map(b => ({ ...b, total: 0, by: { claude: 0, both: 0, you: 0, other: 0 } }));
  for (const { task, overdueDays } of due) {
    const row = rows.find(r => overdueDays >= r.min && overdueDays <= r.max);
    if (!row) continue;
    const who = AGE_WHO.includes(task.who) ? task.who : 'other';
    row.by[who] += 1;
    row.total += 1;
  }
  return rows;
}
