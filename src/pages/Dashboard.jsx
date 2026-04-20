import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
import CreateGroupModal from '../components/groups/CreateGroupModal';
import GroupCard from '../components/groups/GroupCard';
import { calculateBalances, getUserBalanceSummary } from '../services/debtCalculator';

const Dashboard = () => {
  const { currentUser, userData, logout } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [allBalances, setAllBalances] = useState({});

  const displayName = userData?.username || currentUser?.email?.split('@')[0] || 'User';

  // Fetch all groups and calculate balances across all groups
  useEffect(() => {
    if (currentUser) {
      fetchGroupsAndBalances();
    }
  }, [currentUser]);

  const fetchGroupsAndBalances = async () => {
    if (!currentUser) return;
    
    try {
      // Fetch user's groups
      const q = query(
        collection(db, 'groups'),
        where('members', 'array-contains', currentUser.uid)
      );
      const querySnapshot = await getDocs(q);
      const groupsData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setGroups(groupsData);

      // Calculate balances for each group
      const balancesAcrossGroups = {
        totalOwedToYou: 0,
        totalYouOwe: 0,
        groupDetails: {}
      };

      for (const group of groupsData) {
        // Fetch expenses for this group
        const expensesQuery = query(
          collection(db, 'expenses'),
          where('groupId', '==', group.id)
        );
        const expensesSnapshot = await getDocs(expensesQuery);
        const expenses = expensesSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        if (expenses.length > 0) {
          // Calculate balances for this group
          const balances = calculateBalances(expenses, group.members, currentUser.uid);
          const userSummary = getUserBalanceSummary(balances, currentUser.uid);
          
          if (userSummary.type === 'owed_to_you') {
            balancesAcrossGroups.totalOwedToYou += userSummary.amount;
            balancesAcrossGroups.groupDetails[group.id] = {
              name: group.name,
              type: 'owed_to_you',
              amount: userSummary.amount
            };
          } else if (userSummary.type === 'you_owe') {
            balancesAcrossGroups.totalYouOwe += userSummary.amount;
            balancesAcrossGroups.groupDetails[group.id] = {
              name: group.name,
              type: 'you_owe',
              amount: userSummary.amount
            };
          }
        }
      }

      setAllBalances(balancesAcrossGroups);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Failed to logout', error);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ textAlign: 'center', marginTop: '50px' }}>
        <div className="card">
          <p>Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="header">
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1 style={{ fontSize: '28px', color: '#667eea', margin: 0 }}>Smart Split 💰</h1>
              <p style={{ color: '#666', marginTop: '4px', marginBottom: 0 }}>Welcome back, {displayName}!</p>
            </div>
            <button onClick={handleLogout} className="btn" style={{ background: '#ef4444', color: 'white' }}>
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="container">
        {/* Balance Summary Cards - Now showing TOTAL across all groups! */}
        <div className="grid">
          <div className="card" style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: 'white' }}>
            <h3 style={{ marginTop: 0, color: 'white' }}>📊 Total Owed to You</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', margin: '16px 0', color: 'white' }}>
              ${allBalances.totalOwedToYou.toFixed(2)}
            </p>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.9)', fontSize: '14px' }}>
              Across all your groups
            </p>
          </div>
          
          <div className="card" style={{ background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', color: 'white' }}>
            <h3 style={{ marginTop: 0, color: 'white' }}>💰 You Owe Total</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', margin: '16px 0', color: 'white' }}>
              ${allBalances.totalYouOwe.toFixed(2)}
            </p>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.9)', fontSize: '14px' }}>
              Across all your groups
            </p>
          </div>
          
          <div className="card" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
            <h3 style={{ marginTop: 0, color: 'white' }}>👥 Active Groups</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', margin: '16px 0', color: 'white' }}>
              {groups.length}
            </p>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.9)', fontSize: '14px' }}>
              {groups.length === 1 ? 'Group' : 'Groups'} you're part of
            </p>
          </div>
        </div>

        {/* Balance Breakdown by Group */}
        {Object.keys(allBalances.groupDetails).length > 0 && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>📋 Balance Breakdown by Group</h3>
            {Object.entries(allBalances.groupDetails).map(([groupId, details]) => (
              <div 
                key={groupId} 
                style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  padding: '12px 0',
                  borderBottom: '1px solid #eee',
                  cursor: 'pointer'
                }}
                onClick={() => navigate(`/group/${groupId}`)}
              >
                <span style={{ fontWeight: '500' }}>{details.name}</span>
                <span style={{ 
                  fontWeight: 'bold',
                  color: details.type === 'owed_to_you' ? '#10b981' : '#ef4444'
                }}>
                  {details.type === 'owed_to_you' ? 'Owes you' : 'You owe'} ${details.amount.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Groups Section */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ marginTop: 0, marginBottom: '8px' }}>Your Groups</h3>
              <p style={{ color: '#666', margin: 0 }}>
                {groups.length === 0 ? 'Create your first group to start splitting expenses!' : `You have ${groups.length} active group${groups.length !== 1 ? 's' : ''}`}
              </p>
            </div>
            <button 
              className="btn btn-primary" 
              onClick={() => setShowCreateModal(true)}
            >
              + New Group
            </button>
          </div>
        </div>

        {groups.length > 0 ? (
          <div className="grid">
            {groups.map(group => (
              <GroupCard key={group.id} group={group} />
            ))}
          </div>
        ) : null}
      </div>

      {showCreateModal && (
        <CreateGroupModal 
          onClose={() => setShowCreateModal(false)}
          onGroupCreated={(newGroup) => {
            setGroups([...groups, newGroup]);
            fetchGroupsAndBalances(); // Refresh balances
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;