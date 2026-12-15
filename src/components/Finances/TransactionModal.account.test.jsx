// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

vi.mock('../UI/FileUploader', () => ({ default: () => null }));
import TransactionModal from './TransactionModal';

// N63: подсказки новой операции (контрагент, категория, дата) принадлежат аккаунту и другому не достаются
const categories = [{ id: 'c1', name: 'Home', type: 'expense' }];
const SECRET = 'Контрагент-А';

const openNew = (uid) => render(<TransactionModal isOpen uid={uid} onClose={vi.fn()} transaction={null} onSave={vi.fn().mockResolvedValue(true)} categories={categories} />);
const counterparty = () => document.querySelector('input[name=counterparty]').value;
const addAs = async (uid, name) => {
  const { unmount } = openNew(uid);
  fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '5' } });
  fireEvent.change(document.querySelector('input[name=counterparty]'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Transaction' }));
  await waitFor(() => expect(JSON.stringify({ ...localStorage, ...sessionStorage })).toContain(name));
  unmount();
};
const allText = (storage) => JSON.stringify({ ...storage });

describe('TransactionModal: подсказки привязаны к аккаунту (N63)', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  afterEach(cleanup);

  it('B не видит контрагента A; A свою подсказку видит', async () => {
    await addAs('uA', SECRET);
    openNew('uB');
    expect(counterparty()).toBe('');
    cleanup();
    openNew('uA');
    expect(counterparty()).toBe(SECRET);
  });

  it('старые общие ключи не читаются', () => {
    localStorage.setItem('lastTxCounterparty', 'Старый-общий');
    openNew('uB');
    expect(counterparty()).toBe('');
  });

  it('временная сессия (без «Remember me»): подсказка не попадает в localStorage, но в этой вкладке работает', async () => {
    sessionStorage.setItem('nuri_session_only', '1');
    await addAs('uA', SECRET);
    expect(allText(localStorage)).not.toContain(SECRET);
    openNew('uA');
    expect(counterparty()).toBe(SECRET);
  });

  it('без uid подсказки не пишутся и не читаются', async () => {
    const { unmount } = openNew(undefined);
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '5' } });
    fireEvent.change(document.querySelector('input[name=counterparty]'), { target: { value: SECRET } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Transaction' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add Transaction' }).disabled).toBe(false));
    unmount();
    expect(allText(localStorage) + allText(sessionStorage)).not.toContain(SECRET);
  });
});
