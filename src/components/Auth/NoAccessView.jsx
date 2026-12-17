import GlassCard from '../UI/GlassCard';
import { tr } from '../../i18n';

/** Вход прошёл, но человек не приглашён или доступ закрыт (N75) */
const NoAccessView = ({ onLogout }) => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100dvh', padding: '20px', boxSizing: 'border-box' }}>
    <GlassCard style={{ padding: '32px', maxWidth: '400px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
      <h1 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>{tr('This account has no access.')}</h1>
      <p style={{ color: 'var(--text-muted)', margin: 0 }}>{tr('Ask the owner to open it for you.')}</p>
      <button type="button" className="pill-btn primary" onClick={onLogout}>{tr('Logout')}</button>
    </GlassCard>
  </div>
);

export default NoAccessView;
