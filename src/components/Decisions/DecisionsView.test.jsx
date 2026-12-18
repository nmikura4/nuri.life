// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import DecisionsView from './DecisionsView';
import { setLanguage } from '../../i18n';

const firebase = vi.hoisted(() => ({
  onSnapshot: vi.fn(), updateDoc: vi.fn(), stored: vi.fn(), transactionUpdate: vi.fn(), unsubscribe: vi.fn(),
  user: { uid: 'test-owner' },
}));

vi.mock('../../firebase', () => ({ db: {}, auth: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_, ...path) => path.join('/'),
  doc: (_, ...path) => path.join('/'),
  onSnapshot: firebase.onSnapshot,
  updateDoc: firebase.updateDoc,
  runTransaction: (_, run) => run({
    get: async ref => ({ data: () => firebase.stored(ref) }), update: firebase.transactionUpdate,
  }),
  serverTimestamp: () => 'timestamp sentinel',
  deleteField: () => 'delete sentinel',
}));
vi.mock('../../hooks/useUserData', () => ({
  useUserData: () => ({ user: firebase.user, tasks: [], statuses: [] }),
}));
vi.mock('../../hooks/useDataActions', () => ({ useDataActions: () => ({}) }));
vi.mock('../../context/AIAssistantContext', () => ({ AIAssistantProvider: ({ children }) => children }));
vi.mock('../Tasks/TasksHub', () => ({ default: () => <div>Guest tasks</div> }));

const owner = { uid: 'test-owner' };
const question = (id, order, extra = {}) => ({ id, kind: 'question', title: `Question ${id}`, order, ...extra });
const todo = (id, order, extra = {}) => ({ id, kind: 'todo', title: `Todo ${id}`, order, ...extra });
const at = (seconds) => ({ seconds, nanoseconds: 0 });
const emit = (items, pendingId) => act(() => firebase.onSnapshot.mock.lastCall[2]({
  docs: items.map(item => ({ id: item.id, data: () => item, metadata: { hasPendingWrites: item.id === pendingId } })),
}));
const show = (items) => {
  render(<DecisionsView user={owner} />);
  emit(items);
};

beforeEach(() => {
  setLanguage('en');
  firebase.onSnapshot.mockReset().mockReturnValue(firebase.unsubscribe);
  firebase.updateDoc.mockReset().mockResolvedValue(undefined);
  firebase.stored.mockReset();
  firebase.transactionUpdate.mockReset();
  firebase.user = owner;
});

afterEach(cleanup);

