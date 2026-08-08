import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import api from './utils/api';

const X_API_KEY = 'seevees_secret_api_key_999';

export default function App() {
  const { user, loading, login, register, logout } = useAuth();
  const [currentView, setCurrentView] = useState('landing');
  const [candidateToken, setCandidateToken] = useState('');
  
  const [activeTab, setActiveTab] = useState(() => {
    const hash = window.location.hash;
    return hash.startsWith('#/employer/tests') || hash.startsWith('#/employer/submissions') ? 'tests' : 'create';
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showProfileSidebar, setShowProfileSidebar] = useState(false);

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
      } else if (hash === '#/login') {
        setCurrentView('login');
      } else if (hash === '#/register') {
        setCurrentView('register');
      } else if (hash.startsWith('#/employer/')) {
        setCurrentView('employer-dashboard');
        if (hash.startsWith('#/employer/tests') || hash.startsWith('#/employer/submissions')) {
          setActiveTab('tests');
        } else {
          setActiveTab('create');
        }
      } else if (hash === '#/admin') {
        setCurrentView('admin-dashboard');
      } else if (hash.startsWith('#/assessment/take')) {
        setCurrentView('assessment-take');
        // Parse token if needed
        const tokenMatch = hash.match(/[?&]token=([^&]+)/);
        if (tokenMatch) {
          setCandidateToken(tokenMatch[1]);
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange(); // Run on mount

    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Once auth finishes loading, if there's a candidate token or it's a results view: logout any existing user
  useEffect(() => {
    if (loading) return; // wait until auth check is done
    const isResultsView = window.location.pathname.includes('/assessment/result/');
    if (pendingToken || isResultsView) {
      if (user) {
        logout(); // kick out any logged-in employer/admin
      }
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
    if (hash.startsWith('#/assessment/take') || pathname.includes('/assessment/result/')) {
      return;
    }
    if (user) {
      if (user.role === 'ADMIN') {
        if (hash !== '#/admin') window.location.hash = '#/admin';
      } else if (user.role === 'EMPLOYER') {
        if (!hash.startsWith('#/employer/')) {
          window.location.hash = '#/employer/create';
        }
      }
    } else {
      // If candidate is not taking assessment, and user is logged out, go to landing
      if (hash !== '#/' && hash !== '#/login' && hash !== '#/register') {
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

  const navigate = (view) => {
    if (view === 'landing') window.location.hash = '#/';
    else if (view === 'login') window.location.hash = '#/login';
    else if (view === 'register') window.location.hash = '#/register';
    else if (view === 'employer-dashboard') window.location.hash = '#/employer/create';
    else if (view === 'admin-dashboard') window.location.hash = '#/admin';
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
      
      <div style={{ display: 'flex', flex: 1, position: 'relative' }}>
        {/* Collapsible VS Code style navigation sidebar under SeeVees logo */}
        {currentView === 'employer-dashboard' && (
          <div style={{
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
              </div>
            )}
          </div>
        )}

        <main className="premium-container" style={{ flex: 1, maxWidth: '1200px', margin: '0 auto', padding: '2rem' }}>
          {currentView === 'landing' && <LandingView navigate={navigate} />}
          {currentView === 'login' && <LoginView navigate={navigate} login={login} />}
          {currentView === 'register' && <RegisterView navigate={navigate} register={register} />}
          {currentView === 'employer-dashboard' && <EmployerDashboard activeTab={activeTab} setActiveTab={setActiveTab} />}
          {currentView === 'admin-dashboard' && <AdminDashboard />}
          {currentView === 'assessment-take' && <CandidateQuizView token={candidateToken} />}
          {currentView === 'results-view' && <ResultsView />}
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

function Navbar({ currentView, navigate, user, logout, onProfileClick, showProfileSidebar }) {
  return (
    <nav className="glass-card" style={{ borderRadius: '0', borderLeft: 'none', borderRight: 'none', borderTop: 'none', padding: '1rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ cursor: 'pointer', fontSize: '1.5rem', fontWeight: '800' }} onClick={() => navigate('landing')}>
        See<span className="gradient-text">Vees</span>
      </div>
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        {user ? (
          <>
            <span 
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

function LandingView({ navigate }) {
  const [tokenInput, setTokenInput] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3rem', padding: '4rem 1rem', textAlign: 'center' }}>
      <div>
        <h1 style={{ fontSize: '3.5rem', fontWeight: '800', marginBottom: '1.5rem', lineHeight: '1.2' }}>
          Evaluate Technical Talent <br />
          With Real-time <span className="gradient-text">SeeVees</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.2rem', maxWidth: '600px', margin: '0 auto' }}>
          Create assessments, assign them to candidates, and grade coding submissions automatically.
        </p>
      </div>

      <div className="glass-card" style={{ width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h3>Have an Assessment Invitation?</h3>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            className="input-field"
            placeholder="Enter invitation token..."
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <button className="btn-primary" onClick={() => {
            if (tokenInput.trim()) {
              window.location.search = `?token=${tokenInput.trim()}`;
            }
          }}>
            Start
          </button>
        </div>
      </div>

      <div>
        <button className="btn-primary" onClick={() => navigate('register')}>
          Register as Tutor
        </button>
      </div>
    </div>
  );
}

function ProfileView({ user, onClose }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchProfile = async () => {
    try {
      const res = await api.get('/users/profile');
      if (res.data.succeeded) {
        const data = res.data.entity;
        setProfile(data);
        setFirstName(data.first_name || '');
        setLastName(data.last_name || '');
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setUpdating(true);

    if (showPasswordSection) {
      if (!password.trim()) {
        setError('New password cannot be empty.');
        setUpdating(false);
        return;
      }
      if (password.length < 6) {
        setError('New password must be at least 6 characters.');
        setUpdating(false);
        return;
      }
      if (!oldPassword.trim()) {
        setError('Please enter your current password to verify this change.');
        setUpdating(false);
        return;
      }
    }

    try {
      const payload = {
        first_name: firstName,
        last_name: lastName
      };
      if (showPasswordSection) {
        payload.password = password;
        payload.old_password = oldPassword;
      }
      const res = await api.patch('/users/profile', payload);
      if (res.data.succeeded) {
        setSuccessMsg('Profile updated successfully.');
        setPassword('');
        setOldPassword('');
        setShowPasswordSection(false);
        const data = res.data.entity;
        setFirstName(data.first_name || '');
        setLastName(data.last_name || '');
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to update profile.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Profile</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
        </div>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Your Profile</h3>
        <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
      </div>

      <form style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }} onSubmit={handleUpdate}>
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</div>}
        {successMsg && <div style={{ color: 'var(--success)', fontSize: '0.85rem', fontWeight: 600 }}>{successMsg}</div>}
        
        <div>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Email Address</label>
          <input className="input-field" type="email" disabled value={profile?.email || ''} style={{ opacity: 0.7, cursor: 'not-allowed' }} />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Account Role</label>
          <span className="badge badge-success" style={{ display: 'inline-block', fontSize: '0.8rem', padding: '0.25rem 0.6rem' }}>{profile?.role || user?.role}</span>
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.8rem' }}>First Name</label>
          <input className="input-field" type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.8rem' }}>Last Name</label>
          <input className="input-field" type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>

        <div style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', fontSize: '0.85rem' }}
            onClick={() => {
              if (showPasswordSection) {
                setPassword('');
                setOldPassword('');
              }
              setShowPasswordSection(!showPasswordSection);
            }}
          >
            {showPasswordSection ? 'Cancel Password Change' : 'Change Password'}
          </button>
        </div>

        {showPasswordSection && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', animation: 'modalSlideUp 0.15s ease-out' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.8rem' }}>New Password (min 6 characters)</label>
              <div style={{ position: 'relative' }}>
                <input className="input-field" type={showNewPassword ? 'text' : 'password'} required placeholder="Type new password..." value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} style={{ paddingRight: '2.5rem' }} />
                <button type="button" onClick={() => setShowNewPassword(!showNewPassword)} style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                  {showNewPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                  )}
                </button>
              </div>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Current Password</label>
              <div style={{ position: 'relative' }}>
                <input className="input-field" type={showOldPassword ? 'text' : 'password'} required placeholder="Type current password..." value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} style={{ paddingRight: '2.5rem' }} />
                <button type="button" onClick={() => setShowOldPassword(!showOldPassword)} style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                  {showOldPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        <button className="btn-primary" type="submit" disabled={updating} style={{ fontSize: '0.9rem' }}>
          {updating ? 'Saving...' : 'Save Profile Details'}
        </button>
      </form>
    </div>
  );
}

function LoginView({ navigate, login }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Login failed');
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
      <form className="glass-card" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSubmit}>
        <h2 style={{ textAlign: 'center' }}>Welcome Back</h2>
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem', textAlign: 'center' }}>{error}</div>}
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Email Address</label>
          <input className="input-field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Password</label>
          <div style={{ position: 'relative' }}>
            <input className="input-field" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} style={{ paddingRight: '2.5rem' }} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
              {showPassword ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
              )}
            </button>
          </div>
        </div>
        <button className="btn-primary" type="submit" style={{ width: '100%' }}>Sign In</button>
        <p style={{ fontSize: '0.9rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Don't have an account? <span style={{ color: '#a855f7', cursor: 'pointer' }} onClick={() => navigate('register')}>Sign Up</span>
        </p>
      </form>
    </div>
  );
}

function RegisterView({ navigate, register }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState('EMPLOYER');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    try {
      await register(email, password, firstName, lastName, role);
    } catch (err) {
      setError(err.message || 'Registration failed');
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
      <form className="glass-card" style={{ width: '100%', maxWidth: '450px', display: 'flex', flexDirection: 'column', gap: '1.2rem' }} onSubmit={handleSubmit}>
        <h2 style={{ textAlign: 'center' }}>Create Account</h2>
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem', textAlign: 'center' }}>{error}</div>}
        <div style={{ display: 'flex', gap: '1rem' }}>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>First Name</label>
            <input className="input-field" type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Last Name</label>
            <input className="input-field" type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Email Address</label>
          <input className="input-field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Password</label>
          <div style={{ position: 'relative' }}>
            <input className="input-field" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} style={{ paddingRight: '2.5rem' }} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
              {showPassword ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
              )}
            </button>
          </div>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Confirm Password</label>
          <div style={{ position: 'relative' }}>
            <input className="input-field" type={showConfirmPassword ? 'text' : 'password'} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={{ paddingRight: '2.5rem' }} />
            <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
              {showConfirmPassword ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
              )}
            </button>
          </div>
        </div>

        <button className="btn-primary" type="submit" style={{ width: '100%', marginTop: '0.5rem' }}>Sign Up</button>
        <p style={{ fontSize: '0.9rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Already have an account? <span style={{ color: '#a855f7', cursor: 'pointer' }} onClick={() => navigate('login')}>Sign In</span>
        </p>
      </form>
    </div>
  );
}

function EmployerDashboard({ activeTab }) {
  const [tests, setTests] = useState([]);
  const [stats, setStats] = useState({
    totalTests: 0,
    inProgress: 0,
    totalSubmissions: 0,
    passRate: 0
  });

  const [testsStart, setTestsStart] = useState(0);
  const [hasMoreTests, setHasMoreTests] = useState(true);
  const [loadingMoreTests, setLoadingMoreTests] = useState(false);

  const loadDashboardData = async () => {
    try {
      setLoadingMoreTests(true);
      const testsRes = await api.get(`/employer/tests?start=0&limit=30`);
      if (testsRes.data.succeeded) {
        const items = testsRes.data.entity.items || [];
        setTests(items);
        setTestsStart(0);
        setHasMoreTests(items.length < testsRes.data.entity.total_count);
        
        let inProgress = 0;
        items.forEach(t => {
          inProgress += (t.in_progress_count || 0);
        });

        const subsPromises = items.map(t => api.get(`/employer/tests/${t.id}/submissions`));
        const subsResults = await Promise.all(subsPromises);
        
        let totalSubmissions = 0;
        let totalPassed = 0;
        subsResults.forEach(res => {
          if (res.data.succeeded) {
            const subs = res.data.entity.items || [];
            totalSubmissions += subs.length;
            totalPassed += subs.filter(s => s.is_passed).length;
          }
        });
        
        const passRate = totalSubmissions > 0 ? Math.round((totalPassed / totalSubmissions) * 100) : 0;
        
        setStats({
          totalTests: testsRes.data.entity.total_count,
          inProgress,
          totalSubmissions,
          passRate
        });
      }
    } catch (e) { console.error(e); }
    finally { setLoadingMoreTests(false); }
  };

  const loadMoreTests = async () => {
    if (loadingMoreTests || !hasMoreTests) return;
    setLoadingMoreTests(true);
    try {
      const nextStart = testsStart + 30;
      const testsRes = await api.get(`/employer/tests?start=${nextStart}&limit=30`);
      if (testsRes.data.succeeded) {
        const items = testsRes.data.entity.items || [];
        setTests(prev => [...prev, ...items]);
        setTestsStart(nextStart);
        setHasMoreTests(tests.length + items.length < testsRes.data.entity.total_count);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMoreTests(false);
    }
  };

  // Sync data load with activeTab changes & hash changes
  useEffect(() => {
    loadDashboardData();
  }, [activeTab]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', width: '100%' }}>
      {/* Overview Stats Bar at the Top (Horizontal) */}
      {activeTab === 'create' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', width: '100%' }}>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total Assessments</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stats.totalTests}</span>
          </div>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>In Progress</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stats.inProgress}</span>
          </div>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Candidates Evaluated</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stats.totalSubmissions}</span>
          </div>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Average Pass Rate</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--success)' }}>{stats.passRate}%</span>
          </div>
        </div>
      )}

      {/* Content area: spans the full width of the horizontal cards above */}
      <div style={{ width: '100%', minHeight: '400px' }}>
        {activeTab === 'create' && <CreateTestView onSuccess={() => { window.location.hash = '#/employer/tests'; loadDashboardData(); }} />}
        {activeTab === 'tests' && (
          <ManageTestsView 
            tests={tests} 
            reload={loadDashboardData} 
            loadMoreTests={loadMoreTests}
            hasMoreTests={hasMoreTests}
            loadingMoreTests={loadingMoreTests}
          />
        )}
      </div>
    </div>
  );
}

function CreateTestView({ onSuccess }) {
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [passScore, setPassScore] = useState(10);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);

  const addQuestion = (type) => {
    const newQ = {
      id: Date.now(),
      type,
      content: '',
      correct_answer: '',
      points: 5,
      options: type === 'MCQ' ? { A: '', B: '' } : null,
      test_cases: type === 'CODING' ? { 'hello()': 'world' } : null,
    };
    const updated = [...questions, newQ];
    setQuestions(updated);
    setActiveQuestionIdx(updated.length - 1);
  };

  const removeQuestion = (id) => {
    const idxToRemove = questions.findIndex((q) => q.id === id);
    const updated = questions.filter((q) => q.id !== id);
    setQuestions(updated);
    if (activeQuestionIdx >= updated.length) {
      setActiveQuestionIdx(Math.max(0, updated.length - 1));
    }
  };

  const updateQuestionField = (id, field, value) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === id) {
          return { ...q, [field]: value };
        }
        return q;
      })
    );
  };

  const updateOption = (qId, key, value) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId) {
          return { ...q, options: { ...q.options, [key]: value } };
        }
        return q;
      })
    );
  };

  const addOptionToQuestion = (qId) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId) {
          const keys = Object.keys(q.options);
          if (keys.length >= 4) return q;
          const nextLetter = String.fromCharCode(65 + keys.length);
          return { ...q, options: { ...q.options, [nextLetter]: '' } };
        }
        return q;
      })
    );
  };

  const removeOptionFromQuestion = (qId, keyToRemove) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId) {
          const keys = Object.keys(q.options).sort();
          if (keys.length <= 2) return q; // minimum 2 options
          const newOptions = {};
          let newIndex = 0;
          keys.forEach((k) => {
            if (k !== keyToRemove) {
              const newKey = String.fromCharCode(65 + newIndex);
              newOptions[newKey] = q.options[k];
              newIndex++;
            }
          });
          return { ...q, options: newOptions };
        }
        return q;
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (questions.length === 0) {
      setError('Please add at least one question.');
      return;
    }
    // Validate all MCQ questions have a correct answer selected
    const unsetIdx = questions.findIndex((q) => q.type === 'MCQ' && !q.correct_answer);
    if (unsetIdx !== -1) {
      setActiveQuestionIdx(unsetIdx);
      setError(`Question ${unsetIdx + 1} is an MCQ but has no correct answer selected. Click the radio button next to the correct option.`);
      return;
    }
    // Validate no option text is empty
    const emptyOptIdx = questions.findIndex(
      (q) => q.type === 'MCQ' && q.options && Object.values(q.options).some((v) => !v.trim())
    );
    if (emptyOptIdx !== -1) {
      setActiveQuestionIdx(emptyOptIdx);
      setError(`Question ${emptyOptIdx + 1} has one or more empty option fields. Please fill in all options.`);
      return;
    }
    const totalPoints = questions.reduce((sum, q) => sum + (parseInt(q.points) || 0), 0);
    if (passScore > totalPoints) {
      setError(`Passing score (${passScore}) cannot exceed the total points of the quiz questions (${totalPoints}).`);
      return;
    }
    setShowConfirm(true);
  };

  const submitTest = async () => {
    setShowConfirm(false);
    setLoading(true);
    try {
      const payload = {
        title,
        duration_minutes: duration,
        pass_score: passScore,
        questions: questions.map(({ type, content, correct_answer, points, options, test_cases }) => ({
          type,
          content,
          correct_answer,
          points,
          options,
          test_cases
        }))
      };
      const res = await api.post('/employer/tests/create', payload);
      if (res.data.succeeded) {
        onSuccess();
      } else {
        setError(res.data.message);
      }
    } catch (err) {
      setError('Failed to create test: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSubmit}>
      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Save"
        message={`Are you sure you want to save this test with ${questions.length} question(s)?`}
        confirmText="Save Test"
        onConfirm={submitTest}
        onCancel={() => setShowConfirm(false)}
      />
      <h3>Create Technical Test</h3>
      {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem' }}>{error}</div>}
      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ flex: '2', minWidth: '250px' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Test Title</label>
          <input className="input-field" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div style={{ flex: '1', minWidth: '100px' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Duration (mins)</label>
          <input className="input-field" type="number" required min="1" value={duration} onChange={(e) => setDuration(parseInt(e.target.value))} />
        </div>
        <div style={{ flex: '1', minWidth: '100px' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Passing Score</label>
          <input className="input-field" type="number" required min="0" value={passScore} onChange={(e) => setPassScore(parseInt(e.target.value))} />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Questions ({questions.length})</h4>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => addQuestion('MCQ')}>+ Add MCQ</button>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => addQuestion('CODING')}>+ Add Coding</button>
          </div>
        </div>

        {questions.length > 0 && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
            {questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                className={activeQuestionIdx === idx ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                onClick={() => setActiveQuestionIdx(idx)}
              >
                Q{idx + 1}
              </button>
            ))}
          </div>
        )}

        {questions.length === 0 ? (
          <div className="flat-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', background: 'rgba(0, 0, 0, 0.02)', borderRadius: '10px' }}>
            No questions added yet.
          </div>
        ) : (
          (() => {
            const q = questions[activeQuestionIdx];
            if (!q) return null;
            return (
              <div className="flat-card" style={{ background: 'rgba(99, 102, 241, 0.04)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4>Question {activeQuestionIdx + 1} ({q.type})</h4>
                  <button type="button" className="btn-secondary" style={{ color: 'var(--danger)', padding: '0.25rem 0.5rem' }} onClick={() => removeQuestion(q.id)}>
                    Remove Question
                  </button>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Content</label>
                  <textarea className="input-field" required value={q.content} onChange={(e) => updateQuestionField(q.id, 'content', e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  {q.type !== 'MCQ' && (
                    <div style={{ flex: '1', minWidth: '200px' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Correct Answer</label>
                      <input className="input-field" required value={q.correct_answer} onChange={(e) => updateQuestionField(q.id, 'correct_answer', e.target.value)} />
                    </div>
                  )}
                  <div style={{ width: '100px' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Points</label>
                    <input className="input-field" type="number" required min="1" value={q.points} onChange={(e) => updateQuestionField(q.id, 'points', parseInt(e.target.value))} />
                  </div>
                </div>
                {q.type === 'MCQ' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Options — <span style={{ color: 'var(--success)', fontWeight: 600 }}>click the radio to mark correct answer</span>
                    </label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {Object.keys(q.options).sort().map((opt) => (
                        <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={q.correct_answer === opt}
                            onChange={() => updateQuestionField(q.id, 'correct_answer', opt)}
                            title="Mark as correct answer"
                            style={{ accentColor: 'var(--success)', width: '16px', height: '16px', flexShrink: 0, cursor: 'pointer' }}
                            required
                          />
                          <span style={{
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            minWidth: '24px',
                            color: q.correct_answer === opt ? 'var(--success)' : 'var(--text-muted)'
                          }}>{opt}</span>
                          <input
                            className="input-field"
                            required
                            value={q.options[opt]}
                            onChange={(e) => updateOption(q.id, opt, e.target.value)}
                            style={{ flex: 1, borderColor: q.correct_answer === opt ? 'var(--success)' : undefined }}
                            placeholder={`Option ${opt} text...`}
                          />
                          {opt !== 'A' && (
                            <button
                              type="button"
                              style={{ color: 'var(--danger)', fontSize: '0.75rem', cursor: 'pointer', background: 'none', border: 'none', padding: '0 0.25rem', flexShrink: 0 }}
                              onClick={() => removeOptionFromQuestion(q.id, opt)}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {Object.keys(q.options).length < 4 && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ alignSelf: 'flex-start', padding: '0.4rem 0.8rem', fontSize: '0.85rem', marginTop: '0.5rem' }}
                        onClick={() => addOptionToQuestion(q.id)}
                      >
                        + Add Option
                      </button>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={activeQuestionIdx === 0}
                    onClick={() => setActiveQuestionIdx(activeQuestionIdx - 1)}
                  >
                    &larr; Previous
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={activeQuestionIdx === questions.length - 1}
                    onClick={() => setActiveQuestionIdx(activeQuestionIdx + 1)}
                  >
                    Next &rarr;
                  </button>
                </div>
              </div>
            );
          })()
        )}
      </div>

      <button className="btn-primary" type="submit" disabled={loading} style={{ alignSelf: 'flex-start', marginTop: '1.5rem' }}>
        {loading ? 'Creating...' : 'Save Test'}
      </button>
    </form>
  );
}


function ManageTestsView({ tests, reload, loadMoreTests, hasMoreTests, loadingMoreTests }) {
  const [panel, setPanel] = useState('list');
  const [selectedTest, setSelectedTest] = useState(null);
  const [testDetail, setTestDetail] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingSub, setLoadingSub] = useState(false);
  const [candidateEmail, setCandidateEmail] = useState('');
  const [expiresIn, setExpiresIn] = useState(24);
  const [assignedLink, setAssignedLink] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [bulkResult, setBulkResult] = useState(null);
  const fileInputRef = useRef(null);

  const [submissionsSortBy, setSubmissionsSortBy] = useState('time');
  const [submissionsSortOrder, setSubmissionsSortOrder] = useState('desc');
  const [submissionsFilter, setSubmissionsFilter] = useState('all');

  const [infoModal, setInfoModal] = useState({ isOpen: false, title: '', message: '' });

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [newTitleVal, setNewTitleVal] = useState('');

  const [submissionsStart, setSubmissionsStart] = useState(0);
  const [hasMoreSubmissions, setHasMoreSubmissions] = useState(true);
  const [loadingMoreSubmissions, setLoadingMoreSubmissions] = useState(false);

  const handleEmailChange = (e) => {
    const val = e.target.value;
    setCandidateEmail(val);
    if (!val) {
      setSelectedFile(null);
      setFileError('');
      setBulkResult(null);
    }
  };

  const handleFileChange = (e) => {
    setFileError('');
    setBulkResult(null);
    setAssignedLink('');
    const file = e.target.files[0];
    if (!file) return;

    const max_size = 2 * 1024 * 1024;
    if (file.size > max_size) {
      setFileError('File size exceeds the maximum allowed limit of 2MB');
      setSelectedFile(null);
      setCandidateEmail('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
    setCandidateEmail(file.name);
  };

  const clearFile = () => {
    setSelectedFile(null);
    setCandidateEmail('');
    setFileError('');
    setBulkResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const selectedTestRef = useRef(selectedTest);
  const selectedSubmissionRef = useRef(selectedSubmission);
  const testDetailRef = useRef(testDetail);

  useEffect(() => {
    selectedTestRef.current = selectedTest;
  }, [selectedTest]);

  useEffect(() => {
    selectedSubmissionRef.current = selectedSubmission;
  }, [selectedSubmission]);

  useEffect(() => {
    testDetailRef.current = testDetail;
  }, [testDetail]);

  useEffect(() => {
    const handleHash = async () => {
      const hash = window.location.hash;
      
      // 1. Edit questions: #/employer/tests/{testId}/edit
      const editMatch = hash.match(/^#\/employer\/tests\/(\d+)\/edit$/);
      if (editMatch) {
        const testId = parseInt(editMatch[1]);
        if (!selectedTestRef.current || selectedTestRef.current.id !== testId) {
          try {
            const res = await api.get(`/employer/tests/${testId}`);
            if (res.data.succeeded) {
              setSelectedTest(res.data.entity);
            }
          } catch (e) { console.error(e); }
        }
        setPanel('edit');
        return;
      }

      // 2. Submission detail: #/employer/submissions/{submissionId}
      const subMatch = hash.match(/^#\/employer\/submissions\/([0-9a-f-]+)$/i);
      if (subMatch) {
        const subId = subMatch[1];
        setPanel('submission');
        if (!selectedSubmissionRef.current || selectedSubmissionRef.current.submission_id !== subId) {
          setLoadingSub(true);
          try {
            const res = await api.get(`/employer/submissions/${subId}`);
            if (res.data.succeeded) {
              setSelectedSubmission(res.data.entity);
            }
          } catch (e) { console.error(e); }
          finally { setLoadingSub(false); }
        }
        return;
      }

      // 3. Test detail: #/employer/tests/{testId}
      const detailMatch = hash.match(/^#\/employer\/tests\/(\d+)$/);
      if (detailMatch) {
        const testId = parseInt(detailMatch[1]);
        setPanel('detail');
        setAssignedLink('');
        if (!testDetailRef.current || testDetailRef.current.id !== testId) {
          setLoadingDetail(true);
          try {
            const detailRes = await api.get(`/employer/tests/${testId}`);
            if (detailRes.data.succeeded) {
              setTestDetail(detailRes.data.entity);
              setSelectedTest(detailRes.data.entity);
            }
            // Reset sorting and filtering to defaults when opening a test
            setSubmissionsSortBy('time');
            setSubmissionsSortOrder('desc');
            setSubmissionsFilter('all');
          } catch (e) { console.error(e); }
          finally { setLoadingDetail(false); }
        }
        return;
      }

      // 4. Default to list
      if (hash === '#/employer/tests' || hash === '#/employer/create' || hash === '') {
        setPanel('list');
        setSelectedTest(null);
        setTestDetail(null);
        setSelectedSubmission(null);
      }
    };

    window.addEventListener('hashchange', handleHash);
    handleHash();

    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const [deleteTargetId, setDeleteTargetId] = useState(null);

  const handleDelete = (testId) => {
    setDeleteTargetId(testId);
  };

  const confirmDelete = async () => {
    const testId = deleteTargetId;
    setDeleteTargetId(null);
    setDeleting(true);
    try {
      const res = await api.delete(`/employer/tests/${testId}`);
      if (res.data.succeeded) { setPanel('list'); reload(); }
    } catch (err) { alert('Delete failed: ' + (err.response?.data?.message || err.message)); }
    finally { setDeleting(false); }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedTest) return;
    setAssigning(true);
    setAssignedLink('');
    setFileError('');
    setBulkResult(null);

    try {
      if (selectedFile) {
        // Bulk assign via CSV file upload
        const formData = new FormData();
        formData.append('file', selectedFile);

        const res = await api.post(`/employer/tests/${selectedTest.id}/assign/bulk`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });

        if (res.data.succeeded) {
          const summary = res.data.entity;
          setBulkResult(summary);
          clearFile();
          // Reload submissions list
          await fetchSubmissions(selectedTest.id, submissionsSortBy, submissionsSortOrder, submissionsFilter);
        } else {
          setFileError(res.data.message || 'Bulk assignment failed.');
        }
      } else {
        // Single candidate assign via JSON
        const res = await api.post('/employer/tests/assign', {
          test_id: selectedTest.id,
          candidate_email: candidateEmail.trim(),
          expires_in_hours: expiresIn,
        });

        if (res.data.succeeded) {
          setAssignedLink(`${window.location.origin}/?token=${res.data.entity.token}`);
          setCandidateEmail('');
          // Reload submissions list
          await fetchSubmissions(selectedTest.id, submissionsSortBy, submissionsSortOrder, submissionsFilter);
        } else {
          setFileError(res.data.message || 'Assignment failed.');
        }
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.response?.data?.detail || err.message;
      setFileError('Assignment failed: ' + errMsg);
    } finally {
      setAssigning(false);
    }
  };

  const handleExportSubmissions = async () => {
    try {
      const res = await api.get(`/employer/tests/${testDetail?.id || selectedTest?.id}/submissions/export`, {
        responseType: 'blob',
      });
      
      let filename = `${(testDetail?.title || selectedTest?.title || 'test')}_submissions.csv`;
      const disposition = res.headers['content-disposition'];
      if (disposition && disposition.indexOf('attachment') !== -1) {
        const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
        const matches = filenameRegex.exec(disposition);
        if (matches != null && matches[1]) { 
          filename = matches[1].replace(/['"]/g, '');
        }
      }
      
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e) {
      setInfoModal({
        isOpen: true,
        title: 'Export Failed',
        message: 'Failed to export submissions: ' + (e.response?.data?.message || e.message)
      });
    }
  };

  const fetchSubmissions = async (testId, sortByVal, sortOrderVal, filterVal) => {
    try {
      setLoadingMoreSubmissions(true);
      let url = `/employer/tests/${testId}/submissions?start=0&limit=10&sort_by=${sortByVal}&sort_order=${sortOrderVal}`;
      if (filterVal !== 'all') {
        url += `&is_passed=${filterVal === 'passed' ? 'true' : 'false'}`;
      }
      const subRes = await api.get(url);
      if (subRes.data.succeeded) {
        const items = subRes.data.entity.items || [];
        setSubmissions(items);
        setSubmissionsStart(0);
        setHasMoreSubmissions(items.length < subRes.data.entity.total_count);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMoreSubmissions(false);
    }
  };

  const loadMoreSubmissions = async () => {
    if (loadingMoreSubmissions || !hasMoreSubmissions || !testDetail?.id) return;
    setLoadingMoreSubmissions(true);
    try {
      const nextStart = submissionsStart + 10;
      let url = `/employer/tests/${testDetail.id}/submissions?start=${nextStart}&limit=10&sort_by=${submissionsSortBy}&sort_order=${submissionsSortOrder}`;
      if (submissionsFilter !== 'all') {
        url += `&is_passed=${submissionsFilter === 'passed' ? 'true' : 'false'}`;
      }
      const res = await api.get(url);
      if (res.data.succeeded) {
        const items = res.data.entity.items || [];
        setSubmissions(prev => [...prev, ...items]);
        setSubmissionsStart(nextStart);
        setHasMoreSubmissions((submissions.length + items.length) < res.data.entity.total_count);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMoreSubmissions(false);
    }
  };

  const handleSubmissionsScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 5) {
      if (hasMoreSubmissions && !loadingMoreSubmissions && testDetail?.id) {
        loadMoreSubmissions();
      }
    }
  };

  const handleTestsScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 5) {
      if (hasMoreTests && !loadingMoreTests) {
        loadMoreTests();
      }
    }
  };

  useEffect(() => {
    if (panel === 'detail' && testDetail?.id) {
      fetchSubmissions(testDetail.id, submissionsSortBy, submissionsSortOrder, submissionsFilter);
    }
  }, [submissionsSortBy, submissionsSortOrder, submissionsFilter, testDetail?.id, panel]);

  const handleDuplicateTest = async (testId) => {
    try {
      const res = await api.post(`/employer/tests/${testId}/duplicate`);
      if (res.data.succeeded) {
        if (reload) {
          await reload();
        }
        setInfoModal({
          isOpen: true,
          title: 'Success',
          message: 'Test duplicated successfully! The copy has been added to your tests list.'
        });
      } else {
        setInfoModal({
          isOpen: true,
          title: 'Duplication Failed',
          message: 'Failed to duplicate test: ' + res.data.message
        });
      }
    } catch (e) {
      setInfoModal({
        isOpen: true,
        title: 'Error',
        message: 'Failed to duplicate test: ' + (e.response?.data?.message || e.message)
      });
    }
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    if (!newTitleVal.trim() || !testDetail?.id) return;
    try {
      const res = await api.patch(`/employer/tests/${testDetail.id}/metadata`, {
        title: newTitleVal.trim()
      });
      if (res.data.succeeded) {
        setTestDetail(prev => ({ ...prev, title: res.data.entity.title }));
        if (reload) {
          await reload();
        }
        setIsEditingTitle(false);
        setInfoModal({
          isOpen: true,
          title: 'Success',
          message: 'Quiz renamed successfully!'
        });
      } else {
        setInfoModal({
          isOpen: true,
          title: 'Error',
          message: 'Failed to rename quiz: ' + res.data.message
        });
      }
    } catch (err) {
      setInfoModal({
        isOpen: true,
        title: 'Error',
        message: 'Failed to rename quiz: ' + (err.response?.data?.message || err.message)
      });
    }
  };


  // ── TESTS TABLE ──────────────────────────────────────────
  if (panel === 'list') {
    return (
      <>
        <ConfirmModal
          isOpen={deleteTargetId !== null}
          title="Delete Test"
          message="Are you sure you want to permanently delete this test? All candidate assignments and submissions for this test will be deleted. This action cannot be undone."
          confirmText="Delete permanently"
          isDanger={true}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
        <ConfirmModal
          isOpen={infoModal.isOpen}
          title={infoModal.title}
          message={infoModal.message}
          confirmText="OK"
          showCancel={false}
          onConfirm={() => setInfoModal({ isOpen: false, title: '', message: '' })}
          onCancel={() => setInfoModal({ isOpen: false, title: '', message: '' })}
        />
        <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h3>Your Tests ({tests.length})</h3>
        {tests.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No tests yet. Use "Create New Test" to get started.</p>
        ) : (
          <div 
            onScroll={handleTestsScroll}
            style={{ maxHeight: '350px', overflowY: 'auto', overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '8px' }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Title</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Questions</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Duration</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Pass Score</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Created</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test) => (
                  <tr key={test.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ padding: '1rem 1rem', fontWeight: 600 }}>{test.title}</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{test.question_count} Qs</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{test.duration_minutes} mins</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{test.pass_score ?? '—'} pts</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {test.created_at ? new Date(test.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ padding: '1rem 1rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                        <button 
                          className="btn-secondary" 
                          style={{ padding: '0.45rem', borderRadius: '6px', color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} 
                          title="View Details"
                          onClick={() => window.location.hash = `#/employer/tests/${test.id}`}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        </button>
                        <button 
                          className="btn-secondary" 
                          style={{ padding: '0.45rem', borderRadius: '6px', color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} 
                          title="Duplicate Test"
                          onClick={() => handleDuplicateTest(test.id)}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                          </svg>
                        </button>
                        <button 
                          className="btn-secondary" 
                          style={{ padding: '0.45rem', borderRadius: '6px', color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} 
                          title="Delete Test"
                          disabled={deleting} 
                          onClick={() => handleDelete(test.id)}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            <line x1="10" y1="11" x2="10" y2="17"/>
                            <line x1="14" y1="11" x2="14" y2="17"/>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loadingMoreTests && (
              <div style={{ textAlign: 'center', padding: '0.75rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Loading more tests...
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

  // ── TEST DETAIL (submissions + assign) ───────────────────
  if (panel === 'detail') {
    return (
      <>
        <ConfirmModal
          isOpen={deleteTargetId !== null}
          title="Delete Test"
          message="Are you sure you want to permanently delete this test? All candidate assignments and submissions for this test will be deleted. This action cannot be undone."
          confirmText="Delete permanently"
          isDanger={true}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
        <ConfirmModal
          isOpen={infoModal.isOpen}
          title={infoModal.title}
          message={infoModal.message}
          confirmText="OK"
          showCancel={false}
          onConfirm={() => setInfoModal({ isOpen: false, title: '', message: '' })}
          onCancel={() => setInfoModal({ isOpen: false, title: '', message: '' })}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <button className="btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => window.location.hash = '#/employer/tests'}>←  Back to Tests</button>
          {loadingDetail ? (
            <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading...</div>
          ) : testDetail && (
            <>
              <div className="flat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  {isEditingTitle ? (
                    <form onSubmit={handleRenameSubmit} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <input
                        className="input-field"
                        value={newTitleVal}
                        onChange={(e) => setNewTitleVal(e.target.value)}
                        style={{ fontSize: '1.2rem', fontWeight: 700, padding: '0.2rem 0.5rem', width: '250px' }}
                        autoFocus
                        required
                      />
                      <button type="submit" className="btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}>Save</button>
                      <button type="button" className="btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => setIsEditingTitle(false)}>Cancel</button>
                    </form>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <h2 style={{ margin: 0 }}>{testDetail.title}</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setNewTitleVal(testDetail.title);
                          setIsEditingTitle(true);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '4px',
                          borderRadius: '4px',
                          transition: 'all 0.15s'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.color = '#6366f1'}
                        onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                        title="Rename Test"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9"/>
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                        </svg>
                      </button>
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '2rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <span>{testDetail.questions?.length ?? 0} Questions</span>
                    <span>{testDetail.duration_minutes} mins</span>
                    <span>Pass: {testDetail.pass_score ?? '—'} pts</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button className="btn-secondary" onClick={() => window.location.hash = `#/employer/tests/${testDetail.id}/edit`}>Edit Questions</button>
                  <button className="btn-secondary" style={{ color: 'var(--danger)' }} disabled={deleting} onClick={() => handleDelete(testDetail.id)}>Delete Test</button>
                </div>
              </div>

            <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ margin: 0 }}>Assign to Candidate</h3>
              
              {fileError && (
                <div style={{
                  color: 'var(--danger)',
                  background: 'rgba(220, 38, 38, 0.08)',
                  border: '1px solid rgba(220, 38, 38, 0.2)',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: 500
                }}>
                  {fileError}
                </div>
              )}

              {bulkResult && (
                <div style={{
                  color: 'var(--success)',
                  background: 'rgba(5, 150, 105, 0.08)',
                  border: '1px solid rgba(5, 150, 105, 0.2)',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.85rem'
                }}>
                  <p style={{ fontWeight: 700, marginBottom: '0.25rem' }}>Bulk assignment completed successfully!</p>
                  <ul style={{ paddingLeft: '1.25rem', margin: 0, fontSize: '0.82rem' }}>
                    <li>Total unique emails detected: <strong>{bulkResult.total_uploaded}</strong></li>
                    <li>Newly assigned & invited: <strong>{bulkResult.successfully_assigned}</strong></li>
                    {bulkResult.total_uploaded - bulkResult.successfully_assigned > 0 && (
                      <li>Skipped (already assigned/active): <strong>{bulkResult.total_uploaded - bulkResult.successfully_assigned}</strong></li>
                    )}
                  </ul>
                </div>
              )}

              <form onSubmit={handleAssign} style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div style={{ flex: '2', minWidth: '200px', position: 'relative' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem' }}>Candidate Email</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      className="input-field"
                      type="text"
                      placeholder={selectedFile ? "" : "Enter candidate email..."}
                      value={candidateEmail}
                      onChange={handleEmailChange}
                      readOnly={!!selectedFile}
                      required
                      style={{
                        paddingRight: selectedFile ? '2.5rem' : (candidateEmail ? '2.5rem' : '10.5rem'),
                        backgroundColor: selectedFile ? 'rgba(99, 102, 241, 0.03)' : undefined,
                        borderColor: selectedFile ? 'rgba(99, 102, 241, 0.4)' : undefined,
                        fontWeight: selectedFile ? 600 : undefined,
                        color: selectedFile ? '#6366f1' : undefined
                      }}
                    />
                    
                    {/* Hidden input for CSV file upload */}
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".csv"
                      style={{ display: 'none' }}
                    />

                    {/* Show "Upload CSV" button if no text is entered */}
                    {!candidateEmail && !selectedFile && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          position: 'absolute',
                          right: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'rgba(99, 102, 241, 0.08)',
                          border: '1px solid rgba(99, 102, 241, 0.2)',
                          borderRadius: '6px',
                          padding: '0.4rem 0.8rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: '#6366f1',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          transition: 'all 0.15s ease',
                          cursor: 'pointer'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(99, 102, 241, 0.15)';
                          e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.35)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(99, 102, 241, 0.08)';
                          e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.2)';
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                        </svg>
                        Upload CSV
                      </button>
                    )}

                    {/* Show "✕" clear button if file is selected */}
                    {selectedFile && (
                      <button
                        type="button"
                        onClick={clearFile}
                        style={{
                          position: 'absolute',
                          right: '12px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: 'var(--danger)',
                          fontSize: '1.1rem',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        title="Clear selected file"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                
                {/* Expires input is only used/visible if we're not uploading a file */}
                <div style={{ width: '130px', opacity: selectedFile ? 0.5 : 1, transition: 'opacity 0.2s' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem' }}>Expires In (hrs)</label>
                  <input
                    className="input-field"
                    type="number"
                    required
                    min="1"
                    disabled={!!selectedFile}
                    value={expiresIn}
                    onChange={(e) => setExpiresIn(parseInt(e.target.value))}
                  />
                </div>

                <button
                  className="btn-primary"
                  type="submit"
                  disabled={assigning}
                  style={{ minWidth: '130px' }}
                >
                  {assigning ? 'Processing...' : (selectedFile ? 'Bulk Assign' : 'Assign & Invite')}
                </button>
              </form>

              {assignedLink && (
                <div className="flat-card" style={{ background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)', marginTop: '0.5rem' }}>
                  <p style={{ fontSize: '0.85rem', color: 'var(--success)', fontWeight: 600, marginBottom: '0.5rem' }}>Invitation link created:</p>
                  <input className="input-field" readOnly value={assignedLink} onClick={(e) => e.target.select()} style={{ fontSize: '0.85rem' }} />
                </div>
              )}
            </div>

            <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <h3 style={{ margin: 0 }}>Submissions ({submissions.length})</h3>
                
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {/* Filter Selector */}
                  <select
                    value={submissionsFilter}
                    onChange={(e) => setSubmissionsFilter(e.target.value)}
                    style={{
                      padding: '0.35rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text)',
                      fontSize: '0.82rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      outline: 'none',
                      transition: 'border-color 0.15s ease'
                    }}
                  >
                    <option value="all">All Results</option>
                    <option value="passed">Passed</option>
                    <option value="failed">Failed</option>
                  </select>

                  {/* Sort By Selector */}
                  <select
                    value={submissionsSortBy}
                    onChange={(e) => setSubmissionsSortBy(e.target.value)}
                    style={{
                      padding: '0.35rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text)',
                      fontSize: '0.82rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      outline: 'none',
                      transition: 'border-color 0.15s ease'
                    }}
                  >
                    <option value="time">Sort by Date</option>
                    <option value="score">Sort by Score</option>
                  </select>

                  {/* Sort Order Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setSubmissionsSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '32px',
                      height: '32px',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    title={submissionsSortOrder === 'asc' ? 'Ascending Order' : 'Descending Order'}
                  >
                    {submissionsSortOrder === 'asc' ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <polyline points="19 12 12 5 5 12"/>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <polyline points="5 12 12 19 19 12"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              {submissions.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>No submissions yet.</p>
              ) : (
                <div 
                  onScroll={handleSubmissionsScroll}
                  style={{ maxHeight: '350px', overflowY: 'auto', overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '8px' }}
                >
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>#</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Candidate</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Score</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Result</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Submitted</th>
                        <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={handleExportSubmissions}
                            style={{
                              background: 'rgba(99, 102, 241, 0.08)',
                              border: '1px solid rgba(99, 102, 241, 0.2)',
                              borderRadius: '6px',
                              padding: '0.30rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: '#6366f1',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              transition: 'all 0.15s ease',
                              cursor: 'pointer'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'rgba(99, 102, 241, 0.15)';
                              e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.35)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'rgba(99, 102, 241, 0.08)';
                              e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.2)';
                            }}
                            title="Export all submissions to CSV"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                              <polyline points="7 10 12 15 17 10"/>
                              <line x1="12" y1="15" x2="12" y2="3"/>
                            </svg>
                            Export CSV
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions.map((sub, idx) => (
                        <tr key={sub.submission_id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                          <td style={{ padding: '0.75rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{idx + 1}</td>
                          <td style={{ padding: '0.75rem', fontSize: '0.9rem' }}>{sub.candidate_email}</td>
                          <td style={{ padding: '0.75rem', fontSize: '0.9rem' }}>{sub.score}</td>
                          <td style={{ padding: '0.75rem' }}>
                            <span className={`badge ${sub.is_passed ? 'badge-success' : 'badge-danger'}`}>
                              {sub.is_passed ? 'Passed' : 'Failed'}
                            </span>
                          </td>
                          <td style={{ padding: '0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                            {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString() : '—'}
                          </td>
                          <td style={{ padding: '0.75rem' }}>
                            <button className="btn-secondary" style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }} onClick={() => window.location.hash = `#/employer/submissions/${sub.submission_id}`}>View Details</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {loadingMoreSubmissions && (
                    <div style={{ textAlign: 'center', padding: '0.75rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      Loading more submissions...
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Questions section */}
            {testDetail.questions && testDetail.questions.length > 0 && (
              <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3>Questions ({testDetail.questions.length})</h3>
                <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '6px' }}>
                  {testDetail.questions.map((q, idx) => (
                    <div key={q.id} className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', margin: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>Q{idx + 1}  ·  {q.type}  ·  {q.points} pts</span>
                      </div>
                      <p style={{ fontSize: '0.95rem', whiteSpace: 'pre-wrap' }}>{q.content}</p>
                      {q.type === 'MCQ' && q.options && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          {Object.entries(q.options).sort().map(([key, val]) => (
                            <div key={key} style={{
                              display: 'flex', alignItems: 'center', gap: '0.75rem',
                              padding: '0.4rem 0.75rem', borderRadius: '6px',
                              background: q.correct_answer === key ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.03)',
                              border: `1px solid ${q.correct_answer === key ? 'rgba(16,185,129,0.4)' : 'var(--glass-border)'}`,
                            }}>
                              <span style={{ fontWeight: 700, fontSize: '0.82rem', color: q.correct_answer === key ? 'var(--success)' : 'var(--text-muted)', minWidth: '18px' }}>{key}</span>
                              <span style={{ fontSize: '0.9rem', flex: 1 }}>{val}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {q.type === 'CODING' && (
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600 }}>Correct answer: </span>
                          <code style={{ background: 'rgba(0,0,0,0.3)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.85rem' }}>{q.correct_answer}</code>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

  // ── SUBMISSION DETAIL ─────────────────────────────────────
  if (panel === 'submission') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <button className="btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => { window.location.hash = `#/employer/tests/${selectedSubmission?.assignment?.test_id || selectedTest?.id || ''}`; }}>←  Back to Submissions</button>
        {loadingSub ? (
          <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading submission...</div>
        ) : selectedSubmission ? (() => {
          const sub = selectedSubmission;
          const breakdown = sub.submission_breakdown || {};
          const questions = sub.assignment?.test?.questions || [];
          const answers = sub.answers || {};
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div className="flat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h2 style={{ marginBottom: '0.3rem' }}>{sub.assignment?.test?.title || 'Submission'}</h2>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{sub.candidate_email}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '2rem', fontWeight: 800 }}>{sub.score}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Score</div>
                  </div>
                  <span className={`badge ${sub.is_passed ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.95rem', padding: '0.4rem 1rem' }}>
                    {sub.is_passed ? 'Passed' : 'Failed'}
                  </span>
                </div>
              </div>
              {Object.entries(breakdown).map(([qId, info], idx) => {
                const submitted = answers[qId];
                const question = questions.find(q => String(q.id) === qId);
                return (
                  <div key={qId} className="flat-card" style={{ borderLeft: `4px solid ${info.is_correct ? 'var(--success)' : 'var(--danger)'}`, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Q{idx + 1}  ·  {info.type}</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: info.is_correct ? 'var(--success)' : 'var(--danger)' }}>
                        {info.points_earned}/{info.points_possible} pts  ·  {info.is_correct ? '✓ Correct' : '✗ Wrong'}
                      </span>
                    </div>
                    {question && <p style={{ fontSize: '0.95rem', whiteSpace: 'pre-wrap', fontWeight: '500', marginBottom: '0.5rem' }}>{question.content}</p>}
                    
                    {/* MCQ Options with highlight */}
                    {question && info.type === 'MCQ' && question.options && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem', marginBottom: '0.5rem' }}>
                        {Object.entries(question.options).sort().map(([key, val]) => {
                          const isCandidateChoice = submitted === key;
                          const isCorrectChoice = info.correct_answer === key;
                          
                          let bg = 'rgba(0, 0, 0, 0.01)';
                          let border = '1px solid var(--glass-border)';
                          let color = 'var(--text-main)';
                          
                          if (isCorrectChoice) {
                            bg = 'rgba(16, 185, 129, 0.08)';
                            border = '1px solid rgba(16, 185, 129, 0.3)';
                            color = 'var(--success)';
                          } else if (isCandidateChoice && !info.is_correct) {
                            bg = 'rgba(239, 68, 68, 0.08)';
                            border = '1px solid rgba(239, 68, 68, 0.3)';
                            color = 'var(--danger)';
                          }
                          
                          return (
                            <div key={key} style={{
                              display: 'flex', alignItems: 'center', gap: '0.75rem',
                              padding: '0.45rem 0.75rem', borderRadius: '6px',
                              background: bg, border: border, color: color
                            }}>
                              <span style={{ fontWeight: 700, fontSize: '0.85rem', minWidth: '18px' }}>{key}</span>
                              <span style={{ fontSize: '0.9rem', flex: 1 }}>{val}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Coding Answer */}
                    {info.type === 'CODING' && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.25rem' }}>Candidate's implementation</div>
                        <pre style={{
                          background: 'rgba(0, 0, 0, 0.03)', padding: '1rem', borderRadius: '8px',
                          border: '1px solid var(--glass-border)', fontSize: '0.85rem', fontFamily: 'monospace',
                          overflowX: 'auto', whiteSpace: 'pre-wrap', margin: 0
                        }}>
                          {submitted || <em style={{ opacity: 0.6 }}>No code submitted</em>}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })() : null}
      </div>
    );
  }

  // ── EDIT QUESTIONS ────────────────────────────────────────
  if (panel === 'edit') {
    return <EditTestQuestionsView test={selectedTest} onBack={() => openTestDetail(selectedTest)} />;
  }

  return null;
}

function EditTestQuestionsView({ test, onBack }) {
  const [questions, setQuestions] = useState([]);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  // Load current questions from the test detail endpoint
  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get(`/employer/tests/${test.id}`);
        if (res.data.succeeded) {
          const qs = (res.data.entity.questions || []).map((q) => ({
            id: q.id,
            type: q.type,
            content: q.content,
            correct_answer: q.correct_answer,
            points: q.points,
            options: q.options || null,
            test_cases: q.test_cases || null,
          }));
          setQuestions(qs);
        }
      } catch (e) { setError('Failed to load questions.'); }
      finally { setLoading(false); }
    };
    load();
  }, [test.id]);

  const addQuestion = (type) => {
    const newQ = {
      id: Date.now(),
      type,
      content: '',
      correct_answer: '',
      points: 5,
      options: type === 'MCQ' ? { A: '', B: '' } : null,
      test_cases: type === 'CODING' ? { 'hello()': 'world' } : null,
    };
    const updated = [...questions, newQ];
    setQuestions(updated);
    setActiveQuestionIdx(updated.length - 1);
  };

  const removeQuestion = (id) => {
    const updated = questions.filter((q) => q.id !== id);
    setQuestions(updated);
    if (activeQuestionIdx >= updated.length) {
      setActiveQuestionIdx(Math.max(0, updated.length - 1));
    }
  };

  const updateQuestionField = (id, field, value) =>
    setQuestions(questions.map((q) => q.id === id ? { ...q, [field]: value } : q));

  const updateOption = (qId, key, value) =>
    setQuestions(questions.map((q) => q.id === qId ? { ...q, options: { ...q.options, [key]: value } } : q));

  const addOptionToQuestion = (qId) =>
    setQuestions(questions.map((q) => {
      if (q.id !== qId) return q;
      const keys = Object.keys(q.options);
      if (keys.length >= 4) return q;
      return { ...q, options: { ...q.options, [String.fromCharCode(65 + keys.length)]: '' } };
    }));

  const removeOptionFromQuestion = (qId, keyToRemove) =>
    setQuestions(questions.map((q) => {
      if (q.id !== qId) return q;
      const keys = Object.keys(q.options).sort();
      if (keys.length <= 2) return q;
      const newOptions = {};
      let i = 0;
      keys.forEach((k) => { if (k !== keyToRemove) { newOptions[String.fromCharCode(65 + i)] = q.options[k]; i++; } });
      return { ...q, options: newOptions };
    }));

  const handleSave = (e) => {
    e.preventDefault();
    setError('');
    if (questions.length === 0) {
      setError('Please add at least one question.');
      return;
    }
    const unsetIdx = questions.findIndex((q) => q.type === 'MCQ' && !q.correct_answer);
    if (unsetIdx !== -1) { setActiveQuestionIdx(unsetIdx); setError(`Q${unsetIdx + 1}: No correct answer selected.`); return; }
    const emptyOptIdx = questions.findIndex((q) => q.type === 'MCQ' && q.options && Object.values(q.options).some((v) => !v.trim()));
    if (emptyOptIdx !== -1) { setActiveQuestionIdx(emptyOptIdx); setError(`Q${emptyOptIdx + 1}: All option fields must be filled.`); return; }
    const totalPoints = questions.reduce((sum, q) => sum + (parseInt(q.points) || 0), 0);
    if (test.pass_score > totalPoints) {
      setError(`The test's passing score is set to ${test.pass_score}, but the total points of the questions is now only ${totalPoints}. Please add more questions or increase question points so candidates can pass.`);
      return;
    }
    setShowConfirm(true);
  };

  const saveQuestions = async () => {
    setShowConfirm(false);
    setSaving(true);
    try {
      const res = await api.patch(`/employer/tests/${test.id}/questions`, {
        questions: questions.map(({ type, content, correct_answer, points, options, test_cases }) => ({
          type, content, correct_answer, points, options, test_cases,
        })),
      });
      if (res.data.succeeded) { window.location.hash = `#/employer/tests/${test.id}`; }
      else { setError(res.data.message); }
    } catch (err) { setError('Save failed: ' + (err.response?.data?.message || err.message)); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="flat-card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading questions...</div>;

  const q = questions[activeQuestionIdx];

  return (
    <form className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSave}>
      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Save Changes"
        message={`Are you sure you want to save changes to this test with ${questions.length} question(s)?`}
        confirmText="Save Changes"
        onConfirm={saveQuestions}
        onCancel={() => setShowConfirm(false)}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Edit Questions: {test.title}</h2>
        <button type="button" className="btn-secondary" onClick={() => window.location.hash = `#/employer/tests/${test.id}`}>←  Cancel</button>
      </div>
      {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem' }}>{error}</div>}

      {/* Questions Header with Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Questions ({questions.length})</h4>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => addQuestion('MCQ')}>+ Add MCQ</button>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => addQuestion('CODING')}>+ Add Coding</button>
          </div>
        </div>

        {/* Question tabs */}
        {questions.length > 0 && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
            {questions.map((qq, idx) => (
              <button key={qq.id} type="button"
                className={activeQuestionIdx === idx ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                onClick={() => setActiveQuestionIdx(idx)}>Q{idx + 1}</button>
            ))}
          </div>
        )}
      </div>

      {questions.length === 0 ? (
        <div className="flat-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', background: 'rgba(0, 0, 0, 0.02)', borderRadius: '10px' }}>
          No questions added yet.
        </div>
      ) : (
        q && (
          <div className="flat-card" style={{ background: 'rgba(99,102,241,0.04)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4>Question {activeQuestionIdx + 1} ({q.type})</h4>
              <button type="button" className="btn-secondary" style={{ color: 'var(--danger)', padding: '0.25rem 0.5rem' }} onClick={() => removeQuestion(q.id)}>
                Remove Question
              </button>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Content</label>
              <textarea className="input-field" required value={q.content} onChange={(e) => updateQuestionField(q.id, 'content', e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              {q.type !== 'MCQ' && (
                <div style={{ flex: '1', minWidth: '200px' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Correct Answer</label>
                  <input className="input-field" required value={q.correct_answer} onChange={(e) => updateQuestionField(q.id, 'correct_answer', e.target.value)} />
                </div>
              )}
              <div style={{ width: '100px' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Points</label>
                <input className="input-field" type="number" required min="1" value={q.points} onChange={(e) => updateQuestionField(q.id, 'points', parseInt(e.target.value))} />
              </div>
            </div>

            {q.type === 'MCQ' && q.options && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Options — <span style={{ color: 'var(--success)', fontWeight: 600 }}>click the radio to mark correct</span>
                </label>
                {Object.keys(q.options).sort().map((opt) => (
                  <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <input type="radio" name={`edit-correct-${q.id}`} checked={q.correct_answer === opt}
                      onChange={() => updateQuestionField(q.id, 'correct_answer', opt)}
                      style={{ accentColor: 'var(--success)', width: '16px', height: '16px', flexShrink: 0, cursor: 'pointer' }} required />
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, minWidth: '24px', color: q.correct_answer === opt ? 'var(--success)' : 'var(--text-muted)' }}>{opt}</span>
                    <input className="input-field" required value={q.options[opt]} onChange={(e) => updateOption(q.id, opt, e.target.value)}
                      style={{ flex: 1, borderColor: q.correct_answer === opt ? 'var(--success)' : undefined }} />
                    {Object.keys(q.options).length > 2 && opt !== 'A' && (
                      <button type="button" style={{ color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                        onClick={() => removeOptionFromQuestion(q.id, opt)}>✕</button>
                    )}
                  </div>
                ))}
                {Object.keys(q.options).length < 4 && (
                  <button type="button" className="btn-secondary" style={{ alignSelf: 'flex-start', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                    onClick={() => addOptionToQuestion(q.id)}>+ Add Option</button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
              <button type="button" className="btn-secondary" disabled={activeQuestionIdx === 0} onClick={() => setActiveQuestionIdx(activeQuestionIdx - 1)}>←  Previous</button>
              <button type="button" className="btn-secondary" disabled={activeQuestionIdx === questions.length - 1} onClick={() => setActiveQuestionIdx(activeQuestionIdx + 1)}>Next →</button>
            </div>
          </div>
        )
      )}

      <button className="btn-primary" type="submit" disabled={saving} style={{ alignSelf: 'flex-start' }}>
        {saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  );
}

function ConfirmModal({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Confirm', cancelText = 'Cancel', isDanger = false, showCancel = true }) {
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

function AdminDashboard() {
  const [tests, setTests] = useState([]);
  const [submissions, setSubmissions] = useState([]);

  const loadAdminData = async () => {
    try {
      const testsRes = await api.get('/admin/tests');
      if (testsRes.data.succeeded) {
        setTests(testsRes.data.entity.items || []);
      }
      const subsRes = await api.get('/admin/submissions');
      if (subsRes.data.succeeded) {
        setSubmissions(subsRes.data.entity.items || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', flexWrap: 'wrap' }}>
      <div className="flat-card">
        <h3>All Tests in System ({tests.length})</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--glass-border)', textAlign: 'left' }}>
              <th style={{ padding: '0.5rem' }}>Title</th>
              <th style={{ padding: '0.5rem' }}>Owner ID</th>
            </tr>
          </thead>
          <tbody>
            {tests.map((test) => (
              <tr key={test.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                <td style={{ padding: '0.5rem', fontSize: '0.9rem' }}>{test.title}</td>
                <td style={{ padding: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{test.created_by_id || test.employer_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flat-card">
        <h3>All Submissions ({submissions.length})</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--glass-border)', textAlign: 'left' }}>
              <th style={{ padding: '0.5rem' }}>Candidate</th>
              <th style={{ padding: '0.5rem' }}>Score</th>
              <th style={{ padding: '0.5rem' }}>Result</th>
            </tr>
          </thead>
          <tbody>
            {submissions.map((sub) => (
              <tr key={sub.submission_id || sub.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                <td style={{ padding: '0.5rem', fontSize: '0.9rem' }}>{sub.candidate_email}</td>
                <td style={{ padding: '0.5rem', fontSize: '0.9rem' }}>{sub.score}</td>
                <td style={{ padding: '0.5rem' }}>
                  <span className={`badge ${sub.is_passed ? 'badge-success' : 'badge-danger'}`}>
                    {sub.is_passed ? 'Passed' : 'Failed'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CandidateQuizView({ token }) {
  const [step, setStep] = useState('instructions');
  const [instructions, setInstructions] = useState(null);
  const [quizDetails, setQuizDetails] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loadingStep, setLoadingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submissionId, setSubmissionId] = useState('');
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const timerRef = useRef(null);

  const fetchInstructions = async () => {
    try {
      const res = await api.post('/assessment/instructions', { token });
      if (res.data.succeeded) {
        setInstructions(res.data.entity);
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to load test instructions.');
    }
  };

  useEffect(() => {
    if (token) {
      fetchInstructions();
    }
  }, [token]);

  const startTest = async () => {
    setLoadingStep(true);
    try {
      const res = await api.post('/assessment/take', { token });
      if (res.data.succeeded) {
        setQuizDetails(res.data.entity);
        setRemainingSeconds(res.data.entity.remaining_seconds);
        setStep('active-quiz');
        if (res.data.entity.draft_answers) {
          setAnswers(res.data.entity.draft_answers);
        }
      } else {
        setError(res.data.message);
        setStep('error');
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to start assessment.');
      setStep('error');
    } finally {
      setLoadingStep(false);
    }
  };

  useEffect(() => {
    if (step === 'active-quiz' && remainingSeconds > 0) {
      timerRef.current = setInterval(() => {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            submitQuiz(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [step]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Check if test is active before blocking developer shortcuts
      if (step !== 'active-quiz') return;

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      const shift = e.shiftKey;

      // F12
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + Shift + I / J / C
      if (cmdOrCtrl && shift && (e.key === 'I' || e.key === 'i' || e.key === 'J' || e.key === 'j' || e.key === 'C' || e.key === 'c' || e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + U (View Source)
      if (cmdOrCtrl && (e.key === 'U' || e.key === 'u' || e.keyCode === 85)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + S (Save Page)
      if (cmdOrCtrl && (e.key === 'S' || e.key === 's' || e.keyCode === 83)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    const handleCopyCut = (e) => {
      if (step === 'active-quiz') {
        e.preventDefault();
        return false;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('copy', handleCopyCut, true);
    window.addEventListener('cut', handleCopyCut, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('copy', handleCopyCut, true);
      window.removeEventListener('cut', handleCopyCut, true);
    };
  }, [step]);

  const saveDraft = async (updatedAnswers) => {
    try {
      await api.post(
        '/assessment/save-draft',
        { token, answers: updatedAnswers },
        { headers: { 'x-api-key': X_API_KEY } }
      );
    } catch (e) {
      console.error('Failed to save draft', e);
    }
  };

  const handleSelectMCQ = (questionId, value) => {
    const newAnswers = { ...answers, [questionId]: value };
    setAnswers(newAnswers);
    saveDraft(newAnswers);
  };

  const handleChangeCoding = (questionId, value) => {
    setAnswers({ ...answers, [questionId]: value });
  };

  const handleQuestionChange = (direction) => {
    setLoadingStep(true);
    saveDraft(answers);
    setTimeout(() => {
      if (direction === 'next') {
        setCurrentQuestionIdx((prev) => prev + 1);
      } else {
        setCurrentQuestionIdx((prev) => prev - 1);
      }
      setLoadingStep(false);
    }, 400);
  };

  const submitQuiz = async () => {
    setSubmitting(true);
    clearInterval(timerRef.current);
    try {
      const res = await api.post('/assessment/submit', { token, answers });
      if (res.data.succeeded) {
        setSubmissionId(res.data.entity.submission_id);
        setStep('completed');
      } else {
        setError(res.data.message);
        setStep('error');
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Submission failed.');
      setStep('error');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (step === 'instructions') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {error ? (
            <div style={{ color: 'var(--danger)', textAlign: 'center' }}>
              <h3>Error Loading Assessment</h3>
              <p style={{ marginTop: '0.5rem' }}>{error}</p>
            </div>
          ) : instructions ? (
            <>
              <h2>Test Invitation: {instructions.title}</h2>
              <div style={{ display: 'flex', gap: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Duration</span>
                  <p style={{ fontSize: '1.2rem', fontWeight: '600' }}>{instructions.duration_minutes} Minutes</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Passing Score</span>
                  <p style={{ fontSize: '1.2rem', fontWeight: '600' }}>{instructions.pass_score} Points</p>
                </div>
              </div>
              <div>
                <h3>Instructions:</h3>
                <ul style={{ paddingLeft: '1.25rem', marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <li>You must complete the test within the allocated time.</li>
                  <li>Draft answers are saved automatically as you progress.</li>
                  <li>Coding questions will be tested against automatic test suites.</li>
                  <li>Do not close or reload the browser.</li>
                </ul>
              </div>
              <button className="btn-primary" style={{ alignSelf: 'flex-start', marginTop: '1rem' }} onClick={startTest}>
                Start Assessment
              </button>
            </>
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Fetching instructions...</div>
          )}
        </div>
      </div>
    );
  }

  if (loadingStep) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <div className="loader" style={{ fontSize: '1.2rem' }}>Processing step...</div>
      </div>
    );
  }

  if (step === 'active-quiz' && quizDetails) {
    const currentQuestion = quizDetails.questions[currentQuestionIdx];
    return (
      <div 
        style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '1.5rem', 
          maxWidth: '800px', 
          margin: '0 auto',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          MozUserSelect: 'none',
          msUserSelect: 'none'
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem' }}>
          <h3>{quizDetails.title}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Time Remaining:</span>
            <span style={{ fontSize: '1.2rem', fontWeight: '700', color: remainingSeconds < 60 ? 'var(--danger)' : 'var(--success)' }}>
              {formatTime(remainingSeconds)}
            </span>
          </div>
        </div>

        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
            <h4>Question {currentQuestionIdx + 1} of {quizDetails.questions.length}</h4>
            <span className="badge badge-success">{currentQuestion.points} Points</span>
          </div>

          <p style={{ fontSize: '1.1rem', whiteSpace: 'pre-wrap' }}>{currentQuestion.content}</p>

          {currentQuestion.type === 'MCQ' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
              {Object.entries(currentQuestion.options).map(([key, val]) => (
                <label
                  key={key}
                  className="glass-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1rem',
                    padding: '1rem',
                    background: answers[currentQuestion.id] === key ? 'rgba(99,102,241,0.15)' : 'rgba(0,0,0,0.15)',
                    borderColor: answers[currentQuestion.id] === key ? '#6366f1' : 'var(--glass-border)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="radio"
                    name={`q-${currentQuestion.id}`}
                    checked={answers[currentQuestion.id] === key}
                    onChange={() => handleSelectMCQ(currentQuestion.id, key)}
                  />
                  <span><strong>{key}:</strong> {val}</span>
                </label>
              ))}
            </div>
          ) : (
            <div style={{ marginTop: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Your Code Implementation:</label>
              <textarea
                className="input-field"
                rows="10"
                style={{ fontFamily: 'monospace', fontSize: '0.95rem' }}
                value={answers[currentQuestion.id] || ''}
                onChange={(e) => handleChangeCoding(currentQuestion.id, e.target.value)}
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem' }}>
            <button
              className="btn-secondary"
              disabled={currentQuestionIdx === 0}
              onClick={() => handleQuestionChange('prev')}
            >
              Previous
            </button>

            {currentQuestionIdx < quizDetails.questions.length - 1 ? (
              <button
                className="btn-primary"
                onClick={() => handleQuestionChange('next')}
              >
                Next
              </button>
            ) : (
              <button
                className="btn-primary"
                style={{ background: 'var(--accent-gradient)', boxShadow: '0 4px 15px rgba(236,72,153,0.4)' }}
                disabled={submitting}
                onClick={() => setShowConfirmSubmit(true)}
              >
                {submitting ? 'Submitting...' : 'Submit Assessment'}
              </button>
            )}
          </div>
        </div>
        <ConfirmModal
          isOpen={showConfirmSubmit}
          title="Confirm Submission"
          message="Are you sure you want to submit your assessment? Once submitted, you cannot change your answers."
          confirmText="Submit"
          onConfirm={() => {
            setShowConfirmSubmit(false);
            submitQuiz();
          }}
          onCancel={() => setShowConfirmSubmit(false)}
        />
      </div>
    );
  }

  if (step === 'completed') {
    return <ResultsView submissionId={submissionId} />;
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '500px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h2 style={{ color: 'var(--danger)' }}>Assessment Error</h2>
        <p>{error || 'An error occurred during assessment.'}</p>
        <a href="/" className="btn-primary" style={{ alignSelf: 'center', marginTop: '1rem' }}>Go Home</a>
      </div>
    </div>
  );
}

function ResultsView({ submissionId: initialSubmissionId }) {
  const [submissionId, setSubmissionId] = useState(initialSubmissionId || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!submissionId) {
      const pathParts = window.location.pathname.split('/');
      const id = pathParts[pathParts.length - 1];
      if (id && id !== 'result') {
        setSubmissionId(id);
      }
    }
  }, []);

  const loadResult = async () => {
    if (!submissionId) return;
    try {
      const res = await api.get(`/assessment/result/${submissionId}`);
      if (res.data.succeeded) {
        setResult(res.data.entity);
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to fetch result details.');
    }
  };

  useEffect(() => {
    loadResult();
  }, [submissionId]);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
        {error ? (
          <div>
            <h2 style={{ color: 'var(--danger)' }}>Result Error</h2>
            <p style={{ marginTop: '0.5rem' }}>{error}</p>
            <a href="/" className="btn-primary" style={{ display: 'inline-block', marginTop: '1rem' }}>Go Home</a>
          </div>
        ) : result ? (
          <>
            <h2>Assessment Results</h2>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '2rem 0' }}>
              <div
                style={{
                  width: '150px',
                  height: '150px',
                  borderRadius: '50%',
                  border: '8px solid',
                  borderColor: result.is_passed ? 'var(--success)' : 'var(--danger)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  background: 'rgba(0,0,0,0.2)'
                }}
              >
                <span style={{ fontSize: '2.5rem', fontWeight: '800' }}>{result.score}</span>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Score</span>
              </div>
            </div>

            <div>
              <span className={`badge ${result.is_passed ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '1rem', padding: '0.5rem 1.5rem' }}>
                {result.is_passed ? 'Passed' : 'Failed'}
              </span>
            </div>

            <p style={{ color: 'var(--text-muted)', fontSize: '1rem', marginTop: '1rem', maxWidth: '400px', alignSelf: 'center' }}>
              {result.is_passed
                ? 'Congratulations! You have successfully passed this technical assessment.'
                : 'Unfortunately, you did not achieve the required passing score for this assessment.'}
            </p>

            <a href="/" className="btn-primary" style={{ alignSelf: 'center', marginTop: '2rem' }}>
              Return Home
            </a>
          </>
        ) : (
          <div style={{ color: 'var(--text-muted)' }}>Retrieving assessment result...</div>
        )}
      </div>
    </div>
  );
}
