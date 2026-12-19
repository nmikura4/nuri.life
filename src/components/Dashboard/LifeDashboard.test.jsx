// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// N59: главная-дашборд - цели пишутся в users/{uid}/goals, привычка отмечается logs.<дата>, задача - через onToggleTask
const setDoc = vi.fn();
const updateDoc = vi.fn();
const deleteDoc = vi.fn();
let data = {};
vi.mock('firebase/firestore', () => ({
  collection: (...p) => p.slice(1).join('/'),
  doc: (...p) => p.slice(1).join('/'),
  onSnapshot: (ref, cb) => {
    const name = ref.split('/').pop();
    cb({ docs: (data[name] || []).map(d => ({ id: d.id, data: () => d })) });
    return () => {};
  },
  setDoc: (...a) => setDoc(...a),
  updateDoc: (...a) => updateDoc(...a),
  deleteDoc: (...a) => deleteDoc(...a),
}));
vi.mock('../../firebase', () => ({ db: {} }));

import LifeDashboard from './LifeDashboard';
import { AlertContext } from '../../hooks/useAlert';
import { ConfirmContext } from '../../hooks/useConfirm';
import { setLanguage } from '../../i18n';

setLanguage('ru'); // подписи в этих проверках русские

const showAlert = vi.fn();
const now = new Date(2026, 11, 16, 9, 30); // среда
const props = {
  user: { uid: 'u1', displayName: 'Тест Тестов' },
  projects: ['Работа', 'Спорт'],
  statuses: ['todo', 'progress', 'done'],
  dashboard: { photoUrl: '', quote: 'Шаг за шагом', sphereColors: {}, currency: 'USD' },
  onToggleTask: vi.fn(), onEditTask: vi.fn(), onAddTask: vi.fn(), onAddNote: vi.fn(), onEditNote: vi.fn(),
};
const show = (extra = {}) => render(
  <MemoryRouter>
    <AlertContext.Provider value={showAlert}>
      <ConfirmContext.Provider value={async () => true}>
        <LifeDashboard {...props} now={now} {...extra} />
      </ConfirmContext.Provider>
    </AlertContext.Provider>
  </MemoryRouter>,
);

beforeEach(() => {
  data = {};
  vi.clearAllMocks();
  setDoc.mockResolvedValue();
  updateDoc.mockResolvedValue();
  deleteDoc.mockResolvedValue();
});
afterEach(cleanup);

