// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const loadChunk = vi.hoisted(() => vi.fn((_name, load) => load()));
vi.mock('../utils/loadChunk', () => ({ loadChunk }));

// N42: в Gemini с каждым запросом уходит не больше 20 последних сообщений истории,
// а не всё, что накопилось в сессии с момента открытия
const sentHistoryLengths = [];
const modelOptions = [];
let pendingCalls = []; // вызовы функций, которые модель вернёт на следующее сообщение
vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel(options) {
      modelOptions.push(options);
      return {
        // Как настоящий ChatSession: история копится внутри сессии
        startChat({ history }) {
          const own = [...history];
          return {
            sendMessage: async (text) => {
              if (typeof text !== 'string') return { response: { text: () => 'done' } }; // ответы функций
              sentHistoryLengths.push(own.length);
              own.push({ role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: 'ok' }] });
              const calls = pendingCalls; pendingCalls = [];
              return { response: Promise.resolve({ functionCalls: () => calls, text: () => 'ok' }) };
            },
          };
        },
      };
    }
  },
}));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(), getDocs: vi.fn(), doc: vi.fn(), setDoc: vi.fn().mockResolvedValue(), getDoc: vi.fn(),
}));
vi.mock('../firebase', () => ({ db: {} }));

import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { AIAssistantProvider } from './AIAssistantContext';
import { useAIAssistant } from './useAIAssistant';
import { ConfirmContext } from '../hooks/useConfirm';


describe('AI: история для модели (N42)', () => {
  beforeEach(() => { sentHistoryLengths.length = 0; });

  it('30 сообщений подряд - в каждый запрос уходит не больше 20 прошлых', async () => {
    const { result } = renderHook(() => useAIAssistant(), {
      wrapper: ({ children }) => <AIAssistantProvider apiKey="k" user={null}>{children}</AIAssistantProvider>,
    });
    await act(async () => {});
    for (let i = 0; i < 15; i++) {
      await act(async () => { await result.current.sendMessage(`m${i}`); });
    }
    expect(result.current.messages).toHaveLength(30);
    expect(sentHistoryLengths).toHaveLength(15);
    expect(Math.max(...sentHistoryLengths)).toBeLessThanOrEqual(20);
    expect(sentHistoryLengths.at(-1)).toBe(20);
  });
});

it('пробует загрузить Gemini при следующей отправке после ошибки чанка', async () => {
  loadChunk.mockClear().mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const { result } = renderHook(() => useAIAssistant(), {
      wrapper: ({ children }) => <AIAssistantProvider apiKey="test" user={null}>{children}</AIAssistantProvider>,
    });
    await act(async () => {});
    await act(async () => { await result.current.sendMessage('First message'); });
    expect(loadChunk).toHaveBeenCalledTimes(1);
    expect(result.current.messages.at(-1).text).toBe('An error occurred while contacting AI.');

    await act(async () => { await result.current.sendMessage('Second message'); });
    expect(loadChunk).toHaveBeenCalledTimes(2);
    expect(result.current.messages.at(-1)).toEqual({ role: 'model', text: 'ok' });

    await act(async () => { await result.current.sendMessage('Third message'); });
    expect(loadChunk).toHaveBeenCalledTimes(2);
  } finally {
    log.mockRestore();
  }
});

describe('AI: задача от модели в формате формы (N45)', () => {
  it('desc вместо description, без строкового createdAt и без жёсткого статуса todo', async () => {
    const onSaveTask = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useAIAssistant(), {
      wrapper: ({ children }) => (
        <ConfirmContext.Provider value={() => Promise.resolve(true)}>
          <AIAssistantProvider apiKey="k" user={null} onSaveTask={onSaveTask}>{children}</AIAssistantProvider>
        </ConfirmContext.Provider>
      ),
    });
    await act(async () => {});
    pendingCalls = [{ name: 'createTask', args: { title: 'Купить', description: 'молоко', priority: 'high', deadline: '2026-12-20' } }];
    await act(async () => { await result.current.sendMessage('создай задачу'); });
    expect(onSaveTask).toHaveBeenCalledTimes(1);
    const task = onSaveTask.mock.calls[0][0];
    expect(task).toEqual({ title: 'Купить', desc: 'молоко', priority: 'high', deadline: '2026-12-20' });
  });
});

it('the AI coach only reads chat history, tasks and habits and receives only task and habit counts', async () => {
  const user = { uid: 'test' };
  doc.mockClear();
  getDoc.mockClear().mockResolvedValue({ exists: () => false });
  getDocs.mockClear().mockImplementation(async (section) => ({
    docs: [{ data: () => section === 'tasks' ? { status: 'todo' } : { archived: false } }],
  }));
  collection.mockClear().mockImplementation((_db, _users, _uid, section) => section);
  const { result } = renderHook(() => useAIAssistant(), {
    wrapper: ({ children }) => <AIAssistantProvider apiKey="test" user={user}>{children}</AIAssistantProvider>,
  });
  await act(async () => {});
  await act(async () => { await result.current.sendMessage('Hello'); });
  expect(collection.mock.calls.map(([, root, uid, section]) => [root, uid, section]))
    .toEqual([['users', 'test', 'tasks'], ['users', 'test', 'habits']]);
  expect(getDocs.mock.calls).toEqual([['tasks'], ['habits']]);
  expect(getDoc).toHaveBeenCalledTimes(1);
  expect(doc.mock.calls.map(([, ...path]) => path).every(path => path.join('/') === 'users/test/ai_chat/history')).toBe(true);
  expect(modelOptions.at(-1).systemInstruction.split('Current User Context:\n')[1])
    .toBe('- Pending Tasks: 1 (Due today: 0)\n- Active Habits: 1');
});
