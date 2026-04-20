import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import CreateGroupModal from '../components/groups/CreateGroupModal';
import GroupCard from '../components/groups/GroupCard';

const Dashboard = () => {
  const { currentUser, userData, logout } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const displayName = userData?.username || currentUser?.email?.split('@')[0] || 'User';

  useEffect(() => {
    fetchGroups();
  }, [currentUser]);

  const fetchGroups = async () => {
    if (!currentUser) return;
    
    try {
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
    } catch (error) {
      console.error('Error fetching groups:', error);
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
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ marginTop: 0, marginBottom: '8px' }}>Your Groups</h2>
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

        {loading ? (
          <div className="card" style={{ textAlign: 'center' }}>
            <p>Loading your groups...</p>
          </div>
        ) : groups.length > 0 ? (
          <div className="grid">
            {groups.map(group => (
              <GroupCard key={group.id} group={group} />
            ))}
          </div>
        ) : null}

        <div className="grid">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>📊 Total Owed to You</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', color: '#10b981', margin: '16px 0' }}>$0.00</p>
          </div>
          
          <div className="card">
            <h3 style={{ marginTop: 0 }}>💰 You Owe Total</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', color: '#ef4444', margin: '16px 0' }}>$0.00</p>
          </div>
          
          <div className="card">
            <h3 style={{ marginTop: 0 }}>👥 Active Groups</h3>
            <p style={{ fontSize: '32px', fontWeight: 'bold', color: '#667eea', margin: '16px 0' }}>{groups.length}</p>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <CreateGroupModal 
          onClose={() => setShowCreateModal(false)}
          onGroupCreated={(newGroup) => {
            setGroups([...groups, newGroup]);
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;