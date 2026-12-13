// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// N42: в Gemini с каждым запросом уходит не больше 20 последних сообщений истории,
// а не всё, что накопилось в сессии с момента открытия
const sentHistoryLengths = [];
vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return {
        // Как настоящий ChatSession: история копится внутри сессии
        startChat({ history }) {
          const own = [...history];
          return {
            sendMessage: async (text) => {
              sentHistoryLengths.push(own.length);
              own.push({ role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: 'ok' }] });
              return { response: Promise.resolve({ functionCalls: () => [], text: () => 'ok' }) };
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

import { AIAssistantProvider } from './AIAssistantContext';
import { useAIAssistant } from './useAIAssistant';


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
