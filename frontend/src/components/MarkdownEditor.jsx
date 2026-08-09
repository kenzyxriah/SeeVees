import React, { useState, useRef, useEffect } from 'react';
import MarkdownContent from './MarkdownContent';

export default function MarkdownEditor({ value = '', onChange, placeholder = 'Write content...', minHeight = '160px' }) {
  const [editing, setEditing] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [editing]);

  if (editing) {
    return (
      <textarea
        ref={textareaRef}
        className="input-field"
        required
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }}
        style={{ minHeight, resize: 'vertical', fontFamily: 'var(--font-mono, monospace)', fontSize: '0.85rem' }}
      />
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