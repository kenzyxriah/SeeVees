import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import ConfirmModal from '../ConfirmModal';
import MarkdownEditor from '../MarkdownEditor';
import AddToBankModal from './AddToBankModal';
import TemplateImportPanel from './TemplateImportPanel';

export default function EditTestQuestionsView({ test, onBack: _onBack }) {
  const [questions, setQuestions] = useState([]);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [addToBankQuestion, setAddToBankQuestion] = useState(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [infoModal, setInfoModal] = useState({ isOpen: false, title: '', message: '' });

  // Load current questions from the test detail endpoint
  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get(`/employer/tests/${test.id}`);
        if (res.data.succeeded) {
          const qs = (res.data.entity.questions || []).map((q) => ({
            id: q.id,
            type: q.type,
            content: q.content,
            correct_answer: q.correct_answer,
            points: q.points,
            options: q.options || null,
            test_cases: q.test_cases || null,
          }));
          setQuestions(qs);
        }
      } catch (e) { setError('Failed to load questions: ' + getErrorMessage(e)); }
      finally { setLoading(false); }
    };
    load();
  }, [test.id]);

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
    const updated = questions.filter((q) => q.id !== id);
    setQuestions(updated);
    if (activeQuestionIdx >= updated.length) {
      setActiveQuestionIdx(Math.max(0, updated.length - 1));
    }
  };

  const updateQuestionField = (id, field, value) =>
    setQuestions(questions.map((q) => q.id === id ? { ...q, [field]: value } : q));

  const updateOption = (qId, key, value) =>
    setQuestions(questions.map((q) => q.id === qId ? { ...q, options: { ...q.options, [key]: value } } : q));

  const addOptionToQuestion = (qId) =>
    setQuestions(questions.map((q) => {
      if (q.id !== qId) return q;
      const keys = Object.keys(q.options);
      if (keys.length >= 4) return q;
      return { ...q, options: { ...q.options, [String.fromCharCode(65 + keys.length)]: '' } };
    }));

  const removeOptionFromQuestion = (qId, keyToRemove) =>
    setQuestions(questions.map((q) => {
      if (q.id !== qId) return q;
      const keys = Object.keys(q.options).sort();
      if (keys.length <= 2) return q;
      const newOptions = {};
      let i = 0;
      keys.forEach((k) => { if (k !== keyToRemove) { newOptions[String.fromCharCode(65 + i)] = q.options[k]; i++; } });
      return { ...q, options: newOptions };
    }));

  const handleSave = (e) => {
    e.preventDefault();
    setError('');
    if (questions.length === 0) {
      setError('Please add at least one question.');
      return;
    }
    const unsetIdx = questions.findIndex((q) => q.type === 'MCQ' && !q.correct_answer);
    if (unsetIdx !== -1) { setActiveQuestionIdx(unsetIdx); setError(`Q${unsetIdx + 1}: No correct answer selected.`); return; }
    const unsetCodingIdx = questions.findIndex((q) => q.type === 'CODING' && !q.correct_answer);
    if (unsetCodingIdx !== -1) { setActiveQuestionIdx(unsetCodingIdx); setError(`Q${unsetCodingIdx + 1}: No expected output provided.`); return; }
    const essayTooLongIdx = questions.findIndex((q) => q.type === 'ESSAY' && q.content.length > 200);
    if (essayTooLongIdx !== -1) { setActiveQuestionIdx(essayTooLongIdx); setError(`Q${essayTooLongIdx + 1}: Essay content must be 200 characters or fewer.`); return; }
    const emptyOptIdx = questions.findIndex((q) => q.type === 'MCQ' && q.options && Object.values(q.options).some((v) => !v.trim()));
    if (emptyOptIdx !== -1) { setActiveQuestionIdx(emptyOptIdx); setError(`Q${emptyOptIdx + 1}: All option fields must be filled.`); return; }
    const totalPoints = questions.reduce((sum, q) => sum + (parseInt(q.points) || 0), 0);
    if (test.pass_score != null && test.pass_score > totalPoints) {
      setError(`The test's passing score is set to ${test.pass_score}, but the total points of the questions is now only ${totalPoints}. Please add more questions or increase question points so candidates can pass.`);
      return;
    }
    setShowConfirm(true);
  };

  const saveQuestions = async () => {
    setShowConfirm(false);
    setSaving(true);
    try {
      const res = await api.patch(`/employer/tests/${test.id}/questions`, {
        questions: questions.map(({ type, content, correct_answer, points, options, test_cases }) => ({
          type,
          content,
          correct_answer: (typeof correct_answer === 'string' && correct_answer.trim() === '') ? null : correct_answer,
          points,
          options,
          test_cases,
        })),
      });
      if (res.data.succeeded) { window.location.hash = `#/employer/tests/${test.id}`; }
      else { setError(res.data.message); }
    } catch (err) { setError('Save failed: ' + getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="flat-card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading questions...</div>;

  const q = questions[activeQuestionIdx];

  return (
    <>
    <form className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} onSubmit={handleSave}>
      <ConfirmModal
        isOpen={showConfirm}
        title="Confirm Save Changes"
        message={`Are you sure you want to save changes to this test with ${questions.length} question(s)?`}
        confirmText="Save Changes"
        onConfirm={saveQuestions}
        onCancel={() => setShowConfirm(false)}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Edit Questions: {test.title}</h2>
        <button type="button" className="btn-secondary" onClick={() => window.location.hash = `#/employer/tests/${test.id}`}>←  Cancel</button>
      </div>
      {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem' }}>{error}</div>}

      {/* Questions Header with Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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

        {/* Question tabs */}
        {questions.length > 0 && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
            {questions.map((qq, idx) => (
              <button key={qq.id} type="button"
                className={activeQuestionIdx === idx ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                onClick={() => setActiveQuestionIdx(idx)}>Q{idx + 1}</button>
            ))}
          </div>
        )}
      </div>

      {questions.length === 0 ? (
        <div className="flat-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', background: 'rgba(0, 0, 0, 0.02)', borderRadius: '10px' }}>
          No questions added yet.
        </div>
      ) : (
        q && (
          <div className="flat-card" style={{ background: 'rgba(99,102,241,0.04)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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

            {q.type === 'MCQ' && q.options && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Options — <span style={{ color: 'var(--success)', fontWeight: 600 }}>click the radio to mark correct</span>
                </label>
                {Object.keys(q.options).sort().map((opt) => (
                  <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <input type="radio" name={`edit-correct-${q.id}`} checked={q.correct_answer === opt}
                      onChange={() => updateQuestionField(q.id, 'correct_answer', opt)}
                      style={{ accentColor: 'var(--success)', width: '16px', height: '16px', flexShrink: 0, cursor: 'pointer' }} required />
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, minWidth: '24px', color: q.correct_answer === opt ? 'var(--success)' : 'var(--text-muted)' }}>{opt}</span>
                    <input className="input-field" required value={q.options[opt]} onChange={(e) => updateOption(q.id, opt, e.target.value)}
                      style={{ flex: 1, borderColor: q.correct_answer === opt ? 'var(--success)' : undefined }} />
                    {Object.keys(q.options).length > 2 && opt !== 'A' && (
                      <button type="button" style={{ color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                        onClick={() => removeOptionFromQuestion(q.id, opt)}>✕</button>
                    )}
                  </div>
                ))}
                {Object.keys(q.options).length < 4 && (
                  <button type="button" className="btn-secondary" style={{ alignSelf: 'flex-start', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                    onClick={() => addOptionToQuestion(q.id)}>+ Add Option</button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
              <button type="button" className="btn-secondary" disabled={activeQuestionIdx === 0} onClick={() => setActiveQuestionIdx(activeQuestionIdx - 1)}>←  Previous</button>
              <button type="button" className="btn-secondary" disabled={activeQuestionIdx === questions.length - 1} onClick={() => setActiveQuestionIdx(activeQuestionIdx + 1)}>Next →</button>
            </div>
          </div>
        )
      )}

      <button className="btn-primary" type="submit" disabled={saving} style={{ alignSelf: 'flex-start' }}>
        {saving ? 'Saving...' : 'Save Changes'}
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
    </>
  );
}
