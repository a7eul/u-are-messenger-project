import { useState, useEffect, useRef } from 'react';
import Message from '../Message/Message';
import MessageInput from '../MessageInput/MessageInput';
import './ChatArea.css';

function ChatArea({ chat, chatId, currentUser }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!chatId) return;

    const token = localStorage.getItem('access_token');
    setLoading(true);

    fetch(`http://localhost:8000/chats/${chatId}/messages`, {
      headers: { 'Authorization': `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Ошибка загрузки сообщений');
        return res.json();
      })
          .then((messagesData) => {
          const mapped = messagesData.map((m) => ({
            message_id: m.message_id,
            sender: { username: m.sender_name },
            created_at: m.created_at,
            content: m.content,
            reply_to: null,
            grouped: false,
            is_deleted: m.is_deleted,
          }));
          setMessages(mapped.reverse());
          setTimeout(() => {
            scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
          }, 50);
        })
      .catch((err) => console.error('ChatArea load error:', err))
      .finally(() => setLoading(false));
  }, [chatId]);

  const handleSend = async (content) => {
    if (!content.trim()) return;
    const token = localStorage.getItem('access_token');
    try {
      const res = await fetch(`http://localhost:8000/chats/${chatId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      });
      if (res.ok) {
        const newMsg = await res.json();
        const mapped = {
          message_id: newMsg.message_id,
          sender: { username: newMsg.sender_name },
          created_at: newMsg.created_at,
          content: newMsg.content,
          reply_to: null,
          grouped: false,
          is_deleted: false,
        };
        setMessages((prev) => [...prev, mapped]);
        setTimeout(() => {
          scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
        }, 50);
      }
    } catch (err) {
      console.error('Send error:', err);
    }
  };

  const chatTitle = chat?.name || 'Чат';
  const chatType = chat?.type || 'group';
  const participantsCount = chat?.participants_count || 0;
  const isPrivate = chatType === 'private';

  if (!chatId) {
    return (
      <div className="chat-area">
        <div className="chat-area__empty">Выберите чат</div>
      </div>
    );
  }

  return (
    <div className="chat-area">
      <div className="chat-area-header">
        <button
          type="button"
          className="chat-area-title chat-area-title--clickable"
          onClick={() => setShowInfo(true)}
        >
          {chatTitle}
        </button>
        <div className="chat-area-subtitle">
          {isPrivate ? 'Личный чат' : `${participantsCount} участников`}
        </div>
      </div>

      <div className="messages-container" ref={scrollRef}>
        {loading && messages.length === 0 ? (
          <div className="messages-loading">Загрузка...</div>
        ) : (
          messages.map((msg) => <Message key={msg.message_id} {...msg} />)
        )}
      </div>

      <MessageInput onSend={handleSend} />

      {showInfo && (
        <div className="info-overlay" onClick={() => setShowInfo(false)}>
          <aside className="info-panel" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="info-close"
              aria-label="Закрыть"
              onClick={() => setShowInfo(false)}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            <div className="info-avatar">
              {chatTitle?.[0] || '?'}
            </div>

            <h3 className="info-name">{chatTitle}</h3>

            <div className="info-fields">
              <div className="info-field">
                <span className="info-field-label">Тип чата</span>
                <span className="info-field-value">{isPrivate ? 'Личный' : 'Групповой'}</span>
              </div>
              <div className="info-field">
                <span className="info-field-label">Участников</span>
                <span className="info-field-value">{participantsCount}</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default ChatArea;