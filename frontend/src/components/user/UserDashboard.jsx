import React from 'react';
import ChatWithTestsView from './ChatWithTestsView';
import SubmissionsView from './SubmissionsView';
import UserAnalyticsView from './UserAnalyticsView';

export default function UserDashboard({ activeTab }) {
  return (
    <div style={{ width: '100%' }}>
      <div style={{ display: activeTab === 'chat' ? 'block' : 'none' }}>
        <ChatWithTestsView />
      </div>
      {activeTab === 'submissions' && <SubmissionsView />}
      {activeTab === 'analytics' && <UserAnalyticsView />}
    </div>
  );
}
