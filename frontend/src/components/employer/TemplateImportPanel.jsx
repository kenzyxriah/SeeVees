import React, { useState, useEffect, useRef } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import MarkdownContent from '../MarkdownContent';

export default function TemplateImportPanel({ isOpen, onClose, onImport }) {
  const [templates, setTemplates] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [categories, setCategories] = useState([]);
  const [difficulties, setDifficulties] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [start, setStart] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [error, setError] = useState('');
  const scrollRef = useRef(null);

  const loadFilters = async () => {
    try {
      const res = await api.get('/employer/templates/filters');
      if (res.data.succeeded) {
        setCategories(res.data.entity.categories || []);
        setDifficulties(res.data.entity.difficulties || []);
      }
    } catch (e) {
      setError('Failed to load filters: ' + getErrorMessage(e));
    }
  };

  const loadTemplates = async (fromStart, reset) => {
    setLoading(true);
    try {
      let url = `/employer/templates?start=${fromStart}&limit=30`;
      if (categoryFilter !== 'all') url += `&category=${encodeURIComponent(categoryFilter)}`;
      if (difficultyFilter !== 'all') url += `&difficulty=${encodeURIComponent(difficultyFilter)}`;
      if (search.trim()) url += `&search=${encodeURIComponent(search.trim())}`;
      const res = await api.get(url);
      if (res.data.succeeded) {
        const items = res.data.entity.items || [];
        setTemplates(prev => reset ? items : [...prev, ...items]);
        setTotalCount(res.data.entity.total_count);
        setStart(fromStart);
        setHasMore(fromStart + items.length < res.data.entity.total_count);
      } else {
        setError(res.data.message);
      }
    } catch (e) {
      setError('Failed to load question templates: ' + getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSelectedIds(new Set());
    setSearch('');
    loadFilters();
    loadTemplates(0, true);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    loadTemplates(0, true);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter, difficultyFilter]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => loadTemplates(0, true), 100);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [categoryFilter, difficultyFilter, isOpen]);

  if (!isOpen) return null;

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds(prev => {
      if (prev.size === templates.length) return new Set();
      return new Set(templates.map(t => t.id));
    });
  };

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 5) {
      if (hasMore && !loading) loadTemplates(start + 30, false);
    }
  };

  const handleImport = () => {
    const chosen = templates.filter(t => selectedIds.has(t.id));
    if (chosen.length === 0) return;
    const baseId = Date.now();
    onImport(chosen.map((t, idx) => ({
      id: baseId + idx,
      type: t.type,
      content: t.content,
      correct_answer: t.correct_answer,
      points: t.points,
      options: t.options || null,
      test_cases: t.test_cases || null,
    })));
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1100,
      display: 'flex',
    }}>
      <div style={{
        width: '440px',
        maxWidth: '90vw',
        height: '100%',
        background: '#ffffff',
        borderRight: '1px solid var(--glass-border)',
        boxShadow: '4px 0 25px rgba(0, 0, 0, 0.08)',
        display: 'flex',
        flexDirection: 'column',
        animation: 'slideInLeft 0.2s ease-out'
      }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Import from Question Bank</h3>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{totalCount} template(s) available</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
        </div>

        <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <input
            className="input-field"
            type="text"
            placeholder="Search templates by title or content..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ fontSize: '0.9rem' }}
          />
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: 600 }}>Filter by Category</label>
              <select
                className="input-field"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{ fontSize: '0.85rem' }}
              >
                <option value="all">All Categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: 600 }}>Filter by Difficulty</label>
              <select
                className="input-field"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                style={{ fontSize: '0.85rem' }}
              >
                <option value="all">All Difficulties</option>
                {difficulties.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>
          {error && <div style={{ color: 'var(--danger)', fontSize: '0.82rem' }}>{error}</div>}
        </div>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
        >
          {loading && templates.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>Loading templates...</div>
          ) : templates.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0', fontSize: '0.9rem' }}>
              No question templates found. Save a question to your bank first.
            </div>
          ) : (
            <>
              <button
                type="button"
                className="btn-secondary"
                style={{ alignSelf: 'flex-start', padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                onClick={toggleSelectAll}
              >
                {selectedIds.size === templates.length ? 'Deselect all' : 'Select all'}
              </button>
              {templates.map((t) => {
                const isSelected = selectedIds.has(t.id);
                return (
                  <div
                    key={t.id}
                    onClick={() => toggleSelect(t.id)}
                    style={{
                      cursor: 'pointer',
                      border: `1px solid ${isSelected ? 'rgba(99,102,241,0.5)' : 'var(--glass-border)'}`,
                      background: isSelected ? 'rgba(99,102,241,0.06)' : 'rgba(255,255,255,0.03)',
                      borderRadius: '8px',
                      padding: '0.75rem 0.9rem',
                      display: 'flex',
                      gap: '0.75rem',
                      alignItems: 'flex-start',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(t.id)}
                      onClick={(e) => e.stopPropagation()}
                      style={{ accentColor: 'var(--primary)', width: '16px', height: '16px', marginTop: '2px', flexShrink: 0, cursor: 'pointer' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.25rem' }}>{t.title}</div>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                        <span className="badge badge-success" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>{t.category}</span>
                        <span className="badge" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>{t.difficulty}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{t.type} · {t.points} pts</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', maxHeight: '4.5rem', overflow: 'hidden' }}>
                        <MarkdownContent content={t.content} />
                      </div>
                    </div>
                  </div>
                );
              })}
              {loading && <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '0.75rem', fontSize: '0.85rem' }}>Loading more...</div>}
            </>
          )}
        </div>

        <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--glass-border)', display: 'flex', gap: '0.75rem' }}>
          <button type="button" className="btn-secondary" style={{ flex: 1, fontSize: '0.9rem' }} onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn-primary"
            style={{ flex: 2, fontSize: '0.9rem' }}
            disabled={selectedIds.size === 0}
            onClick={handleImport}
          >
            Import Selected ({selectedIds.size})
          </button>
        </div>
      </div>
      <div
        style={{ flex: 1, background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(2px)' }}
        onClick={onClose}
      />
    </div>
  );
}
