import React, { useState } from 'react';

export default function LandingView({ navigate }) {
  const [tokenInput, setTokenInput] = useState('');

  const handleTokenStart = () => {
    if (tokenInput.trim()) {
      window.location.search = `?token=${tokenInput.trim()}`;
    }
  };

  return (
    <div className="sv-landing">
      <style>{`
        .sv-landing {
          display: flex;
          flex-direction: column;
          gap: 2.5rem;
          padding: 5rem 0 3rem;
        }
        .sv-hero {
          text-align: center;
          max-width: 760px;
          margin: 0 auto;
        }
        .sv-hero-title {
          font-size: 2.75rem;
          font-weight: 800;
          line-height: 1.15;
          letter-spacing: -1px;
          color: var(--text-main);
          margin-bottom: 0;
        }
        .sv-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1.5rem;
        }
        @media (max-width: 1024px) {
          .sv-grid { grid-template-columns: 1fr; }
          .sv-hero-title { font-size: 2.1rem; }
        }
        .sv-frame {
          background: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 20px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          min-height: 480px;
          transition: transform 0.3s ease, box-shadow 0.3s ease;
        }
        .sv-frame:hover {
          transform: translateY(-6px);
          box-shadow: 0 20px 30px -10px rgba(99, 102, 241, 0.25);
        }
        .sv-frame-nav {
          padding: 0.85rem 1.25rem;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: #fafafa;
        }
        .sv-frame-brand {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-weight: 700;
          font-size: 0.95rem;
          color: var(--text-main);
        }
        .sv-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #6366f1;
        }
        .sv-pill {
          font-size: 0.68rem;
          font-weight: 700;
          color: #4338ca;
          background: #eef2ff;
          padding: 0.2rem 0.6rem;
          border-radius: 999px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .sv-pill.green { color: #065f46; background: #d1fae5; }
        .sv-frame-body {
          padding: 1.5rem;
          flex: 1;
          display: flex;
          flex-direction: column;
        }
        .sv-value {
          background: #1e1b4b;
          background-image: radial-gradient(circle at top right, rgba(129, 140, 248, 0.25), transparent 70%);
          color: #ffffff;
          border-radius: 16px;
          padding: 1.75rem 1.5rem;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          flex: 1;
        }
        .sv-value-tag {
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 1.2px;
          text-transform: uppercase;
          color: #818cf8;
          margin-bottom: 2rem;
        }
        .sv-value-title {
          font-size: 1.55rem;
          font-weight: 800;
          line-height: 1.2;
          margin-bottom: 1.25rem;
          color: #ffffff;
        }
        .sv-value-title span {
          color: #a5b4fc;
          text-decoration: underline;
          text-decoration-color: #6366f1;
          text-underline-offset: 4px;
        }
        .sv-value-features {
          list-style: none;
          display: flex;
          flex-direction: column;
          gap: 0.6rem;
          margin-bottom: 1.5rem;
        }
        .sv-value-features li {
          font-size: 0.8rem;
          color: #e0e7ff;
          display: flex;
          align-items: center;
          gap: 0.6rem;
        }
        .sv-check {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.15);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.6rem;
          color: #a5b4fc;
          flex-shrink: 0;
        }
        .sv-heading {
          font-size: 1.3rem;
          font-weight: 800;
          color: var(--text-main);
          margin-bottom: 0.35rem;
        }
        .sv-desc {
          font-size: 0.82rem;
          color: var(--text-muted);
          margin-bottom: 1.25rem;
          line-height: 1.5;
        }
        .sv-label {
          display: block;
          font-size: 0.68rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #64748b;
          margin-bottom: 0.5rem;
        }
        .sv-readonly-input {
          width: 100%;
          padding: 0.75rem 0.85rem;
          font-size: 0.8rem;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          background: #faf9f6;
          color: var(--text-main);
          margin-bottom: 1.1rem;
        }
        .sv-format {
          padding: 0.75rem 0.85rem;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          background: #ffffff;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.75rem;
          margin-bottom: 0.6rem;
        }
        .sv-format.active {
          border-color: #6366f1;
          background: #eef2ff;
        }
        .sv-format-title {
          font-weight: 700;
          font-size: 0.82rem;
          color: var(--text-main);
        }
        .sv-format-sub {
          font-size: 0.7rem;
          color: #64748b;
        }
        .sv-badge {
          font-size: 0.66rem;
          font-weight: 600;
          padding: 0.15rem 0.5rem;
          border-radius: 4px;
          background: #f1f5f9;
          color: #64748b;
          white-space: nowrap;
        }
        .sv-format.active .sv-badge {
          background: #6366f1;
          color: #ffffff;
        }
        .sv-meta {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1rem;
        }
        .sv-progress {
          font-size: 0.72rem;
          font-weight: 700;
          color: #6366f1;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .sv-timer {
          font-size: 0.72rem;
          font-weight: 700;
          color: #b45309;
          background: #fef3c7;
          padding: 0.2rem 0.6rem;
          border-radius: 999px;
        }
        .sv-question {
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          padding: 1.1rem;
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--text-main);
          line-height: 1.45;
          margin-bottom: 1rem;
          background: #ffffff;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.04);
        }
        .sv-choice {
          padding: 0.7rem 0.9rem;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          font-size: 0.8rem;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 0.7rem;
          background: #ffffff;
          color: var(--text-main);
          margin-bottom: 0.5rem;
        }
        .sv-choice.selected {
          border-color: #6366f1;
          background: #eef2ff;
          font-weight: 700;
          color: #4338ca;
        }
        .sv-choice.correct {
          border-color: #10b981;
          background: #d1fae5;
          color: #065f46;
          font-weight: 700;
        }
        .sv-letter {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          border: 1px solid #e5e7eb;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.68rem;
          font-weight: 700;
          flex-shrink: 0;
        }
        .sv-choice.selected .sv-letter {
          background: #6366f1;
          color: #ffffff;
          border-color: #6366f1;
        }
        .sv-choice.correct .sv-letter {
          background: #10b981;
          color: #ffffff;
          border-color: #10b981;
        }
        .sv-token-wrap {
          width: 100%;
          max-width: 500px;
          margin: 0 auto;
          background: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 16px;
          padding: 1.75rem;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);
          display: flex;
          flex-direction: column;
          gap: 1rem;
          text-align: center;
        }
        .sv-token-title {
          font-size: 1.15rem;
          font-weight: 800;
          color: #1e3a8a;
          margin: 0;
        }
        .sv-token-row {
          display: flex;
          gap: 0.5rem;
        }
        .sv-token-row .input-field {
          flex: 1;
        }
        .sv-register-row {
          display: flex;
          gap: 1rem;
          justify-content: center;
          flex-wrap: wrap;
        }
      `}</style>

      <div className="sv-hero">
        <h1 className="sv-hero-title">
          Evaluate Technical Talent<br />
          With Real-time <span className="gradient-text">SeeVees</span>
        </h1>
        <p style={{ fontSize: '1rem', color: 'var(--text-muted)', maxWidth: '620px', margin: '1rem auto 0', lineHeight: 1.6 }}>
          Create and manage assessments as an employer, or take them as a user and turn practice into verified, shareable proof — all in one place.
        </p>
      </div>

      <div className="sv-register-row">
        <button className="btn-primary" onClick={() => navigate('register', 'EMPLOYER')}>
          Register as Employer
        </button>
        <button className="btn-secondary" onClick={() => navigate('register', 'USER')}>
          Register as User
        </button>
      </div>

      <div className="sv-grid">
        <div className="sv-frame">
          <div className="sv-frame-body">
            <div className="sv-value">
              <div>
                <div className="sv-value-tag">Real-Time Evaluation</div>
                <h2 className="sv-value-title">
                  That unverified CV isn't <span>enough</span>. We turn practice into real proof.
                </h2>
                <ul className="sv-value-features">
                  <li><span className="sv-check">✓</span> AI-drafted quizzes in seconds</li>
                  <li><span className="sv-check">✓</span> Manage a reusable Question Bank</li>
                  <li><span className="sv-check">✓</span> Automatically grade assessments</li>
                  <li><span className="sv-check">✓</span> Real-time performance profiles</li>
                </ul>
              </div>
              <button className="btn-primary" style={{ width: '100%', background: '#ffffff', color: '#4338ca' }} onClick={() => navigate('login')}>
                Create an assessment
              </button>
            </div>
          </div>
        </div>

        <div className="sv-frame">
          <div className="sv-frame-body">
            <h2 className="sv-heading">Draft with AI in seconds.</h2>
            <p className="sv-desc">
              Type a prompt or import from your reusable Question Bank. SeeVees structures the test for you.
            </p>
            <label className="sv-label">Describe the quiz you want</label>
            <input className="sv-readonly-input" value="Python dictionaries, data structures & database architecture" readOnly />
            <label className="sv-label">Question formats</label>
            <div className="sv-format active">
              <div>
                <div className="sv-format-title">Mixed assessment</div>
                <div className="sv-format-sub">MCQ + Python coding + Essay</div>
              </div>
              <span className="sv-badge">AI auto-graded</span>
            </div>
            <div className="sv-format">
              <div>
                <div className="sv-format-title">Python coding only</div>
                <div className="sv-format-sub">Executed against test inputs</div>
              </div>
              <span className="sv-badge">Auto</span>
            </div>
            <div className="sv-format">
              <div>
                <div className="sv-format-title">MCQ theory</div>
                <div className="sv-format-sub">Quick knowledge validation</div>
              </div>
              <span className="sv-badge">Instant</span>
            </div>
            <button className="btn-primary" style={{ width: '100%', marginTop: 'auto' }} onClick={() => navigate('login')}>
              Generate draft with AI
            </button>
          </div>
        </div>

        <div className="sv-frame">
          <div className="sv-frame-body">
            <div className="sv-meta">
              <span className="sv-progress">Question 1 of 10</span>
              <span className="sv-timer">29:54</span>
            </div>
            <div className="sv-question">
              Which normal form eliminates transitive functional dependencies in database design?
            </div>
            <div className="sv-choice">
              <span className="sv-letter">A</span> First Normal Form (1NF)
            </div>
            <div className="sv-choice">
              <span className="sv-letter">B</span> Second Normal Form (2NF)
            </div>
            <div className="sv-choice selected">
              <span className="sv-letter">C</span> Third Normal Form (3NF)
            </div>
            <div className="sv-choice correct">
              <span className="sv-letter">D</span> Boyce-Codd Normal Form (BCNF)
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', paddingTop: '1rem' }}>
              <button className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.78rem' }}>Previous</button>
              <button className="btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.78rem' }}>Next</button>
            </div>
          </div>
        </div>
      </div>

      <div className="sv-token-wrap">
        <h3 className="sv-token-title">Have an Assessment Invitation?</h3>
        <div className="sv-token-row">
          <input
            className="input-field"
            placeholder="Enter invitation token..."
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <button className="btn-primary" onClick={handleTokenStart}>
            Start
          </button>
        </div>
      </div>
    </div>
  );
}
