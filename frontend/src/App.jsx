import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import api from './utils/api';

export default function App() {
  const { user, loading, login, register, logout } = useAuth();
  const [currentView, setCurrentView] = useState('landing');
  const [candidateToken, setCandidateToken] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
      setCandidateToken(token);
      setCurrentView('assessment-take');
    }
  }, []);

  useEffect(() => {
    if (user && currentView === 'landing') {
      setCurrentView(user.role === 'ADMIN' ? 'admin-dashboard' : 'employer-dashboard');
    }
  }, [user]);

  if (loading) {
    return (
      <div className="flex-center" style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <div className="loader">Loading SeeVees...</div>
      </div>
    );
  }

  const navigate = (view) => {
    setCurrentView(view);
  };

  return (
    <div>
      <Navbar currentView={currentView} navigate={navigate} user={user} logout={logout} />
      <main className="premium-container">
        {currentView === 'landing' && <LandingView navigate={navigate} />}
        {currentView === 'login' && <LoginView navigate={navigate} login={login} />}
        {currentView === 'register' && <RegisterView navigate={navigate} register={register} />}
        {currentView === 'employer-dashboard' && <EmployerDashboard />}
        {currentView === 'admin-dashboard' && <AdminDashboard />}
        {currentView === 'assessment-take' && <CandidateQuizView token={candidateToken} />}
        {currentView === 'results-view' && <ResultsView />}
      </main>
    </div>
  );
}

