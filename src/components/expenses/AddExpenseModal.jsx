import React, { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, doc, updateDoc, serverTimestamp, increment, getDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';

const AddExpenseModal = ({ groupId, groupMembers, onClose, onExpenseAdded }) => {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [splitMethod, setSplitMethod] = useState('equally');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [paidForSomeone, setPaidForSomeone] = useState(false);
  const [paidForPerson, setPaidForPerson] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { currentUser, userData } = useAuth();
  const [memberNames, setMemberNames] = useState({});

  // Get member names
  const getMemberName = (memberId) => {
    if (memberId === currentUser.uid) return userData?.username || 'You';
    return memberNames[memberId] || `Member ${memberId.slice(0, 6)}`;
  };

  // Fetch member names
  useEffect(() => {
    const fetchNames = async () => {
      const names = {};
      for (const memberId of groupMembers) {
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
    };
    fetchNames();
  }, [groupMembers, currentUser.uid, userData]);

  const handleMemberToggle = (memberId) => {
    if (selectedMembers.includes(memberId)) {
      setSelectedMembers(selectedMembers.filter(id => id !== memberId));
    } else {
      setSelectedMembers([...selectedMembers, memberId]);
    }
  };

  // Filter out current user from member list for "paid for" dropdown
  const otherMembers = groupMembers.filter(m => m !== currentUser.uid);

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
    
    let splitBetween = [];
    
    if (paidForSomeone && paidForPerson) {
      // If paying for a specific person, only that person owes
      splitBetween = [paidForPerson];
    } else {
      // Normal split
      splitBetween = selectedMembers.length > 0 ? selectedMembers : groupMembers;
    }
    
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
        splitMethod: paidForSomeone ? 'single' : splitMethod,
        paidForSomeone: paidForSomeone,
        paidForPerson: paidForSomeone ? paidForPerson : null,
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
          
          {/* "Paid for someone" checkbox */}
          <div style={{ marginBottom: '16px', padding: '12px', background: '#f3f4f6', borderRadius: '8px' }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={paidForSomeone}
                onChange={(e) => {
                  setPaidForSomeone(e.target.checked);
                  if (e.target.checked) {
                    setSplitMethod('single');
                  }
                }}
                style={{ marginRight: '8px' }}
              />
              <span>This payment was for a specific person (they owe me the full amount)</span>
            </label>
            <p style={{ margin: '4px 0 0 24px', fontSize: '12px', color: '#666' }}>
              Example: You paid ₹1000 for your friend's dinner
            </p>
          </div>
          
          {/* Show dropdown if "paid for someone" is checked */}
          {paidForSomeone && (
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>Who is this payment for?</label>
              <select
                value={paidForPerson}
                onChange={(e) => setPaidForPerson(e.target.value)}
                required
                style={{ width: '100%', padding: '10px', border: '1px solid #ddd', borderRadius: '8px' }}
              >
                <option value="">Select person</option>
                {otherMembers.map(memberId => (
                  <option key={memberId} value={memberId}>
                    {getMemberName(memberId)}
                  </option>
                ))}
              </select>
              <p style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>
                💡 This person will owe you the full amount
              </p>
            </div>
          )}
          
          {/* Normal split options (only show if not paying for someone) */}
          {!paidForSomeone && (
            <>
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
                <div style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '10px', maxHeight: '200px', overflowY: 'auto' }}>
                  {groupMembers.map(memberId => (
                    <label key={memberId} style={{ display: 'flex', alignItems: 'center', marginBottom: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={selectedMembers.includes(memberId)}
                        onChange={() => handleMemberToggle(memberId)}
                        style={{ marginRight: '8px' }}
                      />
                      <span>{getMemberName(memberId)}</span>
                    </label>
                  ))}
                </div>
                <p style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>
                  💡 Tip: Uncheck people who weren't part of this expense
                </p>
              </div>
            </>
          )}
          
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