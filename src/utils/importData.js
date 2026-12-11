// Collections that a JSON import may write; each item is stored under its own `id`, so a repeat import overwrites, not duplicates.
const IMPORT_COLLECTIONS = ['tasks', 'notes', 'habits', 'categories', 'transactions'];

export function parseImportFile(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The file is not a nuri.life export.');
  const writes = [];
  const counts = {};
  for (const col of IMPORT_COLLECTIONS) {
    const rows = Array.isArray(data[col]) ? data[col] : [];
    const valid = rows.filter(r => r && typeof r === 'object' && r.id !== undefined && r.id !== null && String(r.id).trim() !== '' && !String(r.id).includes('/'));
    if (valid.length !== rows.length) throw new Error(`${rows.length - valid.length} item(s) in "${col}" have no usable id.`);
    valid.forEach(r => writes.push({ path: [col, String(r.id)], data: r }));
    counts[col] = valid.length;
  }
  if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
    writes.push({ path: ['settings', 'global'], data: data.settings, merge: true });
    counts.settings = 1;
  }
  const history = data.ai_chat && data.ai_chat.history;
  if (history && typeof history === 'object' && Array.isArray(history.messages)) {
    writes.push({ path: ['ai_chat', 'history'], data: history });
    counts.ai_chat = history.messages.length;
  }
  if (writes.length === 0) throw new Error('Nothing to import in this file.');
  return { writes, counts };
}
