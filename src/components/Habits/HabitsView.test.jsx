// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

// N52: удаление привычки и отметка дня - ошибка видна; отметка пишет только свой день
const setDoc = vi.fn();
const updateDoc = vi.fn();
const deleteDoc = vi.fn();
vi.mock('firebase/firestore', () => ({
  collection: (...p) => p.slice(1).join('/'),
  doc: (...p) => p.slice(1).join('/'),
  onSnapshot: (ref, cb) => {
    cb({ docs: [{ id: 'h1', data: () => ({ name: 'Бег', frequency: 'daily', logs: { '2000-01-01': true } }) }] });
    return () => {};
  },
  setDoc: (...a) => setDoc(...a),
  updateDoc: (...a) => updateDoc(...a),
  deleteDoc: (...a) => deleteDoc(...a),
}));
vi.mock('firebase/auth', () => ({ onAuthStateChanged: (_a, cb) => { cb({ uid: 'u1' }); return () => {}; } }));
vi.mock('../../firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } } }));
vi.mock('./HabitsHeatmap', () => ({ default: () => null }));
vi.mock('./HabitModal', () => ({
  default: ({ isOpen, onDelete }) => isOpen ? <button onClick={() => onDelete('h1')}>delete-habit</button> : null,
}));

import HabitsView from './HabitsView';
import { AlertContext } from '../../hooks/useAlert';

const showAlert = vi.fn();
const renderView = () => render(<AlertContext.Provider value={showAlert}><HabitsView /></AlertContext.Provider>);
const dayButtons = () => {
  // кнопки дней недели - круглые; в тесте берём первую
  const buttons = screen.getAllByRole('button').filter(b => b.style.borderRadius === '50%');
  expect(buttons.length).toBe(7);
  return buttons;
};

beforeEach(() => {
  [setDoc, updateDoc, deleteDoc, showAlert].forEach(f => f.mockReset());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.alert = vi.fn();
});
afterEach(cleanup);

describe('HabitsView (N52)', () => {
  it('удаление не прошло - сообщение в окне сайта, не alert браузера', async () => {
    deleteDoc.mockRejectedValue(new Error('permission-denied'));
    renderView();
    fireEvent.click(screen.getByText('Бег'));
    fireEvent.click(await screen.findByText('delete-habit'));
    await waitFor(() => expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('habit was not deleted')));
    expect(window.alert).not.toHaveBeenCalled();
  });

  it('отметка дня пишет только этот день, не привычку целиком', async () => {
    updateDoc.mockResolvedValue();
    renderView();
    fireEvent.click(dayButtons()[0]);
    await waitFor(() => expect(updateDoc).toHaveBeenCalledTimes(1));
    const [path, data] = updateDoc.mock.calls[0];
    expect(path).toBe('users/u1/habits/h1');
    expect(Object.keys(data)).toHaveLength(1);
    expect(Object.keys(data)[0]).toMatch(/^logs\.\d{4}-\d{2}-\d{2}$/);
    expect(Object.values(data)[0]).toBe(true);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('отметка не записалась - сообщение', async () => {
    updateDoc.mockRejectedValue(new Error('offline'));
    renderView();
    fireEvent.click(dayButtons()[0]);
    await waitFor(() => expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('mark was not saved')));
  });
});
