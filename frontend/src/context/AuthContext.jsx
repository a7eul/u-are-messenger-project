import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [chats, setChats] = useState([]);
  const [messagesByChatId, setMessagesByChatId] = useState({});
  const [loading, setLoading] = useState(true);

  const loadAllData = async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const [meRes, chatsRes] = await Promise.all([
        fetch('http://localhost:8000/me', { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch('http://localhost:8000/chats', { headers: { 'Authorization': `Bearer ${token}` } }),
      ]);

      if (!meRes.ok || !chatsRes.ok) throw new Error('Ошибка загрузки');

      const user = await meRes.json();
      setCurrentUser(user);

      const chatsData = await chatsRes.json();
      const uniqueChats = chatsData.filter(
        (chat, index, self) => index === self.findIndex(c => c.chat_id === chat.chat_id)
      );

      const mappedChats = uniqueChats.map(chat => ({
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
      setChats(mappedChats);

      const messagesPromises = mappedChats.map(chat =>
        fetch(`http://localhost:8000/chats/${chat.id}/messages?limit=50`, {
          headers: { 'Authorization': `Bearer ${token}` },
        })
          .then(res => res.ok ? res.json() : [])
          .then(msgs => ({ chatId: chat.id, messages: msgs }))
          .catch(() => ({ chatId: chat.id, messages: [] }))
      );

      const messagesResults = await Promise.all(messagesPromises);
      const messagesMap = {};
      messagesResults.forEach(({ chatId, messages }) => {
        messagesMap[chatId] = messages.map(m => ({
          message_id: m.message_id,
          sender: { username: m.sender_name },
          created_at: m.created_at,
          content: m.content,
          reply_to: null,
          grouped: false,
          is_deleted: m.is_deleted,
        })).reverse();
      });

      setMessagesByChatId(messagesMap);
    } catch (err) {
      console.error('AuthContext load error:', err);
      localStorage.removeItem('access_token');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const addMessage = (chatId, message) => {
    setMessagesByChatId(prev => {
      const chatMessages = prev[chatId] || [];
      return {
        ...prev,
        [chatId]: [...chatMessages, message],
      };
    });
  };

  const updateChatPreview = (chatId, msg) => {
  setChats(prev => {
    const idx = prev.findIndex(c => c.id === chatId);
    if (idx === -1) return prev;
    const updated = [...prev];
    updated[idx] = {
      ...updated[idx],
      message: `${msg.sender?.username || 'Вы'}: ${msg.content}`,
    };
    const [moved] = updated.splice(idx, 1);
    return [moved, ...updated];
  });
};

  
    const replaceMessage = (chatId, tempId, realMessage) => {
    setMessagesByChatId(prev => {
        const messages = prev[chatId] || [];
        const idx = messages.findIndex(m => m.message_id === tempId);
        if (idx === -1) return prev;
        const newMessages = [...messages];
        newMessages[idx] = realMessage;
        return { ...prev, [chatId]: newMessages };
    });
    };

    const value = {
        currentUser,
        setCurrentUser,
        chats,
        setChats,
        messagesByChatId,
        addMessage,
        replaceMessage,
        updateChatPreview,
        loading,
        reload: loadAllData,
    };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}