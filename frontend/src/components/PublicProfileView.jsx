import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { getErrorMessage } from '../utils/errors';
import AnalyticsDashboard from './user/AnalyticsDashboard';

const INDIGO = '#6366f1';
const PURPLE = '#a855f7';

const ROLE_LABELS = { ADMIN: 'Administrator', EMPLOYER: 'Employer', USER: 'Member' };

const formatMemberSince = (value) => {
  if (!value) return null;
  // Backend formats created_at as "YY-MM-DD HH:MM:SS" — parse explicitly
  const match = String(value).match(/^(\d{2})-(\d{2})-(\d{2})/);
  if (match) {
    const [, yy, mm, dd] = match;
    const d = new Date(`20${yy}-${mm}-${dd}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

export default function PublicProfileView({ userId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/users/public/${userId}`);
        if (cancelled) return;
        if (res.data.succeeded) {
          setData(res.data.entity);
        } else {
          setError(res.data.message || 'Profile not found.');
        }
      } catch (e) {
        if (!cancelled) setError(getErrorMessage(e) || 'Could not load this profile.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchProfile();
    return () => { cancelled = true; };
  }, [userId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {loading && (
        <div className="glass-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
          Loading profile...
        </div>
      )}

      {error && (
        <div style={{ textAlign: 'center', padding: '3rem 0' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>👤</div>
          <h2 style={{ margin: '0 0 0.5rem' }}>Profile not found</h2>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 1rem' }}>{error}</p>
          <a href="#/" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-block', padding: '0.6rem 1.2rem', borderRadius: '10px' }}>
            Go to SeeVees
          </a>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* Profile hero header */}
          <div style={{
            position: 'relative',
            borderRadius: '20px',
            overflow: 'hidden',
            background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 45%, #6d28d9 100%)',
            color: '#ffffff',
            boxShadow: '0 20px 50px rgba(99, 102, 241, 0.25)',
          }}>
            <div style={{
              position: 'absolute',
              top: '-80px',
              right: '-60px',
              width: '280px',
              height: '280px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(168,85,247,0.35), transparent 70%)',
            }} />
            <div style={{
              position: 'absolute',
              bottom: '-100px',
              left: '10%',
              width: '240px',
              height: '240px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(99,102,241,0.3), transparent 70%)',
            }} />
            <div style={{ position: 'relative', padding: '2.5rem', display: 'flex', gap: '1.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{
                width: '104px',
                height: '104px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #ffffff 0%, #e9d5ff 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2.4rem',
                fontWeight: 800,
                color: '#4f46e5',
                boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
                flexShrink: 0,
              }}>
                {`${(data.profile?.first_name || '?')[0]}${(data.profile?.last_name || '?')[0]}`.toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: '240px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#ffffff' }}>
                    {data.profile?.first_name} {data.profile?.last_name}
                  </h1>
                  <span style={{ background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)', padding: '0.2rem 0.7rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                    {ROLE_LABELS[data.profile?.role] || data.profile?.role}
                  </span>
                </div>
                {data.profile?.username && (
                  <div style={{ opacity: 0.85, fontSize: '0.9rem', marginTop: '0.25rem' }}>@{data.profile.username}</div>
                )}
                {formatMemberSince(data.profile?.created_at) && (
                  <div style={{ opacity: 0.7, fontSize: '0.82rem', marginTop: '0.15rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    Member since {formatMemberSince(data.profile?.created_at)}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15rem', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', padding: '0.9rem 1.4rem', borderRadius: '14px' }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 800 }}>{data.analytics?.summary?.total_submissions ?? 0}</span>
                <span style={{ fontSize: '0.72rem', opacity: 0.85, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Assessments</span>
              </div>
            </div>
          </div>

          {/* Overview & Skills */}
          {(data.profile?.overview || (data.profile?.skills || []).length > 0) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
              {data.profile?.overview && (
                <div className="glass-card" style={{ margin: 0 }}>
                  <h3 style={{ margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={INDIGO} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                    About
                  </h3>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{data.profile.overview}</p>
                </div>
              )}
              {(data.profile?.skills || []).length > 0 && (
                <div className="glass-card" style={{ margin: 0 }}>
                  <h3 style={{ margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={PURPLE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                    Skills
                  </h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {data.profile.skills.slice(0, 20).map((skill, idx) => (
                      <span key={`${skill}-${idx}`} style={{ background: 'rgba(99,102,241,0.1)', color: '#4f46e5', padding: '0.35rem 0.85rem', borderRadius: '999px', fontSize: '0.82rem', fontWeight: 600 }}>
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Analytics */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
              <div style={{ width: '6px', height: '28px', borderRadius: '3px', background: 'var(--primary-gradient)' }} />
              <h2 style={{ margin: 0, fontSize: '1.35rem' }}>Performance Analytics</h2>
            </div>
            <AnalyticsDashboard data={data.analytics} />
          </div>

          {/* Branding footer */}
          <div style={{ textAlign: 'center', padding: '1.5rem 0 0.5rem', borderTop: '1px solid var(--glass-border)', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Powered by <a href="#/" style={{ textDecoration: 'none', fontWeight: 700 }}>See<span className="gradient-text">Vees</span></a>
          </div>
        </>
      )}
    </div>
  );
}