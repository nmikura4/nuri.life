import { useState, useEffect } from 'react';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../../../firebase';

/** Финансовые поля `settings/global`: валюта, начальные остатки, контрагенты и люди. */
export function useFinanceSettings(user) {
  const [currency, setCurrency] = useState('USD');
  const [initialCardBalanceInput, setInitialCardBalanceInput] = useState('');
  const [initialCashBalanceInput, setInitialCashBalanceInput] = useState('');
  const [isInitialBalanceSaved, setIsInitialBalanceSaved] = useState(false);
  const [counterparties, setCounterparties] = useState([]);
  const [persons, setPersons] = useState([]);

  useEffect(() => {
    if (!user) return;
    const unsubSettings = onSnapshot(doc(db, "users", user.uid, "settings", "global"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.currency) setCurrency(data.currency);
        if (data.counterparties) setCounterparties(data.counterparties);
        if (data.persons) setPersons(data.persons);
        if (data.initialCardBalance !== undefined) {
          setInitialCardBalanceInput(data.initialCardBalance === 0 ? '' : String(data.initialCardBalance));
        } else if (data.initialBalance !== undefined) {
          setInitialCardBalanceInput(data.initialBalance === 0 ? '' : String(data.initialBalance));
        }
        if (data.initialCashBalance !== undefined) {
          setInitialCashBalanceInput(data.initialCashBalance === 0 ? '' : String(data.initialCashBalance));
        }
      }
    });
    return () => unsubSettings();
  }, [user]);

  const syncFinanceSettings = async (updates) => {
    await setDoc(doc(db, "users", user.uid, "settings", "global"), updates, { merge: true });
  };

  // Отрицательные и пустые значения сохраняются как 0; initialBalance — сумма, для старого кода
  const handleSaveInitialBalances = async () => {
    const parsedCard = parseFloat(initialCardBalanceInput);
    const validCard = isNaN(parsedCard) ? 0 : Math.max(0, parsedCard);
    const parsedCash = parseFloat(initialCashBalanceInput);
    const validCash = isNaN(parsedCash) ? 0 : Math.max(0, parsedCash);
    await syncFinanceSettings({ 
      initialCardBalance: validCard,
      initialCashBalance: validCash,
      initialBalance: validCard + validCash
    });
    setInitialCardBalanceInput(validCard === 0 ? '' : String(validCard));
    setInitialCashBalanceInput(validCash === 0 ? '' : String(validCash));
    setIsInitialBalanceSaved(true);
    setTimeout(() => setIsInitialBalanceSaved(false), 2000);
  };

  const handleCurrencyChange = async (val) => {
    await setDoc(doc(db, "users", user.uid, "settings", "global"), { currency: val }, { merge: true });
  };

  const handleRenameCounterparty = (oldName, newName) => {
    if (counterparties.includes(newName)) return;
    const updated = counterparties.map(p => p === oldName ? newName : p);
    syncFinanceSettings({ counterparties: updated });
  };

  const handleDeleteCounterparty = (name) => {
    const updated = counterparties.filter(p => p !== name);
    syncFinanceSettings({ counterparties: updated });
  };

  const handleRenamePerson = (oldName, newName) => {
    if (persons.includes(newName)) return;
    const updated = persons.map(p => p === oldName ? newName : p);
    syncFinanceSettings({ persons: updated });
  };

  const handleDeletePerson = (name) => {
    const updated = persons.filter(p => p !== name);
    syncFinanceSettings({ persons: updated });
  };

  return {
    currency, handleCurrencyChange,
    initialCardBalanceInput, setInitialCardBalanceInput,
    initialCashBalanceInput, setInitialCashBalanceInput,
    isInitialBalanceSaved, handleSaveInitialBalances,
    counterparties, handleRenameCounterparty, handleDeleteCounterparty,
    persons, handleRenamePerson, handleDeletePerson,
    syncFinanceSettings,
  };
}
