import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import PreformattedTextBlock from './PreformattedTextBlock';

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