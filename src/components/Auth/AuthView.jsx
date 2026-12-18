import { useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup, sendPasswordResetEmail, setPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
import { auth, googleProvider } from '../../firebase';
import { markSessionOnly } from '../../utils/accountStorage';
import { tr } from '../../i18n';

// Регистрации нет (N75): новые аккаунты закрыты и на сервере, вход через Google новому человеку аккаунт не создаёт
const isClosed = (err) => err.code === 'auth/admin-restricted-operation' || err.code === 'auth/operation-not-allowed';

const AuthView = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      markSessionOnly(!rememberMe); // без «Remember me» данные аккаунта в браузере живут только во вкладке (N63)
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      console.error(err);
      if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        setError(tr('Invalid email or password.'));
      } else {
        setError(tr('Authentication failed: ') + err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      markSessionOnly(!rememberMe);
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      setError(isClosed(err) ? tr('This account has no access.') : tr('Google sign-in error: ') + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!email) {
      setError(tr('Please enter your email to reset password.'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setSuccessMsg(tr('Password reset link has been sent to your email.'));
    } catch (err) {
      console.error(err);
      if (err.code === 'auth/user-not-found') {
        setError(tr('User with this email was not found.'));
      } else {
        setError(tr('Error resetting password: ') + err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="standalone-page auth-page">
      <div className="standalone-card">
        <div style={{ textAlign: 'center', marginBottom: '30px' }}>
          <h1 style={{ 
            fontSize: '28px', 
            fontWeight: '700', 
            color: 'var(--text-main)',
            margin: 0
          }}>
            {tr('Sign In')}
          </h1>
        </div>

        {error && (
          <div style={{
            color: 'var(--auth-error, var(--text-coral))',
            padding: '10px',
            fontSize: '14px',
            textAlign: 'center',
            marginBottom: '20px'
          }}>
            {error}
          </div>
        )}

        {successMsg && (
          <div style={{
            color: 'var(--text-ok)',
            padding: '10px',
            fontSize: '14px',
            textAlign: 'center',
            marginBottom: '20px'
          }}>
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Email */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '14px', color: 'var(--text-muted)', paddingLeft: '5px' }}>{tr('Email')}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="info@nuri.life"
              required
              className="neu-input"
              style={{
                width: '100%',
                padding: '16px 20px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '14px', color: 'var(--text-muted)', paddingLeft: '5px' }}>{tr('Password')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tr('Enter Password')}
              required
              className="neu-input"
              style={{
                width: '100%',
                padding: '16px 20px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Remember Me & Forget Password */}
          <div className="auth-options">
            <div 
              style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
              onClick={() => setRememberMe(!rememberMe)}
            >
              <div className="auth-check">
                {rememberMe && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                )}
              </div>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{tr('Remember me')}</span>
            </div>
            <span onClick={handleResetPassword} style={{ fontSize: '13px', color: 'var(--text-muted)', cursor: 'pointer' }}>{tr('Forget password?')}</span>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="pill-btn primary auth-submit"
            style={{ width: '100%', padding: 'var(--auth-submit-padding, 12px 16px)', fontSize: '16px', marginTop: '10px' }}
            onMouseOver={(e) => !loading && (e.currentTarget.style.transform = 'translateY(-2px)')}
            onMouseOut={(e) => !loading && (e.currentTarget.style.transform = 'translateY(0)')}
            onMouseDown={(e) => !loading && (e.currentTarget.style.transform = 'translateY(2px)')}
            onMouseUp={(e) => !loading && (e.currentTarget.style.transform = 'translateY(-2px)')}
          >
            {loading ? tr('Please wait...') : tr('Sign In')}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '30px', marginBottom: '20px' }}>
          <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{tr('or sign in with')}</span>
        </div>

        {/* Social Buttons */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '15px' }}>
          {[
            { id: 'google', icon: <span style={{ fontWeight: 'bold', fontSize: '18px', fontFamily: 'sans-serif' }}>G</span>, action: handleGoogleSignIn }
          ].map((social) => (
            <button
              key={social.id}
              onClick={social.action}
              className="neu-icon-btn"
              style={{ borderRadius: '50%' }}
              onMouseOver={(e) => {
                e.currentTarget.style.boxShadow = 'var(--shadow-inner)';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.boxShadow = 'var(--shadow-soft)';
              }}
            >
              {social.icon}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AuthView;

