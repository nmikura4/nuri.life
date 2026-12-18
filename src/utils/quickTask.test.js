import { describe, expect, it } from 'vitest';
import { parseQuickTask } from './quickTask';

const friday = new Date(2026, 11, 18, 10);

describe('parseQuickTask', () => {
  it.each([
    ['Купить хлеб завтра, в 15', 'Купить хлеб', '2026-12-19', '15:00', 1],
    ['Tomorrow call at 9:05', 'call', '2026-12-19', '09:05', 1],
    ['Убрать послезавтра', 'Убрать', '2026-12-20', '', 2],
    ['Call the day after tomorrow', 'Call', '2026-12-20', '', 2],
    ['В пятницу обсудить', 'обсудить', '2026-12-25', '', undefined],
    ['Send report fri.', 'Send report', '2026-12-25', '', undefined],
    ['В субботу к врачу', 'к врачу', '2026-12-19', '', undefined],
    ['Позвонить 20.12', 'Позвонить', '2026-12-20', '', undefined],
    ['Позвонить 20.12.2027 15:00', 'Позвонить', '2027-12-20', '15:00', undefined],
    ['Позвонить 5.01', 'Позвонить', '2027-01-05', '', undefined],
    ['Позвонить в 15', 'Позвонить', '2026-12-18', '15:00', 0],
    ['Call at 3', 'Call', '2026-12-18', '03:00', 0],
    ['В 15 позвонить завтра', 'позвонить', '2026-12-19', '15:00', 1],
    ['В 1 час проверить', 'проверить', '2026-12-18', '01:00', 0],
    ['В 3 часа проверить', 'проверить', '2026-12-18', '03:00', 0],
    ['В 15 часов проверить', 'проверить', '2026-12-18', '15:00', 0],
    ['Call 3pm after lunch', 'Call after lunch', '2026-12-18', '15:00', 0],
    ['Call at 3 pm', 'Call', '2026-12-18', '15:00', 0],
    ['Call 12am', 'Call', '2026-12-18', '00:00', 0],
    ['Call 12 pm', 'Call', '2026-12-18', '12:00', 0],
    ['Buy cream on sun after lunch', 'Buy cream after lunch', '2026-12-20', '', undefined],
    ['Buy cream Sunday after lunch', 'Buy cream after lunch', '2026-12-20', '', undefined],
    ['Оплатить до завтра', 'Оплатить', '2026-12-19', '', 1],
    ['Оплатить до 20.12', 'Оплатить', '2026-12-20', '', undefined],
    ['Отчёт к пятнице', 'Отчёт', '2026-12-25', '', undefined],
    ['Отчёт до пятницы', 'Отчёт', '2026-12-25', '', undefined],
    ['Завтра встреча с 15:00 до 16:00', 'Завтра встреча с 15:00 до 16:00', '2026-12-19', '', 1],
    ['Проверить 15:00', 'Проверить', '2026-12-18', '15:00', 0],
    ['today', '', '2026-12-18', '', 0],
    ['завтра!', '', '2026-12-19', '', 1],
  ])('разбирает %s', (input, title, deadline, deadlineTime, relative) => {
    expect(parseQuickTask(input, friday)).toEqual({ title, deadline, deadlineTime, relative });
  });

  it.each([
    '', 'Тест без даты', 'Сверить 31.02 и 25:99', 'Встреча в 150', 'Fridayish', 'Версия 20.12.2027.3',
    'Купить 1.5 литра молока', 'Купить 2.5 кг', 'Зайти в 10 кабинет', 'Подобрать в 3 раза дешевле',
    'Buy sun cream', 'Call at 3 offices', 'Meet at 13pm', 'Встреча с 15:00 до 16:00',
    'Meeting 3pm to 4 pm', 'Buy cream for sun protection',
  ])(
    'сохраняет строку без распознанного срока %s',
    (title) => expect(parseQuickTask(` ${title} `, friday)).toEqual({ title, deadline: '', deadlineTime: '' }),
  );

  it('переходит на следующий год для относительной даты, числа и дня недели', () => {
    const lastDay = new Date(2026, 11, 31, 23, 59);
    expect(parseQuickTask('Дело завтра', lastDay).deadline).toBe('2027-01-01');
    expect(parseQuickTask('Дело 20.12', lastDay).deadline).toBe('2027-12-20');
    expect(parseQuickTask('Дело fri', lastDay).deadline).toBe('2027-01-01');
  });

  it('берёт сегодняшний день по местному времени после полуночи', () => {
    const before = new Date(2026, 11, 31, 23, 59);
    const after = new Date(2027, 0, 1, 0, 1);
    expect(parseQuickTask('Дело сегодня', before).deadline).toBe('2026-12-31');
    expect(parseQuickTask('Task today', after).deadline).toBe('2027-01-01');
    expect(after.getHours()).toBe(0);
  });
});
