import { useId, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { tr } from '../../i18n';
import './ThemeSwitch.css';

const transitionClass = 'theme-switching';
let activeTransition;

function toggleTheme(button, onThemeChange) {
  if (activeTransition) {
    activeTransition.queuedToggle = activeTransition.queuedToggle ? null : () => {
      if (button.isConnected) toggleTheme(button, onThemeChange);
    };
    return;
  }

  const nextTheme = button.getAttribute('aria-checked') === 'true' ? 'light' : 'dark';
  const applyTheme = () => onThemeChange(nextTheme, { immediateTheme: true });
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      typeof document.startViewTransition !== 'function') {
    applyTheme();
    return;
  }

  const root = document.documentElement;
  const session = { button, queuedToggle: null, cancel };
  let transition;

  function handleDocumentClick(event) {
    // Пока видны снимки, Chromium направляет щелчок на html.
    if (event.target !== root) return;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    if (event.clientX >= left && event.clientX < right &&
        event.clientY >= top && event.clientY < bottom) {
      toggleTheme(button, onThemeChange);
    }
  }

  function cleanup() {
    document.removeEventListener('click', handleDocumentClick);
    button.style.removeProperty('view-transition-name');
    root.classList.remove(transitionClass);
    activeTransition = undefined;
  }

  function cancel() {
    cleanup();
    transition?.skipTransition();
  }

  function finish() {
    if (activeTransition !== session) return;
    cleanup();
    session.queuedToggle?.();
  }

  activeTransition = session;
  root.classList.add(transitionClass);
  button.style.setProperty('view-transition-name', 'theme-switch');
  document.addEventListener('click', handleDocumentClick);

  try {
    transition = document.startViewTransition(() => {
      if (activeTransition === session) flushSync(applyTheme);
    });
  } catch {
    cleanup();
    applyTheme();
    return;
  }

  transition.ready.catch(() => {});
  transition.updateCallbackDone.catch(() => {});
  transition.finished.then(finish, finish);
}

export default function ThemeSwitch({ theme, onThemeChange, variant = 'straight' }) {
  const id = useId();
  const trailId = `${id}-trail`;
  const focusMaskId = `${id}-focus-mask`;
  const buttonRef = useRef(null);
  const dark = theme === 'dark';
  const corner = variant === 'corner';
  const track = corner ? 'M18 18 H44 A48 48 0 0 1 92 66 V92' : 'M18 18 H66';

  useLayoutEffect(() => {
    const button = buttonRef.current;
    return () => {
      if (activeTransition?.button === button) activeTransition.cancel();
    };
  }, []);

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={tr('Dark theme')}
      className={`theme-switch theme-switch--${variant}`}
      onClick={(event) => toggleTheme(event.currentTarget, onThemeChange)}
    >
      <svg className="theme-switch__rail" viewBox={corner ? '0 0 110 110' : '0 0 84 36'} aria-hidden="true">
        <defs>
          <mask id={focusMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="white" />
            <path d={track} stroke="black" strokeWidth="26" />
          </mask>
          <linearGradient id={trailId} x1="0" y1="0" x2={corner ? '92' : '66'} y2={corner ? '78' : '0'} gradientUnits="userSpaceOnUse">
            <stop offset="0.2" stopOpacity="0" />
            <stop offset="1" />
          </linearGradient>
        </defs>
        <path className="theme-switch__hit" d={track} />
        <path className="theme-switch__focus" d={track} mask={`url(#${focusMaskId})`} />
        <path className="theme-switch__rim" d={track} />
        <path className="theme-switch__groove" d={track} />
        <path
          className="theme-switch__trail"
          stroke={`url(#${trailId})`}
          pathLength="100"
          d={corner ? 'M18 18 H44 A48 48 0 0 1 92 66 V84' : 'M18 18 H59'}
        />
      </svg>
      <span className="theme-switch__stage" aria-hidden="true">
        <span className="theme-switch__capsule">
          <span className="theme-switch__knob">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M8 1.5v2 M8 12.5v2 M1.5 8h2 M12.5 8h2 M3.4 3.4l1.4 1.4 M11.2 11.2l1.4 1.4 M3.4 12.6l1.4-1.4 M11.2 4.8l1.4-1.4" />
            </svg>
          </span>
        </span>
      </span>
    </button>
  );
}
