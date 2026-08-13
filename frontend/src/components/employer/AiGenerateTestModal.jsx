import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';

const TYPE_LABELS = { MCQ: 'MCQ', CODING: 'Coding', ESSAY: 'Essay' };

export default function AiGenerateTestModal({
  isOpen,
  currentTitle,
  currentDuration,
  currentPassScore,
  onClose,
  onAppend,
}) {
  const [task, setTask] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [numQuestions, setNumQuestions] = useState(7);
  const [passScore, setPassScore] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [types, setTypes] = useState(['all']);

  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setTask('');
    setDifficulty('medium');
    setNumQuestions(7);
    setPassScore(currentPassScore === '' || currentPassScore === null ? 10 : parseInt(currentPassScore, 10));
    setTypes(['all']);
    setLoading(false);
    setError('');
    setDraft(null);
  }, [isOpen, currentPassScore]);

  useEffect(() => {
    if (draft) {
      setTitle(draft.test_title || '');
      setQuestions((draft.generated_questions || []).map((q) => ({ ...q, _key: q.content + q.type + Math.random() })));
      setCurrentIdx(0);
    } else {
      setTitle('');
      setQuestions([]);
      setCurrentIdx(0);
    }
  }, [draft]);

  if (!isOpen) return null;

  const handleTypeChange = (type) => {
    if (type === 'all') {
      setTypes(['all']);
    } else {
      setTypes((prev) => {
        const filtered = prev.filter((t) => t !== 'all');
        if (filtered.includes(type)) {
          const next = filtered.filter((t) => t !== type);
          return next.length === 0 ? ['all'] : next;
        } else {
          return [...filtered, type];
        }
      });
    }
  };

  const generate = async () => {
    setError('');
    if (!task.trim()) {
      setError('Please describe the quiz you want to generate.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/employer/tests/ai-draft', {
        task: task.trim(),
        title: currentTitle?.trim() || null,
        difficulty,
        num_questions: parseInt(numQuestions, 10) || 7,
        duration_minutes: parseInt(currentDuration, 10) || 30,
        pass_score: passScore === '' || passScore === null ? 10 : parseInt(passScore, 10),
        types: types,
      });
      if (res.data.succeeded) {
        setDraft(res.data.entity);
      } else {
        setError(res.data.message || 'Could not generate the draft.');
      }
    } catch (err) {
      setError('Failed to generate draft: ' + (getErrorMessage(err) || 'Unexpected error.'));
    } finally {
      setLoading(false);
    }
  };

  const handleAppend = () => {
    if (!title.trim()) {
      setError('Please enter a test title.');
      return;
    }
    if (questions.length === 0) {
      setError('Please keep at least one question before appending.');
      return;
    }
    onAppend(title.trim(), questions);
  };

  const removeQuestion = (key) => {
    const next = questions.filter((q) => q._key !== key);
    setQuestions(next);
    if (currentIdx >= next.length) {
      setCurrentIdx(Math.max(0, next.length - 1));
    }
  };

  const goPrev = () => setCurrentIdx((i) => Math.max(0, i - 1));
  const goNext = () => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));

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
        maxWidth: '720px',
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
          <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
            {draft ? 'AI Test Draft' : 'Generate Test with AI'}
          </h3>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
        </div>

        {error && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</div>}

        {!draft && (
          <>
            <div>
              <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Describe the quiz you want</label>
              <textarea
                className="input-field"
                rows={4}
                placeholder="e.g. A 10-question Python quiz covering dictionaries, lists, and functions"
                value={task}
                onChange={(e) => setTask(e.target.value)}
                style={{ width: '100%', resize: 'vertical' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Question Types</label>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={types.includes('all')}
                    onChange={() => handleTypeChange('all')}
                    style={{ cursor: 'pointer' }}
                  />
                  All
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={types.includes('MCQ')}
                    onChange={() => handleTypeChange('MCQ')}
                    style={{ cursor: 'pointer' }}
                  />
                  MCQ
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={types.includes('CODING')}
                    onChange={() => handleTypeChange('CODING')}
                    style={{ cursor: 'pointer' }}
                  />
                  Coding
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={types.includes('ESSAY')}
                    onChange={() => handleTypeChange('ESSAY')}
                    style={{ cursor: 'pointer' }}
                  />
                  Essay
                </label>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ flex: '1', minWidth: '130px' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Difficulty</label>
                <select className="input-field" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div style={{ flex: '1', minWidth: '130px' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Number of Questions</label>
                <input
                  className="input-field"
                  type="number"
                  min="1"
                  max="30"
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                />
              </div>
              <div style={{ flex: '1', minWidth: '130px' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Passing Score</label>
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  value={passScore}
                  onChange={(e) => setPassScore(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
              <button type="button" className="btn-secondary" onClick={onClose} disabled={loading} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Cancel</button>
              <button type="button" className="btn-primary" onClick={generate} disabled={loading} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>
                {loading ? 'Generating...' : 'Generate Draft'}
              </button>
            </div>
          </>
        )}

        {draft && (
          <>
            <div>
              <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Test Title</label>
              <input className="input-field" required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            {questions.length === 0 ? (
              <div className="flat-card" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                No questions left. Restructure your parameters or close and re-generate.
              </div>
            ) : (
              (() => {
                const currentQuestion = questions[currentIdx];
                if (!currentQuestion) return null;
                return (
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

                    {currentQuestion.type === 'MCQ' && currentQuestion.options && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Options</label>
                        {Object.entries(currentQuestion.options).sort().map(([opt, val]) => {
                          const isCorrect = currentQuestion.correct_answer === opt;
                          return (
                            <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                              <span style={{
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                minWidth: '24px',
                                color: isCorrect ? 'var(--success)' : 'var(--text-muted)'
                              }}>{opt}</span>
                              <div
                                className="input-field"
                                style={{
                                  flex: 1,
                                  margin: 0,
                                  borderColor: isCorrect ? 'var(--success)' : 'var(--glass-border)',
                                  background: isCorrect ? 'rgba(16, 185, 129, 0.04)' : undefined,
                                  color: isCorrect ? 'var(--success)' : 'var(--text-main)'
                                }}
                              >
                                {val}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {currentQuestion.type === 'CODING' && (
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Expected Output</label>
                        <div style={{
                          background: 'rgba(0, 0, 0, 0.03)',
                          padding: '0.6rem 0.9rem',
                          borderRadius: '8px',
                          fontFamily: 'monospace',
                          fontSize: '0.9rem',
                          border: '1px solid var(--glass-border)'
                        }}>
                          {currentQuestion.correct_answer || <em style={{ opacity: 0.6 }}>No expected output</em>}
                        </div>
                      </div>
                    )}

                    {currentQuestion.type === 'ESSAY' && currentQuestion.test_cases?.rubric && (
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Rubric / Grading Notes</label>
                        <div style={{
                          background: 'rgba(0, 0, 0, 0.03)',
                          padding: '0.6rem 0.9rem',
                          borderRadius: '8px',
                          fontSize: '0.9rem',
                          lineHeight: 1.45,
                          border: '1px solid var(--glass-border)'
                        }}>
                          {currentQuestion.test_cases.rubric}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--glass-border)', paddingTop: '0.85rem', marginTop: '0.25rem' }}>
                      <button type="button" className="btn-secondary" disabled={currentIdx === 0} onClick={goPrev} style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}>
                        &larr; Previous
                      </button>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Question {currentIdx + 1} of {questions.length}
                      </span>
                      <button type="button" className="btn-secondary" disabled={currentIdx >= questions.length - 1} onClick={goNext} style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}>
                        Next &rarr;
                      </button>
                    </div>
                  </div>
                );
              })()
            )}

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
              <button type="button" className="btn-secondary" onClick={() => setDraft(null)} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Regenerate</button>
              <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Cancel</button>
              <button type="button" className="btn-primary" onClick={handleAppend} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Append to Test</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
