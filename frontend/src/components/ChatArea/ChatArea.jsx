import { useState, useEffect, useRef } from 'react';
import Message from '../Message/Message';
import MessageInput from '../MessageInput/MessageInput';
import { useAuth } from '../../context/AuthContext';
import './ChatArea.css';

function ChatArea({ chat, chatId, currentUser }) {
  const { messagesByChatId, addMessage, replaceMessage, updateChatPreview } = useAuth();
  const [loading, setLoading] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [otherUser, setOtherUser] = useState(null);
  const [members, setMembers] = useState([]);
  const [participantsLoaded, setParticipantsLoaded] = useState(false);
  const scrollRef = useRef(null);
  const [showUserPanel, setShowUserPanel] = useState(false);
  const [userProfile, setUserProfile] = useState(null);

  const messages = chatId ? (messagesByChatId[chatId] || []) : [];

  useEffect(() => {
    if (chatId && messages.length > 0) {
      setTimeout(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
      }, 50);
    }
  }, [chatId, messages.length]);

  useEffect(() => {
    setParticipantsLoaded(false);
    setMembers([]);
    setOtherUser(null);
  }, [chatId]);

  useEffect(() => {
    if (!chatId) return;
    const token = localStorage.getItem('access_token');
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://localhost:8000/chats/${chatId}/messages`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.length) return;
        const last = data[0];
        updateChatPreview?.(chatId, {
          sender: { username: last.sender_name },
          content: last.content,
        });
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [chatId, updateChatPreview]);

  const loadParticipants = async () => {
    if (participantsLoaded || !chatId) return;
    const token = localStorage.getItem('access_token');
    const myId = String(currentUser?.user_id ?? currentUser?.id ?? '');

    try {
      const res = await fetch(`http://localhost:8000/chats/${chatId}/participants`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Не удалось загрузить участников');
      const list = await res.json();

      const norm = list.map((src) => ({
        id: String(src.user_id ?? src.id ?? ''),
        name: [src.first_name, src.last_name].filter(Boolean).join(' ') || src.username || 'Пользователь',
        username: src.username || '',
        birth_date: src.birth_date || '',
        about: src.about || '',
        avatar_url: src.avatar_url || '',
      }));

      setMembers(norm);
      if (chat?.type === 'private') {
        setOtherUser(norm.find((u) => u.id !== myId) || null);
      } else {
        setOtherUser(null);
      }
      setParticipantsLoaded(true);
    } catch (err) {
      console.error('Participants load error:', err);
    }
  };

  const handleInfoOpen = () => {
    setShowInfo(true);
    loadParticipants();
  };

  const handleSend = async (content, file) => {
    if ((!content.trim() && !file) || !chatId) return;
    const token = localStorage.getItem('access_token');

    const tempId = `temp-${Date.now()}`;
    const tempMsg = {
      message_id: tempId,
      sender: { username: currentUser?.username || 'You' },
      created_at: new Date().toISOString(),
      content: content.trim() || (file ? `📎 ${file.name}` : ''),
      reply_to: null,
      grouped: false,
      is_deleted: false,
    };

    addMessage(chatId, tempMsg);
    updateChatPreview(chatId, tempMsg);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }, 50);

    try {
      let res;
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        if (content.trim()) fd.append('content', content);
        res = await fetch(`http://localhost:8000/chats/${chatId}/messages`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: fd,
        });
      } else {
        res = await fetch(`http://localhost:8000/chats/${chatId}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ content }),
        });
      }

      if (res.ok) {
        const newMsg = await res.json();
        const realMsg = {
          message_id: newMsg.message_id,
          sender: { username: newMsg.sender_name },
          created_at: newMsg.created_at,
          content: newMsg.content || (file ? `📎 ${file.name}` : ''),
          reply_to: null,
          grouped: false,
          is_deleted: false,
        };
        replaceMessage(chatId, tempId, realMsg);
        updateChatPreview(chatId, realMsg);
      }
    } catch (err) {
      console.error('Send error:', err);
    }
  };

  const handleUserClick = async (sender) => {
    if (!sender?.username) return;

    const found = members.find((m) => m.username === sender.username);
    if (found) {
      setUserProfile(found);
      setShowUserPanel(true);
      return;
    }

    const token = localStorage.getItem('access_token');
    try {
      const res = await fetch(`http://localhost:8000/users/${sender.username}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const normalized = {
          id: String(data.user_id ?? data.id ?? ''),
          name: [data.first_name, data.last_name].filter(Boolean).join(' ') || data.username || 'Пользователь',
          username: data.username || '',
          birth_date: data.birth_date || '',
          about: data.about || '',
          avatar_url: data.avatar_url || '',
        };
        setUserProfile(normalized);
        setShowUserPanel(true);
      }
    } catch (err) {
      console.error('User profile load error:', err);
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
          onClick={handleInfoOpen}
        >
          {chatTitle}
        </button>
        <div className="chat-area-subtitle">
          {isPrivate ? 'Личный чат' : `${participantsCount} участников`}
        </div>
      </div>

      <div className="messages-container" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="messages-empty">Нет сообщений</div>
        ) : (
          messages.map((msg) => (
            <Message
              key={msg.message_id}
              {...msg}
              onUserClick={handleUserClick}
            />
          ))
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

      {showUserPanel && userProfile && (
        <div className="info-overlay" onClick={() => setShowUserPanel(false)}>
          <aside className="info-panel" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="info-close"
              aria-label="Закрыть"
              onClick={() => setShowUserPanel(false)}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            <div className="info-avatar-large">
              {userProfile.avatar_url ? (
                <img src={userProfile.avatar_url} alt="Аватар" className="info-avatar-img" />
              ) : (
                <span className="info-avatar-initial">
                  {userProfile.name?.[0] || '?'}
                </span>
              )}
            </div>

            <h3 className="info-name-large">{userProfile.name}</h3>

            <div className="info-fields">
              <div className="info-field">
                <span className="info-field-label">имя пользователя</span>
                <span className="info-field-value">{userProfile.username || '—'}</span>
              </div>
              <div className="info-field">
                <span className="info-field-label">день рождения</span>
                <span className="info-field-value">
                  {userProfile.birth_date
                    ? new Date(userProfile.birth_date).toLocaleDateString('ru-RU')
                    : '—'}
                </span>
              </div>
              <div className="info-field">
                <span className="info-field-label">о себе</span>
                <span className="info-field-value">{userProfile.about || '—'}</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default ChatArea;