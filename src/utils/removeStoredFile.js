import { ref, deleteObject } from 'firebase/storage';
import { storage } from '../firebase';

/** Удаляет файл из хранилища; ошибка только в консоль - запись в базе уже сохранена, лишний файл не страшен. */
export async function removeStoredFile(path) {
  if (!path) return;
  try {
    await deleteObject(ref(storage, path));
  } catch (err) {
    console.error('Failed to delete attached file: ', err);
  }
}
