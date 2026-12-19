// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { setDoc } from 'firebase/firestore';
import { flushSync } from 'react-dom';

// N63: аватар и следы аккаунта в браузере не достаются следующему аккаунту
let authCb;
const settingsCbs = {};
vi.mock('firebase/auth', () => ({ onAuthStateChanged: (_a, cb) => { authCb = cb; return () => {}; } }));
vi.mock('firebase/firestore', () => ({
  collection: (...p) => p.slice(1).join('/'),
  doc: (...p) => p.slice(1).join('/'),
  setDoc: vi.fn(async () => {}),
  onSnapshot: (ref, cb) => { settingsCbs[ref] = cb; return () => {}; },
}));
vi.mock('../firebase', () => ({ db: {}, auth: {} }));
vi.mock('../utils/access', async (orig) => ({ ...await orig(), isOwnerUid: async (uid) => uid !== 'guest' }));
import { useUserData } from './useUserData';

const AVA = 'data:image/png;base64,AVATAR-A';
const signIn = (uid) => act(async () => { authCb(uid ? { uid } : null); });
const settings = (uid, data) => act(() => { settingsCbs[`users/${uid}/settings/global`]({ exists: () => true, data: () => data }); });
const text = (storage) => JSON.stringify({ ...storage });

describe('useUserData: следы прошлого аккаунта (N63)', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  afterEach(cleanup);

  it('у B в настройках нет поля avatarUrl - аватар A не показывается ни сразу, ни после ответа базы', async () => {
    const { result } = renderHook(() => useUserData());
    await signIn('uA');
    settings('uA', { avatarUrl: AVA });
    expect(result.current.avatarUrl).toBe(AVA);
    await signIn('uB');
    expect(result.current.avatarUrl).toBeNull();
    settings('uB', { theme: 'light' });
    expect(result.current.avatarUrl).toBeNull();
  });

  it('новая вкладка: аватар A из браузера не подставляется B, а самому A - подставляется до ответа базы', async () => {
    const first = renderHook(() => useUserData());
    await signIn('uA');
    settings('uA', { avatarUrl: AVA });
    first.unmount();

    const asA = renderHook(() => useUserData());
    await signIn('uA');
    expect(asA.result.current.avatarUrl).toBe(AVA);
    asA.unmount();

    const asB = renderHook(() => useUserData());
    expect(asB.result.current.avatarUrl).toBeNull();
    await signIn('uB');
    expect(asB.result.current.avatarUrl).toBeNull();
  });

  it('сессия пропала без кнопки выхода - данные аккаунта в браузере стираются, тема остаётся', async () => {
    renderHook(() => useUserData());
    await signIn('uA');
    settings('uA', { avatarUrl: AVA, theme: 'dark' });
    localStorage.setItem('nuri_note_draft:uA:new', '{"formData":{"title":"Черновик-А"}}');
    await signIn(null);
    expect(text(localStorage)).not.toContain('AVATAR-A');
    expect(text(localStorage)).not.toContain('Черновик-А');
    expect(localStorage.getItem('nuri_theme')).toBe('dark');
  });

  it('вошёл другой аккаунт - чужие данные стираются, свои остаются', async () => {
    renderHook(() => useUserData());
    await signIn('uA');
    settings('uA', { avatarUrl: AVA });
    localStorage.setItem('nuri_note_draft:uA:new', '{"formData":{"title":"Черновик-А"}}');
    localStorage.setItem('nuri_note_draft:uB:new', '{"formData":{"title":"Черновик-Б"}}');
    await signIn('uB');
    expect(text(localStorage)).not.toContain('AVATAR-A');
    expect(text(localStorage)).not.toContain('Черновик-А');
    expect(text(localStorage)).toContain('Черновик-Б');
  });

  it('старые общие ключи удаляются при входе', async () => {
    ['lastTxDate', 'lastTxType', 'lastTxCatId', 'lastTxCounterparty', 'lastTxPaymentMethod', 'nuri_avatar'].forEach(k => localStorage.setItem(k, 'старое'));
    localStorage.setItem('nuri_theme', 'dark');
    renderHook(() => useUserData());
    await signIn('uA');
    expect(text(localStorage)).not.toContain('старое');
    expect(localStorage.getItem('nuri_theme')).toBe('dark');
  });

  it('временная сессия: аватар не попадает в localStorage', async () => {
    sessionStorage.setItem('nuri_session_only', '1');
    renderHook(() => useUserData());
    await signIn('uA');
    settings('uA', { avatarUrl: AVA });
    expect(text(localStorage)).not.toContain('AVATAR-A');
  });
});

