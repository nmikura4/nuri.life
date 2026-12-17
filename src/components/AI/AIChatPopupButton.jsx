import { Brain, X } from 'lucide-react';
import ChatInterface from './ChatInterface';

/** Кнопка AI и всплывающий чат. */
const AIChatPopupButton = ({ isOpen, onToggle, isSidebarMenuOpen }) => (
  <div className={`ai-chat-btn ${isSidebarMenuOpen ? 'menu-open' : ''}`}>
    {isOpen && (
      <div className="glass-panel ai-chat-modal">
        <ChatInterface isPopup={true} />
      </div>
    )}
    <button type="button" onClick={onToggle} className="pill-btn primary neu-icon-btn ai-chat-toggle" aria-expanded={isOpen}>
      {isOpen ? <X size={24} /> : <Brain size={24} />}
    </button>
  </div>
);

export default AIChatPopupButton;
