// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { onSnapshot } from 'firebase/firestore';
import App from './App';

vi.mock('./firebase', () => ({ db: {}, auth: {}, storage: {}, googleProvider: {} }));
vi.mock('firebase/firestore', () => ({ onSnapshot: vi.fn() }));
vi.mock('./hooks/useUserData', () => ({
  useUserData: () => ({
    user: { uid: 'owner-test', guest: { access: { notes: 'view' } } },
    tasks: [], statuses: [], projects: [], priorities: [], notes: [], look: 'new', dashboard: {},
  }),
}));
vi.mock('./hooks/useDataActions', () => ({ useDataActions: () => ({}) }));
vi.mock('./context/AIAssistantContext', () => ({ AIAssistantProvider: ({ children }) => children }));
vi.mock('./components/Notes/NotesView', () => ({ default: () => <h1>Guest notes</h1> }));
vi.mock('./components/Dashboard/TaskModal', () => ({ default: () => null }));

afterEach(cleanup);

it('redirects a guest from /day and never starts any Day subscriptions', async () => {
  render(<MemoryRouter initialEntries={['/day']}><App /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Guest notes' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Day' })).toBeNull();
  expect(onSnapshot).not.toHaveBeenCalled();
});
