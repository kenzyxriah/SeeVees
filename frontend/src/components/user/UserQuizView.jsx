import React, { useState, useEffect, useRef } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import ConfirmModal from '../ConfirmModal';
import MarkdownContent from '../MarkdownContent';
import PythonCodeEditor from '../PythonCodeEditor';
import CharWheel from '../CharWheel';

export default function UserQuizView({ test, onExit, sessionToken }) {
  const [step, setStep] = useState('instructions');
  const [quizDetails, setQuizDetails] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loadingStep, setLoadingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [runningCode, setRunningCode] = useState(false);
  const [runOutcomes, setRunOutcomes] = useState({});
  const [codingFocused, setCodingFocused] = useState(false);
  const [essayFocused, setEssayFocused] = useState(false);
  const timerRef = useRef(null);
  const answersRef = useRef(answers);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    if (step !== 'active-quiz' || !codingFocused) return undefined;
    const currentQ = quizDetails?.questions[currentQuestionIdx];
    if (currentQ?.type !== 'CODING') return undefined;
    const interval = setInterval(() => {
      saveDraft(answersRef.current);
    }, 3000);
    return () => clearInterval(interval);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [step, codingFocused, currentQuestionIdx, quizDetails]);

  useEffect(() => {
    if (step !== 'active-quiz' || !essayFocused) return undefined;
    const currentQ = quizDetails?.questions[currentQuestionIdx];
    if (currentQ?.type !== 'ESSAY') return undefined;
    const interval = setInterval(() => {
      saveDraft(answersRef.current);
    }, 10000);
    return () => clearInterval(interval);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [step, essayFocused, currentQuestionIdx, quizDetails]);

  const testId = test?.id;

  const loadTest = async () => {
    setLoadingStep(true);
    try {
      const res = await api.get(`/users/tests/${testId}/questions`);
      if (res.data.succeeded) {
        const entity = res.data.entity;
        setQuizDetails(entity);
        setRemainingSeconds(entity.duration_minutes * 60);
        if (entity.draft_answers && Object.keys(entity.draft_answers).length > 0) {
          setAnswers(entity.draft_answers);
        }
        setStep('active-quiz');
      } else {
        setError(res.data.message);
        setStep('error');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Failed to load the test.');
      setStep('error');
    } finally {
      setLoadingStep(false);
    }
  };

  useEffect(() => {
    if (step === 'active-quiz' && remainingSeconds > 0) {
      timerRef.current = setInterval(() => {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            submitQuiz(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (step !== 'active-quiz') return;
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      const shift = e.shiftKey;
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (cmdOrCtrl && shift && (e.key === 'I' || e.key === 'i' || e.key === 'J' || e.key === 'j' || e.key === 'C' || e.key === 'c' || e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (cmdOrCtrl && (e.key === 'U' || e.key === 'u' || e.keyCode === 85)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (cmdOrCtrl && (e.key === 'S' || e.key === 's' || e.keyCode === 83)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };
    const handleCopyCut = (e) => {
      if (step === 'active-quiz') {
        e.preventDefault();
        return false;
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('copy', handleCopyCut, true);
    window.addEventListener('cut', handleCopyCut, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('copy', handleCopyCut, true);
      window.removeEventListener('cut', handleCopyCut, true);
    };
  }, [step]);

  const saveDraft = async (updatedAnswers) => {
    try {
      await api.post(
        '/users/tests/save-draft',
        { test_id: testId, answers: updatedAnswers }
      );
    } catch (e) {
      console.error('Failed to save draft', e);
    }
  };

  const handleSelectMCQ = (questionId, value) => {
    const newAnswers = { ...answers, [questionId]: value };
    setAnswers(newAnswers);
    saveDraft(newAnswers);
  };

  const handleChangeCoding = (questionId, value) => {
    setAnswers({ ...answers, [questionId]: value });
  };

  const handleChangeEssay = (questionId, value) => {
    const newAnswers = { ...answers, [questionId]: value };
    setAnswers(newAnswers);
    saveDraft(newAnswers);
  };

  const testCode = async () => {
    const qid = quizDetails?.questions[currentQuestionIdx]?.id;
    if (!qid) return;
    const code = answers[qid] || '';
    if (!code.trim()) return;
    setRunningCode(true);
    try {
      const res = await api.post(
        '/validation/run-code',
        { code, token: sessionToken, session_token: sessionToken },
        { timeout: 15000 }
      );
      setRunOutcomes((prev) => ({ ...prev, [qid]: { result: res.data?.entity || null } }));
    } catch (e) {
      setRunOutcomes((prev) => ({ ...prev, [qid]: { error: getErrorMessage(e) || 'Failed to run code.' } }));
    } finally {
      setRunningCode(false);
    }
  };

  const handleQuestionChange = (direction) => {
    if (direction === 'next') {
      setCurrentQuestionIdx((prev) => prev + 1);
    } else {
      setCurrentQuestionIdx((prev) => prev - 1);
    }
  };

  const submitQuiz = async (auto = false) => {
    setSubmitting(true);
    clearInterval(timerRef.current);
    try {
      const res = await api.post('/users/tests/submit', { test_id: testId, answers });
      if (res.data.succeeded) {
        setResult(res.data.entity);
        setStep('completed');
      } else {
        setError(res.data.message);
        if (!auto) setStep('error');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Submission failed.');
      if (!auto) setStep('error');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (step === 'instructions') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '1rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {error ? (
            <div style={{ color: 'var(--danger)', textAlign: 'center' }}>
              <h3>Error Loading Test</h3>
              <p style={{ marginTop: '0.5rem' }}>{error}</p>
              <button type="button" className="btn-secondary" style={{ marginTop: '1rem' }} onClick={onExit}>
                Back to Chat
              </button>
            </div>
          ) : (
            <>
              <h2>Test: {test?.title || 'Your Saved Test'}</h2>
              <div style={{ display: 'flex', gap: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Duration</span>
                  <p style={{ fontSize: '1.2rem', fontWeight: '600' }}>{test?.duration_minutes || 30} Minutes</p>
                </div>
                {test?.pass_score != null && (
                  <div>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Passing Score</span>
                    <p style={{ fontSize: '1.2rem', fontWeight: '600' }}>{test.pass_score} Points</p>
                  </div>
                )}
              </div>
              <div>
                <h3>Instructions:</h3>
                <ul style={{ paddingLeft: '1.25rem', marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <li>You must complete the test within the allocated time.</li>
                  <li>Draft answers are saved automatically as you progress.</li>
                  <li>Coding questions are tested against expected output.</li>
                  <li>Essay questions are graded automatically.</li>
                  <li>Do not close or reload the browser.</li>
                </ul>
              </div>
              <button className="btn-primary" style={{ alignSelf: 'flex-start', marginTop: '1rem' }} onClick={loadTest}>
                Start Assessment
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (loadingStep) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <div className="loader" style={{ fontSize: '1.2rem' }}>Processing step...</div>
      </div>
    );
  }

  if (step === 'active-quiz' && quizDetails) {
    const currentQuestion = quizDetails.questions[currentQuestionIdx];
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
          maxWidth: '800px',
          margin: '0 auto',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          MozUserSelect: 'none',
          msUserSelect: 'none'
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem' }}>
          <h3>{quizDetails.title}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Time Remaining:</span>
            <span style={{ fontSize: '1.2rem', fontWeight: '700', color: remainingSeconds < 60 ? 'var(--danger)' : 'var(--success)' }}>
              {formatTime(remainingSeconds)}
            </span>
          </div>
        </div>

        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
            <h4>Question {currentQuestionIdx + 1} of {quizDetails.questions.length}</h4>
            <span className="badge badge-success">{currentQuestion.points} Points</span>
          </div>

          <div style={{ fontSize: '1.1rem' }}>
            <MarkdownContent content={currentQuestion.content} />
          </div>

          {currentQuestion.type === 'MCQ' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
              {Object.entries(currentQuestion.options || {}).map(([key, val]) => (
                <label
                  key={key}
                  className="glass-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1rem',
                    padding: '1rem',
                    background: answers[currentQuestion.id] === key ? 'rgba(99,102,241,0.15)' : 'rgba(0,0,0,0.15)',
                    borderColor: answers[currentQuestion.id] === key ? '#6366f1' : 'var(--glass-border)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="radio"
                    name={`q-${currentQuestion.id}`}
                    checked={answers[currentQuestion.id] === key}
                    onChange={() => handleSelectMCQ(currentQuestion.id, key)}
                  />
                  <span><strong>{key}:</strong> {val}</span>
                </label>
              ))}
            </div>
          ) : currentQuestion.type === 'ESSAY' ? (
            <div style={{ marginTop: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Your Answer:</label>
              <div style={{ position: 'relative' }}>
                <textarea
                  value={answers[currentQuestion.id] || ''}
                  onChange={(e) => handleChangeEssay(currentQuestion.id, e.target.value)}
                  onFocus={() => setEssayFocused(true)}
                  onBlur={() => setEssayFocused(false)}
                  maxLength={500}
                  placeholder="Write your essay answer here..."
                  style={{
                    width: '100%',
                    minHeight: '220px',
                    padding: '0.75rem',
                    paddingRight: '2.6rem',
                    borderRadius: '8px',
                    border: '1px solid var(--glass-border)',
                    background: 'transparent',
                    color: 'var(--text-main)',
                    fontSize: '0.95rem',
                    fontFamily: 'inherit',
                    lineHeight: 1.6,
                    resize: 'vertical',
                    outline: 'none'
                  }}
                />
                <CharWheel current={String(answers[currentQuestion.id] || '').length} max={500} />
              </div>
            </div>
          ) : (
            <div style={{ marginTop: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Your Code Implementation:</label>
              <PythonCodeEditor
                value={answers[currentQuestion.id] || ''}
                onChange={(value) => handleChangeCoding(currentQuestion.id, value)}
                minHeight="240px"
                token={sessionToken}
                sessionToken={sessionToken}
                onFocus={() => setCodingFocused(true)}
                onBlur={() => setCodingFocused(false)}
              />

              <button
                type="button"
                className="btn-secondary"
                onClick={testCode}
                disabled={runningCode || !(answers[currentQuestion.id] || '').trim()}
                style={{ marginTop: '0.75rem', padding: '0.5rem 1.2rem', fontSize: '0.9rem' }}
              >
                {runningCode ? 'Running...' : '▶ Test Code'}
              </button>

              {runOutcomes[currentQuestion.id] && (
                <details open style={{ marginTop: '0.75rem' }}>
                  <summary style={{ cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.35rem', userSelect: 'none' }}>
                    {runOutcomes[currentQuestion.id].error ? '⚠ Test Error' : 'Test Output ▾'}
                  </summary>

                  {runOutcomes[currentQuestion.id].error ? (
                    <div style={{ padding: '0.75rem', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--danger)', color: 'var(--danger)', fontSize: '0.9rem' }}>
                      {runOutcomes[currentQuestion.id].error}
                    </div>
                  ) : runOutcomes[currentQuestion.id].result && (runOutcomes[currentQuestion.id].result.stdout === 'blocked' || runOutcomes[currentQuestion.id].result.stdout === 'error') ? (
                    <div style={{ padding: '0.75rem', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--danger)', fontSize: '0.9rem' }}>
                      <strong style={{ color: 'var(--danger)' }}>Blocked: </strong>
                      <span style={{ color: 'var(--text-muted)' }}>{runOutcomes[currentQuestion.id].result.stderr}</span>
                    </div>
                  ) : (
                    <div>
                      <pre style={{
                        margin: 0, padding: '0.75rem', background: '#ffffff', color: '#1e1e1e', borderRadius: '6px',
                        fontSize: '0.85rem', fontFamily: 'monospace', whiteSpace: 'pre-wrap', overflowX: 'auto', maxHeight: '200px'
                      }}>{runOutcomes[currentQuestion.id].result ? (runOutcomes[currentQuestion.id].result.stdout || '(no output)') : '(no result)'}</pre>
                      {runOutcomes[currentQuestion.id].result && runOutcomes[currentQuestion.id].result.stderr && (
                        <pre style={{
                          margin: '0.5rem 0 0 0', padding: '0.75rem', background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', borderRadius: '6px',
                          fontSize: '0.85rem', fontFamily: 'monospace', whiteSpace: 'pre-wrap', overflowX: 'auto', maxHeight: '200px'
                        }}>{runOutcomes[currentQuestion.id].result.stderr}</pre>
                      )}
                    </div>
                  )}
                </details>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem' }}>
            <button
              className="btn-secondary"
              disabled={currentQuestionIdx === 0}
              onClick={() => handleQuestionChange('prev')}
            >
              Previous
            </button>

            {currentQuestionIdx < quizDetails.questions.length - 1 ? (
              <button
                className="btn-primary"
                onClick={() => handleQuestionChange('next')}
              >
                Next
              </button>
            ) : (
              <button
                className="btn-primary"
                style={{ background: 'var(--accent-gradient)', boxShadow: '0 4px 15px rgba(236,72,153,0.4)' }}
                disabled={submitting}
                onClick={() => setShowConfirmSubmit(true)}
              >
                {submitting ? 'Submitting...' : 'Submit Assessment'}
              </button>
            )}
          </div>
        </div>

        <ConfirmModal
          isOpen={showConfirmSubmit}
          title="Confirm Submission"
          message="Are you sure you want to submit your assessment? Once submitted, you cannot change your answers."
          confirmText="Submit"
          onConfirm={() => {
            setShowConfirmSubmit(false);
            submitQuiz();
          }}
          onCancel={() => setShowConfirmSubmit(false)}
        />
      </div>
    );
  }

  if (step === 'completed' && result) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem 0' }}>
        <div className="flat-card" style={{ width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem', textAlign: 'center' }}>
          <h3 style={{ margin: 0, color: result.is_passed ? 'var(--success)' : 'var(--text-main)' }}>
            {result.is_passed ? 'Test Passed!' : 'Test Completed'}
          </h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.95rem' }}>
            Your score: <strong style={{ fontSize: '1.4rem', color: 'var(--text)' }}>{result.score}</strong>
          </p>
          <button type="button" className="btn-primary" onClick={onExit}>
            Back to Chat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '500px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h2 style={{ color: 'var(--danger)' }}>Test Error</h2>
        <p>{error || 'An error occurred during the test.'}</p>
        <button type="button" className="btn-secondary" style={{ alignSelf: 'center', marginTop: '1rem' }} onClick={onExit}>
          Back to Chat
        </button>
      </div>
    </div>
  );
}
