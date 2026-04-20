import React, { useState } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, doc, updateDoc, serverTimestamp, increment } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';

const AddExpenseModal = ({ groupId, groupMembers, onClose, onExpenseAdded }) => {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [splitMethod, setSplitMethod] = useState('equally');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { currentUser, userData } = useAuth();

  // Get member names (in a real app, you'd fetch these from Firestore)
  const getMemberName = (memberId) => {
    if (memberId === currentUser.uid) return userData?.username || 'You';
    return `Member ${memberId.slice(0, 6)}`;
  };

  const handleMemberToggle = (memberId) => {
    if (selectedMembers.includes(memberId)) {
      setSelectedMembers(selectedMembers.filter(id => id !== memberId));
    } else {
      setSelectedMembers([...selectedMembers, memberId]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!description.trim()) {
      setError('Description is required');
      return;
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      setError('Valid amount is required');
      return;
    }
    
    const splitBetween = selectedMembers.length > 0 ? selectedMembers : groupMembers;
    
    if (splitBetween.length === 0) {
      setError('Select at least one person to split with');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const expenseData = {
        description: description,
        amount: parseFloat(amount),
        paidBy: currentUser.uid,
        groupId: groupId,
        splitBetween: splitBetween,
        splitMethod: splitMethod,
        createdAt: serverTimestamp(),
        date: new Date().toISOString()
      };
      
      await addDoc(collection(db, 'expenses'), expenseData);
      
      // Update group total expenses
      const groupRef = doc(db, 'groups', groupId);
      await updateDoc(groupRef, {
        totalExpenses: increment(parseFloat(amount))
      });
      
      onExpenseAdded();
      onClose();
    } catch (error) {
      setError('Failed to add expense: ' + error.message);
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
      <div className="card" style={{ maxWidth: '500px', width: '90%', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0 }}>Add Expense</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' }}>×</button>
        </div>
        
        {error && (
          <div style={{ background: '#fee', color: '#c33', padding: '10px', borderRadius: '8px', marginBottom: '16px' }}>
            {error}
          </div>
        )}
        
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>Description *</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Dinner, Movie tickets, Groceries"
              style={{ width: '100%', padding: '10px', border: '1px solid #ddd', borderRadius: '8px' }}
              required
            />
          </div>
          
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>Amount *</label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              style={{ width: '100%', padding: '10px', border: '1px solid #ddd', borderRadius: '8px' }}
              required
            />
          </div>
          
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>Split Method</label>
            <select
              value={splitMethod}
              onChange={(e) => setSplitMethod(e.target.value)}
              style={{ width: '100%', padding: '10px', border: '1px solid #ddd', borderRadius: '8px' }}
            >
              <option value="equally">Split Equally</option>
              <option value="custom">Custom Split (Coming Soon)</option>
            </select>
          </div>
          
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
              Split Between (Leave empty for everyone)
            </label>
            <div style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '10px' }}>
              {groupMembers.map(memberId => (
                <label key={memberId} style={{ display: 'block', marginBottom: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedMembers.includes(memberId)}
                    onChange={() => handleMemberToggle(memberId)}
                    style={{ marginRight: '8px' }}
                  />
                  {getMemberName(memberId)}
                </label>
              ))}
            </div>
          </div>
          
          <button 
            type="submit" 
            className="btn btn-primary" 
            disabled={loading}
            style={{ width: '100%' }}
          >
            {loading ? 'Adding Expense...' : 'Add Expense'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddExpenseModal;