import React from 'react';
import { useNavigate } from 'react-router-dom';

const GroupCard = ({ group }) => {
  const navigate = useNavigate();

  const handleClick = () => {
    navigate(`/group/${group.id}`);
  };

  return (
    <div className="card" style={{ cursor: 'pointer' }} onClick={handleClick}>
      <h3 style={{ marginTop: 0, color: '#667eea' }}>{group.name}</h3>
      {group.description && (
        <p style={{ color: '#666', fontSize: '14px', marginBottom: '16px' }}>
          {group.description}
        </p>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
        <span style={{ fontSize: '14px', color: '#666' }}>
          👥 {group.members?.length || 1} member{(group.members?.length || 1) !== 1 ? 's' : ''}
        </span>
        <span style={{ fontSize: '14px', fontWeight: '600', color: '#10b981' }}>
          💰 ₹{group.totalExpenses || 0}
        </span>
      </div>
    </div>
  );
};

export default GroupCard;