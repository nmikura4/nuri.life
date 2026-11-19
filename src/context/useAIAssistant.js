import { createContext, useContext } from 'react';

export const AIAssistantContext = createContext();

export const useAIAssistant = () => useContext(AIAssistantContext);
