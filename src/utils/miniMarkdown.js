/**
 * Простой разбор Markdown заметок и правил (ЗАДАЧИ.md «📝 Заметки», AGENTS.md, CLAUDE.md) для показа без HTML:
 * заголовки #, списки «- »/«* »/«1. », таблицы «| … |», цитаты «> », абзацы; внутри строки - **жирный** и `код`.
 * Результат - данные, их рисует React (никакого dangerouslySetInnerHTML).
 */

const isTableSep = (line) => /^\|[\s|:-]+\|$/.test(line.trim());
const tableCells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());

export function parseBlocks(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { i += 1; continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) { blocks.push({ type: 'h', level: heading[1].length, text: heading[2] }); i += 1; continue; }
    if (trimmed.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        if (!isTableSep(lines[i])) rows.push(tableCells(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', rows });
      continue;
    }
    const item = /^(\s*)(?:[-*]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) {
      const ordered = /^\s*\d/.test(line);
      const items = [];
      while (i < lines.length) {
        const m = /^(\s*)(?:[-*]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (m) { items.push({ depth: Math.min(3, Math.floor(m[1].length / 2)), text: m[2] }); i += 1; continue; }
        // строка-продолжение пункта (с отступом), без пустой строки между
        if (items.length && /^\s+\S/.test(lines[i]) && !/^\s*[|#>]/.test(lines[i])) { items[items.length - 1].text += ` ${lines[i].trim()}`; i += 1; continue; }
        break;
      }
      blocks.push({ type: ordered ? 'ol' : 'ul', items });
      continue;
    }
    if (trimmed.startsWith('>')) {
      const parts = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) { parts.push(lines[i].trim().replace(/^>\s?/, '')); i += 1; }
      blocks.push({ type: 'quote', text: parts.join(' ') });
      continue;
    }
    const parts = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|\||>|[-*]\s|\d+[.)]\s)/.test(lines[i])) { parts.push(lines[i].trim()); i += 1; }
    if (!parts.length) { parts.push(trimmed); i += 1; }
    blocks.push({ type: 'p', text: parts.join(' ') });
  }
  return blocks;
}

/** Строка -> [{text, bold?, code?}] по **…** и `…` (без вложенности). */
export function parseInline(text) {
  const out = [];
  const re = /(\*\*([^*]+)\*\*|`([^`]+)`)/g;
  let last = 0;
  let m;
  const s = String(text ?? '');
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push(m[2] !== undefined ? { text: m[2], bold: true } : { text: m[3], code: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
