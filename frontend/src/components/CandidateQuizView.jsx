import React, { useState, useEffect, useRef } from 'react';
import api from '../utils/api';
import { getErrorMessage } from '../utils/errors';
import ConfirmModal from './ConfirmModal';
import ResultsView from './ResultsView';
import MarkdownContent from './MarkdownContent';
import PythonCodeEditor from './PythonCodeEditor';

export default function CandidateQuizView({ token }) {
  const [step, setStep] = useState('instructions');
  const [instructions, setInstructions] = useState(null);
  const [quizDetails, setQuizDetails] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loadingStep, setLoadingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submissionId, setSubmissionId] = useState('');
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [runningCode, setRunningCode] = useState(false);
  const [runOutcomes, setRunOutcomes] = useState({});
  const timerRef = useRef(null);

  const fetchInstructions = async () => {
    try {
      const res = await api.post('/assessment/instructions', { token });
      if (res.data.succeeded) {
        setInstructions(res.data.entity);
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Failed to load test instructions.');
    }
  };

  useEffect(() => {
    if (token) {
      fetchInstructions();
    }
  }, [token]);

  const startTest = async () => {
    setLoadingStep(true);
    try {
      const res = await api.post('/assessment/take', { token });
      if (res.data.succeeded) {
        setQuizDetails(res.data.entity);
        setRemainingSeconds(res.data.entity.remaining_seconds);
        setStep('active-quiz');
        if (res.data.entity.draft_answers) {
          setAnswers(res.data.entity.draft_answers);
        }
      } else {
        setError(res.data.message);
        setStep('error');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Failed to start assessment.');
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
  }, [step]);

  useEffect(() => {
    const handleKeyDown = (e) => {

      if (step !== 'active-quiz') return;

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      const shift = e.shiftKey;

      // F12
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + Shift + I / J / C
      if (cmdOrCtrl && shift && (e.key === 'I' || e.key === 'i' || e.key === 'J' || e.key === 'j' || e.key === 'C' || e.key === 'c' || e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + U (View Source)
      if (cmdOrCtrl && (e.key === 'U' || e.key === 'u' || e.keyCode === 85)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl + S (Save Page)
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
        '/assessment/save-draft',
        { token, answers: updatedAnswers }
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
      const res = await api.post('/validation/run-code', { code, token }, { timeout: 15000 });
      setRunOutcomes((prev) => ({ ...prev, [qid]: { result: res.data?.entity || null } }));
    } catch (e) {
      setRunOutcomes((prev) => ({ ...prev, [qid]: { error: getErrorMessage(e) || 'Failed to run code.' } }));
    } finally {
      setRunningCode(false);
    }
  };

  const handleQuestionChange = (direction) => {
    setLoadingStep(true);
    saveDraft(answers);
    setTimeout(() => {
      if (direction === 'next') {
        setCurrentQuestionIdx((prev) => prev + 1);
      } else {
        setCurrentQuestionIdx((prev) => prev - 1);
      }
      setLoadingStep(false);
    }, 400);
  };

  const submitQuiz = async () => {
    setSubmitting(true);
    clearInterval(timerRef.current);
    try {
      const res = await api.post('/assessment/submit', { token, answers });
      if (res.data.succeeded) {
        setSubmissionId(res.data.entity.submission_id);
        setStep('completed');
      } else {
        setError(res.data.message);
        setStep('error');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Submission failed.');
      setStep('error');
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
      <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
        <div className="glass-card" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {error ? (
            <div style={{ color: 'var(--danger)', textAlign: 'center' }}>
              <h3>Error Loading Assessment</h3>
              <p style={{ marginTop: '0.5rem' }}>{error}</p>
              <a href="/" className="btn-primary" style={{ display: 'inline-block', marginTop: '1rem' }}>
                Return Home
              </a>
            </div>
          ) : instructions ? (
            <>
              <h2>Test Invitation: {instructions.title}</h2>
              <div style={{ display: 'flex', gap: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Duration</span>
                  <p style={{ fontSize: '1.2rem', fontWeight: '600' }}>{instructions.duration_minutes} Minutes</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Passing Score</span>
                  <p style={{ fontSize: '1.2rem', fontWeight: '600' }}>{instructions.pass_score} Points</p>
                </div>
              </div>
              <div>
                <h3>Instructions:</h3>
                <ul style={{ paddingLeft: '1.25rem', marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <li>You must complete the test within the allocated time.</li>
                  <li>Draft answers are saved automatically as you progress.</li>
                  <li>Coding questions will be tested against automatic test suites.</li>
                  <li>Essay questions are reviewed manually after submission.</li>
                  <li>Do not close or reload the browser.</li>
                </ul>
              </div>
              <button className="btn-primary" style={{ alignSelf: 'flex-start', marginTop: '1rem' }} onClick={startTest}>
                Start Assessment
              </button>
            </>
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Fetching instructions...</div>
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
              {Object.entries(currentQuestion.options).map(([key, val]) => (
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
                <EssayCharWheel
                  current={String(answers[currentQuestion.id] || '').length}
                  max={500}
                />
              </div>
            </div>
          ) : (
            <div style={{ marginTop: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Your Code Implementation:</label>
              <PythonCodeEditor
                value={answers[currentQuestion.id] || ''}
                onChange={(value) => handleChangeCoding(currentQuestion.id, value)}
                minHeight="240px"
                token={token}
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

  if (step === 'completed') {
    return <ResultsView submissionId={submissionId} />;
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '500px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h2 style={{ color: 'var(--danger)' }}>Assessment Error</h2>
        <p>{error || 'An error occurred during assessment.'}</p>
        <a href="/" className="btn-primary" style={{ alignSelf: 'center', marginTop: '1rem' }}>Go Home</a>
      </div>
    </div>
  );
}

function EssayCharWheel({ current, max }) {
  const size = 34;
  const stroke = 3.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.min(1, current / max) : 0;
  const dash = circumference * (1 - pct);
  const nearFull = pct >= 0.8;
  const full = pct >= 1;

  return (
    <div
      title={`${current}/${max} characters`}
      style={{
        position: 'absolute',
        right: '0.6rem',
        bottom: '0.6rem',
        width: size,
        height: size,
        pointerEvents: 'none',
      }}
    >
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={full ? 'var(--danger)' : nearFull ? 'var(--accent-gradient, #e11d48)' : 'var(--success)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dash}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.6rem',
          fontWeight: 700,
          color: full ? 'var(--danger)' : 'var(--text-muted)',
        }}
      >
        {current}
      </span>
    </div>
  );
}
