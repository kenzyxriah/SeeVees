import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { getErrorMessage } from '../utils/errors';

export default function ProfileView({ user, onClose }) {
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
      setError(getErrorMessage(e) || 'Failed to load profile.');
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
      setError(getErrorMessage(e) || 'Failed to update profile.');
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
