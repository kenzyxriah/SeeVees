import React, { useState, useEffect } from 'react';
import ConfirmModal from './ConfirmModal';
import { downloadFile, parseBlobError } from '../utils/download';

export default function PreformattedTextBlock({ language, content, onContentChange, readOnly: parentReadOnly }) {
  const [editMode, setEditMode] = useState(false);
  const [localVal, setLocalVal] = useState(content);
  const [copied, setCopied] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!editMode) {
      setLocalVal(content);
    }
  }, [content, editMode]);

  useEffect(() => {
    if (!showDropdown) return;
    const handleClose = () => setShowDropdown(false);
    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, [showDropdown]);

  const handleChange = (val) => {
    setLocalVal(val);
    if (onContentChange) {
      onContentChange(val);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(localVal);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const triggerDownload = async (fileType) => {
    setShowDropdown(false);
    try {
      await downloadFile('/users/download', {
        content: localVal,
        type: fileType
      }, fileType);
    } catch (err) {
      const errMsg = await parseBlobError(err);
      setErrorMessage(errMsg);
      setShowErrorModal(true);
    }
  };

  const handleDownload = () => {
    const element = document.createElement("a");
    const file = new Blob([localVal], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `document.${language || 'txt'}`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div style={{
      margin: '0.75rem 0',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      overflow: 'hidden',
      background: '#f6f8fa',
      color: '#0f172a',
      textAlign: 'left',
    }} className="custom-text-block">
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: '#cbd5e1',
        padding: '0.4rem 0.8rem',
        color: '#334155',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '0.8rem',
        borderBottom: '1px solid #e2e8f0',
      }}>
        <div>
          {onContentChange && !parentReadOnly && (
            <button
              onClick={() => setEditMode(!editMode)}
              style={{
                background: editMode ? 'var(--primary, #6366f1)' : '#ffffff',
                color: editMode ? '#ffffff' : '#334155',
                border: '1px solid rgba(0, 0, 0, 0.15)',
                padding: '0.25rem 0.75rem',
                borderRadius: '20px',
                cursor: 'pointer',
                fontSize: '0.75rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
              }}
            >
              {editMode ? (
                <>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '4px' }}>
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Done
                </>
              ) : (
                <>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '4px' }}>
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                  Edit
                </>
              )}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <button
            onClick={handleCopy}
            title="Copy to clipboard"
            style={{
              background: 'none',
              border: 'none',
              color: copied ? '#10b981' : '#475569',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '2px',
            }}
          >
            {copied ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            )}
          </button>

          {language === 'md' ? (
            <div style={{ position: 'relative' }}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDropdown(!showDropdown);
                }}
                title="Download options"
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#475569',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px',
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </button>
              {showDropdown && (
                <div 
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    top: '100%',
                    right: 0,
                    marginTop: '0.4rem',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '6px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    zIndex: 10,
                    minWidth: '100px',
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '0.25rem 0',
                  }}
                >
                  <button
                    onClick={() => triggerDownload('pdf')}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '0.5rem 0.8rem',
                      textAlign: 'left',
                      width: '100%',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      color: '#334155',
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#f1f5f9'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="red" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                    PDF
                  </button>
                  <button
                    onClick={() => triggerDownload('docx')}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '0.5rem 0.8rem',
                      textAlign: 'left',
                      width: '100%',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      color: '#334155',
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#f1f5f9'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="blue" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                    Word
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={handleDownload}
              title="Download document"
              style={{
                background: 'none',
                border: 'none',
                color: '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '2px',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: '1rem', overflowX: 'auto' }}>
        {editMode ? (
          <textarea
            value={localVal || ''}
            onChange={(e) => handleChange(e.target.value)}
            style={{
              width: '100%',
              minHeight: '150px',
              background: 'none',
              color: 'inherit',
              fontFamily: "Consolas, 'Courier New', monospace",
              fontSize: '0.85rem',
              lineHeight: '1.5',
              border: 'none',
              outline: 'none',
              resize: 'vertical',
              padding: 0,
              margin: 0,
            }}
          />
        ) : (
          <pre style={{ margin: 0, padding: 0, background: 'none', border: 'none', borderRadius: 0, overflow: 'visible' }}>
            <code style={{ background: 'none', padding: 0, color: 'inherit' }}>
              {localVal}
            </code>
          </pre>
        )}
      </div>
      <ConfirmModal
        isOpen={showErrorModal}
        title="Download Error"
        message={errorMessage}
        onConfirm={() => setShowErrorModal(false)}
        showCancel={false}
        confirmText="OK"
      />
    </div>
  );
}
