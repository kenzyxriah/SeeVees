import React, { useState, useEffect } from 'react';
import api from '../utils/api';

export default function AdminDashboard() {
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
