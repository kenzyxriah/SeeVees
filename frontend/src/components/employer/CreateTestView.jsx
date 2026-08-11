import React, { useState } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import ConfirmModal from '../ConfirmModal';
import MarkdownEditor from '../MarkdownEditor';
import AddToBankModal from './AddToBankModal';
import TemplateImportPanel from './TemplateImportPanel';
import AiGenerateTestModal from './AiGenerateTestModal';

export default function CreateTestView({ onSuccess }) {
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [passScore, setPassScore] = useState(10);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [addToBankQuestion, setAddToBankQuestion] = useState(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [infoModal, setInfoModal] = useState({ isOpen: false, title: '', message: '' });

  const addQuestion = (type) => {
    const newQ = {
      id: Date.now(),
      type,
      content: '',
      correct_answer: type === 'ESSAY' ? null : '',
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
    // Validate CODING questions have an expected output
    const unsetCodingIdx = questions.findIndex((q) => q.type === 'CODING' && !q.correct_answer);
    if (unsetCodingIdx !== -1) {
      setActiveQuestionIdx(unsetCodingIdx);
      setError(`Question ${unsetCodingIdx + 1} is a coding question but has no expected output.`);
      return;
    }
    // Validate ESSAY questions are within the 200 character content limit
    const essayTooLongIdx = questions.findIndex((q) => q.type === 'ESSAY' && q.content.length > 200);
    if (essayTooLongIdx !== -1) {
      setActiveQuestionIdx(essayTooLongIdx);
      setError(`Question ${essayTooLongIdx + 1} is an essay but its content exceeds 200 characters.`);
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
        pass_score: parseInt(passScore, 10),
        questions: questions.map(({ type, content, correct_answer, points, options, test_cases }) => ({
          type,
          content,
          correct_answer: (typeof correct_answer === 'string' && correct_answer.trim() === '') ? null : correct_answer,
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

  const handleAiAppend = (updatedTitle, updatedQuestions) => {
    if (updatedTitle) {
      setTitle(updatedTitle);
    }
    const newQs = (updatedQuestions || []).map((q, i) => ({
      id: Date.now() + i,
      type: q.type,
      content: q.content,
      correct_answer: (typeof q.correct_answer === 'string' && q.correct_answer.trim() === '') ? null : q.correct_answer,
      points: parseInt(q.points, 10) || 5,
      options: q.type === 'MCQ' ? q.options : null,
      test_cases: q.test_cases || null,
    }));
    if (newQs.length === 0) return;
    setQuestions(prev => [...prev, ...newQs]);
    setActiveQuestionIdx(questions.length + newQs.length - 1);
    setShowAiModal(false);
    setInfoModal({ isOpen: true, title: 'Questions Added', message: `${newQs.length} AI-generated question(s) appended to this test.` });
  };

  return (
    <>
    <form className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSubmit}>
      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Save"
        message={`Are you sure you want to save this test with ${questions.length} question(s)?`}
        confirmText="Save Test"
        onConfirm={submitTest}
        onCancel={() => setShowConfirm(false)}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>Create Technical Test</h3>
        <span className="tooltip-wrap">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowAiModal(true)}
            style={{
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              borderRadius: '8px',
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
              <path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>
            </svg>
          </button>
          <span className="tooltip-text">Generate test with AI</span>
        </span>
      </div>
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
          <input className="input-field" type="number" min="0" value={passScore} onChange={(e) => setPassScore(e.target.value === '' ? 0 : parseInt(e.target.value))} />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Questions ({questions.length})</h4>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} onClick={() => setShowImportPanel(true)}>Import from Question Bank</button>
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
                onClick={() => setShowAddMenu(v => !v)}
                onBlur={() => setTimeout(() => setShowAddMenu(false), 150)}
              >
                + Add Question
              </button>
              {showAddMenu && (
                <div style={{
                  position: 'absolute', right: 0, top: 'calc(100% + 6px)', zIndex: 50, minWidth: '190px',
                  background: '#ffffff', border: '1px solid var(--glass-border)',
                  borderRadius: '10px', boxShadow: '0 8px 24px rgba(0,0,0,0.35)', overflow: 'hidden',
                }}>
                  {[
                    { type: 'MCQ', label: 'Multiple Choice', desc: 'Pick one correct answer' },
                    { type: 'CODING', label: 'Coding', desc: 'Python code evaluation' },
                    { type: 'ESSAY', label: 'Essay', desc: 'Open-ended written response' },
                  ].map(opt => (
                    <button
                      key={opt.type}
                      type="button"
                      style={{
                        display: 'block', width: '100%', textAlign: 'left', padding: '0.6rem 0.9rem',
                        fontSize: '0.85rem', background: 'transparent', color: 'var(--text-main)', border: 'none', cursor: 'pointer',
                      }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { addQuestion(opt.type); setShowAddMenu(false); }}
                    >
                      <div style={{ fontWeight: 600 }}>{opt.label}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{opt.desc}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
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
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '0.25rem 0.5rem' }}
                      onClick={() => setAddToBankQuestion(q)}
                      title="Save this question as a reusable template"
                    >
                      Add to Question Bank
                    </button>
                    <button type="button" className="btn-secondary" style={{ color: 'var(--danger)', padding: '0.25rem 0.5rem' }} onClick={() => removeQuestion(q.id)}>
                      Remove Question
                    </button>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Content</label>
                  <MarkdownEditor
                    value={q.content}
                    onChange={(value) => updateQuestionField(q.id, 'content', value)}
                    minHeight="160px"
                    maxLength={q.type === 'ESSAY' ? 200 : null}
                  />
                </div>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  {q.type === 'CODING' && (
                    <div style={{ flex: '1', minWidth: '200px' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Expected Output</label>
                      <input className="input-field" required value={q.correct_answer ?? ''} onChange={(e) => updateQuestionField(q.id, 'correct_answer', e.target.value)} />
                    </div>
                  )}
                  {q.type === 'ESSAY' && (
                    <div style={{ flex: '1', minWidth: '200px' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Rubric / Grading Notes (optional)</label>
                      <textarea
                        className="input-field"
                        value={(q.test_cases && q.test_cases.rubric) || ''}
                        onChange={(e) => updateQuestionField(q.id, 'test_cases', e.target.value.trim() ? { rubric: e.target.value } : null)}
                        placeholder="Optional guidance for grading this essay..."
                        style={{ minHeight: '80px', resize: 'vertical' }}
                      />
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
      <AddToBankModal
        isOpen={addToBankQuestion !== null}
        question={addToBankQuestion}
        onClose={() => setAddToBankQuestion(null)}
        onSaved={(message) => {
          setAddToBankQuestion(null);
          setInfoModal({ isOpen: true, title: 'Saved to Question Bank', message });
        }}
      />
      <TemplateImportPanel
        isOpen={showImportPanel}
        onClose={() => setShowImportPanel(false)}
        onImport={(importedQs) => {
          if (importedQs.length === 0) return;
          setQuestions(prev => [...prev, ...importedQs]);
          setActiveQuestionIdx(questions.length + importedQs.length - 1);
          setShowImportPanel(false);
          setInfoModal({ isOpen: true, title: 'Imported', message: `${importedQs.length} question(s) imported from your question bank.` });
        }}
      />
      <ConfirmModal
        isOpen={infoModal.isOpen}
        title={infoModal.title}
        message={infoModal.message}
        confirmText="OK"
        showCancel={false}
        onConfirm={() => setInfoModal({ isOpen: false, title: '', message: '' })}
        onCancel={() => setInfoModal({ isOpen: false, title: '', message: '' })}
      />
      <AiGenerateTestModal
        isOpen={showAiModal}
        currentTitle={title}
        currentDuration={duration}
        currentPassScore={passScore}
        onClose={() => setShowAiModal(false)}
        onAppend={handleAiAppend}
      />
    </>
  );
}
