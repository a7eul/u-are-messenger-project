import { useState, useEffect } from 'react';
import Sidebar from '../../components/Sidebar/Sidebar';
import ChatArea from '../../components/ChatArea/ChatArea';
import NarrowPanel from '../../components/NarrowPanel/NarrowPanel';
import './ChatPage.css';

function ChatPage() {
  const [activeChatId, setActiveChatId] = useState(null);
  const [activeChat, setActiveChat] = useState(null);
  const [chats, setChats] = useState([]);
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setAuthError('Токен не найден');
      return;
    }

    Promise.all([
      fetch('http://localhost:8000/me', { headers: { 'Authorization': `Bearer ${token}` } }),
      fetch('http://localhost:8000/chats', { headers: { 'Authorization': `Bearer ${token}` } }),
      fetch('http://localhost:8000/users/search?query=a', { headers: { 'Authorization': `Bearer ${token}` } }),
    ])
      .then(async ([meRes, chatsRes, usersRes]) => {
        if (!meRes.ok || !chatsRes.ok) throw new Error('Ошибка загрузки данных');
        setCurrentUser(await meRes.json());
        
        const chatsData = await chatsRes.json();
        const uniqueChats = chatsData.filter(
          (chat, index, self) => index === self.findIndex(c => c.chat_id === chat.chat_id)
        );

        const mapped = uniqueChats.map(chat => ({
          id: chat.chat_id,
          name: chat.title || 'Без названия',
          username: chat.type === 'private' ? 'Личный чат' : `Группа · ${chat.participants_count}`,
          message: chat.last_message
            ? `${chat.last_message.sender_name}: ${chat.last_message.content}`
            : 'Нет сообщений',
          type: chat.type,
          participants_count: chat.participants_count,
          created_at: chat.created_at,
        }));
        setChats(mapped);

        if (usersRes.ok) {
          const usersData = await usersRes.json();
          setUsers(usersData);
        }
      })
      .catch((err) => setAuthError(err.message));
  }, []);

  if (authError) {
    localStorage.removeItem('access_token');
    window.location.href = '/login';
    return null;
  }
  const handleMessageSent = (chatId, preview) => {
    setChats((prev) => {
      const idx = prev.findIndex((c) => c.id === chatId);
      if (idx === -1) return prev;
      const updated = { ...prev[idx], message: preview };
      return [updated, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleSelectChat = (chatId, chatObj) => {
    setActiveChatId(chatId);
    if (chatObj) {
      setActiveChat(chatObj);
    } else {
      const chat = chats.find(c => c.id === chatId);
      setActiveChat(chat);
    }
  };

  return (
    <div className="chat-page">
      <header className="chat-header" />
      <NarrowPanel />
      <Sidebar 
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        chats={chats}
        setChats={setChats}
        users={users}
      />
      <ChatArea
        chat={chats.find((c) => c.id === activeChatId)}
        chatId={activeChatId}
        currentUser={currentUser}
        onMessageSent={handleMessageSent}
      />
    </div>
  );
}

export default ChatPage;