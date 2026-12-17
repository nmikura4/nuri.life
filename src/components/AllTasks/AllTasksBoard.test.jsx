// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import AllTasksBoard, { TaskRow } from './AllTasksBoard';
import { setLanguage } from '../../i18n';

setLanguage('ru'); // подписи в этих проверках русские

const head = ['№', 'Задача', 'Кто', 'Срок', 'Что входит'];
const tasks = [
  { id: 'V-1', code: 'V', project: 'Veyvo', num: '1', section: '🔴 Высокий приоритет', head,
    cells: ['1', 'Fix login', '🤖 Claude', '2030-01-10', 'Login breaks on Safari'], title: 'Fix login',
    status: 'progress', who: 'claude', due: '2030-01-10', done: false, editable: true, order: 1 },
  { id: 'V-2', code: 'V', project: 'Veyvo', num: '2', section: '✅ Готово', head, cells: ['2', 'Old', '', '', ''],
    title: 'Old', status: 'done', who: '', due: '', done: true, editable: false, order: 2 },
  { id: 'Y-5', code: 'Y', project: 'Yuvam', num: '5', section: 'Open', head: ['№', 'Задача'], cells: ['5', 'Map tiles'],
    title: 'Map tiles', status: 'todo', who: '', due: '', done: false, editable: false, order: 3 },
];
const threads = { 1: { messages: [{ from: 'claude', text: 'Which browser?', at: '2026-12-11T10:00' }], closed: '' } };

const setup = (props = {}) => {
  const onSend = vi.fn().mockResolvedValue(undefined);
  render(<AllTasksBoard tasks={tasks} threads={threads} meta={{ syncedAt: '2026-12-11T19:00:00' }} onSend={onSend} {...props} />);
  return onSend;
};

