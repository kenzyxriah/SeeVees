import React, { useState, useRef, useEffect } from 'react';
import api, { tokenStore } from '../../utils/api';
import AiDraftReviewModal from './AiDraftReviewModal';
import UserQuizView from './UserQuizView';
import MarkdownContent from '../MarkdownContent';

const formatTime = (ts) => {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function ChatWithTestsView() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState(null);
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [toast, setToast] = useState(null);
  const [activeTest, setActiveTest] = useState(null);
  const [firstName, setFirstName] = useState('');

  const streamTextRef = useRef('');
  const assistantIndexRef = useRef(-1);
  const abortRef = useRef(null);
  const messagesEndRef = useRef(null);
  const sessionTokenRef = useRef(null);
  const toastTimerRef = useRef(null);
  const draftIndexRef = useRef(-1);
  const chatTextareaRef = useRef(null);

  useEffect(() => {
    const el = chatTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (input) {
      el.style.height = `${el.scrollHeight + 2}px`;
    } else {
      el.style.height = '50px';
    }
  }, [input]);

  useEffect(() => {
    const createSession = async () => {
      try {
        const res = await api.post('/users/chat/session');
        if (res.data.succeeded) {
          sessionTokenRef.current = res.data.entity.session_token;
        }
      } catch (err) {
        console.error('Failed to create chat session', err);
      }
    };
    createSession();

    const loadProfile = async () => {
      try {
        const res = await api.get('/users/profile');
        if (res.data.succeeded && res.data.entity?.first_name) {
          setFirstName(res.data.entity.first_name);
        }
      } catch (err) {
        console.error('Failed to load profile', err);
      }
    };
    loadProfile();

    return () => {
      if (abortRef.current) abortRef.current.abort();
      clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const openDraftModal = (draftData, idx = -1) => {
    draftIndexRef.current = idx;
    setDraft(draftData);
    setShowDraftModal(true);
  };

  const handleDraftCreated = (entity) => {
    setShowDraftModal(false);
    const idx = draftIndexRef.current;
    if (idx >= 0) {
      setMessages((prev) => prev.map((m, i) => (i === idx ? { ...m, saved: true, createdTest: entity } : m)));
    }
    setToast(`Test "${entity.title}" created successfully!`);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  };

  const insertDraftItem = (result) => {
    const idx = assistantIndexRef.current;
    if (idx < 0) return;
    setMessages((prev) => {
      const next = [...prev];
      next.splice(idx, 0, { role: 'draft', draft: null });
      return next;
    });
    assistantIndexRef.current += 1;
    setTimeout(() => {
      setMessages((prev) => prev.map((m, i) => (i === idx ? { ...m, draft: result } : m)));
    }, 600);
  };

  const sendMessage = async (text) => {
    const prompt = (text ?? input).trim();
    if (!prompt || loading) return;
    setInput('');

    const userMessage = { role: 'user', content: prompt };
    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);

    const token = sessionTokenRef.current;
    if (!token) {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Could not start a chat session. Please refresh and try again.' }]);
      setLoading(false);
      return;
    }

    try {
      const controller = new AbortController();
      abortRef.current = controller;

      const response = await fetch('/api/v1/users/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenStore.getToken()}`,
        },
        body: JSON.stringify({ session_token: token, user_prompt: prompt }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const errorBody = await response.text().catch(() => '');
        throw new Error(errorBody || `Request failed with status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let hasText = false;

      setMessages((prev) => [...prev, { role: 'assistant', content: '', timestamp: Date.now() }]);
      assistantIndexRef.current = messages.length + 1;

      const updateAssistant = (chunk, hasNewline) => {
        streamTextRef.current += chunk + (hasNewline ? '\n\n' : '');
        hasText = true;
        const idx = assistantIndexRef.current;
        const text = streamTextRef.current;
        setMessages((prev) => prev.map((m, i) => (i === idx ? { ...m, content: text } : m)));
      };

      const processSegment = (segment, hasNewline) => {
        if (segment.startsWith('data: ')) {
          const jsonStr = segment.slice(6).trim();
          try {
            const parsed = JSON.parse(jsonStr);
            const fnName = (parsed.tool || '').toString().toLowerCase();
            if (fnName.includes('draft') && parsed.result) {
              insertDraftItem(parsed.result);
            }
          } catch (e) {
            console.warn('Failed to parse data event', jsonStr, e);
          }
        } else if (segment || hasNewline) {
          updateAssistant(segment, hasNewline);
        }
      };

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sepIndex;
        while ((sepIndex = buffer.indexOf('\n\n')) !== -1) {
          const segment = buffer.slice(0, sepIndex);
          buffer = buffer.slice(sepIndex + 2);
          processSegment(segment, true);
        }
      }
      if (buffer) processSegment(buffer, false);

      if (!hasText) {
        setMessages((prev) => prev.map((m, i) => (i === assistantIndexRef.current ? { ...m, content: '' } : m)));
      }
      streamTextRef.current = '';
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Chat streaming failed', err);
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: 'Sorry, something went wrong while getting a response. Please try again.' },
        ]);
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const inputBox = (
    <div style={{ position: 'relative' }}>
      <textarea
        ref={chatTextareaRef}
        className="input-field"
        placeholder="Ask the AI to draft a test..."
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={loading}
        rows={1}
        style={{
          width: '100%',
          resize: 'none',
          padding: '0.85rem 3.6rem 0.85rem 1.1rem',
          borderRadius: '18px',
          fontSize: '0.95rem',
          lineHeight: '1.5',
          overflow: 'hidden',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          minHeight: '50px',
        }}
      />
      <button
        type="button"
        disabled={loading || !input.trim()}
        onClick={() => sendMessage()}
        title="Send"
        style={{
          position: 'absolute',
          right: '0.75rem',
          bottom: '0.65rem',
          width: '30px',
          height: '30px',
          borderRadius: '50%',
          background: 'var(--primary-gradient)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: 'none',
          cursor: input.trim() && !loading ? 'pointer' : 'default',
          opacity: input.trim() && !loading ? 1 : 0.45,
          transition: 'opacity 0.2s, transform 0.2s',
          boxShadow: '0 3px 8px rgba(99, 102, 241, 0.35)',
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="19" x2="12" y2="5"/>
          <polyline points="5 12 12 5 19 12"/>
        </svg>
      </button>
    </div>
  );

  if (activeTest) {
    return (
      <div style={{ height: 'calc(100vh - 8.5rem)' }}>
        <UserQuizView test={activeTest} onExit={() => setActiveTest(null)} sessionToken={sessionTokenRef.current} />
      </div>
    );
  }

  return (
    <div style={{
      height: 'calc(100vh - 8.5rem)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {toast && (
        <div style={{
          position: 'fixed',
          top: '1rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 100,
          background: 'var(--success)',
          color: '#ffffff',
          padding: '0.6rem 1.2rem',
          borderRadius: '10px',
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.18)',
          fontSize: '0.9rem',
          fontWeight: 600,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}>
          {toast}
        </div>
      )}

      {messages.length === 0 ? (
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.75rem',
          padding: '1rem',
        }}>
          <div style={{
            fontSize: '2.75rem',
            fontWeight: 800,
            background: 'var(--primary-gradient)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            opacity: 0.35,
          }}>
            Hello, {firstName || 'there'}
          </div>
          <div style={{ width: '100%', maxWidth: '560px' }}>
            {inputBox}
          </div>
        </div>
      ) : (
        <>
          <div className="no-scrollbar" style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.25rem 1.5rem',
          }}>
            {messages.map((m, i) => {
              if (m.role === 'user') {
                return (
                  <div key={i} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div style={{
                      maxWidth: '70%',
                      padding: '0.45rem 0.9rem',
                      borderRadius: '14px',
                      borderBottomRightRadius: '4px',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      fontSize: '0.9rem',
                      lineHeight: 1.45,
                      background: 'var(--primary-gradient)',
                      color: '#ffffff',
                    }}>
                      {m.content}
                    </div>
                  </div>
                );
              }

              if (m.role === 'draft') {
                return (
                  <div key={i} className="chat-msg-row" style={{ display: 'flex', justifyContent: 'flex-start', maxWidth: '100%' }}>
                    <div className="flat-card" style={{
                      margin: 0,
                      padding: '1rem 1.25rem',
                      borderLeft: '4px solid var(--primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem',
                    }}>
                      {!m.draft ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                          <span className="loader" style={{ width: '18px', height: '18px', borderWidth: '2px' }} />
                          Drafting your test...
                        </div>
                      ) : (
                        <>
                          <div style={{ fontWeight: 700, fontSize: '1rem' }}>{m.draft.test_title || 'Test Draft'}</div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            {m.saved
                              ? 'Test created — ready to take'
                              : `${(m.draft.generated_questions || []).length} questions ready for review`}
                          </div>
                          <div>
                            {m.saved && m.createdTest ? (
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={() => setActiveTest(m.createdTest)}
                                style={{ padding: '0.5rem 1.1rem', fontSize: '0.85rem' }}
                              >
                                Take Test
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={() => openDraftModal(m.draft, i)}
                                style={{ padding: '0.5rem 1.1rem', fontSize: '0.85rem' }}
                              >
                                Review Draft
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div key={i} className="chat-msg-row" style={{ display: 'flex', justifyContent: 'flex-start', maxWidth: '100%', width: '100%' }}>
                  <div style={{ width: '100%' }}>
                    <div style={{
                      fontSize: '0.95rem',
                      lineHeight: 1.65,
                      wordBreak: 'break-word',
                      color: 'var(--text-main)',
                    }}>
                      {m.content ? (
                        <MarkdownContent
                          content={m.content}
                          onContentChange={(newContent) => {
                            setMessages((prev) => prev.map((msg, idx) => idx === i ? { ...msg, content: newContent } : msg));
                          }}
                          readOnly={loading}
                        />
                      ) : (
                        <span className="loader" style={{ width: '16px', height: '16px', borderWidth: '2px' }} />
                      )}
                    </div>
                    {m.timestamp && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                        {formatTime(m.timestamp)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <div style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid var(--glass-border)',
          }}>
            {inputBox}
          </div>
        </>
      )}

      <AiDraftReviewModal
        isOpen={showDraftModal}
        draft={draft}
        onClose={() => setShowDraftModal(false)}
        onCreated={handleDraftCreated}
        defaultDuration={draft?.duration_minutes ?? 30}
        defaultPassScore={draft?.pass_score ?? 10}
      />
    </div>
  );
}
