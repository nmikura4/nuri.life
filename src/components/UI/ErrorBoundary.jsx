import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { tr } from '../../i18n';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, showDetails: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleClearCacheAndReload = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {
      console.warn('Failed to clear storage', e);
    }
    window.location.href = window.location.origin + '?ts=' + Date.now();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="standalone-page error-page">
          <div className="standalone-card" style={{ maxWidth: '480px', textAlign: 'center' }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'var(--error-icon-bg, var(--l3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px auto',
              color: 'var(--error-icon-ink, var(--l3t))'
            }}>
              <AlertTriangle size={32} />
            </div>

            <h2 style={{ fontSize: '20px', fontWeight: '700', marginBottom: '10px' }}>
              {tr('Something went wrong')}
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--error-muted, var(--text-muted))', marginBottom: '24px', lineHeight: 1.5 }}>
              {tr('An error occurred while loading the page. Try refreshing the page or clearing the app cache.')}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                onClick={this.handleReload}
                className="pill-btn primary"
              >
                <RefreshCw size={16} />
                {tr('Refresh Page')}
              </button>

              <button
                onClick={this.handleClearCacheAndReload}
                className="pill-btn"
              >
                {tr('Clear Local Cache & Reload')}
              </button>
            </div>

            {this.state.error && (
              <div style={{ marginTop: '20px', textAlign: 'left' }}>
                <button
                  onClick={() => this.setState(prev => ({ showDetails: !prev.showDetails }))}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    padding: '4px 0',
                    minHeight: '36px'
                  }}
                >
                  {this.state.showDetails ? tr('Hide technical details') : tr('Show technical details')}
                </button>
                {this.state.showDetails && (
                  <pre style={{
                    marginTop: '10px',
                    padding: '12px',
                    background: 'var(--item-bg)',
                    borderRadius: '10px',
                    fontSize: '11px',
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                    color: 'var(--text-coral)'
                  }}>
                    {this.state.error?.toString()}
                    {this.state.errorInfo?.componentStack}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
