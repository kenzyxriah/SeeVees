import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';

function defaultTitleFromContent(content) {
  const plain = (content || '').replace(/[#*`>_\-()!]/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.length > 60 ? plain.slice(0, 60).trimEnd() + '…' : plain;
}

export default function AddToBankModal({ isOpen, question, onClose, onSaved }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newDifficulty, setNewDifficulty] = useState('');
  const [categories, setCategories] = useState([]);
  const [difficulties, setDifficulties] = useState([]);
  const [loadingFilters, setLoadingFilters] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTitle(defaultTitleFromContent(question?.content));
    setCategory('');
    setDifficulty('');
    setNewCategory('');
    setNewDifficulty('');
    setError('');
    const loadFilters = async () => {
      setLoadingFilters(true);
      try {
        const res = await api.get('/employer/templates/filters');
        if (res.data.succeeded) {
          setCategories(res.data.entity.categories || []);
          setDifficulties(res.data.entity.difficulties || []);
        } else {
          setError(res.data.message);
        }
      } catch (e) {
        setError('Failed to load categories and difficulties: ' + getErrorMessage(e));
      } finally {
        setLoadingFilters(false);
      }
    };
    loadFilters();
  }, [isOpen, question]);

  if (!isOpen || !question) return null;

  const resolvedCategory = category === '__new__' ? newCategory.trim() : category;
  const resolvedDifficulty = difficulty === '__new__' ? newDifficulty.trim() : difficulty;

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) { setError('Please enter a title for the question template.'); return; }
    if (!resolvedCategory) { setError('Please choose or create a category before saving.'); return; }
    if (!resolvedDifficulty) { setError('Please choose or create a difficulty before saving.'); return; }
    setSaving(true);
    try {
      const payload = {
        type: question.type,
        title: title.trim(),
        category: resolvedCategory,
        difficulty: resolvedDifficulty,
        content: question.content,
        options: question.options || null,
        test_cases: question.test_cases || null,
        correct_answer: (typeof question.correct_answer === 'string' && question.correct_answer.trim() === '') ? null : question.correct_answer,
        points: parseInt(question.points) || 1,
      };
      const res = await api.post('/employer/templates', payload);
      if (res.data.succeeded) {
        onSaved(`Question saved to your question bank under '${resolvedCategory}' (${resolvedDifficulty}).`);
      } else {
        setError(res.data.message);
      }
    } catch (err) {
      setError('Failed to save to question bank: ' + getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(15, 23, 42, 0.4)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1200,
      padding: '1rem'
    }}>
      <form onSubmit={handleSave} className="flat-card" style={{
        maxWidth: '480px',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        animation: 'modalSlideUp 0.2s ease-out',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>Add to Question Bank</h3>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
        </div>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          This question will be stored as a reusable template. It will not be attached to any quiz until you import it.
        </p>
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</div>}

        <div>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.9rem', fontWeight: 600 }}>Template Title</label>
          <input className="input-field" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.9rem', fontWeight: 600 }}>Category</label>
            {loadingFilters ? (
              <div className="input-field" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading categories...</div>
            ) : (
              <select className="input-field" required value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Select category...</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__new__">＋ Create new category...</option>
              </select>
            )}
            {category === '__new__' && (
              <input
                className="input-field"
                style={{ marginTop: '0.5rem' }}
                placeholder="New category name"
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                autoFocus
              />
            )}
            {categories.length === 0 && category !== '__new__' && (
              <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                No categories yet. Select "Create new category" to create one before saving.
              </div>
            )}
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.9rem', fontWeight: 600 }}>Difficulty</label>
            {loadingFilters ? (
              <div className="input-field" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading difficulties...</div>
            ) : (
              <select className="input-field" required value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="">Select difficulty...</option>
                {difficulties.map((d) => <option key={d} value={d}>{d}</option>)}
                <option value="__new__">＋ Create new difficulty...</option>
              </select>
            )}
            {difficulty === '__new__' && (
              <input
                className="input-field"
                style={{ marginTop: '0.5rem' }}
                placeholder="New difficulty name"
                required
                value={newDifficulty}
                onChange={(e) => setNewDifficulty(e.target.value)}
                autoFocus
              />
            )}
            {difficulties.length === 0 && difficulty !== '__new__' && (
              <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                No difficulties yet. Select "Create new difficulty" to create one before saving.
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
          <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>
            {saving ? 'Saving...' : 'Save to Bank'}
          </button>
        </div>
      </form>
    </div>
  );
}
