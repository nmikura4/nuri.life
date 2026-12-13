/**
 * №944 п.2: разбор текста «Что входит» и «Комментарий» только для показа (данные не меняются).
 */

/** Метки нового формата «Что входит»; «Осталось шефу» показывается первым */
export const SECTION_LABELS = ['Суть', 'Сделано', 'Осталось шефу', 'Осталось Claude'];
export const OWNER_SECTION = 'Осталось шефу';
const SECTION_RE = /\*\*(Суть|Сделано|Осталось шефу|Осталось Claude):\*\*/g;

/**
 * «**Суть:** … **Сделано:** …» -> [{ label, text }], «Осталось шефу» первым, остальные в порядке текста.
 * Текст без меток -> null (показывается как раньше). Текст до первой метки - блок без названия.
 */
export function parseSections(value) {
  const text = String(value ?? '');
  const marks = [...text.matchAll(SECTION_RE)];
  if (!marks.length) return null;
  const out = [];
  const lead = text.slice(0, marks[0].index).trim();
  if (lead) out.push({ label: '', text: lead });
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    const body = text.slice(m.index + m[0].length, end).trim();
    if (body) out.push({ label: m[1], text: body });
  });
  const owner = out.filter(s => s.label === OWNER_SECTION);
  return [...owner, ...out.filter(s => s.label !== OWNER_SECTION)];
}

/** Дата записи «ДД.ММ[.ГГГГ]» в начале (первые 40 знаков): «13.12:», «**11.12 шеф:**», «Запрос шефа 29.11» */
const DATE_RE = /(?<![\d.])(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?![\d])/;

export function entryDate(entry, now = new Date()) {
  const m = String(entry).slice(0, 40).match(DATE_RE);
  if (!m) return null;
  const day = Number(m[1]); const month = Number(m[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  // без года: дата «из будущего» больше чем на месяц - прошлый год (декабрьские записи в январе)
  let year = m[3] ? Number(m[3]) : now.getFullYear();
  if (!m[3] && month > now.getMonth() + 2) year -= 1;
  return year * 10000 + month * 100 + day;
}

/**
 * «Комментарий» -> записи по « · », новые сверху. Запись без даты остаётся при предыдущей записи
 * (в начале текста - самая старая). Одна запись -> массив из одной.
 */
export function splitEntries(value, now = new Date()) {
  const parts = String(value ?? '').split(' · ').map(s => s.trim()).filter(Boolean);
  let last = 0;
  const keyed = parts.map((text, i) => {
    const d = entryDate(text, now);
    if (d != null) last = d;
    return { text, key: d ?? last, i };
  });
  return keyed.sort((a, b) => b.key - a.key || a.i - b.i).map(e => e.text);
}

/** «**жирный**» -> части для показа: [{ text, bold }] */
export function boldParts(value) {
  const text = String(value ?? '');
  const out = [];
  const re = /\*\*(.+?)\*\*/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), bold: false });
  return out;
}
