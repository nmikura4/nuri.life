import { createContext, useContext } from 'react';
import { canEdit } from '../utils/access';

/** Кто вошёл: шеф (всё можно) или приглашённый (N75). Вне провайдера - как у шефа */
export const AccessContext = createContext(null);

/** Что можно в разделе. Удалять и прикреплять файлы приглашённый не может нигде */
export const useAccess = (section) => {
  const user = useContext(AccessContext);
  return { canEdit: canEdit(user, section), canDelete: !user?.guest, isGuest: !!user?.guest };
};
