import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { getErrorMessage } from '../utils/errors';

export default function ShareTestRegistrationView({ testId, queryParams }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successData, setSuccessData] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const expiresAt = queryParams.get('expires_at') || '';
  const passwordRequired = queryParams.get('password_required') === 'true';
  const sig = queryParams.get('sig') || '';
  const pwdHash = queryParams.get('pwd_hash') || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/assessment/claim', {
        test_id: parseInt(testId, 10),
        email: email.trim(),
        password: passwordRequired ? password : null,
        expires_at: expiresAt,
        signature: sig,
        pwd_hash: pwdHash || null
      });

      if (res.data.succeeded) {
        setSuccessData(res.data.entity);
      } else {
        setError(res.data.message || 'Failed to register.');
      }
    } catch (err) {
      setError('Failed to register: ' + getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleTakeQuiz = () => {
    if (successData?.token) {
      window.location.hash = `#/assessment/take?token=${successData.token}`;
    }
  };

  const handleRevisitLater = () => {
    window.location.hash = '#/';
  };

  if (successData) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '440px', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: 'rgba(16, 185, 129, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto',
            color: 'var(--success)'
          }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          
          <h2>
            {successData.already_assigned ? 'Already Registered' : 'Registration Successful!'}
          </h2>
          
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.5', margin: 0 }}>
            {successData.already_assigned
              ? "You were already assigned to this quiz. Would you like to start now or revisit it later?"
              : "You have been successfully registered for this quiz. An access email has been sent to your inbox."}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button className="btn-primary" onClick={handleTakeQuiz} style={{ padding: '0.8rem' }}>
              Take Quiz Now
            </button>
            <button className="btn-secondary" onClick={handleRevisitLater} style={{ padding: '0.8rem' }}>
              Revisit Later
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
      <form className="glass-card" style={{ width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSubmit}>
        <h2 style={{ textAlign: 'center', margin: 0 }}>Register for Quiz</h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>
          Enter your email to self-register and begin this assessment.
        </p>

        {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem', textAlign: 'center' }}>{error}</div>}

        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 600 }}>Email Address</label>
          <input 
            className="input-field" 
            type="email" 
            required 
            value={email} 
            onChange={(e) => setEmail(e.target.value)} 
            placeholder="candidate@example.com"
          />
        </div>

        {passwordRequired && (
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 600 }}>Access Password</label>
            <div style={{ position: 'relative' }}>
              <input 
                className="input-field" 
                type={showPassword ? 'text' : 'password'} 
                required 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                placeholder="Enter quiz password"
                style={{ paddingRight: '2.5rem' }}
              />
              <button 
                type="button" 
                onClick={() => setShowPassword(!showPassword)} 
                style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              >
                {showPassword ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                )}
              </button>
            </div>
          </div>
        )}

        <button className="btn-primary" type="submit" disabled={loading} style={{ width: '100%', padding: '0.75rem' }}>
          {loading ? 'Processing...' : 'Register'}
        </button>
      </form>
    </div>
  );
}
