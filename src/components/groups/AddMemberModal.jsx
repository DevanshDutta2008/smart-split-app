import React, { useState } from 'react';
import { db } from '../../firebase';
import { doc, updateDoc, arrayUnion, getDocs, collection, query, where, getDoc, writeBatch } from 'firebase/firestore';

const AddMemberModal = ({ groupId, currentMembers, onClose, onMemberAdded }) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [includePastExpenses, setIncludePastExpenses] = useState(true);
  const [foundUser, setFoundUser] = useState(null);
  const [searching, setSearching] = useState(false);

  const handleEmailChange = async (e) => {
    const emailValue = e.target.value;
    setEmail(emailValue);
    setFoundUser(null);
    setError('');
    
    if (emailValue.length > 5 && emailValue.includes('@')) {
      setSearching(true);
      try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', emailValue));
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
          const userDoc = querySnapshot.docs[0];
          setFoundUser({
            id: userDoc.id,
            ...userDoc.data()
          });
        }
      } catch (error) {
        console.error('Error searching user:', error);
      }
      setSearching(false);
    }
  };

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
      
      const groupRef = doc(db, 'groups', groupId);
      
      // If including past expenses, need to modify existing expenses
      if (includePastExpenses) {
        // Get all existing expenses
        const expensesRef = collection(db, 'expenses');
        const expensesQuery = query(expensesRef, where('groupId', '==', groupId));
        const expensesSnapshot = await getDocs(expensesQuery);
        
        // Use batch write for multiple updates
        const batch = writeBatch(db);
        
        // Update each expense to include new member in split
        expensesSnapshot.docs.forEach(expenseDoc => {
          const expense = expenseDoc.data();
          const currentSplitBetween = expense.splitBetween || [];
          
          // Only add if not already in split
          if (!currentSplitBetween.includes(userId)) {
            const newSplitBetween = [...currentSplitBetween, userId];
            batch.update(expenseDoc.ref, {
              splitBetween: newSplitBetween
            });
          }
        });
        
        await batch.commit();
      }
      
      // Add user to group members
      await updateDoc(groupRef, {
        members: arrayUnion(userId)
      });
      
      setSuccess(`Member added successfully! ${includePastExpenses ? 'They will share past expenses.' : 'They will only share future expenses.'}`);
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
      <div className="card" style={{ maxWidth: '450px', width: '90%' }}>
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
              onChange={handleEmailChange}
              placeholder="friend@example.com"
              style={{ width: '100%', padding: '10px', border: '1px solid #ddd', borderRadius: '8px' }}
              required
            />
            {searching && <p style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>Searching...</p>}
            {foundUser && (
              <div style={{ fontSize: '12px', color: '#10b981', marginTop: '4px' }}>
                ✅ Found: {foundUser.username || foundUser.email}
              </div>
            )}
          </div>
          
          {/* NEW: Option to include in past expenses */}
          <div style={{ marginBottom: '24px', padding: '12px', background: '#f3f4f6', borderRadius: '8px' }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includePastExpenses}
                onChange={(e) => setIncludePastExpenses(e.target.checked)}
                style={{ marginRight: '12px', marginTop: '2px' }}
              />
              <div>
                <span style={{ fontWeight: '600' }}>Include in past expenses</span>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>
                  If checked, this member will share all existing expenses equally.
                  If unchecked, they will only be included in future expenses.
                </p>
              </div>
            </label>
          </div>
          
          <button 
            type="submit" 
            className="btn btn-primary" 
            disabled={loading || !foundUser}
            style={{ width: '100%' }}
          >
            {loading ? 'Adding Member...' : 'Add Member'}
          </button>
        </form>
        
        <p style={{ fontSize: '12px', color: '#666', marginTop: '16px', textAlign: 'center' }}>
          Note: The user must have already signed up on Smart Split
        </p>
      </div>
    </div>
  );
};

export default AddMemberModal;