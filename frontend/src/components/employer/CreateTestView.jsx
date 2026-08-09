import React, { useState } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import ConfirmModal from '../ConfirmModal';
import MarkdownContent from '../MarkdownContent';

export default function CreateTestView({ onSuccess }) {
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [passScore, setPassScore] = useState(10);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);

  const addQuestion = (type) => {
    const newQ = {
      id: Date.now(),
      type,
      content: '',
      correct_answer: '',
      points: 5,
      options: type === 'MCQ' ? { A: '', B: '' } : null,
      test_cases: null,
    };
    const updated = [...questions, newQ];
    setQuestions(updated);
    setActiveQuestionIdx(updated.length - 1);
  };

  const removeQuestion = (id) => {
    const idxToRemove = questions.findIndex((q) => q.id === id);
    const updated = questions.filter((q) => q.id !== id);
    setQuestions(updated);
    if (activeQuestionIdx >= updated.length) {
      setActiveQuestionIdx(Math.max(0, updated.length - 1));
    }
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

  const addOptionToQuestion = (qId) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId) {
          const keys = Object.keys(q.options);
          if (keys.length >= 4) return q;
          const nextLetter = String.fromCharCode(65 + keys.length);
          return { ...q, options: { ...q.options, [nextLetter]: '' } };
        }
        return q;
      })
    );
  };

  const removeOptionFromQuestion = (qId, keyToRemove) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId) {
          const keys = Object.keys(q.options).sort();
          if (keys.length <= 2) return q; // minimum 2 options
          const newOptions = {};
          let newIndex = 0;
          keys.forEach((k) => {
            if (k !== keyToRemove) {
              const newKey = String.fromCharCode(65 + newIndex);
              newOptions[newKey] = q.options[k];
              newIndex++;
            }
          });
          return { ...q, options: newOptions };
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
    // Validate all MCQ questions have a correct answer selected
    const unsetIdx = questions.findIndex((q) => q.type === 'MCQ' && !q.correct_answer);
    if (unsetIdx !== -1) {
      setActiveQuestionIdx(unsetIdx);
      setError(`Question ${unsetIdx + 1} is an MCQ but has no correct answer selected. Click the radio button next to the correct option.`);
      return;
    }
    // Validate no option text is empty
    const emptyOptIdx = questions.findIndex(
      (q) => q.type === 'MCQ' && q.options && Object.values(q.options).some((v) => !v.trim())
    );
    if (emptyOptIdx !== -1) {
      setActiveQuestionIdx(emptyOptIdx);
      setError(`Question ${emptyOptIdx + 1} has one or more empty option fields. Please fill in all options.`);
      return;
    }
    const totalPoints = questions.reduce((sum, q) => sum + (parseInt(q.points) || 0), 0);
    if (passScore > totalPoints) {
      setError(`Passing score (${passScore}) cannot exceed the total points of the quiz questions (${totalPoints}).`);
      return;
    }
    setShowConfirm(true);
  };

  const submitTest = async () => {
    setShowConfirm(false);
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
      setError('Failed to create test: ' + getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSubmit}>
      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Save"
        message={`Are you sure you want to save this test with ${questions.length} question(s)?`}
        confirmText="Save Test"
        onConfirm={submitTest}
        onCancel={() => setShowConfirm(false)}
      />
      <h3>Create Technical Test</h3>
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Questions ({questions.length})</h4>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => addQuestion('MCQ')}>+ Add MCQ</button>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => addQuestion('CODING')}>+ Add Coding (Python)</button>
          </div>
        </div>

        {questions.length > 0 && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
            {questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                className={activeQuestionIdx === idx ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                onClick={() => setActiveQuestionIdx(idx)}
              >
                Q{idx + 1}
              </button>
            ))}
          </div>
        )}

        {questions.length === 0 ? (
          <div className="flat-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', background: 'rgba(0, 0, 0, 0.02)', borderRadius: '10px' }}>
            No questions added yet.
          </div>
        ) : (
          (() => {
            const q = questions[activeQuestionIdx];
            if (!q) return null;
            return (
              <div className="flat-card" style={{ background: 'rgba(99, 102, 241, 0.04)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4>Question {activeQuestionIdx + 1} ({q.type})</h4>
                  <button type="button" className="btn-secondary" style={{ color: 'var(--danger)', padding: '0.25rem 0.5rem' }} onClick={() => removeQuestion(q.id)}>
                    Remove Question
                  </button>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Content</label>
                  <textarea className="input-field" required value={q.content} onChange={(e) => updateQuestionField(q.id, 'content', e.target.value)} />
                  <div style={{ marginTop: '0.5rem' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.35rem', fontWeight: 600 }}>Preview</div>
                    <div className="flat-card" style={{ padding: '1rem', minHeight: '40px', background: '#fafafa' }}>
                      <MarkdownContent content={q.content} />
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  {q.type !== 'MCQ' && (
                    <div style={{ flex: '1', minWidth: '200px' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Expected Output (Stdout)</label>
                      <input className="input-field" required value={q.correct_answer} onChange={(e) => updateQuestionField(q.id, 'correct_answer', e.target.value)} />
                    </div>
                  )}
                  <div style={{ width: '100px' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Points</label>
                    <input className="input-field" type="number" required min="1" value={q.points} onChange={(e) => updateQuestionField(q.id, 'points', parseInt(e.target.value))} />
                  </div>
                </div>
                {q.type === 'MCQ' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Options — <span style={{ color: 'var(--success)', fontWeight: 600 }}>click the radio to mark correct answer</span>
                    </label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {Object.keys(q.options).sort().map((opt) => (
                        <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={q.correct_answer === opt}
                            onChange={() => updateQuestionField(q.id, 'correct_answer', opt)}
                            title="Mark as correct answer"
                            style={{ accentColor: 'var(--success)', width: '16px', height: '16px', flexShrink: 0, cursor: 'pointer' }}
                            required
                          />
                          <span style={{
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            minWidth: '24px',
                            color: q.correct_answer === opt ? 'var(--success)' : 'var(--text-muted)'
                          }}>{opt}</span>
                          <input
                            className="input-field"
                            required
                            value={q.options[opt]}
                            onChange={(e) => updateOption(q.id, opt, e.target.value)}
                            style={{ flex: 1, borderColor: q.correct_answer === opt ? 'var(--success)' : undefined }}
                            placeholder={`Option ${opt} text...`}
                          />
                          {opt !== 'A' && (
                            <button
                              type="button"
                              style={{ color: 'var(--danger)', fontSize: '0.75rem', cursor: 'pointer', background: 'none', border: 'none', padding: '0 0.25rem', flexShrink: 0 }}
                              onClick={() => removeOptionFromQuestion(q.id, opt)}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {Object.keys(q.options).length < 4 && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ alignSelf: 'flex-start', padding: '0.4rem 0.8rem', fontSize: '0.85rem', marginTop: '0.5rem' }}
                        onClick={() => addOptionToQuestion(q.id)}
                      >
                        + Add Option
                      </button>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={activeQuestionIdx === 0}
                    onClick={() => setActiveQuestionIdx(activeQuestionIdx - 1)}
                  >
                    &larr; Previous
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={activeQuestionIdx === questions.length - 1}
                    onClick={() => setActiveQuestionIdx(activeQuestionIdx + 1)}
                  >
                    Next &rarr;
                  </button>
                </div>
              </div>
            );
          })()
        )}
      </div>

      <button className="btn-primary" type="submit" disabled={loading} style={{ alignSelf: 'flex-start', marginTop: '1.5rem' }}>
        {loading ? 'Creating...' : 'Save Test'}
      </button>
    </form>
  );
}
