import { numberLocale } from '../../../i18n';

/** Сумма для карточек финансов: число с одним знаком после точки и код валюты мелким шрифтом. */
export const makeFormatMoney = (currency) => (val) => {
  const num = new Intl.NumberFormat(numberLocale(), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  }).format(Math.abs(val));
  const curr = (typeof currency === 'string' ? currency : currency?.code) || 'RUB';
  const sign = val < 0 ? '-' : '';
  return (
    <>
      {sign}{num} <span style={{ fontSize: '0.65em', fontWeight: 500, color: 'var(--text-muted)' }}>{curr}</span>
    </>
  );
};
