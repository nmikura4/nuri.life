import { describe, expect, it } from 'vitest';
import { canEdit, canView, copySource, guestUser, homePath, isOwnerUid, sharedLists } from './access';

const account = { uid: 'g1', email: 'anna@example.test' };

describe('доступ приглашённых (N75)', () => {
  it('приглашённый работает под uid шефа, только в открытых разделах', () => {
    const user = guestUser(account, { owner: 'boss', name: 'Анна', access: { notes: 'view', habits: 'edit', tasks: 'no', ai: 'edit' } });
    expect(user).toEqual({ uid: 'boss', email: account.email, guest: { name: 'Анна', access: { notes: 'view', habits: 'edit' } } });
    expect([canView(user, 'notes'), canEdit(user, 'notes'), canEdit(user, 'habits'), canView(user, 'tasks')]).toEqual([true, false, true, false]);
    expect(homePath(user)).toBe('/notes');
  });
  it('ничего не открыто или документ пустой - доступа нет', () => {
    expect(guestUser(account, { owner: 'boss', access: {} })).toBeNull();
    expect(guestUser(account, { access: { tasks: 'edit' } })).toBeNull();
    expect(guestUser(account, undefined)).toBeNull();
  });
  it('шеф: всё как прежде', () => {
    expect([canView(account, 'tasks'), canEdit(account, 'finances'), homePath(account)]).toEqual([true, true, '/']);
    const t = { id: 1, file: {}, mia: {} };
    expect(copySource(account, t)).toBe(t);
  });
  it('копия повтора у приглашённого - без файла и пометки', () => {
    expect(copySource({ uid: 'b', guest: { access: {} } }, { id: 1, file: {}, mia: {} })).toEqual({ id: 1 });
  });
  it('в копию списков не попадают ключ AI, фото и цитата', () => {
    const text = JSON.stringify(sharedLists({ geminiApiKey: 'СЕКРЕТ', dashboardQuote: 'СЕКРЕТ', avatarUrl: 'СЕКРЕТ', projects: ['Дом'], currency: 'AZN' }));
    expect(text).not.toContain('СЕКРЕТ');
    expect(JSON.parse(text)).toEqual({ tasks: { projects: ['Дом'] }, finances: { currency: 'AZN' } });
  });
  it('чужой uid - не владелец', async () => { expect(await isOwnerUid('someone')).toBe(false); });
});
