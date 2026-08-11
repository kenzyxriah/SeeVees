import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';

// Models sometimes emit tables remark-gfm won't parse:
// - a delimiter row first (no header row) -> inject a placeholder header
// - a stray char (e.g. ':') before the header row -> strip leading junk
// These keep the table rendering as a real table instead of raw pipe text.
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
  const cleaned = src
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(b|strong)>/gi, '**')
    .replace(/<\/?(i|em)>/gi, '*');
  const lines = cleaned.split('\n');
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
      // Delimiter-first table -> inject a placeholder header row.
      const cols = (line.match(/\|/g) || []).length - 1;
      out.push('|' + Array(Math.max(1, cols)).fill(' ').join('|') + '|');
    }
    out.push(line);
  }
  // Guarantee a blank line after a table: remark-gfm otherwise swallows the
  // following paragraph into a single-cell row (first column) of the table.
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
      <ReactMarkdown remarkPlugins={[remarkBreaks, remarkGfm]}>{normalizeMarkdown(content)}</ReactMarkdown>
    </div>
  );
}