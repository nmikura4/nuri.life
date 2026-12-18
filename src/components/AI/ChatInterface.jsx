import { useState, useRef, useEffect } from 'react';
import { useAIAssistant } from '../../context/useAIAssistant';
import { Send, Bot, User, Loader2, Sparkles, Plus } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import '../UI/UI.css';
import { tr } from '../../i18n';

const ChatInterface = ({ isPopup = false }) => {
  const { messages, isTyping, sendMessage, clearChat, apiKey } = useAIAssistant();
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = (e) => {
    e.preventDefault();
    if (inputValue.trim()) {
      sendMessage(inputValue.trim());
      setInputValue('');
    }
  };

  return (
    <div className={isPopup ? 'ai-chat ai-chat-popup' : 'ai-chat'}>
      {/* Header */}
      <div className="ai-chat-header" style={{
        background: 'var(--item-bg)',
        borderBottom: '1px solid var(--card-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ 
            background: 'var(--chat-avatar-bg, var(--btn-solid-bg))',
            padding: '10px', 
            borderRadius: '50%',
            color: 'var(--btn-solid-fg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Bot size={24} />
          </div>
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>{tr('AI Coach')}</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0, display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Sparkles size={12} /> {tr('Powered by Gemini')}
            </p>
          </div>
        </div>
        <button 
          onClick={clearChat}
          className="neu-icon-btn"
          style={{ width: '40px', height: '40px' }}
          title={tr('New Chat')}
        >
          <Plus size={18} />
        </button>
      </div>

      {/* Messages */}
      <div className="ai-chat-messages">
        {messages.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, color: 'var(--text-muted)', textAlign: 'center' }}>
            <Bot size={48} style={{ marginBottom: '16px' }} />
            <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>{tr('Let\'s talk!')}</h4>
            <p style={{ fontSize: '14px', maxWidth: '250px' }}>
              {tr('Tell me your ideas, goals, or problems. I can help you figure things out and even create tasks or notes for you.')}
            </p>
            {!apiKey && (
              <div style={{ marginTop: '20px', background: 'var(--chat-notice-bg, var(--l3))', padding: '8px 16px', borderRadius: 'var(--chat-notice-radius, var(--radius-row))', color: 'var(--chat-notice-ink, var(--l3t))', fontSize: '12px', fontWeight: 600 }}>
                {tr('Please set your Gemini API Key in Settings first.')}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              flexDirection: msg.role === 'user' ? 'row-reverse' : 'row'
            }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: msg.role === 'user' ? 'var(--chat-user-bg, var(--h-panel))' : 'var(--chat-reply-bg, var(--item-bg))',
                color: 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: 'var(--shadow-inner)'
              }}>
                {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
              </div>
              <div className="ai-chat-message" style={{
                background: msg.role === 'user' ? 'var(--item-bg-hover)' : 'var(--solid-card-bg)',
                padding: '12px 16px',
                borderRadius: '16px',
                borderTopRightRadius: msg.role === 'user' ? '4px' : '16px',
                borderTopLeftRadius: msg.role === 'model' ? '4px' : '16px',
                fontSize: '14px',
                lineHeight: '1.5',
                color: 'var(--text-main)',
                whiteSpace: msg.role === 'user' ? 'pre-wrap' : 'normal'
              }}>
                {msg.role === 'user' ? (
                  msg.text
                ) : (
                  <ReactMarkdown 
                    components={{
                      p: ({node, ...props}) => <p style={{ margin: '0 0 8px 0' }} {...props} />,
                      ul: ({node, ...props}) => <ul style={{ margin: '0 0 8px 0', paddingLeft: '20px' }} {...props} />,
                      ol: ({node, ...props}) => <ol style={{ margin: '0 0 8px 0', paddingLeft: '20px' }} {...props} />,
                      li: ({node, ...props}) => <li style={{ marginBottom: '4px' }} {...props} />,
                      code: ({node, ...props}) => <code style={{ background: 'var(--item-bg-hover)', padding: '2px 4px', borderRadius: '4px', fontSize: '13px' }} {...props} />,
                      pre: ({node, ...props}) => <pre style={{ background: 'var(--item-bg-hover)', padding: '8px', borderRadius: '8px', overflowX: 'auto', fontSize: '13px', margin: '0 0 8px 0' }} {...props} />,
                      // Картинки из ответа модели не загружаются: внешний сервер узнал бы IP и время (аудит F14)
                      img: ({alt}) => <span>[{tr('image')}{alt ? `: ${alt}` : ''}]</span>,
                      a: ({node, ...props}) => <a {...props} target="_blank" rel="noopener noreferrer" />
                    }}
                  >
                    {msg.text}
                  </ReactMarkdown>
                )}
              </div>
            </div>
          ))
        )}
        
        {isTyping && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'var(--item-bg)',
              color: 'var(--text-main)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--shadow-inner)'
            }}>
              <Bot size={16} />
            </div>
            <div style={{
              background: 'var(--solid-card-bg)',
              padding: '12px 16px',
              borderRadius: '16px',
              borderTopLeftRadius: '4px',
              border: '1px solid var(--card-border)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: 'var(--text-muted)'
            }}>
              <Loader2 size={16} className="lucide-spin" style={{ animation: 'spin 2s linear infinite' }} />
              <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
              {tr('Thinking...')}
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="ai-chat-compose" style={{ borderTop: '1px solid var(--card-border)', background: 'var(--item-bg)' }}>
        <form onSubmit={handleSend} style={{ display: 'flex', gap: '12px' }}>
          <input 
            type="text" 
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={tr('Type your message...')}
            className="neu-input ai-input"
            disabled={isTyping}
          />
          <button 
            type="submit" 
            disabled={!inputValue.trim() || isTyping}
            className="pill-btn primary neu-icon-btn ai-send"
          >
            <Send size={18} style={{ marginLeft: '4px' }} />
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatInterface;
