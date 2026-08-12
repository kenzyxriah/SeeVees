import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import LandingView from './components/LandingView';
import ProfileView from './components/ProfileView';
import LoginView from './components/LoginView';
import RegisterView from './components/RegisterView';
import EmployerDashboard from './components/employer/EmployerDashboard';
import AdminDashboard from './components/AdminDashboard';
import UserDashboard from './components/user/UserDashboard';
import CandidateQuizView from './components/CandidateQuizView';
import ResultsView from './components/ResultsView';
import ShareTestRegistrationView from './components/ShareTestRegistrationView';
import PublicProfileView from './components/PublicProfileView';

export default function App() {
  const { user, loading, login, register, logout } = useAuth();
  const [currentView, setCurrentView] = useState('landing');
  const [candidateToken, setCandidateToken] = useState('');
  const [shareTestId, setShareTestId] = useState(null);
  const [shareQueryParams, setShareQueryParams] = useState(null);
  const [publicProfileId, setPublicProfileId] = useState(null);
  
  const [activeTab, setActiveTab] = useState(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#/employer/templates')) return 'templates';
    return hash.startsWith('#/employer/tests') || hash.startsWith('#/employer/submissions') ? 'tests' : 'create';
  });
  const [userTab, setUserTab] = useState(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#/user/submissions')) return 'submissions';
    if (hash.startsWith('#/user/analytics')) return 'analytics';
    return 'chat';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showProfileSidebar, setShowProfileSidebar] = useState(false);
  const [registerRole, setRegisterRole] = useState('EMPLOYER');

  // Detect ?token= param at mount and store it; assessment-take view is set after auth resolves
  const [pendingToken, setPendingToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('token') || '';
  });

  // Sync hash state with currentView
  useEffect(() => {
    const handleHashChange = () => {
      const pathname = window.location.pathname;
      if (pathname.includes('/assessment/result/')) {
        setCurrentView('results-view');
        return;
      }
      const hash = window.location.hash || '#/';
      if (hash === '#/' || hash === '') {
        setCurrentView('landing');
      } else if (hash.startsWith('#/login')) {
        setCurrentView('login');
      } else if (hash.startsWith('#/register')) {
        setCurrentView('register');
      } else if (hash.startsWith('#/employer/')) {
        setCurrentView('employer-dashboard');
        if (hash.startsWith('#/employer/templates')) {
          setActiveTab('templates');
        } else if (hash.startsWith('#/employer/tests') || hash.startsWith('#/employer/submissions')) {
          setActiveTab('tests');
        } else {
          setActiveTab('create');
        }
      } else if (hash === '#/admin') {
        setCurrentView('admin-dashboard');
      } else if (hash.startsWith('#/user/')) {
        setCurrentView('user-dashboard');
        if (hash.startsWith('#/user/submissions')) {
          setUserTab('submissions');
        } else if (hash.startsWith('#/user/analytics')) {
          setUserTab('analytics');
        } else {
          setUserTab('chat');
        }
      } else if (hash.startsWith('#/assessment/take')) {
        setCurrentView('assessment-take');
        // Parse token if needed
        const tokenMatch = hash.match(/[?&]token=([^&]+)/);
        if (tokenMatch) {
          setCandidateToken(tokenMatch[1]);
        }
      } else if (hash.startsWith('#/test/share/')) {
        setCurrentView('share-test-register');
        const pathPart = hash.split('?')[0];
        const testId = pathPart.replace('#/test/share/', '');
        setShareTestId(testId);
        const queryString = hash.includes('?') ? hash.split('?')[1] : '';
        setShareQueryParams(new URLSearchParams(queryString));
      } else if (hash.startsWith('#/profile/share/')) {
        setCurrentView('public-profile');
        const profileId = hash.replace('#/profile/share/', '').split('?')[0];
        setPublicProfileId(profileId);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange(); // Run on mount

    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Once auth finishes loading, if there's a candidate token or share view: route accordingly without logging out
  useEffect(() => {
    if (loading) return; // wait until auth check is done
    const isResultsView = window.location.pathname.includes('/assessment/result/');
    const isShareView = window.location.hash.startsWith('#/test/share/');
    const isPublicProfile = window.location.hash.startsWith('#/profile/share/');
    if (pendingToken || isResultsView || isShareView || isPublicProfile) {
      if (pendingToken) {
        setCandidateToken(pendingToken);
        window.location.hash = `#/assessment/take?token=${pendingToken}`;
        setPendingToken(''); // clear so this doesn't re-run
      }
    }
  }, [loading, pendingToken]);

  // Auth state redirections
  useEffect(() => {
    if (loading) return;
    const hash = window.location.hash;
    const pathname = window.location.pathname;
    if (hash.startsWith('#/assessment/take') || hash.startsWith('#/test/share/') || hash.startsWith('#/profile/share/') || pathname.includes('/assessment/result/')) {
      return;
    }
    if (user) {
      if (user.role === 'ADMIN') {
        if (hash !== '#/admin') window.location.hash = '#/admin';
      } else if (user.role === 'EMPLOYER') {
        if (!hash.startsWith('#/employer/')) {
          window.location.hash = '#/employer/create';
        }
      } else if (user.role === 'USER') {
        if (!hash.startsWith('#/user/')) {
          window.location.hash = '#/user/chat';
        }
      }
    } else {
      // If candidate is not taking assessment, and user is logged out, go to landing
      if (hash !== '#/' && !hash.startsWith('#/login') && !hash.startsWith('#/register') && !hash.startsWith('#/test/share/') && !hash.startsWith('#/profile/share/')) {
        window.location.hash = '#/';
      }
    }
  }, [user, loading]);

  if (loading) {
    return (
      <div className="flex-center" style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <div className="loader">Loading SeeVees...</div>
      </div>
    );
  }

  const navigate = (view, role) => {
    if (view === 'landing') window.location.hash = '#/';
    else if (view === 'login') window.location.hash = '#/login';
    else if (view === 'register') {
      if (role) setRegisterRole(role);
      window.location.hash = '#/register';
    }
    else if (view === 'employer-dashboard') window.location.hash = '#/employer/create';
    else if (view === 'admin-dashboard') window.location.hash = '#/admin';
    else if (view === 'user-dashboard') window.location.hash = '#/user/chat';
    else setCurrentView(view);
  };

  const handleLogout = () => {
    logout();
    setShowProfileSidebar(false);
    navigate('landing');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Navbar currentView={currentView} navigate={navigate} user={user} logout={handleLogout} onProfileClick={() => setShowProfileSidebar(!showProfileSidebar)} showProfileSidebar={showProfileSidebar} />
      
      <div style={{ display: 'flex', flex: 1, position: 'relative', background: currentView === 'user-dashboard' ? '#ffffff' : 'transparent' }}>
        {/* Collapsible VS Code style navigation sidebar under SeeVees logo */}
        {currentView === 'employer-dashboard' && (
          <div className="sidebar-custom" style={{
            width: sidebarOpen ? '220px' : '60px',
            flexShrink: 0,
            background: '#ffffff',
            borderRight: '1px solid #e5e7eb',
            transition: 'width 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            padding: '1rem 0.5rem',
            gap: '1rem',
            zIndex: 10
          }}>
            {/* Toggle Button */}
            <button 
              type="button" 
              className="btn-secondary" 
              style={{
                alignSelf: sidebarOpen ? 'flex-end' : 'center',
                padding: '0.4rem',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer'
              }}
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title={sidebarOpen ? "Collapse Navigation Sidebar" : "Expand Navigation Sidebar"}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-muted)' }}>
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                <line x1="9" y1="3" x2="9" y2="21"/>
              </svg>
            </button>

            {sidebarOpen ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <button 
                  className={activeTab === 'create' ? 'btn-primary' : 'btn-secondary'} 
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '8px' }}
                  onClick={() => {
                    setActiveTab('create');
                    window.location.hash = '#/employer/create';
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14"/>
                  </svg>
                  Create New Test
                </button>
                <button 
                  className={activeTab === 'tests' ? 'btn-primary' : 'btn-secondary'} 
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '8px' }}
                  onClick={() => {
                    setActiveTab('tests');
                    window.location.hash = '#/employer/tests';
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <line x1="16" y1="13" x2="8" y2="13"/>
                    <line x1="16" y1="17" x2="8" y2="17"/>
                  </svg>
                  My Tests
                </button>
                <button 
                  className={activeTab === 'templates' ? 'btn-primary' : 'btn-secondary'} 
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '8px' }}
                  onClick={() => {
                    setActiveTab('templates');
                    window.location.hash = '#/employer/templates';
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7"/>
                    <rect x="14" y="3" width="7" height="7"/>
                    <rect x="14" y="14" width="7" height="7"/>
                    <rect x="3" y="14" width="7" height="7"/>
                  </svg>
                  Templates
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
                <button 
                  style={{
                    border: 'none',
                    background: activeTab === 'create' ? 'rgba(99,102,241,0.1)' : 'transparent',
                    color: activeTab === 'create' ? 'var(--primary)' : 'var(--text-muted)',
                    padding: '0.5rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    setActiveTab('create');
                    window.location.hash = '#/employer/create';
                  }}
                  title="Create New Test"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14"/>
                  </svg>
                </button>
                <button 
                  style={{
                    border: 'none',
                    background: activeTab === 'tests' ? 'rgba(99,102,241,0.1)' : 'transparent',
                    color: activeTab === 'tests' ? 'var(--primary)' : 'var(--text-muted)',
                    padding: '0.5rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    setActiveTab('tests');
                    window.location.hash = '#/employer/tests';
                  }}
                  title="My Tests"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                  </svg>
                </button>
                <button 
                  style={{
                    border: 'none',
                    background: activeTab === 'templates' ? 'rgba(99,102,241,0.1)' : 'transparent',
                    color: activeTab === 'templates' ? 'var(--primary)' : 'var(--text-muted)',
                    padding: '0.5rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    setActiveTab('templates');
                    window.location.hash = '#/employer/templates';
                  }}
                  title="Templates"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7"/>
                    <rect x="14" y="3" width="7" height="7"/>
                    <rect x="14" y="14" width="7" height="7"/>
                    <rect x="3" y="14" width="7" height="7"/>
                  </svg>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Collapsible VS Code style navigation sidebar under SeeVees logo */}
        {currentView === 'user-dashboard' && (
          <div className="sidebar-custom" style={{
            width: sidebarOpen ? '220px' : '60px',
            flexShrink: 0,
            background: '#ffffff',
            borderRight: '1px solid #e5e7eb',
            transition: 'width 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            padding: '1rem 0.5rem',
            gap: '1rem',
            zIndex: 10
          }}>
            {/* Toggle Button */}
            <button 
              type="button" 
              className="btn-secondary" 
              style={{
                alignSelf: sidebarOpen ? 'flex-end' : 'center',
                padding: '0.4rem',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer'
              }}
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title={sidebarOpen ? "Collapse Navigation Sidebar" : "Expand Navigation Sidebar"}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-muted)' }}>
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                <line x1="9" y1="3" x2="9" y2="21"/>
              </svg>
            </button>

            {sidebarOpen ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <button 
                  className={userTab === 'chat' ? 'btn-primary' : 'btn-secondary'} 
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '8px' }}
                  onClick={() => {
                    setUserTab('chat');
                    window.location.hash = '#/user/chat';
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                  </svg>
                  Chat with Tests
                </button>
                <button 
                  className={userTab === 'submissions' ? 'btn-primary' : 'btn-secondary'} 
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '8px' }}
                  onClick={() => {
                    setUserTab('submissions');
                    window.location.hash = '#/user/submissions';
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 11l3 3L22 4"/>
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
                  </svg>
                  Submissions
                </button>
                <button 
                  className={userTab === 'analytics' ? 'btn-primary' : 'btn-secondary'} 
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: '8px' }}
                  onClick={() => {
                    setUserTab('analytics');
                    window.location.hash = '#/user/analytics';
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="20" x2="18" y2="10"/>
                    <line x1="12" y1="20" x2="12" y2="4"/>
                    <line x1="6" y1="20" x2="6" y2="14"/>
                  </svg>
                  Analytics
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
                <button 
                  style={{
                    border: 'none',
                    background: userTab === 'chat' ? 'rgba(99,102,241,0.1)' : 'transparent',
                    color: userTab === 'chat' ? 'var(--primary)' : 'var(--text-muted)',
                    padding: '0.5rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    setUserTab('chat');
                    window.location.hash = '#/user/chat';
                  }}
                  title="Chat with Tests"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                  </svg>
                </button>
                <button 
                  style={{
                    border: 'none',
                    background: userTab === 'submissions' ? 'rgba(99,102,241,0.1)' : 'transparent',
                    color: userTab === 'submissions' ? 'var(--primary)' : 'var(--text-muted)',
                    padding: '0.5rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    setUserTab('submissions');
                    window.location.hash = '#/user/submissions';
                  }}
                  title="Submissions"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 11l3 3L22 4"/>
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
                  </svg>
                </button>
                <button 
                  style={{
                    border: 'none',
                    background: userTab === 'analytics' ? 'rgba(99,102,241,0.1)' : 'transparent',
                    color: userTab === 'analytics' ? 'var(--primary)' : 'var(--text-muted)',
                    padding: '0.5rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onClick={() => {
                    setUserTab('analytics');
                    window.location.hash = '#/user/analytics';
                  }}
                  title="Analytics"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="20" x2="18" y2="10"/>
                    <line x1="12" y1="20" x2="12" y2="4"/>
                    <line x1="6" y1="20" x2="6" y2="14"/>
                  </svg>
                </button>
              </div>
            )}
          </div>
        )}

        <main className="premium-container" style={{ flex: 1, maxWidth: '1200px', margin: '0 auto', padding: '2rem', background: currentView === 'user-dashboard' ? '#ffffff' : 'transparent' }}>
          {currentView === 'landing' && <LandingView navigate={navigate} />}
          {currentView === 'login' && <LoginView navigate={navigate} login={login} />}
          {currentView === 'register' && <RegisterView navigate={navigate} register={register} initialRole={registerRole} />}
          {currentView === 'employer-dashboard' && <EmployerDashboard activeTab={activeTab} setActiveTab={setActiveTab} />}
          {currentView === 'admin-dashboard' && <AdminDashboard />}
          {currentView === 'user-dashboard' && <UserDashboard activeTab={userTab} setActiveTab={setUserTab} />}
          {currentView === 'assessment-take' && <CandidateQuizView token={candidateToken} />}
          {currentView === 'results-view' && <ResultsView />}
          {currentView === 'share-test-register' && <ShareTestRegistrationView testId={shareTestId} queryParams={shareQueryParams} />}
          {currentView === 'public-profile' && <PublicProfileView userId={publicProfileId} />}
        </main>

        {/* Profile Sidebar (slides in from the right) */}
        {showProfileSidebar && user && (
          <div style={{
            width: '380px',
            flexShrink: 0,
            borderLeft: '1px solid var(--glass-border)',
            background: '#ffffff',
            boxShadow: '-4px 0 25px rgba(0, 0, 0, 0.05)',
            overflowY: 'auto',
            animation: 'slideInRight 0.2s ease-out'
          }}>
            <ProfileView user={user} onClose={() => setShowProfileSidebar(false)} />
          </div>
        )}
      </div>
    </div>
  );
}
