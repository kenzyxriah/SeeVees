import React, { useState, useEffect } from 'react';

export default function LandingView({ navigate }) {
  const [tokenInput, setTokenInput] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const features = [
    {
      title: "For Employers",
      items: [
        "Create and assign assessments with varying questions type.",
        "Automatically grade coding assessments",
        "Manage a reusable Question Bank organized by category & difficulty."
      ],
      color: '#6366f1',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
      )
    },
    {
      title: "For Users",
      items: [
        "Interact with an AI draft assistant to review or practice mock tests.",
        "Access detailed performance reports & correctness analytics.",
        "Generate a shareable public profile showcasing your skills & stats."
      ],
      color: '#a855f7',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      )
    }
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev === 0 ? 1 : 0));
    }, 3500);
    return () => clearInterval(interval);
  }, []);

  const current = features[activeIndex];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2.5rem', padding: '4rem 1rem', textAlign: 'center' }}>
      <div>
        <h1 style={{ fontSize: '3.5rem', fontWeight: '800', marginBottom: '1.5rem', lineHeight: '1.2' }}>
          Evaluate Technical Talent <br />
          With Real-time <span className="gradient-text">SeeVees</span>
        </h1>
        
        <div style={{ width: '100%', maxWidth: '500px', margin: '0 auto', position: 'relative' }}>
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1rem',
            padding: '1rem 0',
            transition: 'all 0.4s ease-in-out',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.25rem' }}>
              {current.icon}
              <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>{current.title}</h3>
            </div>

            <p style={{ margin: '0 0 0.5rem', color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: 1.5 }}>
              {current.subtitle}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', width: '100%', textAlign: 'left' }}>
              {current.items.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.6rem', fontSize: '0.88rem', color: 'var(--text-main)', lineHeight: 1.4 }}>
                  <span style={{ color: current.color, fontWeight: 'bold' }}>✓</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '1rem' }}>
              {features.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    border: 'none',
                    background: activeIndex === idx ? current.color : '#d1d5db',
                    cursor: 'pointer',
                    padding: 0,
                    transition: 'all 0.2s',
                  }}
                  title={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card" style={{ width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h3>Have an Assessment Invitation?</h3>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            className="input-field"
            placeholder="Enter invitation token..."
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <button className="btn-primary" onClick={() => {
            if (tokenInput.trim()) {
              window.location.search = `?token=${tokenInput.trim()}`;
            }
          }}>
            Start
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button className="btn-primary" onClick={() => navigate('register', 'EMPLOYER')}>
          Register as Employer
        </button>
        <button className="btn-secondary" onClick={() => navigate('register', 'USER')}>
          Register as User
        </button>
      </div>
    </div>
  );
}
