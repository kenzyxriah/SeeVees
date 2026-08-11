import React, { useState } from 'react';

export default function LandingView({ navigate }) {
  const [tokenInput, setTokenInput] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3rem', padding: '4rem 1rem', textAlign: 'center' }}>
      <div>
        <h1 style={{ fontSize: '3.5rem', fontWeight: '800', marginBottom: '1.5rem', lineHeight: '1.2' }}>
          Evaluate Technical Talent <br />
          With Real-time <span className="gradient-text">SeeVees</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.2rem', maxWidth: '600px', margin: '0 auto' }}>
          Create assessments, assign them to candidates, and grade coding submissions automatically.
        </p>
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
