/**
 * «Today» (Veyvo №900): одна страница на день — решения, которые ждут шефа, срок сегодня или просрочено,
 * что закрыто сегодня, правки по скриншотам шефа. Всё считается из того же снимка, что и «Projects».
 */
import { cell } from './allTasks';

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
