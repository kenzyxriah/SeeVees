import React, { useState, useEffect } from 'react';
import api from '../utils/api';

export default function ResultsView({ submissionId: initialSubmissionId }) {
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