describe('LifeDashboard', () => {
  it('в Прежнем виде сохраняет обычную кнопку темы', () => {
    show({ look: 'classic', theme: 'light', onThemeChange: vi.fn() });
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByRole('button', { name: 'Тёмная тема' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('пусто: дата, цитата и подсказки вместо разделов', () => {
    show({ projects: [] });
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.getByText('Среда, 16 декабря')).toBeTruthy();
    expect(screen.getByText('Шаг за шагом')).toBeTruthy();
    expect(screen.getByText('На сегодня задач нет.', { exact: false })).toBeTruthy();
    expect(screen.getByText('Привычек пока нет.', { exact: false })).toBeTruthy();
    expect(screen.getAllByText('Пока пусто')).toHaveLength(3);
  });

  it('план дня: галочка меняет статус задачи', () => {
    const tasks = [
      { id: 't1', title: 'Пробежка', project: 'Спорт', deadline: '2026-12-16', startTime: '07:00', status: 'todo' },
      { id: 't2', title: 'Не сегодня', project: 'Работа', deadline: '2026-12-18', status: 'todo' },
    ];
    show({ tasks });
    const row = screen.getByText('Пробежка').closest('li');
    expect(screen.queryByText('Не сегодня')).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'Отметить выполненной' }));
    expect(props.onToggleTask).toHaveBeenCalledWith('t1', expect.anything());
  });

  it('«Просрочено и без срока» (N66): пять строк и «Показать все», без таких задач карточки нет', () => {
    show({ tasks: [{ id: 't1', title: 'Сегодняшнее', deadline: '2026-12-16', status: 'todo' }] });
    expect(screen.queryByText('Просрочено и без срока')).toBeNull();
    cleanup();
    show({ tasks: [
      { id: 'o1', title: 'Опоздавшее', deadline: '2026-12-14', status: 'todo' },
      ...Array.from({ length: 7 }, (_, i) => ({ id: `u${i}`, title: `Идея ${i}`, status: 'todo' })),
    ] });
    const late = within(screen.getByRole('region', { name: 'Просрочено' }));
    expect(late.getByText('14.12.26')).toBeTruthy();
    fireEvent.click(late.getByText('Опоздавшее'));
    expect(props.onEditTask).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }));
    const undated = within(screen.getByRole('region', { name: 'Без срока' }));
    expect(undated.getAllByRole('listitem')).toHaveLength(5);
    fireEvent.click(undated.getByRole('button', { name: 'Показать все (7)' }));
    expect(undated.getAllByRole('listitem')).toHaveLength(7);
    fireEvent.click(undated.getAllByRole('button', { name: 'Отметить выполненной' })[0]);
    expect(props.onToggleTask).toHaveBeenCalledWith('u0', expect.anything());
  });

  it('цель добавляется в нужный горизонт и сферу', async () => {
    show();
    fireEvent.change(screen.getByLabelText('Новая цель'), { target: { value: '  Прочитать 12 книг ' } });
    fireEvent.change(screen.getByLabelText('Срок цели'), { target: { value: 'long' } });
    fireEvent.change(screen.getByLabelText('Сфера цели'), { target: { value: 'Работа' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить цель' }));
    await waitFor(() => expect(setDoc).toHaveBeenCalledTimes(1));
    const [ref, goal] = setDoc.mock.calls[0];
    expect(ref).toBe(`users/u1/goals/${goal.id}`);
    expect(goal).toMatchObject({ title: 'Прочитать 12 книг', horizon: 'long', sphere: 'Работа', done: false });
    await waitFor(() => expect(screen.getByLabelText('Новая цель').value).toBe(''));
  });

  it('ошибка записи цели видна, введённое остаётся', async () => {
    setDoc.mockRejectedValue(new Error('offline'));
    show();
    fireEvent.change(screen.getByLabelText('Новая цель'), { target: { value: 'Цель' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить цель' }));
    await waitFor(() => expect(showAlert).toHaveBeenCalledWith('Цель не сохранилась: offline'));
    expect(screen.getByLabelText('Новая цель').value).toBe('Цель');
  });

  it('много целей: отметка и удаление', async () => {
    data.goals = [
      { id: 'g1', title: 'Цель 1', horizon: 'short', done: false },
      { id: 'g2', title: 'Цель 2', horizon: 'mid', done: true },
      { id: 'g3', title: 'Цель 3', horizon: 'long', done: false },
    ];
    show();
    fireEvent.click(within(screen.getByText('Цель 1').closest('li')).getByRole('button', { name: 'Цель достигнута' }));
    expect(updateDoc).toHaveBeenCalledWith('users/u1/goals/g1', expect.objectContaining({ done: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Удалить цель «Цель 3»' }));
    await waitFor(() => expect(deleteDoc).toHaveBeenCalledWith('users/u1/goals/g3'));
  });

  it('привычка отмечается за прошедший день, будущие дни закрыты', () => {
    data.habits = [{ id: 'h1', name: 'Вода', logs: { '2026-12-14': true } }, { id: 'h2', name: 'Архив', archived: true }];
    show();
    expect(screen.queryByText('Архив')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Вода, 2026-12-15' }));
    expect(updateDoc).toHaveBeenCalledWith('users/u1/habits/h1', { 'logs.2026-12-15': true });
    expect(screen.getByRole('button', { name: 'Вода, 2026-12-17' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Вода, 2026-12-14' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('финансы месяца и фото только по https', () => {
    data.transactions = [
      { id: 'x1', type: 'income', amount: 500, date: '2026-12-02', comment: 'Зарплата' },
      { id: 'x2', type: 'expense', amount: 120, date: '2026-12-05', comment: 'Продукты' },
      { id: 'x3', type: 'expense', amount: 999, date: '2026-11-05', comment: 'Прошлый месяц' },
    ];
    const { container } = show({ dashboard: { ...props.dashboard, photoUrl: 'javascript:alert(1)' } });
    expect(screen.getByText('Зарплата')).toBeTruthy();
    expect(screen.queryByText('Прошлый месяц')).toBeNull();
    expect(container.querySelector('.ld-hero-photo')).toBeNull();
  });
});
