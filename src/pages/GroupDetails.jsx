import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs, addDoc, orderBy, onSnapshot, serverTimestamp, deleteDoc, updateDoc, arrayRemove } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import AddExpenseModal from '../components/expenses/AddExpenseModal';
import AddMemberModal from '../components/groups/AddMemberModal';
import { calculateBalances, simplifyDebts, getUserBalanceSummary, getUserDetailedBalances } from '../services/debtCalculator';

// Group Chat Component
const GroupChat = ({ groupId }) => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const { currentUser, userData } = useAuth();
  const messagesEndRef = useRef(null);
  const [chatLoading, setChatLoading] = useState(true);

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
      setChatLoading(false);
    });

    return () => unsubscribe();
  }, [groupId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    try {
      await addDoc(collection(db, 'groups', groupId, 'messages'), {
        text: newMessage,
        senderId: currentUser.uid,
        senderName: userData?.username || currentUser.email?.split('@')[0],
        createdAt: serverTimestamp()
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

  return (
    <div className="card" style={{ marginTop: '20px' }}>
      <div style={{ padding: '16px', borderBottom: '1px solid #eee', background: '#f9fafb', borderRadius: '16px 16px 0 0' }}>
        <h3 style={{ margin: 0 }}>💬 Group Chat</h3>
        <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>
          {messages.length} message{messages.length !== 1 ? 's' : ''}
        </p>
      </div>

      <div style={{ height: '300px', overflowY: 'auto', padding: '16px' }}>
        {chatLoading ? (
          <p style={{ textAlign: 'center', color: '#999' }}>Loading messages...</p>
        ) : messages.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#999' }}>No messages yet. Start the conversation!</p>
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

const GroupDetails = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser, userData } = useAuth();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [error, setError] = useState('');
  const [memberNames, setMemberNames] = useState({});

  // Check if current user is the group creator
  const isGroupCreator = group?.createdBy === currentUser?.uid;

  // Fetch member names from Firestore
  const fetchMemberNames = useCallback(async (memberIds) => {
    const names = {};
    for (const memberId of memberIds) {
      if (memberId === currentUser.uid) {
        names[memberId] = userData?.username || 'You';
      } else {
        const userDoc = await getDoc(doc(db, 'users', memberId));
        if (userDoc.exists()) {
          names[memberId] = userDoc.data().username || 'Member';
        } else {
          names[memberId] = `User ${memberId.slice(0, 6)}`;
        }
      }
    }
    setMemberNames(names);
  }, [currentUser.uid, userData]);

  useEffect(() => {
    if (groupId && currentUser) {
      fetchGroupDetails();
      fetchExpenses();
    }
  }, [groupId, currentUser]);

  const fetchGroupDetails = async () => {
    try {
      const docRef = doc(db, 'groups', groupId);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        const groupData = { id: docSnap.id, ...docSnap.data() };
        setGroup(groupData);
        if (groupData.members) {
          await fetchMemberNames(groupData.members);
        }
      } else {
        setError('Group not found');
      }
    } catch (error) {
      console.error('Error fetching group:', error);
      setError('Error loading group');
    }
  };

  const fetchExpenses = async () => {
    try {
      const q = query(
        collection(db, 'expenses'),
        where('groupId', '==', groupId)
      );
      const querySnapshot = await getDocs(q);
      const expensesData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setExpenses(expensesData);
    } catch (error) {
      console.error('Error fetching expenses:', error);
    } finally {
      setLoading(false);
    }
  };

  // Function to delete all messages in a group
  const deleteAllMessages = async (groupId) => {
    try {
      const messagesRef = collection(db, 'groups', groupId, 'messages');
      const messagesSnapshot = await getDocs(messagesRef);
      
      const deletePromises = messagesSnapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
      
      console.log('All messages deleted successfully');
    } catch (error) {
      console.error('Error deleting messages:', error);
    }
  };

  // Function to delete all expenses in a group
  const deleteAllExpenses = async (groupId) => {
    try {
      const expensesQuery = query(
        collection(db, 'expenses'),
        where('groupId', '==', groupId)
      );
      const expensesSnapshot = await getDocs(expensesQuery);
      
      const deletePromises = expensesSnapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
      
      console.log('All expenses deleted successfully');
    } catch (error) {
      console.error('Error deleting expenses:', error);
    }
  };

  // Delete Group (Creator only)
  const handleDeleteGroup = async () => {
    if (!isGroupCreator) {
      setError('Only the group creator can delete this group');
      return;
    }

    try {
      // Delete all messages
      await deleteAllMessages(groupId);
      
      // Delete all expenses
      await deleteAllExpenses(groupId);
      
      // Delete the group document
      await deleteDoc(doc(db, 'groups', groupId));
      
      // Navigate back to dashboard
      navigate('/dashboard');
    } catch (error) {
      console.error('Error deleting group:', error);
      setError('Failed to delete group');
    }
  };

  // Leave Group (Any member)
  const handleLeaveGroup = async () => {
    try {
      // Remove current user from members array
      const groupRef = doc(db, 'groups', groupId);
      await updateDoc(groupRef, {
        members: arrayRemove(currentUser.uid)
      });
      
      // Navigate back to dashboard
      navigate('/dashboard');
    } catch (error) {
      console.error('Error leaving group:', error);
      setError('Failed to leave group');
    }
  };

  // MEMOIZED CALCULATIONS
  const balances = useMemo(() => {
    if (!group || !expenses.length) return {};
    return calculateBalances(expenses, group.members || [], currentUser.uid);
  }, [expenses, group, currentUser.uid]);

  const simplifiedTransactions = useMemo(() => {
    if (Object.keys(balances).length === 0) return [];
    return simplifyDebts(balances);
  }, [balances]);

  const userSummary = useMemo(() => {
    if (Object.keys(balances).length === 0) return null;
    return getUserBalanceSummary(balances, currentUser.uid);
  }, [balances, currentUser.uid]);

  const getUserName = useCallback((userId) => {
    return memberNames[userId] || `User ${userId.slice(0, 6)}`;
  }, [memberNames]);

  const userDetailedBalances = useMemo(() => {
    if (Object.keys(balances).length === 0) return [];
    return getUserDetailedBalances(balances, currentUser.uid, getUserName);
  }, [balances, currentUser.uid, getUserName]);

  if (loading) {
    return (
      <div className="container" style={{ textAlign: 'center', marginTop: '50px' }}>
        <div className="card">
          <p>Loading group details...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container" style={{ textAlign: 'center', marginTop: '50px' }}>
        <div className="card">
          <p style={{ color: 'red' }}>{error}</p>
          <button onClick={() => navigate('/dashboard')} className="btn btn-primary">
            Go Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="container" style={{ textAlign: 'center', marginTop: '50px' }}>
        <div className="card">
          <p>Group not found</p>
          <button onClick={() => navigate('/dashboard')} className="btn btn-primary">
            Go Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="header">
        <div className="container">
          <button 
            onClick={() => navigate('/dashboard')}
            style={{ background: 'none', border: 'none', color: '#667eea', cursor: 'pointer', fontSize: '16px', marginBottom: '10px' }}
          >
            ← Back to Dashboard
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1 style={{ fontSize: '28px', color: '#667eea', margin: 0 }}>{group.name}</h1>
              {group.description && <p style={{ color: '#666', marginTop: '4px' }}>{group.description}</p>}
              <p style={{ color: '#999', fontSize: '14px', marginTop: '8px' }}>
                👥 Members: {group.members?.length || 1}
                {isGroupCreator && <span style={{ marginLeft: '8px', color: '#10b981' }}>👑 Admin</span>}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              {isGroupCreator && (
                <button 
                  className="btn" 
                  onClick={() => setShowDeleteConfirm(true)}
                  style={{ background: '#ef4444', color: 'white' }}
                >
                  🗑️ Delete Group
                </button>
              )}
              <button 
                className="btn" 
                onClick={() => setShowLeaveConfirm(true)}
                style={{ background: '#f59e0b', color: 'white' }}
              >
                🚪 Leave Group
              </button>
              <button 
                className="btn" 
                onClick={() => setShowAddMember(true)}
                style={{ background: '#10b981', color: 'white' }}
              >
                + Add Member
              </button>
              <button 
                className="btn btn-primary" 
                onClick={() => setShowAddExpense(true)}
              >
                + Add Expense
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container">
        {/* Balance Summary Card */}
        {userSummary && (
          <div className="card" style={{ 
            background: userSummary.type === 'owed_to_you' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' :
                       userSummary.type === 'you_owe' ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)' :
                       'linear-gradient(135deg, #6b7280 0%, #4b5563 100%)',
            color: 'white'
          }}>
            <h3 style={{ margin: 0, color: 'white' }}>Your Balance Summary</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', margin: '16px 0', color: 'white' }}>
              ₹{userSummary.amount.toFixed(2)}
            </p>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.9)' }}>{userSummary.message.replace('$', '₹')}</p>
          </div>
        )}

        {/* Detailed Balances */}
        {userDetailedBalances.length > 0 && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>📋 Detailed Balance Breakdown</h3>
            {userDetailedBalances.map((detail, index) => (
              <div key={index} style={{ 
                borderBottom: index !== userDetailedBalances.length - 1 ? '1px solid #eee' : 'none',
                padding: '12px 0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span>
                  {detail.type === 'owes_you' ? '👉 ' : '👈 '}
                  {detail.personName}
                </span>
                <span style={{ 
                  fontWeight: 'bold',
                  color: detail.type === 'owes_you' ? '#10b981' : '#ef4444'
                }}>
                  {detail.type === 'owes_you' ? 'owes you' : 'you owe'} ₹{detail.amount.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Settlement Suggestions */}
        {simplifiedTransactions.length > 0 && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>💡 Smart Settlement Suggestions</h3>
            <p style={{ color: '#666', fontSize: '14px', marginBottom: '16px' }}>
              To settle all debts with minimum transactions:
            </p>
            {simplifiedTransactions.map((transaction, index) => (
              <div key={index} style={{ 
                background: '#f3f4f6', 
                padding: '12px', 
                borderRadius: '8px', 
                marginBottom: '8px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span>
                  {getUserName(transaction.from)} 
                  <span style={{ color: '#667eea', fontWeight: 'bold' }}> → </span>
                  {getUserName(transaction.to)}
                </span>
                <span style={{ fontWeight: 'bold', color: '#10b981' }}>
                  ₹{transaction.amount.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Expenses List */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>📝 Recent Expenses</h3>
          {expenses.length === 0 ? (
            <p style={{ color: '#666' }}>No expenses yet. Click "Add Expense" to get started!</p>
          ) : (
            <div>
              {expenses.map(expense => (
                <div key={expense.id} style={{ borderBottom: '1px solid #eee', padding: '12px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{expense.description}</strong>
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>
                        Paid by {expense.paidBy === currentUser.uid ? 'You' : getUserName(expense.paidBy)}
                        {expense.paidForSomeone && expense.paidForPerson && (
                          <span style={{ color: '#667eea', marginLeft: '8px' }}>
                            (for {getUserName(expense.paidForPerson)})
                          </span>
                        )}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <strong style={{ color: '#10b981' }}>₹{expense.amount}</strong>
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>
                        {expense.date ? new Date(expense.date).toLocaleDateString() : 'Just now'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* GROUP CHAT */}
        <GroupChat groupId={groupId} />
      </div>

      {/* Delete Group Confirmation Modal */}
      {showDeleteConfirm && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div className="card" style={{ maxWidth: '400px', width: '90%', textAlign: 'center' }}>
            <h2 style={{ marginTop: 0, color: '#ef4444' }}>⚠️ Delete Group</h2>
            <p>Are you sure you want to delete <strong>{group.name}</strong>?</p>
            <p style={{ fontSize: '14px', color: '#666' }}>
              This will permanently delete:
              <br />• All expenses
              <br />• All chat messages
              <br />• The group itself
            </p>
            <p style={{ fontSize: '14px', color: '#ef4444', fontWeight: 'bold' }}>
              This action cannot be undone!
            </p>
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button 
                onClick={() => setShowDeleteConfirm(false)}
                className="btn"
                style={{ flex: 1, background: '#6b7280', color: 'white' }}
              >
                Cancel
              </button>
              <button 
                onClick={handleDeleteGroup}
                className="btn"
                style={{ flex: 1, background: '#ef4444', color: 'white' }}
              >
                Yes, Delete Group
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave Group Confirmation Modal */}
      {showLeaveConfirm && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div className="card" style={{ maxWidth: '400px', width: '90%', textAlign: 'center' }}>
            <h2 style={{ marginTop: 0, color: '#f59e0b' }}>🚪 Leave Group</h2>
            <p>Are you sure you want to leave <strong>{group.name}</strong>?</p>
            <p style={{ fontSize: '14px', color: '#666' }}>
              You will no longer have access to:
              <br />• Group expenses
              <br />• Chat messages
              <br />• Balance information
            </p>
            {isGroupCreator && (
              <p style={{ fontSize: '14px', color: '#ef4444' }}>
                ⚠️ You are the group admin. If you leave, someone else will need to manage the group.
              </p>
            )}
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button 
                onClick={() => setShowLeaveConfirm(false)}
                className="btn"
                style={{ flex: 1, background: '#6b7280', color: 'white' }}
              >
                Cancel
              </button>
              <button 
                onClick={handleLeaveGroup}
                className="btn"
                style={{ flex: 1, background: '#f59e0b', color: 'white' }}
              >
                Yes, Leave Group
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddExpense && (
        <AddExpenseModal
          groupId={groupId}
          groupMembers={group.members || [currentUser.uid]}
          onClose={() => setShowAddExpense(false)}
          onExpenseAdded={() => {
            fetchExpenses();
            fetchGroupDetails();
          }}
        />
      )}

      {showAddMember && (
        <AddMemberModal
          groupId={groupId}
          currentMembers={group.members || []}
          onClose={() => setShowAddMember(false)}
          onMemberAdded={() => {
            fetchGroupDetails();
            fetchExpenses();
          }}
        />
      )}
    </div>
  );
};

export default GroupDetails;