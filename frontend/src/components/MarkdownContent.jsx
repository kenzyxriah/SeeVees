import React, { useState, useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

function isDelimiterRow(line) {
  const t = line.trim();
  if (!t.includes('|')) return false;
  const rest = t.replace(/\|/g, '');
  return rest.replace(/-/g, '').replace(/:/g, '').trim() === '';
}

function isTableRow(line) {
  const t = line.trim();
  if (!t.includes('|') || isDelimiterRow(t)) return false;
  return (t.match(/\|/g) || []).length >= 2;
}

function normalizeMarkdown(src) {
  if (!src) return '';
  const lines = src.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];
    if (!isDelimiterRow(line)) {
      out.push(line);
      continue;
    }
    const idx = line.indexOf('|');
    line = idx > 0 ? line.slice(idx) : line;
    const prev = out[out.length - 1];
    const next = lines[i + 1];
    if (prev !== undefined && isTableRow(prev) && !/^\s*\|/.test(prev)) {
      out[out.length - 1] = prev.slice(prev.indexOf('|'));
    } else if ((prev === undefined || !isTableRow(prev)) && next !== undefined && isTableRow(next)) {
      const cols = (line.match(/\|/g) || []).length - 1;
      out.push('|' + Array(Math.max(1, cols)).fill(' ').join('|') + '|');
    }
    out.push(line);
  }

  const result = [];
  let i = 0;
  while (i < out.length) {
    const line = out[i];
    result.push(line);
    if (isDelimiterRow(line)) {
      let j = i + 1;
      while (j < out.length && isTableRow(out[j])) {
        result.push(out[j]);
        j += 1;
      }
      if (j < out.length && out[j].trim() !== '') result.push('');
      i = j;
    } else {
      i += 1;
    }
  }
  return result.join('\n');
}

function parseMarkdownSegments(markdown) {
  if (!markdown) return [];
  const lines = markdown.split('\n');
  const segments = [];
  let currentSegment = [];
  let inCodeBlock = false;
  let codeLanguage = '';
  let nestingLevel = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.trim().match(/^```([\w-]*)/);
    if (match) {
      if (inCodeBlock) {
        if (match[1]) {
          nestingLevel++;
          currentSegment.push(line);
        } else {
          if (nestingLevel > 0) {
            nestingLevel--;
            currentSegment.push(line);
          } else {
            segments.push({
              type: 'code',
              language: codeLanguage,
              content: currentSegment.join('\n')
            });
            currentSegment = [];
            inCodeBlock = false;
          }
        }
      } else {
        if (currentSegment.length > 0) {
          segments.push({
            type: 'text',
            content: currentSegment.join('\n')
          });
        }
        currentSegment = [];
        inCodeBlock = true;
        codeLanguage = match[1] || '';
        nestingLevel = 0;
      }
    } else {
      currentSegment.push(line);
    }
  }

  if (currentSegment.length > 0) {
    segments.push({
      type: inCodeBlock ? 'code' : 'text',
      language: inCodeBlock ? codeLanguage : '',
      content: currentSegment.join('\n')
    });
  }

  return segments;
}

function reconstructMarkdown(segments) {
  return segments.map(seg => {
    if (seg.type === 'code') {
      return `\`\`\`${seg.language}\n${seg.content}\n\`\`\``;
    }
    return seg.content;
  }).join('\n');
}

function PreformattedTextBlock({ language, content, onContentChange, readOnly: parentReadOnly }) {
  const [editMode, setEditMode] = useState(false);
  const [localVal, setLocalVal] = useState(content);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!editMode) {
      setLocalVal(content);
    }
  }, [content, editMode]);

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

  const handleDownload = () => {
    if (language === 'md') {
      console.warn("Download for md is pending endpoint integration.");
    } else {
      const element = document.createElement("a");
      const file = new Blob([localVal], { type: 'text/plain' });
      element.href = URL.createObjectURL(file);
      element.download = `document.${language || 'txt'}`;
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);
    }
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
    </div>
  );
}

export default function MarkdownContent({ content, onContentChange, readOnly = false }) {
  const segments = useMemo(() => parseMarkdownSegments(content), [content]);

  if (!onContentChange) {
    return (
      <div className="markdown-content">
        <ReactMarkdown rehypePlugins={[rehypeRaw]} remarkPlugins={[remarkBreaks, remarkGfm]}>
          {normalizeMarkdown(content)}
        </ReactMarkdown>
      </div>
    );
  }

  return (
    <div className="markdown-content">
      {segments.map((seg, idx) => {
        if (seg.type === 'code') {
          return (
            <PreformattedTextBlock
              key={idx}
              language={seg.language}
              content={seg.content}
              readOnly={readOnly}
              onContentChange={(newCode) => {
                const nextSegments = [...segments];
                nextSegments[idx] = { ...seg, content: newCode };
                onContentChange(reconstructMarkdown(nextSegments));
              }}
            />
          );
        }
        return (
          <ReactMarkdown
            key={idx}
            rehypePlugins={[rehypeRaw]}
            remarkPlugins={[remarkBreaks, remarkGfm]}
          >
            {normalizeMarkdown(seg.content)}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}