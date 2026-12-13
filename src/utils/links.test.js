import { describe, it, expect } from 'vitest';
import { linkChanges } from './links';

// N47: обратные связи добавляются и снимаются
describe('linkChanges (N47)', () => {
  const notes = [{ id: 'n1', linkedTasks: ['t1'] }, { id: 'n2', linkedTasks: [] }, { id: 'n3', linkedTasks: ['t1', 'tX'] }];
  it('связь с n2 добавлена, с n3 снята, n1 без изменений', () => {
    expect(linkChanges('t1', ['n1', 'n2'], notes, 'linkedTasks')).toEqual({ add: ['n2'], remove: ['n3'] });
  });
  it('удалённая заметка в списке связей не трогается; пустые и битые данные', () => {
    expect(linkChanges('t1', ['gone'], notes, 'linkedTasks')).toEqual({ add: [], remove: ['n1', 'n3'] });
    expect(linkChanges('t1', undefined, [null, { id: 'n9' }], 'linkedTasks')).toEqual({ add: [], remove: [] });
  });
});
