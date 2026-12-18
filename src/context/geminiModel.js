import { GoogleGenerativeAI } from '@google/generative-ai';

export function createGeminiModel(apiKey, contextStr) {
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

  return genAI.getGenerativeModel({
    model: "gemini-3.8-flash",
    tools,
    systemInstruction: "You are an AI Coach and psychologist embedded within a personal planner app (nuri.life). Your goal is to help the user brainstorm ideas, resolve problems, and organize their life. Be concise, empathetic, and highly actionable. If the user comes up with a concrete action, you MUST use the 'createTask' tool to add it to their planner. If the user wants to save an insight or write down thoughts, use the 'createNote' tool. Always inform the user when you create a task or note.\n\n" + contextStr
  });
}
