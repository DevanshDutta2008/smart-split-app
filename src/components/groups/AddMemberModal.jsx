import React, { useState } from 'react';
import { db } from '../../firebase';
import { doc, updateDoc, arrayUnion, getDocs, collection, query, where } from 'firebase/firestore';

const AddMemberModal = ({ groupId, currentMembers, onClose, onMemberAdded }) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // First, find the user by email
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', email));
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        setError('No user found with this email. Make sure they have signed up first.');
        setLoading(false);
        return;
      }
      
      const userDoc = querySnapshot.docs[0];
      const userId = userDoc.id;
      
      // Check if user is already a member
      if (currentMembers.includes(userId)) {
        setError('User is already a member of this group');
        setLoading(false);
        return;
      }
      
      // Add user to group members
      const groupRef = doc(db, 'groups', groupId);
      await updateDoc(groupRef, {
        members: arrayUnion(userId)
      });
      
      setSuccess('Member added successfully!');
      setTimeout(() => {
        onMemberAdded();
        onClose();
      }, 1500);
      
    } catch (error) {
      console.error('Error adding member:', error);
      setError('Failed to add member: ' + error.message);
    }
    setLoading(false);
  };

  return (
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
      <div className="card" style={{ maxWidth: '400px', width: '90%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0 }}>Add Member</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
        </div>
        
        {error && (
          <div style={{ background: '#fee', color: '#c33', padding: '10px', borderRadius: '8px', marginBottom: '16px' }}>
            {error}
          </div>
        )}
        
        {success && (
          <div style={{ background: '#efe', color: '#3c3', padding: '10px', borderRadius: '8px', marginBottom: '16px' }}>
            {success}
          </div>
        )}
        
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>User's Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="friend@example.com"
              style={{ width: '100%', padding: '10px', border: '1px solid #ddd', borderRadius: '8px' }}
              required
            />
            <p style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>
              Note: The user must have already signed up on Smart Split
            </p>
          </div>
          
          <button 
            type="submit" 
            className="btn btn-primary" 
            disabled={loading}
            style={{ width: '100%' }}
          >
            {loading ? 'Adding Member...' : 'Add Member'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddMemberModal;
