import { useState, useEffect, useRef } from 'react';
import Message from '../Message/Message';
import MessageInput from '../MessageInput/MessageInput';
import './ChatArea.css';

function ChatArea({ chat, chatId, currentUser }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [otherUser, setOtherUser] = useState(null);   // ← вернули
  const [members, setMembers] = useState([]);         // ← вернули
  const scrollRef = useRef(null);

  // Сообщения
  useEffect(() => {
    if (!chatId) return;
    const token = localStorage.getItem('access_token');
    setLoading(true);
    setShowInfo(false);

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

  // Участники + собеседник для личного чата
  useEffect(() => {
    if (!chatId) return;
    const token = localStorage.getItem('access_token');
    const myId = String(currentUser?.user_id ?? currentUser?.id ?? '');
  
    const normalizeUser = (p) => {
      const src = p.user || p; // поддержка вложенного { user: {...} }
      return {
        id: String(src.user_id ?? src.id ?? ''),
        name: [src.first_name, src.last_name].filter(Boolean).join(' ') || src.username || 'Пользователь',
        username: src.username || '',
        birth_date: src.birth_date || '',
        about: src.about || '',
        avatar_url: src.avatar_url || '',
      };
    };
  
    const pickFrom = (list) => {
      const norm = (list || []).map(normalizeUser);
      setMembers(norm);
      if (chat?.type === 'private') {
        setOtherUser(norm.find((u) => u.id !== myId) || null);
      } else {
        setOtherUser(null);
      }
    };
  
    const headers = { 'Authorization': `Bearer ${token}` };
  
    fetch(`http://localhost:8000/chats/${chatId}/participants`, { headers })
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => {
        if (Array.isArray(list) && list.length) {
          pickFrom(list);
        } else {
          // фолбэк: участники могут лежать внутри деталей чата
          return fetch(`http://localhost:8000/chats/${chatId}`, { headers })
            .then((r) => (r.ok ? r.json() : {}))
            .then((chatData) => pickFrom(chatData.participants || chatData.members || []));
        }
      })
      .catch((err) => console.error('Participants load error:', err));
  }, [chatId, chat, currentUser]);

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

            {isPrivate ? (
              <>
                <div className="info-avatar-large">
                  {otherUser?.avatar_url ? (
                    <img src={otherUser.avatar_url} alt="Аватар" className="info-avatar-img" />
                  ) : (
                    <span className="info-avatar-initial">
                      {(otherUser?.name || chatTitle)?.[0] || '?'}
                    </span>
                  )}
                </div>

                <h3 className="info-name-large">{otherUser?.name || chatTitle}</h3>

                <div className="info-fields">
                  <div className="info-field">
                    <span className="info-field-label">имя пользователя</span>
                    <span className="info-field-value">{otherUser?.username || '—'}</span>
                  </div>
                  <div className="info-field">
                    <span className="info-field-label">день рождения</span>
                    <span className="info-field-value">
                      {otherUser?.birth_date
                        ? new Date(otherUser.birth_date).toLocaleDateString('ru-RU')
                        : '—'}
                    </span>
                  </div>
                  <div className="info-field">
                    <span className="info-field-label">о себе</span>
                    <span className="info-field-value">{otherUser?.about || '—'}</span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="info-avatar">{chatTitle?.[0] || '?'}</div>
                <h3 className="info-name">{chatTitle}</h3>

                <div className="info-members">
                  <div className="info-members-title">{participantsCount} участников</div>
                  {members.map((m) => (
                    <div key={m.id} className="info-member">
                      <div className="info-member-avatar">{m.name?.[0] || '?'}</div>
                      <div className="info-member-info">
                        <div className="info-member-name">{m.name}</div>
                        <div className="info-member-username">{m.username || ''}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default ChatArea;