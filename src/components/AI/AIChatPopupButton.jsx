import { Brain, X } from 'lucide-react';
import { Suspense } from 'react';
import { lazyChunk } from '../../utils/loadChunk';

const ChatInterface = lazyChunk('ChatInterface', () => import('./ChatInterface'));

/** Кнопка AI и всплывающий чат. */
const AIChatPopupButton = ({ isOpen, onToggle, isSidebarMenuOpen }) => (
  <div className={`ai-chat-btn ${isSidebarMenuOpen ? 'menu-open' : ''}`}>
    {isOpen && (
      <div className="glass-panel ai-chat-modal">
        <Suspense fallback={null}>
          <ChatInterface isPopup={true} />
        </Suspense>
      </div>
    )}
    <button type="button" onClick={onToggle} className="pill-btn primary neu-icon-btn ai-chat-toggle" aria-expanded={isOpen}>
      {isOpen ? <X size={24} /> : <Brain size={24} />}
    </button>
  </div>
);

export default AIChatPopupButton;
