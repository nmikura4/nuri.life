/** Эмодзи в начале названия задачи или раздела (Projects, №913 Veyvo) */

// один эмодзи в начале строки (с модификаторами, ZWJ, флажками) и пробелы после него
const LEAD = /^\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[\u{1F7E0}-\u{1F7EB}])(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)\s*/u;

/** «🤖 Vio …» → { emoji: '🤖', text: 'Vio …' }; без эмодзи — { emoji: '', text } */
export function splitEmoji(value) {
  const s = String(value ?? '');
  const m = s.match(LEAD);
  if (!m) return { emoji: '', text: s };
  return { emoji: m[1], text: s.slice(m[0].length) };
}
