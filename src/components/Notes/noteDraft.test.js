// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../firebase', () => ({ auth: { currentUser: { uid: 'uA' } } }));
import { auth } from '../../firebase';
import { readNoteDraft, prepareNoteDraft, removeNoteDraft } from './noteDraft';

// N63: черновик заметки при входе без «Remember me» не остаётся на диске; при «Remember me» - как раньше (N54)
const NOTE = { type: 'text' };
const FORM = { title: 'Черновик-А', content: '' };
const text = (storage) => JSON.stringify({ ...storage });

describe('noteDraft: где лежит черновик (N63)', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); auth.currentUser = { uid: 'uA' }; });

  it('«Remember me»: черновик в localStorage и читается после перезагрузки (N54)', () => {
    prepareNoteDraft(NOTE, FORM, '').write();
    expect(JSON.parse(localStorage.getItem('nuri_note_draft:uA:new')).formData.title).toBe('Черновик-А');
    expect(readNoteDraft(NOTE).formData.title).toBe('Черновик-А');
  });

  it('временная сессия: в localStorage текста нет, в этой вкладке черновик читается и удаляется', () => {
    sessionStorage.setItem('nuri_session_only', '1');
    prepareNoteDraft(NOTE, FORM, '').write();
    expect(text(localStorage)).not.toContain('Черновик-А');
    expect(readNoteDraft(NOTE).formData.title).toBe('Черновик-А');
    removeNoteDraft(NOTE);
    expect(readNoteDraft(NOTE)).toBeNull();
    expect(text(sessionStorage)).not.toContain('Черновик-А');
  });

  it('черновик A не читается под аккаунтом B', () => {
    prepareNoteDraft(NOTE, FORM, '').write();
    auth.currentUser = { uid: 'uB' };
    expect(readNoteDraft(NOTE)).toBeNull();
  });
});
