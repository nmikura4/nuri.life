// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import CalendarView from './CalendarView';

// N56: календарь открывается на неделе; День/Неделя/Месяц, листание, линия «сейчас»
const TASKS = [
  { id: 't1', title: 'Пробная встреча', deadline: '2026-12-16', startTime: '10:00', deadlineTime: '11:00', status: 'todo', priority: 'high', project: 'Дом' },
  { id: 't2', title: 'Задача без времени', deadline: '2026-12-18', status: 'todo' },
  { id: 't3', title: 'Уже сделано', deadline: '2026-12-16', startTime: '12:00', status: 'done' },
  { id: 't4', title: 'Следующая неделя', deadline: '2026-12-22', startTime: '09:00', status: 'todo' },
];

const setup = (props = {}) => {
  const onEditTask = vi.fn();
  const onAddTask = vi.fn();
  render(<CalendarView tasks={TASKS} statuses={['todo', 'done']} onEditTask={onEditTask} onAddTask={onAddTask} startHour={7} endHour={21} {...props} />);
  return { onEditTask, onAddTask };
};

describe('CalendarView: неделя по умолчанию (N56)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 9, 21));
    Element.prototype.scrollTo ??= function scrollTo() {}; // в jsdom нет; нужен виду «День»
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('открывается на неделе с понедельника: задачи по дням, без времени - «весь день», сделанные скрыты', () => {
    const { onEditTask } = setup();
    expect(screen.getByRole('button', { name: /Неделя/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('heading').textContent).toBe('14 – 20 декабря 2026');
    const wed = document.querySelector('[data-date="2026-12-16"]');
    expect(within(wed).getByText('Пробная встреча')).toBeTruthy();
    expect(within(wed).getByText('10:00 – 11:00')).toBeTruthy();
    expect(screen.getByText('весь день')).toBeTruthy();
    expect(screen.getByText('Задача без времени')).toBeTruthy();
    expect(screen.queryByText('Уже сделано')).toBeNull();
    expect(screen.queryByText('Следующая неделя')).toBeNull();
    fireEvent.click(screen.getByText('Пробная встреча'));
    expect(onEditTask).toHaveBeenCalledWith(TASKS[0]);
  });

  it('сегодня выделено, линия «сейчас» с меткой времени', () => {
    setup();
    expect(document.querySelector('.wk-day-head.is-today').textContent).toContain('16');
    expect(screen.getByTestId('week-now-line').textContent).toBe('09:21');
  });

  it('вперёд/назад листают по неделе, «Сегодня» возвращает', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Следующая неделя'));
    expect(screen.getByRole('heading').textContent).toBe('21 – 27 декабря 2026');
    expect(screen.getByText('Следующая неделя')).toBeTruthy();
    expect(screen.queryByTestId('week-now-line')).toBeNull();
    fireEvent.click(screen.getByLabelText('Предыдущая неделя'));
    fireEvent.click(screen.getByLabelText('Предыдущая неделя'));
    expect(screen.getByRole('heading').textContent).toBe('7 – 13 декабря 2026');
    fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }));
    expect(screen.getByRole('heading').textContent).toBe('14 – 20 декабря 2026');
  });

  it('выбор даты переносит на её неделю', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Перейти к дате'), { target: { value: '2027-01-01' } });
    expect(screen.getByRole('heading').textContent).toBe('28 декабря 2026 – 3 января 2027');
  });

  it('клик по пустому месту - новая задача на этот день и получас, на час', () => {
    const { onAddTask } = setup();
    const col = document.querySelector('[data-date="2026-12-17"]');
    col.getBoundingClientRect = () => ({ top: 100, left: 0, right: 100, bottom: 1000, width: 100, height: 900 });
    // 7:00 + 200 px (1 px = 1 мин) = 10:20 → 10:00
    fireEvent.click(col, { clientY: 300 });
    expect(onAddTask).toHaveBeenCalledWith('2026-12-17', '10:00', '11:00');
  });

  it('переключение на День и обратно; клик по дню в шапке открывает этот день', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /День/ }));
    expect(screen.getByRole('heading').textContent).toMatch(/16 декабря 2026/);
    fireEvent.click(screen.getByLabelText('Следующий день'));
    expect(screen.getByRole('heading').textContent).toMatch(/17 декабря 2026/);
    fireEvent.click(screen.getByRole('button', { name: /Неделя/ }));
    expect(screen.getByRole('heading').textContent).toBe('14 – 20 декабря 2026');
    fireEvent.click(document.querySelectorAll('.wk-day-head')[4]);
    expect(screen.getByRole('button', { name: /День/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('heading').textContent).toMatch(/18 декабря 2026/);
  });

  it('День по-русски и при открытии прокручивает карточку шкалы к текущему часу (N57)', () => {
    const spy = vi.spyOn(Element.prototype, 'scrollTo');
    const realRect = Element.prototype.getBoundingClientRect;
    // jsdom не раскладывает страницу: строка часа N стоит на (N - 7) * 112 px ниже верха карточки
    Element.prototype.getBoundingClientRect = function rect() {
      const hour = this.dataset?.hour;
      const top = hour !== undefined ? 50 + (Number(hour) - 7) * 112 : 50;
      return { top, left: 0, right: 100, bottom: top + 112, width: 100, height: 112 };
    };
    try {
      setup();
      fireEvent.click(screen.getByRole('button', { name: /День/ }));
      const card = document.querySelector('.hourly-timeline-card');
      const call = spy.mock.calls.find((_, i) => spy.mock.contexts[i] === card);
      expect(call, 'scrollTo вызван у прокручиваемой карточки').toBeTruthy();
      expect(call[0].top).toBeGreaterThan(0); // 09:21 → строка 08:00: 112 - 10 = 102
      expect(call[0].top).toBe(102);
      expect(document.querySelector('.day-hourly-view').textContent).toContain('Сегодня');
      expect(screen.getByText('Задач: 1 • Готово: 0')).toBeTruthy();
      expect(screen.getByText('готово 0%')).toBeTruthy();
      expect(screen.getByText('1 ч')).toBeTruthy();
      fireEvent.click(screen.getByLabelText('Следующий день'));
      expect(screen.getByText('четверг, 17 декабря')).toBeTruthy();
      expect(screen.getByText('Нет задач')).toBeTruthy();
    } finally {
      Element.prototype.getBoundingClientRect = realRect;
      spy.mockRestore();
    }
  });

  it('Месяц открывает месяц выбранной недели', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Следующая неделя'));
    fireEvent.click(screen.getByLabelText('Следующая неделя'));
    fireEvent.click(screen.getByLabelText('Следующая неделя'));
    fireEvent.click(screen.getByRole('button', { name: /Месяц/ }));
    expect(screen.getByRole('heading').textContent).toMatch(/январь 2027/i);
  });
});
