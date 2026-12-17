import { useId, useLayoutEffect, useRef } from 'react';
import { tr } from '../../i18n';
import './ThemeSwitch.css';

const transitionClass = 'theme-switching';
let stopActiveTransition;

function startThemeTransition() {
  stopActiveTransition?.();
  document.body.classList.add(transitionClass);

  // Оставляем время на отрисовку первого кадра перед началом перехода CSS.
  const timer = window.setTimeout(() => stop(), 550);
  function stop() {
    if (stopActiveTransition !== stop) return;
    window.clearTimeout(timer);
    document.body.classList.remove(transitionClass);
    stopActiveTransition = undefined;
  }

  stopActiveTransition = stop;
  return stop;
}

export default function ThemeSwitch({ theme, onThemeChange, variant = 'straight' }) {
  const id = useId();
  const trailId = `${id}-trail`;
  const focusMaskId = `${id}-focus-mask`;
  const requestedTheme = useRef(null);
  const stopTransition = useRef(null);
  const dark = theme === 'dark';
  const corner = variant === 'corner';
  const track = corner ? 'M18 18 H44 A48 48 0 0 1 92 66 V92' : 'M18 18 H66';

  useLayoutEffect(() => {
    if (requestedTheme.current !== theme) return;
    requestedTheme.current = null;
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      stopTransition.current = startThemeTransition();
    }
  }, [theme]);

  useLayoutEffect(() => () => stopTransition.current?.(), []);

  function toggle() {
    const nextTheme = dark ? 'light' : 'dark';
    requestedTheme.current = nextTheme;
    onThemeChange(nextTheme);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={tr('Dark theme')}
      className={`theme-switch theme-switch--${variant}`}
      onClick={toggle}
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
