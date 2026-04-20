import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import AddExpenseModal from '../components/expenses/AddExpenseModal';
import AddMemberModal from '../components/groups/AddMemberModal';
import { calculateBalances, simplifyDebts, getUserBalanceSummary, getUserDetailedBalances } from '../services/debtCalculator';

const GroupDetails = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser, userData } = useAuth();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [error, setError] = useState('');
  const [memberNames, setMemberNames] = useState({});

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

  // MEMOIZED CALCULATIONS - This optimizes performance!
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
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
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
              ${userSummary.amount.toFixed(2)}
            </p>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.9)' }}>{userSummary.message}</p>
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
                  {detail.type === 'owes_you' ? 'owes you' : 'you owe'} ${detail.amount.toFixed(2)}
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
                  ${transaction.amount.toFixed(2)}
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
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <strong style={{ color: '#10b981' }}>${expense.amount}</strong>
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
      </div>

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