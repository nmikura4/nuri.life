// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const fb = vi.hoisted(() => ({
  signInWithEmailAndPassword: vi.fn(), signInWithPopup: vi.fn(), sendPasswordResetEmail: vi.fn(),
  setPersistence: vi.fn(), browserLocalPersistence: 'local', browserSessionPersistence: 'session',
}));
vi.mock('firebase/auth', () => fb);
vi.mock('../../firebase', () => ({ auth: { name: 'auth' }, googleProvider: { name: 'google' } }));

import AuthView from './AuthView';

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

// N75: только вход; постороннему аккаунт не создаётся
describe('AuthView', () => {
  it('регистрации на экране нет', () => {
    render(<AuthView />);
    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeTruthy();
    expect(screen.queryByText(/create a new account|sign up|already have an account/i)).toBeNull();
  });

  it('вход по почте вызывает только signIn', async () => {
    render(<AuthView />);
    fireEvent.change(screen.getByPlaceholderText('info@nuri.life'), { target: { value: 'a@b.example' } });
    fireEvent.change(screen.getByPlaceholderText('Enter Password'), { target: { value: 'secret-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    await vi.waitFor(() => expect(fb.signInWithEmailAndPassword).toHaveBeenCalledWith({ name: 'auth' }, 'a@b.example', 'secret-1'));
  });

  it('новый человек через Google видит, что доступа нет', async () => {
    fb.signInWithPopup.mockRejectedValue({ code: 'auth/admin-restricted-operation', message: 'restricted' });
    render(<AuthView />);
    fireEvent.click(screen.getByRole('button', { name: 'G' }));
    expect(await screen.findByText('This account has no access.')).toBeTruthy();
  });
});
