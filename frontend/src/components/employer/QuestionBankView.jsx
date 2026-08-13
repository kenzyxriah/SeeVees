import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import ConfirmModal from '../ConfirmModal';
import MarkdownEditor from '../MarkdownEditor';

function LabelSelect({ label, value, options, onChange, placeholder }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>{label}</label>
      <select className="input-field" value={value} onChange={onChange} style={{ fontSize: '0.85rem' }}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function EditableLabelSelect({ label, value, options, onChange, onCreate }) {
  const [isNew, setIsNew] = useState(false);
  const [newValue, setNewValue] = useState('');

  useEffect(() => {
    if (value !== '__new__') {
      setIsNew(false);
      setNewValue('');
    }
  }, [value]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>{label}</label>
      {!isNew && (
        <select
          className="input-field"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (e.target.value === '__new__') setIsNew(true);
          }}
          style={{ fontSize: '0.85rem' }}
        >
          <option value="">Select...</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
          <option value="__new__">＋ Create new...</option>
        </select>
      )}
      {isNew && (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            className="input-field"
            placeholder={`New ${label.toLowerCase()} name`}
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            style={{ fontSize: '0.85rem' }}
            autoFocus
          />
          <button
            type="button"
            className="btn-primary"
            style={{ padding: '0.3rem 0.75rem', fontSize: '0.8rem' }}
            disabled={!newValue.trim()}
            onClick={() => { onCreate(newValue.trim()); setNewValue(''); }}
          >
            Create
          </button>
          <button type="button" className="btn-secondary" style={{ padding: '0.3rem 0.75rem', fontSize: '0.8rem' }} onClick={() => { setIsNew(false); onChange(''); }}>Cancel</button>
        </div>
      )}
    </div>
  );
}