describe('useUserData: выбор вида (N81)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.classList.remove('look-classic', 'dark-theme', 'tb-body');
    vi.clearAllMocks();
    for (const ref of Object.keys(settingsCbs)) delete settingsCbs[ref];
  });
  afterEach(() => {
    cleanup();
    document.body.classList.remove('look-classic', 'dark-theme', 'tb-body');
  });

  it.each([{}, { look: 'unknown' }])('без выбора или с мусором в настройках действует прежний вид (%j)', async (data) => {
    localStorage.setItem('nuri_look', 'unknown');
    const { result } = renderHook(useUserData);
    expect(result.current.look).toBe('classic');
    await signIn('uA');
    settings('uA', { look: 'classic' });
    expect(document.body.classList.contains('look-classic')).toBe(true);
    settings('uA', data);
    expect(result.current.look).toBe('classic');
    expect(localStorage.getItem('nuri_look')).toBe('classic');
    expect(document.body.classList.contains('look-classic')).toBe(true);
  });

  it('подставляет вид до входа и сразу применяет выбор вместе с dark-theme и tb-body', async () => {
    localStorage.setItem('nuri_look', 'classic');
    localStorage.setItem('nuri_theme', 'dark');
    document.body.classList.add('tb-body');
    const { result } = renderHook(useUserData);
    expect(result.current.look).toBe('classic');
    expect(document.body.classList.contains('look-classic')).toBe(true);
    await signIn('uA');
    settings('uA', {});
    act(() => result.current.syncSettings({ look: 'classic' }));
    expect(setDoc).toHaveBeenLastCalledWith('users/uA/settings/global', { look: 'classic' }, { merge: true });
    expect(localStorage.getItem('nuri_look')).toBe('classic');
    expect([...document.body.classList]).toEqual(expect.arrayContaining(['look-classic', 'dark-theme', 'tb-body']));
    act(() => result.current.syncSettings({ look: 'new' }));
    expect(setDoc).toHaveBeenLastCalledWith('users/uA/settings/global', { look: 'new' }, { merge: true });
    expect(document.body.classList.contains('look-classic')).toBe(false);
    expect([...document.body.classList]).toEqual(expect.arrayContaining(['dark-theme', 'tb-body']));
  });

  it('применяет тему нового переключателя к body до ответа базы (N82)', async () => {
    const { result } = renderHook(useUserData);
    await signIn('uA');
    settings('uA', { theme: 'light' });

    act(() => {
      flushSync(() => result.current.syncSettings({ theme: 'dark' }, { immediateTheme: true }));
      expect(result.current.theme).toBe('dark');
      expect(document.body.classList.contains('dark-theme')).toBe(true);
    });
    expect(setDoc).toHaveBeenLastCalledWith('users/uA/settings/global', { theme: 'dark' }, { merge: true });

    act(() => result.current.syncSettings({ theme: 'light' }));
    expect(result.current.theme).toBe('dark');
    settings('uA', { theme: 'light' });
    expect(document.body.classList.contains('dark-theme')).toBe(false);
  });

  it.each([null, 'classic'])('приглашённый видит новый вид и не читает и не пишет настройки шефа (%s)', async (cached) => {
    if (cached) localStorage.setItem('nuri_look', cached);
    const { result } = renderHook(useUserData);
    await signIn('guest');
    act(() => settingsCbs['guests/guest']({
      exists: () => true, data: () => ({ owner: 'uA', access: { tasks: 'view' } }),
    }));
    expect(result.current.user.guest).toBeDefined();
    expect(result.current.look).toBe('new');
    expect(document.body.classList.contains('look-classic')).toBe(false);
    expect(settingsCbs['users/uA/settings/global']).toBeUndefined();
    act(() => result.current.syncSettings({ look: 'classic' }));
    expect(setDoc).not.toHaveBeenCalled();
    expect(localStorage.getItem('nuri_look')).toBe(cached);
  });
});
