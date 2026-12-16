// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import CalendarView from './CalendarView';
import { setLanguage } from '../../i18n';

setLanguage('ru'); // подписи в этих проверках русские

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

// N60: перетаскивание и растяжение карточек
describe('CalendarView: перетаскивание карточек (N60)', () => {
  const realRect = Element.prototype.getBoundingClientRect;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 11, 16, 9, 21));
    Element.prototype.scrollTo ??= function scrollTo() {};
    // jsdom не раскладывает: колонка дня i - полоса x ∈ [i*100, i*100+100]
    Element.prototype.getBoundingClientRect = function rect() {
      const cols = [...document.querySelectorAll('[data-date]')];
      const i = cols.indexOf(this);
      const left = i >= 0 ? i * 100 : 0;
      return { top: 0, left, right: left + 100, bottom: 2000, width: 100, height: 2000 };
    };
  });
  afterEach(() => { vi.runOnlyPendingTimers(); cleanup(); vi.useRealTimers(); Element.prototype.getBoundingClientRect = realRect; });

  const mouse = { pointerId: 1, pointerType: 'mouse', button: 0 };
  const drag = (el, from, to, opts = mouse) => {
    fireEvent.pointerDown(el, { ...opts, clientX: from[0], clientY: from[1] });
    fireEvent.pointerMove(window, { ...opts, clientX: (from[0] + to[0]) / 2, clientY: (from[1] + to[1]) / 2 });
    fireEvent.pointerMove(window, { ...opts, clientX: to[0], clientY: to[1] });
    fireEvent.pointerUp(window, { ...opts, clientX: to[0], clientY: to[1] });
  };
  const later = () => act(() => { vi.advanceTimersByTime(400); }); // гаситель клика живёт 300 мс
  const card = (title) => screen.getByText(title).closest('.cal-draggable');
  const col = (date) => document.querySelector(`[data-date="${date}"]`);
  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

  it('неделя: перетащить на другой день и время - сохраняются только время и срок, карточка сразу на новом месте', async () => {
    let resolve;
    const onRescheduleTask = vi.fn(() => new Promise(r => { resolve = r; }));
    const { onEditTask, onAddTask } = setup({ onRescheduleTask });
    // ср (колонка 2) → чт (колонка 3), +45 px = +45 мин
    drag(card('Пробная встреча'), [250, 300], [350, 345]);
    fireEvent.click(card('Пробная встреча')); // click после перетаскивания гасится
    await flush();
    expect(onRescheduleTask).toHaveBeenCalledTimes(1);
    expect(onRescheduleTask).toHaveBeenCalledWith('t1', { startTime: '10:45', deadlineTime: '11:45', deadline: '2026-12-17' });
    expect(onEditTask).not.toHaveBeenCalled();
    expect(onAddTask).not.toHaveBeenCalled();
    expect(within(col('2026-12-17')).getByText('10:45 – 11:45')).toBeTruthy();
    expect(within(col('2026-12-16')).queryByText('Пробная встреча')).toBeNull();
    resolve(true);
    await flush();
    // родитель ещё не прислал новые tasks - после сохранения карточка показывает старые данные (их заменит снимок Firestore)
    fireEvent.click(card('Пробная встреча'));
    expect(onEditTask).toHaveBeenCalledTimes(1);
  });

  it('неделя: потянуть нижний край - меняется только конец, минимум 15 мин', async () => {
    const onRescheduleTask = vi.fn(async () => true);
    setup({ onRescheduleTask });
    const handle = within(card('Пробная встреча')).getByTestId('resize-handle');
    drag(handle, [250, 360], [250, 390]);
    await flush();
    expect(onRescheduleTask).toHaveBeenLastCalledWith('t1', { startTime: '10:00', deadlineTime: '11:30' });
    drag(within(card('Пробная встреча')).getByTestId('resize-handle'), [250, 360], [250, -500]);
    await flush();
    expect(onRescheduleTask).toHaveBeenLastCalledWith('t1', { startTime: '10:00', deadlineTime: '10:15' });
  });

  it('ошибка сохранения - карточка возвращается на место', async () => {
    const onRescheduleTask = vi.fn(async () => false);
    setup({ onRescheduleTask });
    drag(card('Пробная встреча'), [250, 300], [350, 420]);
    await flush();
    expect(onRescheduleTask).toHaveBeenCalled();
    expect(within(col('2026-12-16')).getByText('10:00 – 11:00')).toBeTruthy();
    expect(within(col('2026-12-17')).queryByText('Пробная встреча')).toBeNull();
  });

  it('клик без движения открывает задачу; Esc отменяет перетаскивание', async () => {
    const onRescheduleTask = vi.fn(async () => true);
    const { onEditTask } = setup({ onRescheduleTask });
    const c = card('Пробная встреча');
    fireEvent.pointerDown(c, { ...mouse, clientX: 250, clientY: 300 });
    fireEvent.pointerUp(window, { ...mouse, clientX: 251, clientY: 301 });
    fireEvent.click(c);
    expect(onEditTask).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(c, { ...mouse, clientX: 250, clientY: 300 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 250, clientY: 400 });
    expect(within(col('2026-12-16')).getByText('11:45 – 12:45')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerUp(window, { ...mouse, clientX: 250, clientY: 400 });
    await flush();
    expect(onRescheduleTask).not.toHaveBeenCalled();
    expect(within(col('2026-12-16')).getByText('10:00 – 11:00')).toBeTruthy();
  });

  it('палец: сразу повёл - листание, не перетаскивание; после удержания - перетаскивание', async () => {
    const onRescheduleTask = vi.fn(async () => true);
    setup({ onRescheduleTask });
    const touch = { pointerId: 7, pointerType: 'touch', button: 0 };
    drag(card('Пробная встреча'), [250, 300], [250, 360], touch);
    await flush();
    expect(onRescheduleTask).not.toHaveBeenCalled();

    fireEvent.pointerDown(card('Пробная встреча'), { ...touch, clientX: 250, clientY: 300 });
    act(() => { vi.advanceTimersByTime(400); });
    expect(card('Пробная встреча').classList.contains('is-dragging')).toBe(true);
    fireEvent.pointerMove(window, { ...touch, clientX: 250, clientY: 360 });
    fireEvent.pointerUp(window, { ...touch, clientX: 250, clientY: 360 });
    await flush();
    expect(onRescheduleTask).toHaveBeenCalledWith('t1', { startTime: '11:00', deadlineTime: '12:00' });
  });

  it('повтор двигается только по времени, день серии тот же', async () => {
    const onRescheduleTask = vi.fn(async () => true);
    const tasks = [{ id: 'r1', title: 'Зарядка', deadline: '2026-12-01', startTime: '08:00', deadlineTime: '08:30', recurrence: 'daily', status: 'todo' }];
    setup({ tasks, onRescheduleTask });
    const wed = within(col('2026-12-16')).getByText('Зарядка').closest('.cal-draggable');
    drag(wed, [250, 70], [450, 100]);
    await flush();
    expect(onRescheduleTask).toHaveBeenCalledWith('r1', { startTime: '08:30', deadlineTime: '09:00' });
  });

  it('День: перетаскивание меняет только время (28 px = 15 мин)', async () => {
    const onRescheduleTask = vi.fn(async () => true);
    const { onEditTask } = setup({ onRescheduleTask });
    fireEvent.click(screen.getByRole('button', { name: /День/ }));
    drag(card('Пробная встреча'), [50, 300], [400, 356]);
    await flush();
    later();
    fireEvent.click(card('Пробная встреча'));
    expect(onEditTask).toHaveBeenCalledTimes(1); // через 300 мс клик снова открывает задачу
    expect(onRescheduleTask).toHaveBeenCalledWith('t1', { startTime: '10:30', deadlineTime: '11:30' });
  });

  it('без onRescheduleTask карточки не перетаскиваются', () => {
    setup();
    expect(document.querySelector('.cal-draggable')).toBeNull();
    expect(screen.queryByTestId('resize-handle')).toBeNull();
  });
});
