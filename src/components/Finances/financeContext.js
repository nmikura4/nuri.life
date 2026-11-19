import { createContext, useContext } from 'react';

export const FinanceContext = createContext();

export const useFinance = () => useContext(FinanceContext);
