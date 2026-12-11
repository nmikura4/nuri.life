import { Brain, X } from 'lucide-react';
import ChatInterface from './ChatInterface';

/** Круглая кнопка AI в правом нижнем углу и всплывающий чат над ней. Сдвигается, когда открыто меню. */
const AIChatPopupButton = ({ isOpen, onToggle, isSidebarMenuOpen }) => (
  <div className="ai-chat-btn" style={{
    position: 'fixed',
    zIndex: 9999,
    pointerEvents: 'none',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
  }}>
    {isOpen && (
      <div className="glass-panel ai-chat-modal" style={{
        animation: 'slideUp 0.3s ease',
        padding: 0,
        pointerEvents: 'auto',
      }}>
        <ChatInterface isPopup={true} />
      </div>
    )}

    <div style={{
      transform: isSidebarMenuOpen ? 'translateX(-80px)' : 'translateX(0)',
      transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
    }}>
      <button 
        onClick={onToggle}
        style={{
          width: '60px',
          height: '60px',
          borderRadius: '50%',
          background: 'var(--primary-gradient)',
          color: 'white',
          border: 'none',
          boxShadow: 'var(--shadow-card)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          pointerEvents: 'auto',
          transition: 'transform 0.2s ease, box-shadow 0.2s ease'
        }}
        onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
        onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
      >
        {isOpen ? <X size={28} /> : <Brain size={28} />}
      </button>
    </div>
  </div>
);

export default AIChatPopupButton;
