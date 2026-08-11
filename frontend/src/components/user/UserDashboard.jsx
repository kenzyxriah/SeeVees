import React from 'react';
import ChatWithTestsView from './ChatWithTestsView';
import SubmissionsView from './SubmissionsView';

export default function UserDashboard({ activeTab }) {
  return (
    <div style={{ width: '100%' }}>
      <div style={{ display: activeTab === 'chat' ? 'block' : 'none' }}>
        <ChatWithTestsView />
      </div>
      {activeTab === 'submissions' && <SubmissionsView />}
      {activeTab === 'analytics' && (
        <div className="flat-card" style={{ padding: '3rem', textAlign: 'center' }}>
          <h3 style={{ margin: 0, marginBottom: '0.5rem' }}>Analytics</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Performance analytics will appear here soon.
          </p>
        </div>
      )}
    </div>
  );
}
