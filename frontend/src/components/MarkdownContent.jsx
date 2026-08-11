import React from 'react';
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
    // Clean leading junk (e.g. ':') off the delimiter itself.
    const idx = line.indexOf('|');
    line = idx > 0 ? line.slice(idx) : line;
    const prev = out[out.length - 1];
    const next = lines[i + 1];
    if (prev !== undefined && isTableRow(prev) && !/^\s*\|/.test(prev)) {
      // Header row had stray leading chars -> strip up to first '|'.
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

export default function MarkdownContent({ content }) {
  return (
    <div className="markdown-content">
      <ReactMarkdown rehypePlugins={[rehypeRaw]} remarkPlugins={[remarkBreaks, remarkGfm]}>{normalizeMarkdown(content)}</ReactMarkdown>
    </div>
  );
}