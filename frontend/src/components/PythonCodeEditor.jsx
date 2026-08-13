import React, { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { indentUnit } from '@codemirror/language';
import { linter, lintGutter } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import api from '../utils/api';

const createPythonLinter = (token, sessionToken) =>
  linter(
    async (view) => {
      const code = view.state.doc.toString();
      if (!code.trim() || !token) return [];
      try {
        const res = await api.post('/validation/python-lint', { code, token, session_token: sessionToken }, { timeout: 10000 });
        const diagnostics = (res.data?.entity?.diagnostics) || [];
        return diagnostics.map((d) => {
          const line = view.state.doc.line(d.line || 1);
          const endLine = view.state.doc.line(d.endLine || d.line || 1);
          return {
            from: line.from + (d.col || 0),
            to: endLine.from + (d.endCol || d.col || 0),
            severity: d.severity === 'error' ? 'error' : 'warning',
            message: d.message,
          };
        });
      } catch {
        return [];
      }
    },
    { delay: 400 }
  );

const baseExtensions = [python(), indentUnit.of('    '), lintGutter()];

export default function PythonCodeEditor({ value, onChange, readOnly = false, minHeight = '140px', token, sessionToken, onFocus, onBlur }) {
  const extensions = useMemo(
    () => [
      ...baseExtensions,
      createPythonLinter(token, sessionToken),
      readOnly ? EditorState.readOnly.of(true) : EditorState.readOnly.of(false),
      readOnly ? EditorView.editable.of(false) : EditorView.editable.of(true),
    ],
    [readOnly, token, sessionToken]
  );

  return (
    <div style={{ border: '1px solid var(--glass-border)', borderRadius: '8px', overflow: 'hidden', background: '#1e1e1e' }}>
      <CodeMirror
        value={value || ''}
        onChange={onChange}
        theme={oneDark}
        extensions={extensions}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          highlightActiveLine: !readOnly,
          highlightSelectionMatches: !readOnly,
        }}
        indentWithTab
        minHeight={minHeight}
        style={{ fontSize: '0.9rem' }}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </div>
  );
}