export default function QuestionBankView() {
  const [panel, setPanel] = useState('list');
  const [templates, setTemplates] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [categories, setCategories] = useState([]);
  const [difficulties, setDifficulties] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [start, setStart] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoModal, setInfoModal] = useState({ isOpen: false, title: '', message: '' });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [renameModal, setRenameModal] = useState({ isOpen: false, value: '', saving: false, error: '' });

  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);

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
      if (categoryFilter) url += `&category=${encodeURIComponent(categoryFilter)}`;
      if (difficultyFilter) url += `&difficulty=${encodeURIComponent(difficultyFilter)}`;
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
    loadFilters();
    loadTemplates(0, true);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter, difficultyFilter]);

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      const res = await api.delete(`/employer/templates/${deleteTarget}`);
      if (res.data.succeeded) {
        setInfoModal({ isOpen: true, title: 'Deleted', message: 'Question template deleted successfully.' });
        setPanel('list');
        setSelectedTemplate(null);
        loadTemplates(0, true);
        loadFilters();
      } else {
        setInfoModal({ isOpen: true, title: 'Delete Failed', message: res.data.message });
      }
    } catch (e) {
      setInfoModal({ isOpen: true, title: 'Delete Failed', message: 'Failed to delete template: ' + getErrorMessage(e) });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const confirmDeleteCategory = async () => {
    if (!categoryFilter) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/employer/templates/categories/${encodeURIComponent(categoryFilter)}`);
      if (res.data.succeeded) {
        setCategoryFilter('');
        setInfoModal({ isOpen: true, title: 'Category Deleted', message: res.data.message });
        loadTemplates(0, true);
        loadFilters();
      } else {
        setInfoModal({ isOpen: true, title: 'Delete Failed', message: res.data.message });
      }
    } catch (e) {
      setInfoModal({ isOpen: true, title: 'Delete Failed', message: 'Failed to delete category: ' + getErrorMessage(e) });
    } finally {
      setDeleting(false);
    }
  };

  const confirmRenameCategory = async (e) => {
    e.preventDefault();
    const newCategory = renameModal.value.trim();
    if (!newCategory) { setRenameModal((m) => ({ ...m, error: 'Please enter a category name.' })); return; }
    if (newCategory === categoryFilter) { setRenameModal((m) => ({ ...m, error: 'New category name must be different from the current name.' })); return; }
    setRenameModal((m) => ({ ...m, saving: true, error: '' }));
    try {
      const res = await api.patch(`/employer/templates/categories/${encodeURIComponent(categoryFilter)}`, { new_category: newCategory });
      if (res.data.succeeded) {
        setCategoryFilter('');
        setRenameModal({ isOpen: false, value: '', saving: false, error: '' });
        setInfoModal({ isOpen: true, title: 'Category Renamed', message: res.data.message });
        loadTemplates(0, true);
        loadFilters();
      } else {
        setRenameModal((m) => ({ ...m, saving: false, error: res.data.message || 'Could not rename category.' }));
      }
    } catch (err) {
      setRenameModal((m) => ({ ...m, saving: false, error: 'Failed to rename category: ' + getErrorMessage(err) }));
    }
  };

  const openTemplate = async (templateId) => {
    setPanel('detail');
    setDetailLoading(true);
    try {
      const res = await api.get(`/employer/templates/${templateId}`);
      if (res.data.succeeded) {
        setSelectedTemplate(res.data.entity);
      } else {
        setInfoModal({ isOpen: true, title: 'Error', message: res.data.message });
      }
    } catch (e) {
      setInfoModal({ isOpen: true, title: 'Error', message: 'Failed to load template: ' + getErrorMessage(e) });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    const t = selectedTemplate;
    if (!t) return;
    if (!t.title.trim()) { setError('Please enter a title.'); return; }
    if (!t.category.trim() || t.category === '__new__') { setError('Please choose or create a category.'); return; }
    if (!t.difficulty.trim() || t.difficulty === '__new__') { setError('Please choose or create a difficulty.'); return; }
    if (t.type === 'MCQ' && !t.correct_answer) { setError('Please select the correct answer for this MCQ.'); return; }
    if (t.type === 'MCQ' && t.options && Object.values(t.options).some((v) => !v.trim())) { setError('All option fields must be filled.'); return; }
    if (t.type === 'CODING' && !t.correct_answer) { setError('Please provide the expected output for this coding question.'); return; }
    if (t.type === 'ESSAY' && t.content.length > 200) { setError('Essay content must be 200 characters or fewer.'); return; }
    setError('');
    setSaving(true);
    try {
      const payload = {
        type: t.type,
        title: t.title.trim(),
        category: t.category,
        difficulty: t.difficulty,
        content: t.content,
        options: t.options || null,
        test_cases: t.test_cases || null,
        correct_answer: (typeof t.correct_answer === 'string' && t.correct_answer.trim() === '') ? null : t.correct_answer,
        points: parseInt(t.points) || 1,
      };
      const res = await api.patch(`/employer/templates/${t.id}`, payload);
      if (res.data.succeeded) {
        setInfoModal({ isOpen: true, title: 'Saved', message: 'Question template updated successfully.' });
        loadTemplates(0, true);
        loadFilters();
      } else {
        setError(res.data.message);
      }
    } catch (err) {
      setError('Failed to save template: ' + getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (panel === 'list') {
    return (
      <>
        <ConfirmModal
          isOpen={deleteTarget !== null}
          title="Delete Template"
          message="Are you sure you want to delete this question template? Questions already imported into a quiz are not affected. This action cannot be undone."
          confirmText="Delete template"
          isDanger={true}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
        <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <h3 style={{ margin: 0 }}>Your Question Templates ({totalCount})</h3>
          </div>

          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: 1, minWidth: '160px' }}>
              <LabelSelect label="Filter by Category" value={categoryFilter} options={categories} placeholder="All Categories" onChange={(e) => setCategoryFilter(e.target.value)} />
            </div>
            <div style={{ flex: 1, minWidth: '160px' }}>
              <LabelSelect label="Filter by Difficulty" value={difficultyFilter} options={difficulties} placeholder="All Difficulties" onChange={(e) => setDifficultyFilter(e.target.value)} />
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
              disabled={!categoryFilter}
              onClick={() => setRenameModal({ isOpen: true, value: categoryFilter, saving: false, error: '' })}
            >
              Rename Category
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.2)', padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
              disabled={!categoryFilter || deleting}
              onClick={() => setInfoModal({ isOpen: true, title: 'Delete Category', message: `Are you sure you want to delete the category '${categoryFilter}' and all templates under it? Questions already in a quiz are not affected.`, confirmMode: 'category' })}
            >
              Delete Category
            </button>
          </div>

          {error && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</div>}

          {loading && templates.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading templates...</div>
          ) : templates.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No question templates yet. Use "Add to Question Bank" while creating or editing a quiz to save reusable questions.</p>
          ) : (
            <div
              onScroll={(e) => {
                const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                if (scrollHeight - scrollTop <= clientHeight + 5 && hasMore && !loading) {
                  loadTemplates(start + 30, false);
                }
              }}
              style={{ maxHeight: '400px', overflowY: 'auto', overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '8px' }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Title</th>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Category</th>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Difficulty</th>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Type</th>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Points</th>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Created</th>
                    <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.map((t) => (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '1rem 1rem', fontWeight: 600 }}>{t.title}</td>
                      <td style={{ padding: '1rem 1rem' }}><span className="badge badge-success" style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}>{t.category}</span></td>
                      <td style={{ padding: '1rem 1rem' }}><span className="badge" style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}>{t.difficulty}</span></td>
                      <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{t.type}</td>
                      <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{t.points} pts</td>
                      <td style={{ padding: '1rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {t.created_at ? new Date(t.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '1rem 1rem', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                          <span className="tooltip-wrap">
                            <button
                              type="button"
                              onClick={() => openTemplate(t.id)}
                              style={{
                                width: '34px',
                                height: '34px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '8px',
                                border: '1px solid var(--glass-border)',
                                background: '#ffffff',
                                color: 'var(--text-muted)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                              }}
                            >
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                <circle cx="12" cy="12" r="3"/>
                              </svg>
                            </button>
                            <span className="tooltip-text">View / Edit</span>
                          </span>
                          <span className="tooltip-wrap">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => setDeleteTarget(t.id)}
                              style={{
                                width: '34px',
                                height: '34px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '8px',
                                border: '1px solid rgba(239, 68, 68, 0.2)',
                                background: '#ffffff',
                                color: 'var(--danger)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                              }}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                <line x1="10" y1="11" x2="10" y2="17"/>
                                <line x1="14" y1="11" x2="14" y2="17"/>
                              </svg>
                            </button>
                            <span className="tooltip-text">Delete Template</span>
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {loading && <div style={{ textAlign: 'center', padding: '0.75rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading more...</div>}
            </div>
          )}
        </div>

        {infoModal.isOpen && (
          <ConfirmModal
            isOpen={infoModal.isOpen}
            title={infoModal.title}
            message={infoModal.message}
            confirmText={infoModal.confirmMode === 'category' ? 'Delete Category' : 'OK'}
            isDanger={infoModal.confirmMode === 'category'}
            showCancel={infoModal.confirmMode === 'category'}
            onConfirm={() => {
              if (infoModal.confirmMode === 'category') { confirmDeleteCategory(); }
              else { setInfoModal({ isOpen: false, title: '', message: '' }); }
            }}
            onCancel={() => setInfoModal({ isOpen: false, title: '', message: '' })}
          />
        )}

        {renameModal.isOpen && (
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
            zIndex: 1000,
            padding: '1rem'
          }}>
            <form onSubmit={confirmRenameCategory} className="flat-card" style={{
              maxWidth: '450px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem',
              animation: 'modalSlideUp 0.2s ease-out',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>Rename Category</h3>
                <button type="button" onClick={() => setRenameModal({ isOpen: false, value: '', saving: false, error: '' })} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>✕</button>
              </div>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                All templates in the category <span className="badge badge-success" style={{ fontSize: '0.75rem' }}>{categoryFilter}</span> will be relabeled.
              </p>
              {renameModal.error && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{renameModal.error}</div>}
              <div>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.9rem', fontWeight: 600 }}>New category name</label>
                <input
                  className="input-field"
                  required
                  value={renameModal.value}
                  onChange={(e) => setRenameModal((m) => ({ ...m, value: e.target.value, error: '' }))}
                  autoFocus
                />
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button type="button" className="btn-secondary" onClick={() => setRenameModal({ isOpen: false, value: '', saving: false, error: '' })} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={renameModal.saving} style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}>
                  {renameModal.saving ? 'Renaming...' : 'Rename Category'}
                </button>
              </div>
            </form>
          </div>
        )}
      </>
    );
  }

  if (panel === 'detail') {
    const t = selectedTemplate;
    return (
      <>
        <ConfirmModal
          isOpen={deleteTarget !== null}
          title="Delete Template"
          message="Are you sure you want to delete this question template? Questions already imported into a quiz are not affected. This action cannot be undone."
          confirmText="Delete template"
          isDanger={true}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
        <ConfirmModal
          isOpen={infoModal.isOpen}
          title={infoModal.title}
          message={infoModal.message}
          confirmText="OK"
          showCancel={false}
          onConfirm={() => setInfoModal({ isOpen: false, title: '', message: '' })}
          onCancel={() => setInfoModal({ isOpen: false, title: '', message: '' })}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button className="btn-secondary" onClick={() => { setPanel('list'); setSelectedTemplate(null); }}>←  Back to Templates</button>
            <button
              className="btn-secondary"
              style={{ color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.2)' }}
              disabled={deleting}
              onClick={() => setDeleteTarget(t?.id)}
            >
              Delete Template
            </button>
          </div>

          {detailLoading ? (
            <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading template...</div>
          ) : t && (
            <form className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }} onSubmit={handleSaveTemplate}>
              <h2 style={{ margin: 0 }}>Edit Question Template</h2>
              {error && <div style={{ color: 'var(--danger)', fontSize: '0.9rem' }}>{error}</div>}

              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ flex: '2', minWidth: '220px' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Template Title</label>
                  <input
                    className="input-field"
                    required
                    value={t.title}
                    onChange={(e) => setSelectedTemplate({ ...t, title: e.target.value })}
                  />
                </div>
                <div style={{ flex: '1', minWidth: '120px' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Type</label>
                  <select
                    className="input-field"
                    value={t.type}
                    onChange={(e) => {
                      const newType = e.target.value;
                      setSelectedTemplate({
                        ...t,
                        type: newType,
                        correct_answer: newType === 'MCQ' ? (t.correct_answer || '') : (newType === 'ESSAY' ? null : t.correct_answer),
                        options: newType === 'MCQ' ? (t.options || { A: '', B: '' }) : null,
                      });
                    }}
                  >
                    <option value="MCQ">MCQ</option>
                    <option value="CODING">CODING</option>
                    <option value="ESSAY">ESSAY</option>
                  </select>
                </div>
                <div style={{ width: '100px' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>Points</label>
                  <input
                    className="input-field"
                    type="number"
                    required
                    min="1"
                    value={t.points}
                    onChange={(e) => setSelectedTemplate({ ...t, points: parseInt(e.target.value) })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '220px' }}>
                  <EditableLabelSelect
                    label="Category"
                    value={t.category}
                    options={categories}
                    placeholder="Select category..."
                    onChange={(val) => setSelectedTemplate({ ...t, category: val })}
                    onCreate={(val) => {
                      setCategories(prev => prev.includes(val) ? prev : [...prev, val].sort());
                      setSelectedTemplate({ ...t, category: val });
                    }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: '220px' }}>
                  <EditableLabelSelect
                    label="Difficulty"
                    value={t.difficulty}
                    options={difficulties}
                    placeholder="Select difficulty..."
                    onChange={(val) => setSelectedTemplate({ ...t, difficulty: val })}
                    onCreate={(val) => {
                      setDifficulties(prev => prev.includes(val) ? prev : [...prev, val].sort());
                      setSelectedTemplate({ ...t, difficulty: val });
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Content</label>
                <MarkdownEditor
                  value={t.content}
                  onChange={(value) => setSelectedTemplate({ ...t, content: value })}
                  minHeight="160px"
                  maxLength={t.type === 'ESSAY' ? 200 : null}
                />
              </div>

              {t.type === 'MCQ' && t.options && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Options — <span style={{ color: 'var(--success)', fontWeight: 600 }}>click the radio to mark correct</span>
                  </label>
                  {Object.keys(t.options).sort().map((opt) => (
                    <div key={opt} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <input
                        type="radio"
                        name={`tpl-correct-${t.id}`}
                        checked={t.correct_answer === opt}
                        onChange={() => setSelectedTemplate({ ...t, correct_answer: opt })}
                        style={{ accentColor: 'var(--success)', width: '16px', height: '16px', flexShrink: 0, cursor: 'pointer' }}
                        required
                      />
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, minWidth: '24px', color: t.correct_answer === opt ? 'var(--success)' : 'var(--text-muted)' }}>{opt}</span>
                      <input
                        className="input-field"
                        required
                        value={t.options[opt]}
                        onChange={(e) => setSelectedTemplate({ ...t, options: { ...t.options, [opt]: e.target.value } })}
                        style={{ flex: 1, borderColor: t.correct_answer === opt ? 'var(--success)' : undefined }}
                      />
                      {Object.keys(t.options).length > 2 && opt !== 'A' && (
                        <button
                          type="button"
                          style={{ color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                          onClick={() => {
                            const keys = Object.keys(t.options).sort();
                            const newOptions = {};
                            let i = 0;
                            keys.forEach((k) => {
                              if (k !== opt) { newOptions[String.fromCharCode(65 + i)] = t.options[k]; i++; }
                            });
                            setSelectedTemplate({ ...t, options: newOptions });
                          }}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                  {Object.keys(t.options).length < 4 && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ alignSelf: 'flex-start', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                      onClick={() => setSelectedTemplate({ ...t, options: { ...t.options, [String.fromCharCode(65 + Object.keys(t.options).length)]: '' } })}
                    >
                      + Add Option
                    </button>
                  )}
                </div>
              )}

              {t.type === 'CODING' && (
                <div style={{ flex: '1', minWidth: '200px' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Expected Output</label>
                  <input className="input-field" required value={t.correct_answer ?? ''} onChange={(e) => setSelectedTemplate({ ...t, correct_answer: e.target.value })} />
                </div>
              )}

              {t.type === 'ESSAY' && (
                <div style={{ flex: '1', minWidth: '200px' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem' }}>Rubric / Grading Notes (optional)</label>
                  <textarea
                    className="input-field"
                    value={(t.test_cases && t.test_cases.rubric) || ''}
                    onChange={(e) => setSelectedTemplate({ ...t, test_cases: e.target.value.trim() ? { rubric: e.target.value } : null })}
                    placeholder="Optional guidance for manually grading this essay..."
                    style={{ minHeight: '80px', resize: 'vertical' }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
                <button type="button" className="btn-secondary" onClick={() => { setPanel('list'); setSelectedTemplate(null); }}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>
      </>
    );
  }

  return null;
}
