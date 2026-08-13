import React, { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { getErrorMessage } from '../utils/errors';
import MarkdownContent from './MarkdownContent';

export default function ResultsView({ submissionId: initialSubmissionId }) {
  const [submissionId, setSubmissionId] = useState(initialSubmissionId || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [showReview, setShowReview] = useState(false);

  useEffect(() => {
    if (!submissionId) {
      const pathParts = window.location.pathname.split('/');
      const id = pathParts[pathParts.length - 1];
      if (id && id !== 'result') {
        setSubmissionId(id);
      }
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadResult = useCallback(async () => {
    if (!submissionId) return;
    try {
      const res = await api.get(`/assessment/result/${submissionId}`);
      if (res.data.succeeded) {
        setResult(res.data.entity);
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Failed to fetch result details.');
    }
  }, [submissionId]);

  useEffect(() => {
    loadResult();
  }, [loadResult]);

  if (error) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
          <h2 style={{ color: 'var(--danger)' }}>Result Error</h2>
          <p style={{ marginTop: '0.5rem' }}>{error}</p>
          <a href="/" className="btn-primary" style={{ display: 'inline-block', marginTop: '1rem' }}>Go Home</a>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '600px', padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Retrieving assessment result...
        </div>
      </div>
    );
  }

  if (showReview) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '800px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h2 style={{ textAlign: 'center', marginBottom: '1rem' }}>Review Your Answers</h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {(result.questions || []).map((q, idx) => {
              const candidateAns = (result.answers || {})[q.id];
              const breakdown = (result.submission_breakdown || {})[q.id] || {};
              const isCorrect = breakdown.is_correct || false;

              return (
                <div key={q.id} className="flat-card" style={{ border: '1px solid var(--glass-border)', background: 'rgba(255, 255, 255, 0.02)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Question {idx + 1} ({q.type})</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isCorrect ? 'var(--success)' : 'var(--danger)' }}>
                      {isCorrect ? `Correct (+${q.points} pts)` : `Incorrect (0 / ${q.points} pts)`}
                    </span>
                  </div>

                  <div style={{ margin: '0 0 1rem 0', fontWeight: 600 }}>
                    <MarkdownContent content={q.content} />
                  </div>

                  {q.type === 'MCQ' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ padding: '0.75rem', borderRadius: '6px', background: isCorrect ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)', border: `1px solid ${isCorrect ? 'var(--success)' : 'var(--danger)'}` }}>
                        <span style={{ fontWeight: 700 }}>Your Answer: </span>
                        <span>{candidateAns ? (q.options || {})[candidateAns] || '' : 'No Answer'}</span>
                      </div>
                      {!isCorrect && (
                        <div style={{ padding: '0.75rem', borderRadius: '6px', background: 'rgba(34, 197, 94, 0.1)', border: '1px solid var(--success)', marginTop: '0.25rem' }}>
                          <span style={{ fontWeight: 700, color: 'var(--success)' }}>Correct Answer: </span>
                          <span>{(q.options || {})[q.correct_answer] || ''}</span>
                        </div>
                      )}
                    </div>
                  ) : q.type === 'ESSAY' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Your Answer:</span>
                        <div style={{ margin: 0, padding: '1rem', borderRadius: '6px', border: '1px solid var(--glass-border)', background: 'transparent', overflowX: 'auto', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                          {candidateAns || 'No Answer Submitted'}
                        </div>
                      </div>
                      {breakdown.explanation && (
                        <div style={{ padding: '1rem', borderRadius: '6px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid var(--glass-border)' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', display: 'block', marginBottom: '0.35rem' }}>Grading Review:</span>
                          <div style={{ fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>{breakdown.explanation}</div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Submitted Code:</span>
                        <pre style={{ margin: 0, padding: '1rem', background: '#1e1e1e', color: '#d4d4d4', borderRadius: '6px', overflowX: 'auto', fontSize: '0.85rem', border: '1px solid var(--glass-border)' }}>
                          <code>{candidateAns || '# No Code Submitted'}</code>
                        </pre>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', background: 'rgba(34, 197, 94, 0.06)', padding: '1rem', borderRadius: '6px', border: '1px solid rgba(34, 197, 94, 0.3)' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--success)', display: 'block' }}>Expected Output:</span>
                        <pre style={{ margin: '0.25rem 0 0 0', padding: '0.5rem', background: 'rgba(0,0,0,0.1)', borderRadius: '4px', fontSize: '0.8rem', color: 'var(--success)' }}>{q.correct_answer}</pre>
                      </div>

                      {!isCorrect && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', background: 'rgba(239, 68, 68, 0.06)', padding: '1rem', borderRadius: '6px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                          {breakdown.stdout && (
                            <div>
                              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--danger)', display: 'block' }}>Your Output:</span>
                              <pre style={{ margin: '0.25rem 0 0 0', padding: '0.5rem', background: 'rgba(0,0,0,0.1)', borderRadius: '4px', fontSize: '0.8rem' }}>{breakdown.stdout}</pre>
                            </div>
                          )}
                          {breakdown.stderr && (
                            <div>
                              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--danger)', display: 'block' }}>Errors (Stderr):</span>
                              <pre style={{ margin: '0.25rem 0 0 0', padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', borderRadius: '4px', fontSize: '0.8rem' }}>{breakdown.stderr}</pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '2rem' }}>
            <button onClick={() => setShowReview(false)} className="btn-secondary">
              Back to Summary
            </button>
            <a href="/" className="btn-primary">
              Return Home
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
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
            : 'Unfortunately, you did not pass this assessment. Better luck next time'}
        </p>

        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '2rem' }}>
          <button onClick={() => setShowReview(true)} className="btn-primary">
            Review Answers
          </button>
          <a href="/" className="btn-secondary">
            Return Home
          </a>
        </div>
      </div>
    </div>
  );
}
