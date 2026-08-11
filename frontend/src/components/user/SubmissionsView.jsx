import React, { useState, useEffect, useCallback } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import MarkdownContent from '../MarkdownContent';
import UserQuizView from './UserQuizView';

const lerp = (a, b, t) => Math.round(a + (b - a) * t);

const gradeColor = (ratio) => {
  const t = Math.max(0, Math.min(1, ratio));
  let r, g, b;
  if (t <= 0.5) {
    const s = t * 2;
    r = lerp(239, 250, s);
    g = lerp(68, 204, s);
    b = lerp(68, 21, s);
  } else {
    const s = (t - 0.5) * 2;
    r = lerp(250, 16, s);
    g = lerp(204, 185, s);
    b = lerp(21, 129, s);
  }
  return `rgb(${r}, ${g}, ${b})`;
};

const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

export default function SubmissionsView() {
  const [submissions, setSubmissions] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [loadingSub, setLoadingSub] = useState(false);

  const [activeTest, setActiveTest] = useState(null);
  const [retakingId, setRetakingId] = useState(null);
  const [retakeError, setRetakeError] = useState('');

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/users/submissions?start=0&limit=50');
      if (res.data.succeeded) {
        setSubmissions(res.data.entity.items || []);
        setTotalCount(res.data.entity.total_count || 0);
      } else {
        setError(res.data.message || 'Could not load submissions.');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Could not load submissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const viewSubmission = async (submissionId) => {
    setLoadingSub(true);
    setError('');
    try {
      const res = await api.get(`/users/submissions/${submissionId}`);
      if (res.data.succeeded) {
        setSelectedSubmission(res.data.entity);
      } else {
        setError(res.data.message || 'Could not load submission details.');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Could not load submission details.');
    } finally {
      setLoadingSub(false);
    }
  };

  const handleRetake = async (submissionId) => {
    setRetakingId(submissionId);
    setRetakeError('');
    try {
      const res = await api.post('/users/submissions/retake', { submission_id: submissionId });
      if (res.data.succeeded) {
        setActiveTest(res.data.entity);
      } else {
        setRetakeError(res.data.message || 'Could not start retake.');
      }
    } catch (e) {
      setRetakeError(getErrorMessage(e) || 'Could not start retake.');
    } finally {
      setRetakingId(null);
    }
  };

  if (activeTest) {
    return <UserQuizView test={activeTest} onExit={() => { setActiveTest(null); fetchSubmissions(); }} />;
  }

  if (selectedSubmission) {
    const submission = selectedSubmission;
    const questions = submission.test?.questions || submission.assignment?.test?.questions || [];
    const title = submission.test?.title || submission.assignment?.test?.title || 'Submission';
    const breakdown = submission.submission_breakdown || {};
    const answers = submission.answers || {};
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <button
          type="button"
          className="btn-secondary"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => setSelectedSubmission(null)}
        >
          ← Back to Submissions
        </button>

        <div className="flat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ marginBottom: '0.3rem' }}>{title}</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Submitted {formatDate(submission.submitted_at)}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', fontWeight: 800 }}>{submission.score}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Score</div>
            </div>
            <span className={`badge ${submission.is_passed ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.95rem', padding: '0.4rem 1rem' }}>
              {submission.is_passed ? 'Passed' : 'Failed'}
            </span>
          </div>
        </div>

        {loadingSub && (
          <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading submission...</div>
        )}

        {!loadingSub && Object.keys(breakdown).length > 0 && (
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3>Questions ({Object.keys(breakdown).length})</h3>
            <div className="no-scrollbar" style={{ maxHeight: 'calc(100vh - 360px)', minHeight: '360px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '6px' }}>
              {Object.entries(breakdown).map(([qId, info], idx) => {
                const submitted = answers[qId];
                const question = questions.find((q) => String(q.id) === qId);
                const cardColor = gradeColor(info.points_possible > 0 ? info.points_earned / info.points_possible : 0);
                return (
                  <div key={qId} className="flat-card" style={{ borderLeft: `4px solid ${cardColor}`, display: 'flex', flexDirection: 'column', gap: '0.75rem', margin: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Q{idx + 1}  ·  {info.type}</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: cardColor }}>
                        {info.points_earned}/{info.points_possible} pts
                      </span>
                    </div>
                    {question && <div style={{ fontSize: '0.95rem', fontWeight: '500', marginBottom: '0.5rem' }}><MarkdownContent content={question.content} /></div>}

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
                            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.45rem 0.75rem', borderRadius: '6px', background: bg, border: border, color: color }}>
                              <span style={{ fontWeight: 700, fontSize: '0.85rem', minWidth: '18px' }}>{key}</span>
                              <span style={{ fontSize: '0.9rem', flex: 1 }}>{val}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {info.type === 'CODING' && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.25rem' }}>Your implementation</div>
                        <pre style={{ background: 'rgba(0, 0, 0, 0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--glass-border)', fontSize: '0.85rem', fontFamily: 'monospace', overflowX: 'auto', whiteSpace: 'pre-wrap', margin: 0 }}>
                          {submitted ? submitted : <em style={{ opacity: 0.6 }}>No code submitted</em>}
                        </pre>
                      </div>
                    )}

                    {info.type === 'ESSAY' && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.25rem' }}>Your essay</div>
                        <div style={{ background: 'rgba(0, 0, 0, 0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--glass-border)', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', margin: 0 }}>
                          {submitted ? submitted : <em style={{ opacity: 0.6 }}>No essay submitted</em>}
                        </div>
                        {info.test_cases && info.test_cases.rubric && (
                          <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            <span style={{ fontWeight: 600 }}>Rubric: </span>
                            <MarkdownContent content={info.test_cases.rubric} />
                          </div>
                        )}
                      </div>
                    )}

                    {info.explanation && (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        <span style={{ fontWeight: 600 }}>Feedback: </span>
                        <MarkdownContent content={info.explanation} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!loadingSub && Object.keys(breakdown).length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No questions found for this submission.</div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="flat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>Submissions</h2>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Your past test attempts and results.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={fetchSubmissions}
          style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
        >
          Refresh
        </button>
      </div>

      {retakeError && (
        <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--danger)', fontSize: '0.9rem' }}>
          {retakeError}
        </div>
      )}

      {error && (
        <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--danger)', fontSize: '0.9rem' }}>
          {error}
        </div>
      )}

      <div className="flat-card no-scrollbar" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading submissions...</div>
        ) : submissions.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
            No submissions yet. Take a test to see your results here.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--glass-border)' }}>
                <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Test</th>
                <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Score</th>
                <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Result</th>
                <th style={{ textAlign: 'left', padding: '0.75rem 0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Submitted</th>
                <th style={{ textAlign: 'right', padding: '0.75rem 0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr key={sub.submission_id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                  <td style={{ padding: '0.75rem 0.5rem', fontSize: '0.9rem', fontWeight: 500 }}>{sub.test_title || 'Untitled test'}</td>
                  <td style={{ padding: '0.75rem 0.5rem', fontSize: '0.9rem', fontWeight: 700 }}>{sub.score}</td>
                  <td style={{ padding: '0.75rem 0.5rem' }}>
                    <span className={`badge ${sub.is_passed ? 'badge-success' : 'badge-danger'}`}>
                      {sub.is_passed ? 'Passed' : 'Failed'}
                    </span>
                  </td>
                  <td style={{ padding: '0.75rem 0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>{formatDate(sub.submitted_at)}</td>
                  <td style={{ padding: '0.75rem 0.5rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      <span className="tooltip-wrap">
                        <button
                          type="button"
                          onClick={() => viewSubmission(sub.submission_id)}
                          title="View Submission"
                          style={{
                            width: '34px',
                            height: '34px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '8px',
                            border: '1px solid var(--glass-border)',
                            background: '#ffffff',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                          }}
                        >
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        </button>
                        <span className="tooltip-text">View Submission</span>
                      </span>
                      <span className="tooltip-wrap">
                        <button
                          type="button"
                          disabled={!sub.can_retake || retakingId === sub.submission_id}
                          onClick={() => handleRetake(sub.submission_id)}
                          title={sub.can_retake ? "Retake Test" : "Retake unavailable"}
                          style={{
                            width: '34px',
                            height: '34px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '8px',
                            border: '1px solid var(--glass-border)',
                            background: '#ffffff',
                            color: sub.can_retake ? '#6366f1' : 'var(--text-muted)',
                            cursor: sub.can_retake ? 'pointer' : 'not-allowed',
                            opacity: sub.can_retake ? 1 : 0.35,
                            filter: sub.can_retake ? 'none' : 'blur(0.5px)',
                            transition: 'all 0.2s',
                          }}
                        >
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 2v6h-6"/>
                            <path d="M21.1 15.55a9 9 0 1 1-1.39-9.26L21 8"/>
                          </svg>
                        </button>
                        <span className="tooltip-text">
                          {sub.can_retake ? "Retake this test" : "Retake unavailable"}
                        </span>
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {!loading && totalCount > 50 && (
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
          Showing 50 of {totalCount} submissions.
        </p>
      )}
    </div>
  );
}
