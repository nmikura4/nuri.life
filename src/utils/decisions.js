const string = (value) => typeof value === 'string' ? value : '';

function timestamp(value) {
  if (!Number.isInteger(value?.seconds) || Math.abs(value.seconds) > 253402300799 ||
      !Number.isInteger(value.nanoseconds) || value.nanoseconds < 0 || value.nanoseconds >= 1e9) return null;
  return value;
}

function compareTime(a, b) {
  if (!a || !b) return Number(!a) - Number(!b);
  return a.seconds - b.seconds || a.nanoseconds - b.nanoseconds;
}

export function canReturnDecision(data) {
  if (data?.answer == null) return false;
  if (data.takenAt == null) return true;
  const answered = timestamp(data.answer.at), taken = timestamp(data.takenAt);
  return !!answered && !!taken && compareTime(taken, answered) < 0;
}

function parseDecision(id, data) {
  if (!data || data.closed === true || !['question', 'todo'].includes(data.kind) || !string(data.title).trim()) return null;
  const { kind, title } = data;
  const rawOptions = kind === 'question' && Array.isArray(data.options) ? data.options : [];
  const options = [...new Set(rawOptions.filter(value => string(value).trim()))];
  const advice = Number.isInteger(data.advice) && options.includes(rawOptions[data.advice]) ? rawOptions[data.advice] : '';
  const text = string(data.text);
  const answer = data.answer == null ? null : {
    option: string(data.answer.option),
    text: string(data.answer.text),
    at: timestamp(data.answer.at),
  };
  return {
    id, kind, title, text, options, advice, answer,
    project: string(data.project), number: string(data.number), due: string(data.due), to: string(data.to),
    order: Number.isFinite(data.order) ? data.order : Infinity,
    createdAt: timestamp(data.createdAt),
    revision: JSON.stringify([title, text, rawOptions.map(string)]),
    canReturn: canReturnDecision(data),
  };
}

export function sortDecisions(documents) {
  const questions = [], todos = [], resolved = [];
  for (const { id, data } of documents) {
    const item = parseDecision(id, data);
    if (!item) continue;
    const group = item.answer ? resolved : item.kind === 'question' ? questions : todos;
    group.push(item);
  }
  const byId = (a, b) => a.id < b.id ? -1 : Number(a.id > b.id);
  const byOrder = (a, b) => a.order - b.order || compareTime(a.createdAt, b.createdAt) || byId(a, b);
  questions.sort(byOrder);
  todos.sort(byOrder);
  resolved.sort((a, b) => Number(!a.answer.at) - Number(!b.answer.at) ||
    compareTime(b.answer.at, a.answer.at) || byId(a, b));
  return { questions, todos, resolved };
}

export function decisionDate(at) {
  if (!at) return '';
  const date = new Date(at.seconds * 1000);
  const twoDigits = (value) => String(value).padStart(2, '0');
  return `${twoDigits(date.getDate())}.${twoDigits(date.getMonth() + 1)}`;
}

export function decisionTextParts(text) {
  return text.split(/(\s+)/).flatMap(part => {
    const match = part.match(/^([([{]*)(https:\/\/[^<>"']+)$/i);
    if (!match) return [{ text: part }];
    const [, prefix, address] = match;
    const withoutPunctuation = address.replace(/[.,!?:;]+$/, '');
    const href = prefix.endsWith('(') ? withoutPunctuation.replace(/\)$/, '') : withoutPunctuation;
    try {
      const url = new URL(href);
      return [{ text: prefix }, { text: href, href: url.href }, { text: address.slice(href.length) }];
    } catch {
      return [{ text: part }];
    }
  });
}
