import React, { useState, useRef, useEffect } from 'react';
import MarkdownContent from './MarkdownContent';
import CharWheel from './CharWheel';

export default function MarkdownEditor({ value = '', onChange, placeholder = 'Write content...', minHeight = '160px', maxLength = null }) {
  const [editing, setEditing] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [editing]);

  if (editing) {
    return (
      <div style={{ position: 'relative' }}>
        <textarea
          ref={textareaRef}
          className="input-field"
          required
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }}
          style={{ minHeight, resize: 'vertical', fontFamily: 'var(--font-mono, monospace)', fontSize: '0.85rem' }}
        />
        {maxLength && <CharWheel current={value.length} max={maxLength} />}
      </div>
    );
  }

  return (
    <div
      className="input-field"
      onClick={() => setEditing(true)}
      title="Click to edit"
      style={{ cursor: 'text', padding: '0.5rem 0.75rem', minHeight }}
    >
      {value.trim() ? (
        <MarkdownContent content={value} />
      ) : (
        <div style={{ color: '#94a3b8', minHeight: '1.5rem' }}>{placeholder}</div>
      )}
    </div>
  );
}