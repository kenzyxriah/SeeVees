import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';

const TYPE_LABELS = {
  MCQ: 'Multiple Choice',
  CODING: 'Coding',
  ESSAY: 'Essay',
};

export default function AiDraftReviewModal({
  isOpen,
  draft,
  onClose,
  onCreated,
  defaultDuration = 30,
  defaultPassScore = 10,
}) {
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(defaultDuration);
  const [passScore, setPassScore] = useState(defaultPassScore);
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !draft) return;
    setTitle(draft.test_title || '');
    setDuration(defaultDuration);
    setPassScore(defaultPassScore);
    setQuestions((draft.generated_questions || []).map((q) => ({ ...q, _key: q.content + q.type + Math.random() })));
    setCurrentIdx(0);
    setSaving(false);
    setError('');
  }, [isOpen, draft, defaultDuration, defaultPassScore]);

  if (!isOpen || !draft) return null;

  const removeQuestion = (key) => {
    const next = questions.filter((q) => q._key !== key);
    setQuestions(next);
    if (currentIdx >= next.length) {
      setCurrentIdx(Math.max(0, next.length - 1));
    }
  };

  const goPrev = () => setCurrentIdx((i) => Math.max(0, i - 1));
  const goNext = () => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));

  const handleCreate = async () => {
    setError('');
    if (!title.trim()) {
      setError('Please enter a test title.');
      return;
    }
    if (questions.length === 0) {
      setError('Please keep at least one question before creating the test.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        duration_minutes: parseInt(duration) || 30,
        pass_score: passScore === '' || passScore === null ? null : parseInt(passScore),
        accepted_questions: questions.map(({ _key, type, content, correct_answer, options, test_cases, points }) => ({
          type,
          content,
          correct_answer: (typeof correct_answer === 'string' && correct_answer.trim() === '') ? null : correct_answer,
          points: parseInt(points) || 1,
          options: type === 'MCQ' ? options : null,
          test_cases,
        })),
      };
      const res = await api.post('/users/tests/create-from-ai-draft', payload);
      if (res.data.succeeded) {
        if (onCreated) {
          onCreated(res.data.entity);
        }
      } else {
        setError(res.data.message || 'Could not create the test.');
      }
    } catch (err) {
      setError('Failed to create test: ' + (getErrorMessage(err) || 'Unexpected error.'));
    } finally {
      setSaving(false);
    }
  };

  const currentQuestion = questions[currentIdx];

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
      zIndex: 1200,
      padding: '1rem'
    }}>
      <div className="flat-card no-scrollbar" style={{
        maxWidth: '760px',
        width: '100%',
        maxHeight: '90vh',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        animation: 'modalSlideUp 0.2s ease-out',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>Review AI-Generated Test</h3>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
        </div>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Review the suggested questions, remove any you don't want, then create the test.
        </p>
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</div>}

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ flex: '2', minWidth: '250px' }}>
            <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Test Title</label>
            <input className="input-field" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div style={{ flex: '1', minWidth: '100px' }}>
            <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Duration (mins)</label>
            <input className="input-field" type="number" required min="1" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </div>
          <div style={{ flex: '1', minWidth: '100px' }}>
            <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Passing Score</label>
            <input
              className="input-field"
              type="number"
              min="0"
              value={passScore ?? ''}
              onChange={(e) => setPassScore(e.target.value === '' ? '' : parseInt(e.target.value))}
            />
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="flat-card" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No questions left. Restore a question or close and re-generate.
          </div>
        ) : (
          <div className="flat-card" style={{ background: 'rgba(99, 102, 241, 0.04)', display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <span className="btn-primary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.7rem', textTransform: 'uppercase' }}>{TYPE_LABELS[currentQuestion.type] || currentQuestion.type}</span>
                <span className="badge badge-success">{currentQuestion.points} Points</span>
              </div>
              <button type="button" className="btn-secondary" style={{ color: 'var(--danger)', padding: '0.25rem 0.5rem', fontSize: '0.8rem' }} onClick={() => removeQuestion(currentQuestion._key)}>
                Remove
              </button>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Question</label>
              <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '0.95rem' }}>{currentQuestion.content}</div>
            </div>

            {currentQuestion.type === 'MCQ' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Options</label>
                {Object.keys(currentQuestion.options || {}).sort().map((opt) => (
                  <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, minWidth: '24px', color: 'var(--text-muted)' }}>{opt}</span>
                    <div className="input-field" style={{ flex: 1, margin: 0 }}>{currentQuestion.options[opt]}</div>
                  </div>
                ))}
              </div>
            )}

            {currentQuestion.type === 'CODING' && (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                <strong>Coding task.</strong> The expected output is validated automatically after you take the test.
              </div>
            )}

            {currentQuestion.type === 'ESSAY' && (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                <strong>Essay question.</strong> You'll answer this in writing when you take the test.
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--glass-border)', paddingTop: '0.85rem', marginTop: '0.25rem' }}>
              <button type="button" className="btn-secondary" disabled={currentIdx === 0} onClick={goPrev} style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}>
                ← Previous
              </button>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Question {currentIdx + 1} of {questions.length}
              </span>
              <button type="button" className="btn-secondary" disabled={currentIdx >= questions.length - 1} onClick={goNext} style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}>
                Next →
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Cancel</button>
          <button type="button" className="btn-primary" onClick={handleCreate} disabled={saving} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>
            {saving ? 'Saving...' : 'Save Test'}
          </button>
        </div>
      </div>
    </div>
  );
}
