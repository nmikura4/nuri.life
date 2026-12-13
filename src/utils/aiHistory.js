// Сколько последних сообщений истории уходит в Gemini вместе с новым (аудит F06): старые разговоры не отправляются
export const HISTORY_SENT_TO_MODEL = 20;

/** Последние сообщения для модели; история для Gemini должна начинаться с сообщения пользователя. */
export function historyForModel(messages, limit = HISTORY_SENT_TO_MODEL) {
  const recent = (Array.isArray(messages) ? messages : []).filter(m => m && typeof m.text === 'string').slice(-limit);
  const firstUser = recent.findIndex(m => m.role !== 'model');
  return firstUser === -1 ? [] : recent.slice(firstUser);
}

/** История в формате Gemini (role 'user' | 'model', parts) из последних сообщений. */
export function geminiHistory(messages, limit = HISTORY_SENT_TO_MODEL) {
  return historyForModel(messages, limit).map(msg => ({
    role: msg.role === 'model' ? 'model' : 'user',
    parts: [{ text: msg.text }],
  }));
}