function Navbar({ currentView, navigate, user, logout }) {
  return (
    <nav className="glass-card" style={{ borderRadius: '0', borderLeft: 'none', borderRight: 'none', borderTop: 'none', padding: '1rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ cursor: 'pointer', fontSize: '1.5rem', fontWeight: '800' }} onClick={() => navigate('landing')}>
        See<span className="gradient-text">Vees</span>
      </div>
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        {user ? (
          <>
            <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              {user.email} ({user.role})
            </span>
            <button className="btn-secondary" onClick={() => { logout(); navigate('landing'); }}>
              Sign Out
            </button>
          </>
        ) : (
          currentView !== 'login' && currentView !== 'register' && (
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

function EmployerDashboard() {
  const [activeTab, setActiveTab] = useState('create');
  const [tests, setTests] = useState([]);
  const [submissions, setSubmissions] = useState([]);

  const loadDashboardData = async () => {
    try {
      const testsRes = await api.get('/employer/tests');
      if (testsRes.data.succeeded) {
        setTests(testsRes.data.entity.items || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
        <button
          className={activeTab === 'create' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('create')}
        >
          Create New Test
        </button>
        <button
          className={activeTab === 'tests' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => { setActiveTab('tests'); loadDashboardData(); }}
        >
          Manage Tests & Assign
        </button>
      </div>

      <div style={{ minHeight: '400px' }}>
        {activeTab === 'create' && <CreateTestView onSuccess={() => setActiveTab('tests')} />}
        {activeTab === 'tests' && <ManageTestsView tests={tests} reload={loadDashboardData} />}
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

  const addQuestion = (type) => {
    const newQ = {
      id: Date.now(),
      type,
      content: '',
      correct_answer: '',
      points: 5,
      options: type === 'MCQ' ? { A: '', B: '', C: '' } : null,
      test_cases: type === 'CODING' ? { 'hello()': 'world' } : null,
    };
    setQuestions([...questions, newQ]);
  };

  const removeQuestion = (id) => {
    setQuestions(questions.filter((q) => q.id !== id));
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (questions.length === 0) {
      setError('Please add at least one question.');
      return;
    }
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
    <form className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSubmit}>
      <h2>Create Technical Test</h2>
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
        <h3>Questions</h3>
        {questions.map((q, idx) => (
          <div key={q.id} className="glass-card" style={{ background: 'rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4>Question #{idx + 1} ({q.type})</h4>
              <button type="button" className="btn-secondary" style={{ color: 'var(--danger)', padding: '0.25rem 0.5rem' }} onClick={() => removeQuestion(q.id)}>
                Remove
              </button>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Content</label>
              <textarea className="input-field" required value={q.content} onChange={(e) => updateQuestionField(q.id, 'content', e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ flex: '1', minWidth: '200px' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Correct Answer</label>
                <input className="input-field" required value={q.correct_answer} onChange={(e) => updateQuestionField(q.id, 'correct_answer', e.target.value)} />
              </div>
              <div style={{ width: '100px' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Points</label>
                <input className="input-field" type="number" required min="1" value={q.points} onChange={(e) => updateQuestionField(q.id, 'points', parseInt(e.target.value))} />
              </div>
            </div>
            {q.type === 'MCQ' && (
              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                {['A', 'B', 'C'].map((opt) => (
                  <div key={opt} style={{ flex: '1' }}>
                    <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.8rem' }}>Option {opt}</label>
                    <input className="input-field" required value={q.options[opt]} onChange={(e) => updateOption(q.id, opt, e.target.value)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          <button type="button" className="btn-secondary" onClick={() => addQuestion('MCQ')}>+ Add MCQ</button>
          <button type="button" className="btn-secondary" onClick={() => addQuestion('CODING')}>+ Add Coding</button>
        </div>
      </div>

      <button className="btn-primary" type="submit" disabled={loading} style={{ alignSelf: 'flex-start', marginTop: '1.5rem' }}>
        {loading ? 'Creating...' : 'Save Test'}
      </button>
    </form>
  );
}

function ManageTestsView({ tests, reload }) {
  const [selectedTest, setSelectedTest] = useState(null);
  const [candidateEmail, setCandidateEmail] = useState('');
  const [expiresIn, setExpiresIn] = useState(24);
  const [assignedLink, setAssignedLink] = useState('');
  const [submissions, setSubmissions] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadSubmissions = async (testId) => {
    try {
      const res = await api.get(`/employer/tests/${testId}/submissions`);
      if (res.data.succeeded) {
        setSubmissions(res.data.entity.items || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedTest) return;
    setAssigning(true);
    setAssignedLink('');
    try {
      const res = await api.post('/employer/tests/assign', {
        test_id: selectedTest.id,
        candidate_email: candidateEmail,
        expires_in_hours: expiresIn
      });
      if (res.data.succeeded) {
        const link = `${window.location.origin}/?token=${res.data.entity.token}`;
        setAssignedLink(link);
        setCandidateEmail('');
        loadSubmissions(selectedTest.id);
      }
    } catch (err) {
      alert('Assignment failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setAssigning(false);
    }
  };

  const handleDelete = async (testId) => {
    if (!confirm('Are you sure you want to delete this test?')) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/employer/tests/${testId}`);
      if (res.data.succeeded) {
        setSelectedTest(null);
        reload();
      }
    } catch (err) {
      alert('Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', flexWrap: 'wrap' }}>
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <h3>Your Tests</h3>
        {tests.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No tests created yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {tests.map((test) => (
              <div
                key={test.id}
                className="glass-card"
                style={{
                  background: selectedTest?.id === test.id ? 'rgba(99, 102, 241, 0.15)' : 'rgba(0,0,0,0.15)',
                  cursor: 'pointer',
                  borderColor: selectedTest?.id === test.id ? '#6366f1' : 'var(--glass-border)'
                }}
                onClick={() => { setSelectedTest(test); loadSubmissions(test.id); setAssignedLink(''); }}
              >
                <h4>{test.title}</h4>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                  <span>Duration: {test.duration_minutes} mins</span>
                  <span>Passing: {test.pass_score} pts</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        {selectedTest ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3>Assign: {selectedTest.title}</h3>
                <button className="btn-secondary" style={{ color: 'var(--danger)' }} disabled={deleting} onClick={() => handleDelete(selectedTest.id)}>
                  Delete Test
                </button>
              </div>
              <form onSubmit={handleAssign} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Candidate Email</label>
                  <input className="input-field" type="email" required value={candidateEmail} onChange={(e) => setCandidateEmail(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Expires In (Hours)</label>
                  <input className="input-field" type="number" required min="1" value={expiresIn} onChange={(e) => setExpiresIn(parseInt(e.target.value))} />
                </div>
                <button className="btn-primary" type="submit" disabled={assigning} style={{ alignSelf: 'flex-start' }}>
                  {assigning ? 'Assigning...' : 'Assign & Invite'}
                </button>
              </form>

              {assignedLink && (
                <div className="glass-card" style={{ background: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)', marginTop: '1rem' }}>
                  <p style={{ fontSize: '0.85rem', color: 'var(--success)', fontWeight: '600' }}>Candidate Invitation Link Created:</p>
                  <input className="input-field" style={{ marginTop: '0.5rem', fontSize: '0.85rem' }} readOnly value={assignedLink} onClick={(e) => e.target.select()} />
                </div>
              )}
            </div>

            <div className="glass-card">
              <h3>Submissions ({submissions.length})</h3>
              {submissions.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', marginTop: '1rem' }}>No submissions yet.</p>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--glass-border)', textAlign: 'left' }}>
                      <th style={{ padding: '0.5rem' }}>Candidate</th>
                      <th style={{ padding: '0.5rem' }}>Score</th>
                      <th style={{ padding: '0.5rem' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((sub) => (
                      <tr key={sub.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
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
              )}
            </div>
          </div>
        ) : (
          <div className="glass-card" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', minHeight: '300px', color: 'var(--text-muted)' }}>
            Select a test to view details and assign candidates.
          </div>
        )}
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
        setTests(testsRes.data.entity || []);
      }
      const subsRes = await api.get('/admin/submissions');
      if (subsRes.data.succeeded) {
        setSubmissions(subsRes.data.entity || []);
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
      <div className="glass-card">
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
                <td style={{ padding: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{test.employer_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="glass-card">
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
              <tr key={sub.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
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

  const saveDraft = async (updatedAnswers) => {
    try {
      await api.post('/assessment/save-draft', { token, answers: updatedAnswers });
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

  const submitQuiz = async (autoSubmit = false) => {
    if (!autoSubmit && !confirm('Are you sure you want to submit your assessment?')) return;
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '800px', margin: '0 auto' }}>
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
                onClick={() => submitQuiz(false)}
              >
                {submitting ? 'Submitting...' : 'Submit Assessment'}
              </button>
            )}
          </div>
        </div>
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