describe('DecisionsView', () => {
  it('shows five main questions, expands the rest, and promotes the next question after an answer', async () => {
    const items = [7, 3, 6, 2, 4, 1, 5].map(n => question(n, n, { options: ['Yes'] }));
    show([...items, todo('T', 0)]);
    const names = () => within(screen.getByRole('region', { name: /Main questions/ })).getAllByRole('heading', { level: 3 }).map(node => node.textContent);
    const expected = ['Question 1', 'Question 2', 'Question 3', 'Question 4', 'Question 5'];
    expect(names()).toEqual(expected);
    expect(screen.getByText('Waiting for your answer: 7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show 2 more' }));
    expect(names()).toEqual([...expected, 'Question 6', 'Question 7']);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
    const row = within(screen.getByRole('article', { name: 'Question 1' }));
    fireEvent.click(row.getByRole('button', { name: 'Yes' }));
    fireEvent.click(row.getByRole('button', { name: 'Send answer' }));
    await waitFor(() => expect(firebase.updateDoc).toHaveBeenCalledTimes(1));
    emit(items.map(item => item.id === 1 ? { ...item, answer: { option: 'Yes', at: at(39) } } : item));
    expect(names()).toEqual([...expected.slice(1), 'Question 6']);
    expect(screen.getByText('Waiting for your answer: 6')).toBeTruthy();
  });

  it('sends only from the button and keeps the draft on failure and during live updates', async () => {
    const item = question('A', 1, { options: ['Yes', 'No'], to: 'Assistant', advice: 0 });
    const rest = [2, 3, 4, 5, 6].map(n => question(n, n));
    show([item, ...rest]);
    let reject;
    firebase.updateDoc.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    const row = () => within(screen.getByRole('article', { name: 'Question A' }));
    const field = () => row().getByRole('textbox', { name: 'Own answer…' });
    const choice = () => row().getByRole('button', { name: /Yes/ });
    fireEvent.click(choice());
    expect(choice().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(choice());
    expect(choice().getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(choice());
    fireEvent.change(field(), { target: { value: 'Next week' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(firebase.updateDoc).not.toHaveBeenCalled();
    expect(row().getByText('Will go to: Assistant')).toBeTruthy();
    emit([item, { ...rest[0], title: 'Changed neighbor' }, ...rest.slice(1)]);
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 more' }));
    expect(choice().getAttribute('aria-pressed')).toBe('true');

    const send = row().getByRole('button', { name: 'Send answer' });
    fireEvent.click(send);
    expect(send.disabled).toBe(true);
    expect(firebase.updateDoc).toHaveBeenCalledWith('users/test-owner/decisions/A', {
      answer: { option: 'Yes', text: 'Next week', at: 'timestamp sentinel' },
    });
    emit([{ ...item, answer: { option: 'Yes', text: 'Next week', at: null } }, ...rest], item.id);
    expect(row().getByRole('button', { name: 'Send answer' }).disabled).toBe(true);
    await act(async () => reject(new Error('offline')));
    emit([item, ...rest]);
    expect(row().getByRole('alert').textContent).toBe('Could not save the answer.');
    expect(field().value).toBe('Next week');
    for (const changed of [{ title: 'Updated title' }, { text: 'Updated text' }, { options: ['No', 'Yes'] }]) {
      const fresh = { ...item, ...changed };
      emit([fresh, ...rest]);
      const updated = within(screen.getByRole('article', { name: fresh.title }));
      const yes = updated.getByRole('button', { name: /Yes/ });
      expect(yes.getAttribute('aria-pressed')).toBe('false');
      expect(updated.getByRole('textbox').value).toBe('Next week');
      fireEvent.click(yes);
    }
  });

  it('allows return until taken and shows the latest three resolved items', async () => {
    const result = (id, time, takenAt) => question(id, 0, { answer: { option: 'Yes', text: 'At noon', at: at(time) }, takenAt });
    const items = [result('A', 60), result('B', 50, at(40)), result('C', 40, at(40)), result('D', 30, at(32))];
    show(items);
    expect(screen.getByText('Nothing to decide right now')).toBeTruthy();
    expect(screen.getAllByText('Yes - At noon')).toHaveLength(3);
    expect(screen.queryByText('Question D')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Return to open' })).toHaveLength(2);
    emit([result('A', 60, at(61)), ...items.slice(1)]);
    firebase.stored.mockReturnValue(items[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Return to open' }));
    await waitFor(() => expect(firebase.transactionUpdate).toHaveBeenCalledWith('users/test-owner/decisions/B', { answer: 'delete sentinel' }));
    emit([result('A', 60, at(61)), question('B', 0), ...items.slice(2)]);
    expect(screen.getByRole('article', { name: 'Question B' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Return to open' })).toBeNull();
  });

  it('does not return an answer that was taken while the screen was out of date', async () => {
    const item = question('A', 0, { answer: { option: 'Yes', at: at(60) } });
    show([item]);
    firebase.stored.mockReturnValue({ ...item, takenAt: at(61) });
    fireEvent.click(screen.getByRole('button', { name: 'Return to open' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Could not return the item.');
    expect(firebase.transactionUpdate).not.toHaveBeenCalled();
  });

  it('expands todos, only links https, and marks a todo done with one write', async () => {
    show([todo('A', 1, { project: 'Garden', text: 'See https://example.test/details. javascript:alert(1)' }),
      ...[2, 3, 4, 5, 6].map(n => todo(n, n))]);
    expect(screen.queryByText('Todo 6')).toBeNull();
    expect(screen.getByRole('heading', { name: 'To do 6' })).toBeTruthy();
    const row = within(screen.getByRole('article', { name: 'Todo A' }));
    const link = row.getByRole('link');
    expect([link.href, link.target, link.rel]).toEqual(['https://example.test/details', '_blank', 'noopener noreferrer']);
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 more' }));
    expect(screen.getByText('Todo 6')).toBeTruthy();
    await act(async () => fireEvent.click(row.getByRole('button', { name: 'Done' })));
    expect(firebase.updateDoc).toHaveBeenCalledWith('users/test-owner/decisions/A', {
      answer: { option: 'done', text: '', at: 'timestamp sentinel' },
    });
  });

  it('shows loading and read errors, and tolerates bad documents', () => {
    render(<DecisionsView user={owner} />);
    expect(screen.getByRole('status').textContent).toBe('Loading…');
    emit([question('bad', 1, { kind: 'other' }), question('bad2', 2, { title: '' }),
      question('safe', 3, { options: 42, advice: 45 }), question('pending', 4, { answer: { at: null } })]);
    expect(screen.getByRole('textbox', { name: 'Your answer…' }).maxLength).toBe(2000);
    expect(screen.getByText('Question pending')).toBeTruthy();
    act(() => firebase.onSnapshot.mock.lastCall[3](new Error('read')));
    expect(screen.getByRole('alert').textContent).toBe('Could not load decisions.');
  });

  it.each([360, 1440])('places Decisions after Tasks for the owner at width %i', async width => {
    window.innerWidth = width;
    render(<MemoryRouter initialEntries={['/decisions']}><App /></MemoryRouter>);
    const links = screen.getAllByRole('link');
    const taskIndex = links.findIndex(link => link.getAttribute('href') === '/tasks');
    expect(links[taskIndex + 1].getAttribute('href')).toBe('/decisions');
    if (width === 360) {
      const menu = within(document.querySelector('.sidebar-mobile'));
      expect(menu.getAllByRole('link')).toHaveLength(6);
      expect(menu.getByRole('button', { name: 'More' })).toBeTruthy();
    }
    await waitFor(() => expect(firebase.onSnapshot).toHaveBeenCalledWith('users/test-owner/decisions',
      { includeMetadataChanges: true }, expect.any(Function), expect.any(Function)));
  });

  it.each([360, 1440])('gives a guest no link, page or Firestore subscription at width %i', async width => {
    window.innerWidth = width;
    firebase.user = { ...owner, guest: { access: { tasks: 'view' } } };
    render(<MemoryRouter initialEntries={['/decisions']}><App /></MemoryRouter>);
    expect(await screen.findByText('Guest tasks')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Decisions' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Decisions' })).toBeNull();
    expect(firebase.onSnapshot).not.toHaveBeenCalled();
  });
});
