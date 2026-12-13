// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// N48: правила Storage пускают файл меньше 10 МБ - ровно 10 МБ форма не отправляет
const upload = vi.fn(() => ({ on: vi.fn() }));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), uploadBytesResumable: (...a) => upload(...a), getDownloadURL: vi.fn() }));
vi.mock('../../firebase', () => ({ storage: {}, auth: { currentUser: { uid: 'u1' } } }));
import FileUploader from './FileUploader';

const pick = (size) => {
  const file = new File(['x'], 'a.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: size });
  const { container, unmount } = render(<FileUploader fileData={null} onChange={vi.fn()} />);
  fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
  return unmount;
};

describe('FileUploader: лимит размера (N48)', () => {
  it('ровно 10 МБ - ошибка, загрузки нет; на байт меньше - загрузка идёт', () => {
    let unmount = pick(10 * 1024 * 1024);
    expect(upload).not.toHaveBeenCalled();
    expect(screen.getByText(/too large/)).toBeTruthy();
    unmount();
    unmount = pick(10 * 1024 * 1024 - 1);
    expect(upload).toHaveBeenCalledTimes(1);
    unmount();
  });
});
