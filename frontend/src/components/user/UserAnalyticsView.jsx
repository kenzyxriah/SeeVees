import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import AnalyticsDashboard from './AnalyticsDashboard';

export default function UserAnalyticsView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchAnalytics = async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/users/analytics${refresh ? '?refresh=true' : ''}`);
      if (res.data.succeeded) {
        setData(res.data.entity);
      } else {
        setError(res.data.message || 'Could not load analytics.');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics(false);
  }, []);

  if (loading) {
    return (
      <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
        Loading analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--danger)', fontSize: '0.9rem' }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="flat-card" style={{ margin: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>Analytics</h2>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Your performance across quizzes and assessments.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={() => fetchAnalytics(true)}
          style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
        >
          Refresh
        </button>
      </div>

      <AnalyticsDashboard data={data} />
    </div>
  );
}