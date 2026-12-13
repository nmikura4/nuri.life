// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

// N51: окно операции закрывается только после записи; ошибка записи видна, введённое остаётся
const setDoc = vi.fn();
vi.mock('firebase/firestore', () => ({
  collection: (...p) => p.slice(1).join('/'),
  doc: (...p) => p.slice(1).join('/'),
  onSnapshot: (ref, cb) => {
    if (ref.endsWith('/categories')) cb({ docs: [{ id: 'c1', data: () => ({ name: 'Home', type: 'expense' }) }] });
    else if (ref.endsWith('/transactions')) cb({ docs: [] });
    else cb({ exists: () => false });
    return () => {};
  },
  setDoc: (...a) => setDoc(...a),
  deleteDoc: vi.fn(),
}));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), deleteObject: vi.fn() }));
vi.mock('../../firebase', () => ({ db: {}, storage: {} }));
vi.mock('../UI/FileUploader', () => ({ default: () => null }));
vi.mock('./FinancesDashboard', () => ({ default: () => null }));
vi.mock('./TransactionsTable', async () => {
  const { useFinance } = await import('./financeContext');
  const NewButton = () => <button onClick={useFinance().openNewTransaction}>new</button>;
  return { default: NewButton };
});

import FinancesView from './FinancesView';
import { AlertContext } from '../../hooks/useAlert';
import { ConfirmContext } from '../../hooks/useConfirm';

const showAlert = vi.fn();
const openAndSave = () => {
  render(
    <AlertContext.Provider value={showAlert}>
      <ConfirmContext.Provider value={async () => true}>
        <FinancesView user={{ uid: 'u1' }} />
      </ConfirmContext.Provider>
    </AlertContext.Provider>
  );
  fireEvent.click(screen.getByText('new'));
  fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '42' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Transaction' }));
};

describe('FinancesView: сохранение операции (N51)', () => {
  beforeEach(() => { setDoc.mockReset(); showAlert.mockReset(); localStorage.clear(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(cleanup);

  it('запись не прошла - сообщение, окно открыто, сумма на месте, подсказки не запомнены', async () => {
    setDoc.mockRejectedValue(new Error('permission-denied'));
    openAndSave();
    await waitFor(() => expect(showAlert).toHaveBeenCalledWith(expect.stringContaining('transaction was not saved')));
    expect(screen.getByDisplayValue('42')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Transaction' }).disabled).toBe(false);
    expect(localStorage.getItem('lastTxCatId')).toBeNull();
  });

  it('запись прошла - окно закрыто', async () => {
    setDoc.mockResolvedValue();
    openAndSave();
    await waitFor(() => expect(screen.queryByPlaceholderText('0.00')).toBeNull());
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(showAlert).not.toHaveBeenCalled();
  });
});
