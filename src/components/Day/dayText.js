import { tr } from '../../i18n';
import { PAINS } from '../../utils/dayRecords';

export const painLabel = (key) => Object.hasOwn(PAINS, key) ? tr(PAINS[key]) : key;

export function formatSleep(minutes) {
  if (minutes === null) return '-';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? tr('{h} h {m} min', { h, m }) : tr('{h} h', { h });
}