describe('AllTasksBoard', () => {
  afterEach(cleanup);

  it('номер задачи - из label (серии V-1, N-4), без label - без двойной буквы', () => {
    const extra = [
      { ...tasks[0], id: 'V-V1', num: 'V1', label: 'V-1', title: 'New series', cells: ['V1', 'New series', '', '', ''], order: 4 },
      { ...tasks[0], id: 'N-N4', code: 'N', project: 'nuri.life', num: 'N4', title: 'Old snap', cells: ['N4', 'Old snap', '', '', ''], order: 5 },
      { ...tasks[0], id: 'V-806', num: '806', label: '806', title: 'Old veyvo', cells: ['806', 'Old veyvo', '', '', ''], order: 6 },
    ];
    setup({ tasks: [...tasks, ...extra] });
    const codes = [...document.querySelectorAll('td.at-code')].map(td => td.textContent);
    expect(codes).toEqual(expect.arrayContaining(['V-1', 'N-4', '806']));
    expect(codes.join(' ')).not.toMatch(/V-V1|N-N4|V-806/);
  });

  it('открытые задачи всех проектов, готовые скрыты; фильтр проекта', () => {
    setup();
    expect(screen.getByText('Fix login')).toBeTruthy();
    expect(screen.getByText('Map tiles')).toBeTruthy();
    expect(screen.queryByText('Old')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Yuvam/ }));
    expect(screen.queryByText('Fix login')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(screen.getByText('Ничего не найдено.')).toBeTruthy();
  });

  it('правка отправляет только изменённый столбец', async () => {
    const onSend = setup();
    fireEvent.click(screen.getByText('Fix login'));
    expect(screen.getByText('Login breaks on Safari')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Изменить/ }));
    fireEvent.change(screen.getByDisplayValue('2030-01-10'), { target: { value: '2030-02-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    expect(onSend.mock.calls[0][0]).toMatchObject({ type: 'edit', taskId: 'V-1', values: { 'Срок': '2030-02-01' }, move: '' });
  });

  it('ответ в вопросе; пустой ответ не уходит', async () => {
    const onSend = setup();
    fireEvent.click(screen.getByText('Fix login'));
    expect(screen.getByText('Which browser?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(screen.getByRole('alert').textContent).toMatch(/напишите сообщение/);
    fireEvent.change(screen.getByLabelText('Ответ'), { target: { value: 'Safari 18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Отправить' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'answer', taskId: 'V-1', text: 'Safari 18' }));
  });

  it('Yuvam - только просмотр', () => {
    setup();
    fireEvent.click(screen.getByText('Map tiles'));
    expect(screen.queryByRole('button', { name: /Изменить/ })).toBeNull();
    expect(screen.getByText(/только для просмотра/)).toBeTruthy();
  });

  it('Yuvam: правка с переносом раздела; новая задача без «Кто»', async () => {
    const yuvam = { id: 'Y-7', code: 'Y', project: 'Yuvam', num: '7', section: '🔴 Высокий приоритет',
      head: ['№', 'Задача', 'Приоритет', 'Статус'], cells: ['7', 'Battery', '🔴', '⬜'], title: 'Battery',
      status: 'todo', who: '', due: '', done: false, editable: true, order: 4 };
    const onSend = setup({ tasks: [...tasks, yuvam] });
    fireEvent.click(screen.getByText('Battery'));
    fireEvent.click(screen.getByRole('button', { name: /Изменить/ }));
    fireEvent.change(screen.getByLabelText('Раздел приоритета'), { target: { value: 'low' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'edit', taskId: 'Y-7', cells: yuvam.cells, values: {}, move: 'low' }));
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    fireEvent.change(screen.getByLabelText('Проект'), { target: { value: 'Yuvam' } });
    expect(screen.queryByLabelText('Кто')).toBeNull();
  });

  it('ошибка отправки видна, форма не закрывается', async () => {
    setup({ onSend: vi.fn().mockRejectedValue(new Error('Missing or insufficient permissions.')) });
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Укажите название/);
    fireEvent.change(screen.getByLabelText('Задача'), { target: { value: 'Call bank' } });
    fireEvent.change(screen.getByLabelText('Срок'), { target: { value: '2030-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Не отправлено: Missing/));
    expect(screen.getByLabelText('Задача')).toBeTruthy();
  });

  it('новая задача - окно: все поля addAction, Escape/крестик/фон закрывают, после отправки закрыто', async () => {
    const onSend = setup();
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    const dlg = screen.getByRole('dialog', { name: 'Новая задача' });
    expect(document.activeElement).toBe(dlg); // фокус на окне, а не на поле (N72)
    for (const l of ['Проект', 'Срок', 'Раздел приоритета', 'Кто', 'Статус', 'Критичность (0-100)', 'Что входит', 'Что нужно от вас', 'Комментарий']) expect(screen.getByLabelText(l)).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    // щелчок внутри окна не закрывает, по фону - закрывает
    fireEvent.mouseDown(screen.getByRole('dialog')); fireEvent.click(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    const back = screen.getByRole('dialog').parentElement;
    fireEvent.mouseDown(back); fireEvent.click(back);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(dlg).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    fireEvent.change(screen.getByLabelText('Задача'), { target: { value: '  Call bank ' } });
    fireEvent.change(screen.getByLabelText('Срок'), { target: { value: '2030-01-01' } });
    fireEvent.change(screen.getByLabelText('Что входит'), { target: { value: 'Ask about limits' } });
    fireEvent.change(screen.getByLabelText('Раздел приоритета'), { target: { value: 'low' } });
    fireEvent.change(screen.getByLabelText('Статус'), { target: { value: 'progress' } });
    fireEvent.change(screen.getByLabelText('Критичность (0-100)'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Что нужно от вас'), { target: { value: 'Bank login' } });
    fireEvent.change(screen.getByLabelText('Комментарий'), { target: { value: ' before Friday ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ type: 'add', title: 'Call bank', description: 'Ask about limits',
      project: 'Veyvo', section: 'low', who: 'claude', due: '2030-01-01', critical: '40', taskStatus: 'progress',
      need: 'Bank login', comment: 'before Friday' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('новая задача Yuvam: нет «Кто», «Критичность», «Что нужно от вас» (таких столбцов в файле Yuvam нет)', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Новая задача/ }));
    fireEvent.change(screen.getByLabelText('Проект'), { target: { value: 'Yuvam' } });
    for (const l of ['Кто', 'Критичность (0-100)', 'Что нужно от вас']) expect(screen.queryByLabelText(l)).toBeNull();
    for (const l of ['Статус', 'Комментарий', 'Что входит']) expect(screen.getByLabelText(l)).toBeTruthy();
  });

  it('правка - то же окно, «Cancel» ничего не отправляет', () => {
    const onSend = setup();
    fireEvent.click(screen.getByText('Fix login'));
    fireEvent.click(screen.getByRole('button', { name: /Изменить/ }));
    expect(screen.getByRole('dialog', { name: 'Правка V-1' })).toBeTruthy();
    expect(screen.getByLabelText('Задача').value).toBe('Fix login');
    fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('состояния просьб и пустой список', () => {
    setup({ tasks: [], actions: [
      { id: 'a', type: 'edit', taskId: 'V-1', status: 'error', message: 'Задача не найдена' },
      { id: 'b', type: 'add', title: 'X', status: 'new', pending: true },
    ] });
    expect(screen.getByText(/Списка задач пока нет/)).toBeTruthy();
    expect(screen.getByText(/Задача не найдена/)).toBeTruthy();
    expect(screen.getByText(/Ещё не отправлено/)).toBeTruthy();
  });

  it('№944: длинные «Что входит» и «Комментарий» свёрнуты, раскрываются нажатием; короткие и другие поля - как были', () => {
    const long = 'Платёжный сервис и договор. '.repeat(10);
    const t = { id: 'V-9', code: 'V', project: 'Veyvo', num: '9', head: ['№', 'Задача', 'Что нужно от вас', 'Что входит', 'Комментарий'],
      cells: ['9', 'Pay', long, long, 'short note'], title: 'Pay', status: 'todo', who: '', due: '', done: false, editable: true };
    render(<table><tbody><TaskRow task={t} thread={null} expanded onToggle={() => {}} onSend={vi.fn()} /></tbody></table>);
    const btn = screen.getByRole('button', { name: /Что входит/ });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.closest('.at-fold').classList.contains('is-open')).toBe(false);
    expect(screen.queryByRole('button', { name: /Комментарий/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Что нужно от вас/ })).toBeNull();
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.closest('.at-fold').classList.contains('is-open')).toBe(true);
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(document.getElementById(btn.getAttribute('aria-controls')));
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });
  it('№944 п.2: «Что входит» по меткам («Осталось шефу» первым и в свёрнутом), комментарий записями новые сверху, закрытый вопрос свёрнут', () => {
    const what = '**Суть:** платит картой. **Сделано:** ключи включены. **Осталось шефу:** сменить пароль. **Осталось Claude:** проверить вход.';
    const com = '22.11: перенос · 26.11: письмо банка · **11.12 шеф:** да · 13.12: переписано';
    const t = { id: 'V-212', code: 'V', project: 'Veyvo', num: '212', head: ['№', 'Задача', 'Что входит', 'Комментарий'],
      cells: ['212', 'Pay', what, com], title: 'Pay', status: 'todo', who: '', due: '', done: false, editable: true };
    const thread = { closed: '2026-12-11T10:00:00Z', messages: [{ from: 'claude', at: '2026-12-10T09:12', text: 'Какой вариант?' }, { from: 'owner', at: '2026-12-10T10:01', text: 'а' }] };
    const { container } = render(<table><tbody><TaskRow task={t} thread={thread} expanded onToggle={() => {}} onSend={vi.fn()} /></tbody></table>);
    const secs = () => [...container.querySelectorAll('.at-sec-label')].map(e => e.textContent);
    expect(secs()).toEqual(['Осталось шефу', 'Суть']);
    expect(container.querySelector('.at-sec-owner').textContent).toContain('сменить пароль.');
    expect(container.textContent).not.toContain('**');
    fireEvent.click(screen.getByRole('button', { name: /Что входит/ }));
    expect(secs()).toEqual(['Осталось шефу', 'Суть', 'Сделано', 'Осталось Claude']);
    const entries = () => [...container.querySelectorAll('.at-entry')].map(e => e.textContent);
    expect(entries()).toEqual(['13.12: переписано', '11.12 шеф: да']);
    expect(screen.getByText('+ещё 2 записи раньше')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Комментарий/ }));
    expect(entries()).toEqual(['13.12: переписано', '11.12 шеф: да', '26.11: письмо банка', '22.11: перенос']);
    const q = screen.getByRole('button', { name: /Вопрос от 10\.12, закрыт/ });
    expect(q.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Какой вариант?')).toBeNull();
    expect(screen.queryByLabelText('Ответ')).toBeNull();
    fireEvent.click(q);
    expect(screen.getByText('Какой вариант?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Открыть вопрос снова' })).toBeTruthy();
  });

  it('№944 п.2: старый текст без меток и открытый вопрос - как раньше', () => {
    const t = { id: 'V-1', code: 'V', project: 'Veyvo', num: '1', head: ['№', 'Задача', 'Что входит', 'Комментарий'],
      cells: ['1', 'X', 'Старый текст без меток', 'одна запись'], title: 'X', status: 'todo', who: '', due: '', done: false, editable: true };
    const thread = { closed: null, messages: [{ from: 'claude', at: '2026-12-12T09:00', text: 'Вопрос?' }] };
    const { container } = render(<table><tbody><TaskRow task={t} thread={thread} expanded onToggle={() => {}} onSend={vi.fn()} /></tbody></table>);
    expect(container.querySelector('.at-fold')).toBeNull();
    expect(screen.getByText('Старый текст без меток')).toBeTruthy();
    expect(screen.getByText('Вопрос?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Вопрос от/ })).toBeNull();
  });
});
