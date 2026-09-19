import React from 'react';

export default function Navbar({ currentView, navigate, user, logout, onProfileClick, showProfileSidebar }) {
  return (
    <nav className="navbar-custom" style={{ background: '#F8F6F0', border: 'none', borderRadius: '0', boxShadow: 'none', backdropFilter: 'none', padding: '1.25rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ cursor: 'pointer', fontSize: '1.5rem', fontWeight: '800' }} onClick={() => navigate('landing')}>
        See<span className="gradient-text">Vees</span>
      </div>
      <div className="navbar-right" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        {user ? (
          <>
            <span 
              className="navbar-user-info"
              style={{ 
                fontSize: '0.9rem', 
                color: showProfileSidebar ? 'var(--primary)' : 'var(--text-muted)', 
                cursor: 'pointer',
                fontWeight: showProfileSidebar ? 600 : 400,
                transition: 'color 0.15s ease'
              }}
              onClick={onProfileClick}
              title="View Profile"
            >
              {user.email} ({user.role})
            </span>
            <button className="btn-secondary" onClick={logout}>
              Sign Out
            </button>
          </>
        ) : (
          currentView !== 'login' && currentView !== 'register' && currentView !== 'assessment-take' && currentView !== 'results-view' && (
            <button className="btn-primary" onClick={() => navigate('login')}>
              Sign In
            </button>
          )
        )}
      </div>
    </nav>
  );
}
