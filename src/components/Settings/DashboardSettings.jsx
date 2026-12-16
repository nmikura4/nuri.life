import { useState } from 'react';
import { useChangedDuringRender } from '../../hooks/useChangedDuringRender';
import { SPHERE_COLORS, sphereColorIndex, safePhotoUrl } from '../../utils/lifeDashboard';
import { tr } from '../../i18n';

const box = { background: 'var(--item-bg)', padding: 'clamp(16px, 2.5vw, 24px)', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' };
const label = { display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '8px' };
const hint = { fontSize: '12px', color: 'var(--text-muted)', margin: '6px 0 0' };

/**
 * Настройки главной (N59): фото шапки (ссылка - Storage не включён), цитата и цвета сфер.
 * Пишется в settings/global: dashboardPhotoUrl, dashboardQuote, sphereColors {<проект>: 1..8}.
 */
const DashboardSettings = ({ projects = [], dashboard = {}, onSave }) => {
  const [photo, setPhoto] = useState(dashboard.photoUrl || '');
  const [quote, setQuote] = useState(dashboard.quote || '');
  // значения из базы пришли позже или поменялись в другой вкладке
  if (useChangedDuringRender([dashboard.photoUrl, dashboard.quote])) {
    setPhoto(dashboard.photoUrl || '');
    setQuote(dashboard.quote || '');
  }

  const photoBad = photo.trim() !== '' && !safePhotoUrl(photo);
  const savePhoto = () => {
    const value = photo.trim() === '' ? '' : safePhotoUrl(photo);
    if (photo.trim() !== '' && !value) return; // неверная ссылка не сохраняется, под полем подсказка
    if (value !== (dashboard.photoUrl || '')) onSave({ dashboardPhotoUrl: value });
  };
  const saveQuote = () => {
    const value = quote.trim().slice(0, 200);
    if (value !== (dashboard.quote || '')) onSave({ dashboardQuote: value });
  };
  const setColor = (project, n) => onSave({ sphereColors: { ...(dashboard.sphereColors || {}), [project]: n } });

  return (
    <div style={box}>
      <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '20px' }}>{tr('Главная страница')}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div>
          <label htmlFor="ds-photo" style={label}>{tr('Фото в шапке (ссылка)')}</label>
          <input
            id="ds-photo" className="neu-input" style={{ width: '100%' }} value={photo}
            onChange={(e) => setPhoto(e.target.value)} onBlur={savePhoto}
            placeholder={"https://…"} inputMode="url" aria-invalid={photoBad}
          />
          <p style={{ ...hint, color: photoBad ? 'var(--text-coral)' : hint.color }}>
            {photoBad ? tr('Нужна ссылка, начинающаяся с https://') : tr('Пусто - шапка с цветным фоном. Картинку загружает браузер с этого адреса.')}
          </p>
        </div>
        <div>
          <label htmlFor="ds-quote" style={label}>{tr('Цитата')}</label>
          <textarea
            id="ds-quote" className="neu-textarea" style={{ width: '100%', minHeight: '64px', resize: 'vertical' }} value={quote}
            onChange={(e) => setQuote(e.target.value)} onBlur={saveQuote} maxLength={200}
            placeholder={tr('Дисциплина сегодня - свобода завтра.')}
          />
        </div>
        <div>
          <span style={label}>{tr('Цвета сфер')}</span>
          {projects.length === 0 ? (
            <p style={hint}>{tr('Сферы - это проекты задач (вкладка Tasks).')}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {projects.map(p => {
                const current = sphereColorIndex(p, projects, dashboard.sphereColors);
                return (
                  <div key={p} role="radiogroup" aria-label={tr('Цвет сферы {name}', { name: p })} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ flex: '0 0 120px', minWidth: 0, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p}</span>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {Array.from({ length: SPHERE_COLORS }, (_, i) => i + 1).map(n => (
                        <button
                          key={n} type="button" role="radio" aria-checked={current === n} aria-label={tr('Цвет {n}', { n })}
                          onClick={() => setColor(p, n)}
                          style={{
                            width: '26px', height: '26px', borderRadius: '50%', cursor: 'pointer', padding: 0,
                            background: `var(--sphere-${n})`,
                            border: current === n ? '3px solid var(--text-main)' : '3px solid transparent',
                            boxShadow: current === n ? '0 0 0 2px var(--solid-card-bg) inset' : 'none',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardSettings;
