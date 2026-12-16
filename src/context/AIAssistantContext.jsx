import { useState, useEffect, useEffectEvent, useRef } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { useChangedDuringRender } from '../hooks/useChangedDuringRender';
import { collection, getDocs, doc, setDoc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

import { AIAssistantContext } from './useAIAssistant';
import { useConfirm } from '../hooks/useConfirm';
import { geminiHistory } from '../utils/aiHistory';
import { localDateStr } from '../utils/localDate';
import { tr } from '../i18n';

export const AIAssistantProvider = ({ children, apiKey, user, onSaveTask, onSaveNote }) => {
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  // Модель, а не сессия: сессия Gemini копит историю сама, поэтому чат открывается заново
  // перед каждым сообщением с последними HISTORY_SENT_TO_MODEL сообщениями (N42)
  const [chatModel, setChatModel] = useState(null);
  const confirm = useConfirm();
  // Поколение чата: «Очистить» увеличивает его, и поздние ответы и записи старого поколения отбрасываются (аудит F16)
  const generation = useRef(0);
  // Записи истории идут строго по очереди, чтобы старая запись не легла поверх очистки
  const saveQueue = useRef(Promise.resolve());

  // Ключ удалили — старая сессия больше не должна работать
  const keyChanged = useChangedDuringRender([apiKey]);
  if (keyChanged && !apiKey && chatModel) setChatModel(null);

  // Собирает сессию чата и загружает историю; состояние не трогает — его выставляет applySession
  const buildSession = async () => {
    if (!apiKey) return null;
    let loadedHistory = null;
    
    try {
      let contextStr = "No context available.";
      let chatHistory = [];
      
      if (user) {
        // Load chat history
        try {
          const historySnap = await getDoc(doc(db, "users", user.uid, "ai_chat", "history"));
          if (historySnap.exists()) {
            chatHistory = historySnap.data().messages || [];
            loadedHistory = chatHistory;
          }
        } catch(e) { console.error("Error loading chat history:", e); }

        // Сводка для модели — только количества задач и привычек; траты и тексты не отправляются (аудит F06)
        try {
          const tasksSnap = await getDocs(collection(db, "users", user.uid, "tasks"));
          const tasks = tasksSnap.docs.map(d => d.data());
          const pendingTasks = tasks.filter(t => t.status !== 'done').length;
          const todayStr = localDateStr();
          const dueToday = tasks.filter(t => t.status !== 'done' && t.deadline === todayStr).length;
          
          const habitsSnap = await getDocs(collection(db, "users", user.uid, "habits"));
          const habits = habitsSnap.docs.map(d => d.data());
          const activeHabits = habits.filter(h => !h.archived).length;


          contextStr = `Current User Context:\n- Pending Tasks: ${pendingTasks} (Due today: ${dueToday})\n- Active Habits: ${activeHabits}`;
        } catch(e) { console.error("Error loading context:", e); }
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const tools = [
        {
          functionDeclarations: [
            {
              name: "createTask",
              description: "Creates a new task in the user's planner.",
              parameters: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING", description: "The title of the task" },
                  description: { type: "STRING", description: "Details or description of the task" },
                  priority: { type: "STRING", description: "Priority of the task: 'low', 'medium', or 'high'" },
                  deadline: { type: "STRING", description: "Deadline in YYYY-MM-DD format, or null if no deadline" }
                },
                required: ["title"]
              }
            },
            {
              name: "createNote",
              description: "Creates a new note for the user.",
              parameters: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING", description: "The title of the note" },
                  content: { type: "STRING", description: "The main text content of the note" }
                },
                required: ["title", "content"]
              }
            }
          ]
        }
      ];

      const model = genAI.getGenerativeModel({
        model: "gemini-3.8-flash",
        tools,
        systemInstruction: "You are an AI Coach and psychologist embedded within a personal planner app (nuri.life). Your goal is to help the user brainstorm ideas, resolve problems, and organize their life. Be concise, empathetic, and highly actionable. If the user comes up with a concrete action, you MUST use the 'createTask' tool to add it to their planner. If the user wants to save an insight or write down thoughts, use the 'createNote' tool. Always inform the user when you create a task or note.\n\n" + contextStr
      });

      return { model, history: loadedHistory };
    } catch (error) {
      console.error("Error initializing Gemini:", error);
      return null;
    }
  };

  const applySession = (result) => {
    if (!result) return;
    if (result.history) setMessages(result.history);
    setChatModel(result.model);
  };

  const initSession = () => buildSession().then(applySession);

  // Пересоздание сессии чата при смене ключа или пользователя
  // (ответ для старого пользователя/ключа, пришедший позже нового, отбрасывается)
  const startBuild = useEffectEvent(() => buildSession());
  const onSessionReady = useEffectEvent((result) => applySession(result));

  useEffect(() => {
    let cancelled = false;
    startBuild().then(result => { if (!cancelled) onSessionReady(result); });
    return () => { cancelled = true; };
  }, [apiKey, user]);

  // Ставит запись истории в очередь; запись пропускается, если чат за это время очистили
  const saveHistoryToFirebase = (newMessages, gen = generation.current) => {
    if (!user) return saveQueue.current;
    saveQueue.current = saveQueue.current.then(async () => {
      if (gen !== generation.current) return;
      try {
        await setDoc(doc(db, "users", user.uid, "ai_chat", "history"), { messages: newMessages }, { merge: true });
      } catch(e) { console.error("Error saving chat history", e); }
    });
    return saveQueue.current;
  };

  // Модель предлагает создать задачу или заметку — создаётся только после подтверждения (аудит F15)
  const confirmAction = (what, title) =>
    confirm ? confirm(tr(what === 'task' ? 'AI Coach wants to create a task: "{title}". Create it?' : 'AI Coach wants to create a note: "{title}". Create it?', { title: String(title || '').slice(0, 120) })) : Promise.resolve(false);
  const cleanText = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

  const sendMessage = async (text) => {
    if (!chatModel) {
      setMessages(prev => [...prev, { role: 'user', text }, { role: 'model', text: tr('Please configure a valid API key in Settings.') }]);
      return;
    }

    const gen = generation.current;
    try {
      setIsTyping(true);
      const prevMessages = [...messages, { role: 'user', text }];
      setMessages(prevMessages);
      saveHistoryToFirebase(prevMessages, gen);
      
      // Новый чат на каждое сообщение: модели уходят только последние сообщения истории (N42);
      // ответы на вызовы функций идут в этот же чат, в пределах одного хода
      const chatSession = chatModel.startChat({ history: geminiHistory(messages) });
      const result = await chatSession.sendMessage(text);
      const response = await result.response;
      
      const functionCalls = response.functionCalls();
      if (functionCalls && functionCalls.length > 0) {
        let functionResponses = [];
        
        for (const call of functionCalls) {
          try {
            const args = call.args || {};
            if (call.name === 'createTask' || call.name === 'createNote') {
              const what = call.name === 'createTask' ? 'task' : 'note';
              if (gen !== generation.current || !cleanText(args.title, 200).trim() || !(await confirmAction(what, args.title))) {
                functionResponses.push({
                  functionResponse: { name: call.name, response: { status: 'cancelled', message: `The user did not confirm creating this ${what}.` } }
                });
                continue;
              }
            }
            if (call.name === 'createTask') {
              if (onSaveTask) {
                // Формат как у формы задачи (N45): desc, статус и createdAt (число) ставит handleSaveTask
                const taskData = {
                  title: cleanText(args.title, 200),
                  desc: cleanText(args.description, 5000),
                  priority: ['low', 'medium', 'high'].includes(args.priority) ? args.priority : 'medium',
                  deadline: /^\d{4}-\d{2}-\d{2}$/.test(args.deadline || '') ? args.deadline : null,
                };
                if (await onSaveTask(taskData) !== true) throw new Error('The task was not saved');
                functionResponses.push({
                  functionResponse: {
                    name: 'createTask',
                    response: { status: 'success', message: 'Task created successfully' }
                  }
                });
              }
            } else if (call.name === 'createNote') {
              if (onSaveNote) {
                const noteData = {
                  title: cleanText(args.title, 200),
                  content: cleanText(args.content, 20000),
                  updatedAt: new Date().toISOString(),
                  color: 'default'
                };
                if (await onSaveNote(noteData) !== true) throw new Error('The note was not saved');
                functionResponses.push({
                  functionResponse: {
                    name: 'createNote',
                    response: { status: 'success', message: 'Note created successfully' }
                  }
                });
              }
            }
          } catch (e) {
            functionResponses.push({
              functionResponse: {
                name: call.name,
                response: { status: 'error', message: e.message }
              }
            });
          }
        }
        
        const finalResult = await chatSession.sendMessage(functionResponses);
        if (gen !== generation.current) return;
        const finalResponseText = finalResult.response.text();
        const newMsgs = [...prevMessages, { role: 'model', text: finalResponseText }];
        setMessages(newMsgs);
        saveHistoryToFirebase(newMsgs, gen);
      } else {
        if (gen !== generation.current) return;
        const responseText = response.text();
        const newMsgs = [...prevMessages, { role: 'model', text: responseText }];
        setMessages(newMsgs);
        saveHistoryToFirebase(newMsgs, gen);
      }
    } catch (error) {
      console.error("Chat error:", error);
      if (gen !== generation.current) return;
      setMessages(prev => [...prev, { role: 'model', text: tr('An error occurred while contacting AI.') }]);
    } finally {
      if (gen === generation.current) setIsTyping(false);
    }
  };

  // Очистка: новое поколение чата, пустая история записывается после всех прежних записей,
  // и только потом создаётся новая сессия
  const clearChat = async () => {
    generation.current += 1;
    setMessages([]);
    setIsTyping(false);
    await saveHistoryToFirebase([], generation.current);
    initSession();
  };

  return (
    <AIAssistantContext.Provider value={{ messages, isTyping, sendMessage, clearChat, apiKey }}>
      {children}
    </AIAssistantContext.Provider>
  );
};
