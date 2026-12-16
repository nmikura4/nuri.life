import { miaInfo } from '../../utils/miaMark';
import { tr } from '../../i18n';

/** Видимая пометка «Мия» у записи, которую добавила или правила ассистент (N65). Без пометки ничего не рисует. */
/** before: пометка стоит перед названием - для строк, которые обрезаются многоточием (иначе её не видно). */
const MiaMark = ({ item, before = false }) => {
  const info = miaInfo(item);
  if (!info) return null;
  const hint = `${info.added ? tr('Добавила Мия') : tr('Правила Мия')}${info.when ? ` · ${info.when}` : ''}`;
  return (
    <span
      className="mia-mark"
      title={hint}
      aria-label={hint}
      style={{
        display: 'inline-block', [before ? 'marginRight' : 'marginLeft']: '6px', padding: '0 5px', borderRadius: '6px', verticalAlign: 'middle',
        fontSize: '10px', lineHeight: '15px', fontWeight: 700, letterSpacing: '0.02em', textDecoration: 'none',
        color: 'var(--accent-blue)', border: '1px solid var(--accent-blue)', whiteSpace: 'nowrap', flexShrink: 0,
      }}
    >
      {tr('Мия')}
    </span>
  );
};

export default MiaMark;
