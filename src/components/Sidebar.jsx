import { useState, useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import GlassCard from './UI/GlassCard';
import { Home, CheckSquare, Settings, Wallet, StickyNote, Activity, LogOut, Brain, Menu, Calendar, Vote, Sun } from 'lucide-react';
import { tr } from '../i18n';
import { canView } from '../utils/access';

const TooltipButton = ({ icon: Icon, label, to, onClick, color }) => {
  const [tooltipDismissed, setTooltipDismissed] = useState(undefined);
  const tooltipProps = {
    'data-tooltip-dismissed': tooltipDismissed,
    onMouseLeave: () => {
      if (tooltipDismissed === 'all') setTooltipDismissed('focus');
    },
    onBlur: (event) => {
      const nextFocus = event.relatedTarget ?? event.target.ownerDocument.activeElement;
      if (nextFocus !== event.target) setTooltipDismissed(undefined);
    },
  };
  const handleClick = (event) => {
    setTooltipDismissed('all');
    onClick?.(event);
  };

  if (to) {
    return (
      <NavLink to={to} className="sidebar-link sidebar-tooltip-container" title={label} aria-label={label} onClick={handleClick} {...tooltipProps}>
        {({ isActive }) => (
          <>
            <span className={isActive ? 'neu-btn active' : 'neu-btn'}>
              <Icon size={20} color={color || 'currentColor'} aria-hidden="true" />
            </span>
            <span className="sidebar-tooltip" aria-hidden="true">{label}</span>
          </>
        )}
      </NavLink>
    );
  }

  return (
    <div className="sidebar-tooltip-container" title={label} {...tooltipProps}>
      <button type="button" className="neu-btn" aria-label={label} onClick={handleClick}>
        <Icon size={20} color={color || 'currentColor'} aria-hidden="true" />
      </button>
      <div className="sidebar-tooltip" aria-hidden="true">{label}</div>
    </div>
  );
};

const Sidebar = ({ user, avatarUrl, onLogout, onMenuToggle }) => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const isOwner = !user?.guest; // приглашённому - только открытые ему разделы (N75)

  useEffect(() => {
    if (onMenuToggle) {
      onMenuToggle(isMoreMenuOpen);
    }
  }, [isMoreMenuOpen, onMenuToggle]);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 900);
      if (window.innerWidth > 900) {
        setIsMoreMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (isMobile) {
    return (
      <GlassCard className="sidebar sidebar-mobile">
        {isOwner && <TooltipButton label={tr('Dashboard')} icon={Home} to="/" />}
        {isOwner && <TooltipButton label={tr('Day')} icon={Sun} to="/day" />}
        {canView(user, 'tasks') && <TooltipButton label={tr('Tasks')} icon={CheckSquare} to="/tasks" />}
        {isOwner && <TooltipButton label={tr('Decisions')} icon={Vote} to="/decisions" />}
        {canView(user, 'tasks') && <TooltipButton label={tr('Calendar')} icon={Calendar} to="/calendar" />}
        {canView(user, 'finances') && <TooltipButton label={tr('Finances')} icon={Wallet} to="/finances" />}
        {!isOwner && canView(user, 'notes') && <TooltipButton label={tr('Notes')} icon={StickyNote} to="/notes" />}
        {!isOwner && canView(user, 'habits') && <TooltipButton label={tr('Habits')} icon={Activity} to="/habits" />}
        
        <div ref={menuRef} className="sidebar-more">
          <TooltipButton label={tr('More')} icon={Menu} onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)} color={isMoreMenuOpen ? "var(--accent-blue)" : "currentColor"} />
          
          {isMoreMenuOpen && (
            <div className="sidebar-more-panel">
              {isOwner && <TooltipButton label={tr('Notes')} icon={StickyNote} to="/notes" onClick={() => setIsMoreMenuOpen(false)} />}
              {isOwner && <TooltipButton label={tr('Habits')} icon={Activity} to="/habits" onClick={() => setIsMoreMenuOpen(false)} />}
              {isOwner && <TooltipButton label={tr('AI Coach')} icon={Brain} to="/ai" onClick={() => setIsMoreMenuOpen(false)} />}
              {isOwner && <TooltipButton label={tr('Settings')} icon={Settings} to="/settings" onClick={() => setIsMoreMenuOpen(false)} />}
              {isOwner && <div className="sidebar-divider" />}
              <TooltipButton label={tr('Logout')} icon={LogOut} onClick={() => { setIsMoreMenuOpen(false); onLogout(); }} color="var(--accent-coral)" />
            </div>
          )}
        </div>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="sidebar">
      {avatarUrl ? (
        <img className="sidebar-avatar" src={avatarUrl} alt={tr('Avatar')} />
      ) : (
        <div className="sidebar-avatar-placeholder"></div>
      )}

      <div className="sidebar-nav-group">
        {isOwner && <TooltipButton label={tr('Dashboard')} icon={Home} to="/" />}
        {isOwner && <TooltipButton label={tr('Day')} icon={Sun} to="/day" />}
        {canView(user, 'tasks') && <TooltipButton label={tr('Tasks')} icon={CheckSquare} to="/tasks" />}
        {isOwner && <TooltipButton label={tr('Decisions')} icon={Vote} to="/decisions" />}
        {canView(user, 'tasks') && <TooltipButton label={tr('Calendar')} icon={Calendar} to="/calendar" />}
        {canView(user, 'finances') && <TooltipButton label={tr('Finances')} icon={Wallet} to="/finances" />}
        {canView(user, 'notes') && <TooltipButton label={tr('Notes')} icon={StickyNote} to="/notes" />}
        {canView(user, 'habits') && <TooltipButton label={tr('Habits')} icon={Activity} to="/habits" />}
        {isOwner && <TooltipButton label={tr('AI Coach')} icon={Brain} to="/ai" />}
      </div>

      <div className="sidebar-bottom-group">
        {isOwner && <TooltipButton label={tr('Settings')} icon={Settings} to="/settings" />}
        <TooltipButton label={tr('Logout')} icon={LogOut} onClick={onLogout} color="var(--accent-coral)" />
      </div>
    </GlassCard>
  );
};

export default Sidebar;
