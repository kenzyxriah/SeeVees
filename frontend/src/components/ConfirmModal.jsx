import React from 'react';

export default function ConfirmModal({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Confirm', cancelText = 'Cancel', isDanger = false, showCancel = true }) {
  if (!isOpen) return null;
  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(15, 23, 42, 0.4)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '1rem'
    }}>
      <div className="flat-card" style={{
        maxWidth: '450px',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        animation: 'modalSlideUp 0.2s ease-out',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
      }}>
        <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{title}</h3>
        <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>{message}</p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
          {showCancel && (
            <button type="button" className="btn-secondary" onClick={onCancel} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>
              {cancelText}
            </button>
          )}
          <button 
            type="button"
            className="btn-primary" 
            onClick={onConfirm} 
            style={{ 
              padding: '0.6rem 1.2rem', 
              fontSize: '0.9rem',
              background: isDanger ? 'var(--danger)' : 'var(--primary-gradient)',
              boxShadow: isDanger ? '0 4px 15px rgba(220, 38, 38, 0.25)' : undefined
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
