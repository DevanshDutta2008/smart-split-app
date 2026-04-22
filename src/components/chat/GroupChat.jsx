import React, { useState, useEffect, useRef } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, query, orderBy, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';

const GroupChat = ({ groupId }) => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const { currentUser, userData } = useAuth();
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (!groupId) return;

    const q = query(
      collection(db, 'groups', groupId, 'messages'),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const messagesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setMessages(messagesData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [groupId]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    try {
      await addDoc(collection(db, 'groups', groupId, 'messages'), {
        text: newMessage,
        senderId: currentUser.uid,
        senderName: userData?.username || currentUser.email?.split('@')[0],
        senderPhoto: userData?.photoURL || null,
        createdAt: serverTimestamp(),
        readBy: [currentUser.uid]
      });
      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = timestamp.toDate();
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: '20px', textAlign: 'center' }}>
        <p>Loading chat...</p>
      </div>
    );
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '400px', padding: '0' }}>
      <div style={{ padding: '16px', borderBottom: '1px solid #eee', background: '#f9fafb', borderRadius: '16px 16px 0 0' }}>
        <h3 style={{ margin: 0 }}>💬 Group Chat</h3>
        <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>
          {messages.length} message{messages.length !== 1 ? 's' : ''}
        </p>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
        {messages.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#999', marginTop: '40px' }}>
            No messages yet. Start the conversation!
          </p>
        ) : (
          messages.map((message) => {
            const isOwnMessage = message.senderId === currentUser.uid;
            return (
              <div
                key={message.id}
                style={{
                  display: 'flex',
                  justifyContent: isOwnMessage ? 'flex-end' : 'flex-start',
                  marginBottom: '12px'
                }}
              >
                <div
                  style={{
                    maxWidth: '70%',
                    background: isOwnMessage ? '#667eea' : '#f3f4f6',
                    color: isOwnMessage ? 'white' : '#333',
                    padding: '10px 14px',
                    borderRadius: '18px',
                    wordWrap: 'break-word'
                  }}
                >
                  {!isOwnMessage && (
                    <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '4px', color: '#667eea' }}>
                      {message.senderName}
                    </div>
                  )}
                  <div>{message.text}</div>
                  <div style={{ fontSize: '10px', marginTop: '4px', opacity: 0.7 }}>
                    {message.createdAt ? formatTime(message.createdAt) : 'Sending...'}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} style={{ padding: '16px', borderTop: '1px solid #eee', display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Type a message..."
          style={{ flex: 1, padding: '10px', border: '1px solid #ddd', borderRadius: '20px', outline: 'none' }}
        />
        <button
          type="submit"
          style={{
            background: '#667eea',
            color: 'white',
            border: 'none',
            borderRadius: '20px',
            padding: '10px 20px',
            cursor: 'pointer'
          }}
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default GroupChat;