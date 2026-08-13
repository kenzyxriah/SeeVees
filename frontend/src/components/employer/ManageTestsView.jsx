import React, { useState, useEffect, useRef } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import ConfirmModal from '../ConfirmModal';
import EditTestQuestionsView from './EditTestQuestionsView';
import MarkdownContent from '../MarkdownContent';

const lerp = (a, b, t) => Math.round(a + (b - a) * t);

const gradeColor = (ratio) => {
  const t = Math.max(0, Math.min(1, ratio));
  let r, g, b;
  if (t <= 0.5) {
    const s = t * 2;
    r = lerp(239, 250, s);
    g = lerp(68, 204, s);
    b = lerp(68, 21, s);
  } else {
    const s = (t - 0.5) * 2;
    r = lerp(250, 16, s);
    g = lerp(204, 185, s);
    b = lerp(21, 129, s);
  }
  return `rgb(${r}, ${g}, ${b})`;
};

export default function ManageTestsView({ tests, reload, loadMoreTests, hasMoreTests, loadingMoreTests }) {
  const [panel, setPanel] = useState('list');
  const [selectedTest, setSelectedTest] = useState(null);
  const [testDetail, setTestDetail] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingSub, setLoadingSub] = useState(false);
  const [candidateEmail, setCandidateEmail] = useState('');
  const [expiresIn, setExpiresIn] = useState(24);
  const [assignedLink, setAssignedLink] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [bulkResult, setBulkResult] = useState(null);
  const fileInputRef = useRef(null);

  const [submissionsSortBy, setSubmissionsSortBy] = useState('time');
  const [submissionsSortOrder, setSubmissionsSortOrder] = useState('desc');
  const [submissionsFilter, setSubmissionsFilter] = useState('all');

  const [infoModal, setInfoModal] = useState({ isOpen: false, title: '', message: '' });

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [newTitleVal, setNewTitleVal] = useState('');
  const [newDurationVal, setNewDurationVal] = useState('');
  const [newPassScoreVal, setNewPassScoreVal] = useState('');

  const [submissionsStart, setSubmissionsStart] = useState(0);
  const [hasMoreSubmissions, setHasMoreSubmissions] = useState(true);
  const [loadingMoreSubmissions, setLoadingMoreSubmissions] = useState(false);

  const [scoreEdits, setScoreEdits] = useState({});
  const [savingScores, setSavingScores] = useState(false);
  const [scoreError, setScoreError] = useState('');
  const [editingScores, setEditingScores] = useState(false);

  const [shareModal, setShareModal] = useState({
    isOpen: false,
    testId: null,
    expiresAt: '',
    password: '',
    generatedLink: ''
  });
  const [showSharePassword, setShowSharePassword] = useState(false);

  const [shareEmployerModal, setShareEmployerModal] = useState({ isOpen: false, testId: null, email: '' });
  const [sharingEmployer, setSharingEmployer] = useState(false);
  const [shareEmployerError, setShareEmployerError] = useState('');

  const [actionsMenu, setActionsMenu] = useState(null);

  useEffect(() => {
    if (!actionsMenu) return undefined;
    const handleClickOutside = (e) => {
      if (!e.target.closest('[data-actions-menu]')) {
        setActionsMenu(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setActionsMenu(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionsMenu]);

  const toggleActionsMenu = (e, testId) => {
    e.stopPropagation();
    if (actionsMenu && actionsMenu.testId === testId) {
      setActionsMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = 250;
    const openUp = rect.bottom + menuHeight > window.innerHeight;
    setActionsMenu({
      testId,
      left: rect.left,
      right: rect.right,
      top: rect.bottom,
      bottom: rect.top,
      openUp,
    });
  };


  const getTomorrowString = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };

  const handleOpenShareModal = (testId) => {
    setShowSharePassword(false);
    setShareModal({
      isOpen: true,
      testId,
      expiresAt: getTomorrowString(),
      password: '',
      generatedLink: ''
    });
  };

  const handleGenerateShareLink = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post(`/employer/tests/share-link`, {
        test_id: shareModal.testId,
        expires_at: new Date(shareModal.expiresAt).toISOString(),
        password: shareModal.password || null
      });
      if (res.data.succeeded) {
        const { expires_at, password_required, pwd_hash, signature } = res.data.entity;
        const link = `${window.location.origin}/#/test/share/${shareModal.testId}?expires_at=${encodeURIComponent(expires_at)}&password_required=${password_required}&sig=${signature}${pwd_hash ? `&pwd_hash=${encodeURIComponent(pwd_hash)}` : ''}`;
        setShareModal(prev => ({
          ...prev,
          generatedLink: link
        }));
      }
    } catch (err) {
      setInfoModal({
        isOpen: true,
        title: 'Error',
        message: 'Failed to generate share link: ' + getErrorMessage(err)
      });
    }
  };

  const handleOpenShareEmployerModal = (testId) => {
    setShareEmployerError('');
    setShareEmployerModal({ isOpen: true, testId, email: '' });
  };

  const handleShareWithEmployer = async (e) => {
    e.preventDefault();
    const email = shareEmployerModal.email.trim();
    if (!email) {
      setShareEmployerError('Please enter the recipient employer email.');
      return;
    }
    setSharingEmployer(true);
    setShareEmployerError('');
    try {
      const res = await api.post('/employer/tests/share-with-employer', {
        test_id: shareEmployerModal.testId,
        recipient_email: email
      });
      if (res.data.succeeded) {
        setShareEmployerModal({ isOpen: false, testId: null, email: '' });
        setInfoModal({
          isOpen: true,
          title: 'Shared',
          message: 'Test shared successfully with employer. They can now view it in their tests list.'
        });
        reload();
      } else {
        setShareEmployerError(res.data.message || 'Could not share test.');
      }
    } catch (err) {
      setShareEmployerError(getErrorMessage(err) || 'Could not share test.');
    } finally {
      setSharingEmployer(false);
    }
  };

  const handleEmailChange = (e) => {
    const val = e.target.value;
    setCandidateEmail(val);
    if (!val) {
      setSelectedFile(null);
      setFileError('');
      setBulkResult(null);
    }
  };

  const handleFileChange = (e) => {
    setFileError('');
    setBulkResult(null);
    setAssignedLink('');
    const file = e.target.files[0];
    if (!file) return;

    const max_size = 2 * 1024 * 1024;
    if (file.size > max_size) {
      setFileError('File size exceeds the maximum allowed limit of 2MB');
      setSelectedFile(null);
      setCandidateEmail('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
    setCandidateEmail(file.name);
  };

  const clearFile = () => {
    setSelectedFile(null);
    setCandidateEmail('');
    setFileError('');
    setBulkResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const selectedTestRef = useRef(selectedTest);
  const selectedSubmissionRef = useRef(selectedSubmission);
  const testDetailRef = useRef(testDetail);
  const prevHashRef = useRef('');

  useEffect(() => {
    selectedTestRef.current = selectedTest;
  }, [selectedTest]);

  useEffect(() => {
    selectedSubmissionRef.current = selectedSubmission;
  }, [selectedSubmission]);

  useEffect(() => {
    testDetailRef.current = testDetail;
  }, [testDetail]);

  useEffect(() => {
    const handleHash = async () => {
      const hash = window.location.hash;
      const prevHash = prevHashRef.current;
      prevHashRef.current = hash;
      const wasEditing = /^#\/employer\/tests\/\d+\/edit$/i.test(prevHash);

      const editMatch = hash.match(/^#\/employer\/tests\/(\d+)\/edit$/);
      if (editMatch) {
        const testId = parseInt(editMatch[1]);
        if (!selectedTestRef.current || selectedTestRef.current.id !== testId) {
          try {
            const res = await api.get(`/employer/tests/${testId}`);
            if (res.data.succeeded) {
              setSelectedTest(res.data.entity);
            }
          } catch (e) { console.error(e); }
        }
        setPanel('edit');
        return;
      }

      const subMatch = hash.match(/^#\/employer\/submissions\/([0-9a-f-]+)$/i);
      if (subMatch) {
        const subId = subMatch[1];
        setPanel('submission');
        if (!selectedSubmissionRef.current || selectedSubmissionRef.current.id !== subId) {
          await loadSubmission(subId);
        }
        return;
      }

      const detailMatch = hash.match(/^#\/employer\/tests\/(\d+)$/);
      if (detailMatch) {
        const testId = parseInt(detailMatch[1]);
        setPanel('detail');
        setAssignedLink('');
        if (!testDetailRef.current || testDetailRef.current.id !== testId || wasEditing) {
          setLoadingDetail(true);
          try {
            const detailRes = await api.get(`/employer/tests/${testId}`);
            if (detailRes.data.succeeded) {
              setTestDetail(detailRes.data.entity);
              setSelectedTest(detailRes.data.entity);
            }
            
            setSubmissionsSortBy('time');
            setSubmissionsSortOrder('desc');
            setSubmissionsFilter('all');
          } catch (e) { console.error(e); }
          finally { setLoadingDetail(false); }
        }
        return;
      }

      if (hash === '#/employer/tests' || hash === '#/employer/create' || hash === '') {
        setPanel('list');
        setSelectedTest(null);
        setTestDetail(null);
        setSelectedSubmission(null);
      }
    };

    window.addEventListener('hashchange', handleHash);
    handleHash();

    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const [deleteTargetId, setDeleteTargetId] = useState(null);

  const handleDelete = (testId) => {
    setDeleteTargetId(testId);
  };

  const confirmDelete = async () => {
    const testId = deleteTargetId;
    setDeleteTargetId(null);
    setDeleting(true);
    try {
      const res = await api.delete(`/employer/tests/${testId}`);
      if (res.data.succeeded) { setPanel('list'); reload(); }
    } catch (err) { alert('Delete failed: ' + getErrorMessage(err)); }
    finally { setDeleting(false); }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedTest) return;
    setAssigning(true);
    setAssignedLink('');
    setFileError('');
    setBulkResult(null);

    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);

        const res = await api.post(`/employer/tests/${selectedTest.id}/assign/bulk`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });

        if (res.data.succeeded) {
          const summary = res.data.entity;
          setBulkResult(summary);
          clearFile();
          await fetchSubmissions(selectedTest.id, submissionsSortBy, submissionsSortOrder, submissionsFilter);
        } else {
          setFileError(res.data.message);
        }
      } else {
        const res = await api.post('/employer/tests/assign', {
          test_id: selectedTest.id,
          candidate_email: candidateEmail.trim(),
          expires_in_hours: expiresIn,
        });

        if (res.data.succeeded) {
          setAssignedLink(`${window.location.origin}/?token=${res.data.entity.token}`);
          setCandidateEmail('');
          setTimeout(() => {
            setAssignedLink('');
          }, 3000);
          await fetchSubmissions(selectedTest.id, submissionsSortBy, submissionsSortOrder, submissionsFilter);
        } else {
          setFileError(res.data.message);
        }
      }
    } catch (err) {
      setFileError('Assignment failed: ' + getErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  const handleExportSubmissions = async () => {
    try {
      const res = await api.get(`/employer/tests/${testDetail?.id || selectedTest?.id}/submissions/export`, {
        responseType: 'blob',
      });
      
      let filename = `${(testDetail?.title || selectedTest?.title || 'test')}_submissions.csv`;
      const disposition = res.headers['content-disposition'];
      if (disposition && disposition.indexOf('attachment') !== -1) {
        const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
        const matches = filenameRegex.exec(disposition);
        if (matches != null && matches[1]) { 
          filename = matches[1].replace(/['"]/g, '');
        }
      }
      
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e) {
      setInfoModal({
        isOpen: true,
        title: 'Export Failed',
        message: 'Failed to export submissions: ' + getErrorMessage(e)
      });
    }
  };

  const fetchSubmissions = async (testId, sortByVal, sortOrderVal, filterVal) => {
    try {
      setLoadingMoreSubmissions(true);
      let url = `/employer/tests/${testId}/submissions?start=0&limit=10&sort_by=${sortByVal}&sort_order=${sortOrderVal}`;
      if (filterVal !== 'all') {
        url += `&is_passed=${filterVal === 'passed' ? 'true' : 'false'}`;
      }
      const subRes = await api.get(url);
      if (subRes.data.succeeded) {
        const items = subRes.data.entity.items || [];
        setSubmissions(items);
        setSubmissionsStart(0);
        setHasMoreSubmissions(items.length < subRes.data.entity.total_count);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMoreSubmissions(false);
    }
  };

  const loadMoreSubmissions = async () => {
    if (loadingMoreSubmissions || !hasMoreSubmissions || !testDetail?.id) return;
    setLoadingMoreSubmissions(true);
    try {
      const nextStart = submissionsStart + 10;
      let url = `/employer/tests/${testDetail.id}/submissions?start=${nextStart}&limit=10&sort_by=${submissionsSortBy}&sort_order=${submissionsSortOrder}`;
      if (submissionsFilter !== 'all') {
        url += `&is_passed=${submissionsFilter === 'passed' ? 'true' : 'false'}`;
      }
      const res = await api.get(url);
      if (res.data.succeeded) {
        const items = res.data.entity.items || [];
        setSubmissions(prev => [...prev, ...items]);
        setSubmissionsStart(nextStart);
        setHasMoreSubmissions((submissions.length + items.length) < res.data.entity.total_count);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMoreSubmissions(false);
    }
  };

  const handleSubmissionsScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 5) {
      if (hasMoreSubmissions && !loadingMoreSubmissions && testDetail?.id) {
        loadMoreSubmissions();
      }
    }
  };

  const handleTestsScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 5) {
      if (hasMoreTests && !loadingMoreTests) {
        loadMoreTests();
      }
    }
  };

  const loadSubmission = async (subId) => {
    setLoadingSub(true);
    setEditingScores(false);
    setScoreError('');
    try {
      const res = await api.get(`/employer/submissions/${subId}`);
      if (res.data.succeeded) {
        const entity = res.data.entity;
        setSelectedSubmission(entity);
        const init = {};
        Object.entries(entity.submission_breakdown || {}).forEach(([qId, info]) => {
          init[qId] = info.points_earned;
        });
        setScoreEdits(init);
      }
    } catch (e) { console.error(e); }
    finally { setLoadingSub(false); }
  };

  const hasScoreChanges = Object.entries(scoreEdits).some(([qId, v]) => Number(v) !== (selectedSubmission?.submission_breakdown?.[qId]?.points_earned));

  const resetScoreChanges = () => {
    if (!selectedSubmission?.submission_breakdown) return;
    const init = {};
    Object.entries(selectedSubmission.submission_breakdown).forEach(([qId, info]) => {
      init[qId] = info.points_earned;
    });
    setScoreEdits(init);
    setScoreError('');
  };

  const cancelScoreEditing = () => {
    resetScoreChanges();
    setEditingScores(false);
  };

  const saveScoreChanges = async () => {
    if (!selectedSubmission) return;
    const breakdown = selectedSubmission.submission_breakdown || {};
    const changes = {};
    for (const [qId, val] of Object.entries(scoreEdits)) {
      const num = Number(val);
      const possible = breakdown[qId]?.points_possible || 0;
      if (num < 0 || num > possible) {
        setScoreError(`Score must be between 0 and ${possible} for this question.`);
        return;
      }
      if (num !== breakdown[qId]?.points_earned) {
        changes[qId] = num;
      }
    }
    if (Object.keys(changes).length === 0) return;
    setSavingScores(true);
    setScoreError('');
    try {
      const res = await api.patch(`/employer/submissions/${selectedSubmission.id}/scores`, { scores: changes });
      if (res.data.succeeded) {
        const updated = { ...selectedSubmission, ...res.data.entity };
        setSelectedSubmission(updated);
        const init = {};
        Object.entries(updated.submission_breakdown || {}).forEach(([qId, info]) => {
          init[qId] = info.points_earned;
        });
        setScoreEdits(init);
        setEditingScores(false);
        setInfoModal({ isOpen: true, title: 'Scores Updated', message: res.data.message });
      } else {
        setScoreError(res.data.message || 'Could not update scores.');
      }
    } catch (e) {
      setScoreError('Failed to update scores: ' + getErrorMessage(e));
    } finally {
      setSavingScores(false);
    }
  };

  useEffect(() => {
    if (panel === 'detail' && testDetail?.id) {
      fetchSubmissions(testDetail.id, submissionsSortBy, submissionsSortOrder, submissionsFilter);
    }
  }, [submissionsSortBy, submissionsSortOrder, submissionsFilter, testDetail?.id, panel]);

  const handleDuplicateTest = async (testId) => {
    try {
      const res = await api.post(`/employer/tests/${testId}/duplicate`);
      if (res.data.succeeded) {
        if (reload) {
          await reload();
        }
        setInfoModal({
          isOpen: true,
          title: 'Success',
          message: 'Test duplicated successfully! The copy has been added to your tests list.'
        });
      } else {
        setInfoModal({ isOpen: true, title: 'Duplication Failed', message: res.data.message });
      }
    } catch (e) {
      setInfoModal({
        isOpen: true,
        title: 'Error',
        message: 'Failed to duplicate test: ' + getErrorMessage(e)
      });
    }
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    if (!newTitleVal.trim() || !testDetail?.id) return;
    try {
      const res = await api.patch(`/employer/tests/${testDetail.id}/metadata`, {
        title: newTitleVal.trim(),
        duration_minutes: newDurationVal === '' ? undefined : parseInt(newDurationVal, 10),
        pass_score: newPassScoreVal === '' ? undefined : parseInt(newPassScoreVal, 10)
      });
      if (res.data.succeeded) {
        setTestDetail(prev => ({
          ...prev,
          title: res.data.entity.title,
          duration_minutes: res.data.entity.duration_minutes,
          pass_score: res.data.entity.pass_score
        }));
        if (reload) {
          await reload();
        }
        setIsEditingTitle(false);
        setInfoModal({
          isOpen: true,
          title: 'Success',
          message: 'Test metadata updated successfully!'
        });
      } else {
        setInfoModal({ isOpen: true, title: 'Error', message: res.data.message });
      }
    } catch (err) {
      setInfoModal({
        isOpen: true,
        title: 'Error',
        message: 'Failed to update test metadata: ' + getErrorMessage(err)
      });
    }
  };


  // ── TESTS TABLE ──────────────────────────────────────────
  if (panel === 'list') {
    return (
      <>
        <ConfirmModal
          isOpen={deleteTargetId !== null}
          title="Delete Test"
          message="Are you sure you want to permanently delete this test? All candidate assignments and submissions for this test will be deleted. This action cannot be undone."
          confirmText="Delete permanently"
          isDanger={true}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTargetId(null)}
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
        <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h3>Your Tests ({tests.length})</h3>
        {tests.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No tests yet. Use "Create New Test" to get started.</p>
        ) : (
          <div 
            onScroll={handleTestsScroll}
            style={{ maxHeight: '350px', overflowY: 'auto', overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '8px' }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Title</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Questions</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Duration</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Pass Score</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Created</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test) => (
                  <tr key={test.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ padding: '1rem 1rem', fontWeight: 600 }}>{test.title}</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{test.question_count} Qs</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{test.duration_minutes} mins</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{test.pass_score ?? '—'} pts</td>
                    <td style={{ padding: '1rem 1rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {test.created_at ? new Date(test.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ padding: '1rem 1rem', textAlign: 'right' }}>
                      <div data-actions-menu style={{ display: 'inline-block', position: 'relative' }}>
                        <button
                          className="btn-primary"
                          type="button"
                          onClick={(e) => toggleActionsMenu(e, test.id)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', fontSize: '0.85rem', borderRadius: '8px', fontWeight: 600 }}
                        >
                          Actions
                          <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'transform 0.15s', transform: actionsMenu?.testId === test.id ? 'rotate(180deg)' : 'none' }}>
                            <polyline points="6 9 12 15 18 9"/>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loadingMoreTests && (
              <div style={{ textAlign: 'center', padding: '0.75rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Loading more tests...
              </div>
            )}
          </div>
        )}
        </div>
        {actionsMenu && (
          <div
            data-actions-menu
            style={{
              position: 'fixed',
              top: actionsMenu.openUp ? 'auto' : actionsMenu.top + 8,
              bottom: actionsMenu.openUp ? window.innerHeight - actionsMenu.bottom + 8 : 'auto',
              right: window.innerWidth - actionsMenu.right,
              minWidth: '200px',
              background: '#ffffff',
              border: '1px solid var(--glass-border)',
              borderRadius: '12px',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.14)',
              padding: '0.4rem',
              zIndex: 10000,
              animation: 'modalSlideUp 0.15s ease-out',
            }}
          >
            <button
              type="button"
              style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 500, cursor: 'pointer', textAlign: 'left', transition: 'background 0.15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(99,102,241,0.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => { const id = actionsMenu.testId; setActionsMenu(null); window.location.hash = `#/employer/tests/${id}`; }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              View Details
            </button>
            <button
              type="button"
              style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 500, cursor: 'pointer', textAlign: 'left', transition: 'background 0.15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(99,102,241,0.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => { const id = actionsMenu.testId; setActionsMenu(null); handleOpenShareModal(id); }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              Share Link
            </button>
            <button
              type="button"
              style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 500, cursor: 'pointer', textAlign: 'left', transition: 'background 0.15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(99,102,241,0.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => { const id = actionsMenu.testId; setActionsMenu(null); handleOpenShareEmployerModal(id); }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              Share with Employer
            </button>
            <button
              type="button"
              style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 500, cursor: 'pointer', textAlign: 'left', transition: 'background 0.15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(99,102,241,0.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => { const id = actionsMenu.testId; setActionsMenu(null); handleDuplicateTest(id); }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              Duplicate
            </button>
            <div style={{ height: '1px', background: 'var(--glass-border)', margin: '0.3rem 0' }} />
            <button
              type="button"
              disabled={deleting}
              style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--danger)', fontSize: '0.88rem', fontWeight: 600, cursor: deleting ? 'not-allowed' : 'pointer', textAlign: 'left', transition: 'background 0.15s', opacity: deleting ? 0.5 : 1 }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => { const id = actionsMenu.testId; setActionsMenu(null); handleDelete(id); }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
              Delete Test
            </button>
          </div>
        )}
        {shareModal.isOpen && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.4)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999
          }}>
            <form onSubmit={handleGenerateShareLink} className="glass-card" style={{ width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ margin: 0 }}>Generate Shareable Link</h3>
              
              {!shareModal.generatedLink ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Link Expiry Date & Time</label>
                    <input 
                      type="datetime-local" 
                      className="input-field" 
                      required 
                      value={shareModal.expiresAt} 
                      onChange={e => setShareModal(prev => ({ ...prev, expiresAt: e.target.value }))}
                    />
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Access Password (Optional)</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type={showSharePassword ? 'text' : 'password'} 
                        className="input-field" 
                        placeholder="Leave blank for no password" 
                        value={shareModal.password} 
                        onChange={e => setShareModal(prev => ({ ...prev, password: e.target.value }))}
                        style={{ paddingRight: '2.5rem' }}
                      />
                      <button 
                        type="button" 
                        onClick={() => setShowSharePassword(!showSharePassword)} 
                        style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                      >
                        {showSharePassword ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                        )}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <button type="submit" className="btn-primary" style={{ flex: 1 }}>Generate Link</button>
                    <button type="button" className="btn-secondary" onClick={() => setShareModal(prev => ({ ...prev, isOpen: false }))}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: 0 }}>
                    Copy the link below and share it with candidates. They can use this link to self-register.
                  </p>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <input 
                      type="text" 
                      className="input-field" 
                      readOnly 
                      value={shareModal.generatedLink} 
                      onClick={e => e.target.select()} 
                      style={{ fontSize: '0.85rem' }}
                    />
                  </div>

                  <button 
                    type="button" 
                    className="btn-primary" 
                    onClick={() => {
                      navigator.clipboard.writeText(shareModal.generatedLink);
                      setInfoModal({ isOpen: true, title: 'Copied', message: 'Shareable link copied to clipboard!' });
                      setShareModal(prev => ({ ...prev, isOpen: false }));
                    }}
                  >
                    Copy Link & Close
                  </button>
                </>
              )}
            </form>
          </div>
        )}
        {shareEmployerModal.isOpen && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.4)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999
          }}>
            <form onSubmit={handleShareWithEmployer} className="glass-card" style={{ width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ margin: 0 }}>Share Test with Employer</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                Share this entire test with another registered employer. A new copy will be added to their tests list.
              </p>
              {shareEmployerError && (
                <div style={{ padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--danger)', fontSize: '0.85rem' }}>
                  {shareEmployerError}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Recipient Employer Email</label>
                <input
                  type="email"
                  className="input-field"
                  required
                  placeholder="employer@example.com"
                  value={shareEmployerModal.email}
                  onChange={e => setShareEmployerModal(prev => ({ ...prev, email: e.target.value }))}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="submit" className="btn-primary" disabled={sharingEmployer} style={{ flex: 1 }}>
                  {sharingEmployer ? 'Sharing...' : 'Share Test'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setShareEmployerModal({ isOpen: false, testId: null, email: '' })}>Cancel</button>
              </div>
            </form>
          </div>
        )}
      </>
    );
  }

  // ── TEST DETAIL (submissions + assign) ───────────────────
  if (panel === 'detail') {
    return (
      <>
        <ConfirmModal
          isOpen={deleteTargetId !== null}
          title="Delete Test"
          message="Are you sure you want to permanently delete this test? All candidate assignments and submissions for this test will be deleted. This action cannot be undone."
          confirmText="Delete permanently"
          isDanger={true}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTargetId(null)}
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
          <button className="btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => window.location.hash = '#/employer/tests'}>←  Back to Tests</button>
          {loadingDetail && (
            <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading...</div>
          )}
          {!loadingDetail && testDetail && (
            <>
              <div className="flat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  {isEditingTitle ? (
                    <form onSubmit={handleRenameSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <input
                        className="input-field"
                        value={newTitleVal}
                        onChange={(e) => setNewTitleVal(e.target.value)}
                        style={{ fontSize: '1.2rem', fontWeight: 700, padding: '0.2rem 0.5rem', width: '250px' }}
                        autoFocus
                        required
                      />
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          Duration (mins)
                          <input
                            className="input-field"
                            type="number"
                            min="1"
                            value={newDurationVal}
                            onChange={(e) => setNewDurationVal(e.target.value)}
                            style={{ width: '90px', padding: '0.3rem 0.5rem' }}
                          />
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          Pass score (pts)
                          <input
                            className="input-field"
                            type="number"
                            min="0"
                            value={newPassScoreVal}
                            onChange={(e) => setNewPassScoreVal(e.target.value)}
                            style={{ width: '90px', padding: '0.3rem 0.5rem' }}
                          />
                        </label>
                        <button type="submit" className="btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}>Save</button>
                        <button type="button" className="btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => setIsEditingTitle(false)}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <h2 style={{ margin: 0 }}>{testDetail.title}</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setNewTitleVal(testDetail.title);
                          setNewDurationVal(testDetail.duration_minutes != null ? String(testDetail.duration_minutes) : '');
                          setNewPassScoreVal(testDetail.pass_score != null ? String(testDetail.pass_score) : '');
                          setIsEditingTitle(true);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '4px',
                          borderRadius: '4px',
                          transition: 'all 0.15s'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.color = '#6366f1'}
                        onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                        title="Edit Test Details"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9"/>
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                        </svg>
                      </button>
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '2rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <span>{testDetail.questions?.length ?? 0} Questions</span>
                    <span>{testDetail.duration_minutes} mins</span>
                    <span>Pass: {testDetail.pass_score ?? '—'} pts</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button className="btn-secondary" onClick={() => window.location.hash = `#/employer/tests/${testDetail.id}/edit`}>Edit Questions</button>
                  <button className="btn-secondary" style={{ color: 'var(--danger)' }} disabled={deleting} onClick={() => handleDelete(testDetail.id)}>Delete Test</button>
                </div>
              </div>

            <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ margin: 0 }}>Assign to Candidate</h3>
              
              {fileError && (
                <div style={{
                  color: 'var(--danger)',
                  background: 'rgba(220, 38, 38, 0.08)',
                  border: '1px solid rgba(220, 38, 38, 0.2)',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: 500
                }}>
                  {fileError}
                </div>
              )}

              {bulkResult && (
                <div style={{
                  color: 'var(--success)',
                  background: 'rgba(5, 150, 105, 0.08)',
                  border: '1px solid rgba(5, 150, 105, 0.2)',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.85rem'
                }}>
                  <p style={{ fontWeight: 700, marginBottom: '0.25rem' }}>Bulk assignment completed successfully!</p>
                  <ul style={{ paddingLeft: '1.25rem', margin: 0, fontSize: '0.82rem' }}>
                    <li>Total unique emails detected: <strong>{bulkResult.total_uploaded}</strong></li>
                    <li>Newly assigned & invited: <strong>{bulkResult.successfully_assigned}</strong></li>
                    {bulkResult.total_uploaded - bulkResult.successfully_assigned > 0 && (
                      <li>Skipped (already assigned/active): <strong>{bulkResult.total_uploaded - bulkResult.successfully_assigned}</strong></li>
                    )}
                  </ul>
                </div>
              )}

              <form onSubmit={handleAssign} style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div style={{ flex: '2', minWidth: '200px', position: 'relative' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem' }}>Candidate Email</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      className="input-field"
                      type="text"
                      placeholder={selectedFile ? "" : "Enter candidate email..."}
                      value={candidateEmail}
                      onChange={handleEmailChange}
                      readOnly={!!selectedFile}
                      required
                      style={{
                        paddingRight: selectedFile ? '2.5rem' : (candidateEmail ? '2.5rem' : '10.5rem'),
                        backgroundColor: selectedFile ? 'rgba(99, 102, 241, 0.03)' : undefined,
                        borderColor: selectedFile ? 'rgba(99, 102, 241, 0.4)' : undefined,
                        fontWeight: selectedFile ? 600 : undefined,
                        color: selectedFile ? '#6366f1' : undefined
                      }}
                    />
                    
                    {/* Hidden input for CSV file upload */}
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".csv"
                      style={{ display: 'none' }}
                    />

                    {/* Show "Upload CSV" button if no text is entered */}
                    {!candidateEmail && !selectedFile && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          position: 'absolute',
                          right: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'rgba(99, 102, 241, 0.08)',
                          border: '1px solid rgba(99, 102, 241, 0.2)',
                          borderRadius: '6px',
                          padding: '0.4rem 0.8rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: '#6366f1',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          transition: 'all 0.15s ease',
                          cursor: 'pointer'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(99, 102, 241, 0.15)';
                          e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.35)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(99, 102, 241, 0.08)';
                          e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.2)';
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                        </svg>
                        Upload CSV
                      </button>
                    )}

                    {/* Show "✕" clear button if file is selected */}
                    {selectedFile && (
                      <button
                        type="button"
                        onClick={clearFile}
                        style={{
                          position: 'absolute',
                          right: '12px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: 'var(--danger)',
                          fontSize: '1.1rem',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        title="Clear selected file"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                
                {/* Expires input is only used/visible if we're not uploading a file */}
                <div style={{ width: '130px', opacity: selectedFile ? 0.5 : 1, transition: 'opacity 0.2s' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.85rem' }}>Expires In (hrs)</label>
                  <input
                    className="input-field"
                    type="number"
                    required
                    min="1"
                    disabled={!!selectedFile}
                    value={expiresIn}
                    onChange={(e) => setExpiresIn(parseInt(e.target.value))}
                  />
                </div>

                <button
                  className="btn-primary"
                  type="submit"
                  disabled={assigning}
                  style={{ minWidth: '130px' }}
                >
                  {assigning ? 'Processing...' : (selectedFile ? 'Bulk Assign' : 'Assign & Invite')}
                </button>
              </form>

              {assignedLink && (
                <div className="flat-card" style={{ background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)', marginTop: '0.5rem' }}>
                  <p style={{ fontSize: '0.85rem', color: 'var(--success)', fontWeight: 600, marginBottom: '0.5rem' }}>Invitation link created:</p>
                  <input className="input-field" readOnly value={assignedLink} onClick={(e) => e.target.select()} style={{ fontSize: '0.85rem' }} />
                </div>
              )}
            </div>

            <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <h3 style={{ margin: 0 }}>Submissions ({submissions.length})</h3>
                
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {/* Filter Selector */}
                  <select
                    value={submissionsFilter}
                    onChange={(e) => setSubmissionsFilter(e.target.value)}
                    style={{
                      padding: '0.35rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text)',
                      fontSize: '0.82rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      outline: 'none',
                      transition: 'border-color 0.15s ease'
                    }}
                  >
                    <option value="all">All Results</option>
                    <option value="passed">Passed</option>
                    <option value="failed">Failed</option>
                  </select>

                  {/* Sort By Selector */}
                  <select
                    value={submissionsSortBy}
                    onChange={(e) => setSubmissionsSortBy(e.target.value)}
                    style={{
                      padding: '0.35rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text)',
                      fontSize: '0.82rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      outline: 'none',
                      transition: 'border-color 0.15s ease'
                    }}
                  >
                    <option value="time">Sort by Date</option>
                    <option value="score">Sort by Score</option>
                  </select>

                  {/* Sort Order Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setSubmissionsSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '32px',
                      height: '32px',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    title={submissionsSortOrder === 'asc' ? 'Ascending Order' : 'Descending Order'}
                  >
                    {submissionsSortOrder === 'asc' ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <polyline points="19 12 12 5 5 12"/>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <polyline points="5 12 12 19 19 12"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              {submissions.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>No submissions yet.</p>
              ) : (
                <div 
                  onScroll={handleSubmissionsScroll}
                  style={{ maxHeight: '350px', overflowY: 'auto', overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '8px' }}
                >
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>#</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Candidate</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Score</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Result</th>
                        <th style={{ padding: '0.6rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Submitted</th>
                        <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={handleExportSubmissions}
                            style={{
                              background: 'rgba(99, 102, 241, 0.08)',
                              border: '1px solid rgba(99, 102, 241, 0.2)',
                              borderRadius: '6px',
                              padding: '0.30rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: '#6366f1',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              transition: 'all 0.15s ease',
                              cursor: 'pointer'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'rgba(99, 102, 241, 0.15)';
                              e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.35)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'rgba(99, 102, 241, 0.08)';
                              e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.2)';
                            }}
                            title="Export all submissions to CSV"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                              <polyline points="7 10 12 15 17 10"/>
                              <line x1="12" y1="15" x2="12" y2="3"/>
                            </svg>
                            Export CSV
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions.map((sub, idx) => (
                        <tr key={sub.submission_id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                          <td style={{ padding: '0.75rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{idx + 1}</td>
                          <td style={{ padding: '0.75rem', fontSize: '0.9rem' }}>{sub.candidate_email}</td>
                          <td style={{ padding: '0.75rem', fontSize: '0.9rem' }}>{sub.score}</td>
                          <td style={{ padding: '0.75rem' }}>
                            <span className={`badge ${sub.is_passed ? 'badge-success' : 'badge-danger'}`}>
                              {sub.is_passed ? 'Passed' : 'Failed'}
                            </span>
                          </td>
                          <td style={{ padding: '0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                            {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString() : '—'}
                          </td>
                          <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                            <button className="btn-secondary" style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }} onClick={() => window.location.hash = `#/employer/submissions/${sub.submission_id}`}>View Details</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {loadingMoreSubmissions && (
                    <div style={{ textAlign: 'center', padding: '0.75rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      Loading more submissions...
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Questions section */}
            {testDetail.questions && testDetail.questions.length > 0 && (
              <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3>Questions ({testDetail.questions.length})</h3>
                <div className="no-scrollbar" style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '6px' }}>
                  {testDetail.questions.map((q, idx) => (
                    <div key={q.id} className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', margin: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>Q{idx + 1}  ·  {q.type}  ·  {q.points} pts</span>
                      </div>
                      <div style={{ fontSize: '0.95rem' }}>
                        <MarkdownContent content={q.content} />
                      </div>
                      {q.type === 'MCQ' && q.options && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          {Object.entries(q.options).sort().map(([key, val]) => (
                            <div key={key} style={{
                              display: 'flex', alignItems: 'center', gap: '0.75rem',
                              padding: '0.4rem 0.75rem', borderRadius: '6px',
                              background: q.correct_answer === key ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.03)',
                              border: `1px solid ${q.correct_answer === key ? 'rgba(16,185,129,0.4)' : 'var(--glass-border)'}`,
                            }}>
                              <span style={{ fontWeight: 700, fontSize: '0.82rem', color: q.correct_answer === key ? 'var(--success)' : 'var(--text-muted)', minWidth: '18px' }}>{key}</span>
                              <span style={{ fontSize: '0.9rem', flex: 1 }}>{val}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {q.type === 'CODING' && (
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600 }}>Correct answer: </span>
                          <code style={{ fontSize: '0.85rem' }}>{q.correct_answer}</code>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            </>
          )}
        </div>
      </>
    );
  }

  // ── SUBMISSION DETAIL ─────────────────────────────────────
  if (panel === 'submission') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <button className="btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => { window.location.hash = `#/employer/tests/${selectedSubmission?.assignment?.test_id || selectedTest?.id || ''}`; }}>←  Back to Submissions</button>
        {loadingSub && (
          <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>Loading submission...</div>
        )}
        {!loadingSub && selectedSubmission && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className="flat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ marginBottom: '0.3rem' }}>{selectedSubmission.assignment?.test?.title || 'Submission'}</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{selectedSubmission.candidate_email}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '2rem', fontWeight: 800 }}>{selectedSubmission.score}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Score</div>
                </div>
                <span className={`badge ${selectedSubmission.is_passed ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.95rem', padding: '0.4rem 1rem' }}>
                  {selectedSubmission.is_passed ? 'Passed' : 'Failed'}
                </span>
              </div>
            </div>
            {!editingScores ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEditingScores(true)}
                style={{ alignSelf: 'flex-start', padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}
              >
                Edit Score
              </button>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={savingScores}
                  onClick={cancelScoreEditing}
                  style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!hasScoreChanges || savingScores}
                  onClick={resetScoreChanges}
                  style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!hasScoreChanges || savingScores}
                  onClick={saveScoreChanges}
                  style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}
                >
                  {savingScores ? 'Saving...' : 'Save Score Changes'}
                </button>
              </div>
            )}
            {editingScores && scoreError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem', width: '100%' }}>{scoreError}</div>}
            {editingScores && !hasScoreChanges && !scoreError && (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', width: '100%' }}>
                Adjust a question's score above, then hit Save to apply all changes at once.
              </div>
            )}
            {Object.keys(selectedSubmission.submission_breakdown || {}).length > 0 && (
              <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3>Questions ({Object.keys(selectedSubmission.submission_breakdown || {}).length})</h3>
                <div className="no-scrollbar" style={{ maxHeight: 'calc(100vh - 360px)', minHeight: '360px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '6px' }}>
                  {Object.entries(selectedSubmission.submission_breakdown || {}).map(([qId, info], idx) => {
                    const submitted = (selectedSubmission.answers || {})[qId];
                    const question = (selectedSubmission.assignment?.test?.questions || []).find(q => String(q.id) === qId);
                    const editedVal = scoreEdits[qId] ?? info.points_earned;
                    const earned = editingScores ? Number(editedVal) : info.points_earned;
                    const cardColor = gradeColor(info.points_possible > 0 ? earned / info.points_possible : 0);
                    return (
                      <div key={qId} className="flat-card" style={{ borderLeft: `4px solid ${cardColor}`, display: 'flex', flexDirection: 'column', gap: '0.75rem', margin: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Q{idx + 1}  ·  {info.type}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            {editingScores ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <input
                                  type="number"
                                  min={0}
                                  max={info.points_possible}
                                  value={editedVal}
                                  onChange={(e) => setScoreEdits(prev => ({ ...prev, [qId]: e.target.value }))}
                                  onBlur={() => {
                                    const num = parseInt(scoreEdits[qId], 10);
                                    const v = Number.isNaN(num) ? 0 : Math.max(0, Math.min(info.points_possible, num));
                                    setScoreEdits(prev => ({ ...prev, [qId]: v }));
                                  }}
                                  style={{
                                    width: '60px', padding: '0.3rem 0.5rem', borderRadius: '6px',
                                    border: `1px solid ${Number(scoreEdits[qId] ?? info.points_earned) !== info.points_earned ? 'var(--primary)' : 'var(--glass-border)'}`,
                                    fontSize: '0.85rem', fontWeight: 700, background: 'rgba(0, 0, 0, 0.03)',
                                  }}
                                />
                                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: cardColor }}>/ {info.points_possible} pts</span>
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: cardColor }}>
                                {info.points_earned}/{info.points_possible} pts
                              </span>
                            )}
                            {info.manually_adjusted && (
                              <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.15rem 0.5rem', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.15)', color: '#d97706' }}>Adjusted</span>
                            )}
                          </div>
                        </div>
                        {question && <div style={{ fontSize: '0.95rem', fontWeight: '500', marginBottom: '0.5rem' }}><MarkdownContent content={question.content} /></div>}

                        {/* MCQ Options with highlight */}
                        {question && info.type === 'MCQ' && question.options && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem', marginBottom: '0.5rem' }}>
                            {Object.entries(question.options).sort().map(([key, val]) => {
                              const isCandidateChoice = submitted === key;
                              const isCorrectChoice = info.correct_answer === key;

                              let bg = 'rgba(0, 0, 0, 0.01)';
                              let border = '1px solid var(--glass-border)';
                              let color = 'var(--text-main)';

                              if (isCorrectChoice) {
                                bg = 'rgba(16, 185, 129, 0.08)';
                                border = '1px solid rgba(16, 185, 129, 0.3)';
                                color = 'var(--success)';
                              } else if (isCandidateChoice && !info.is_correct) {
                                bg = 'rgba(239, 68, 68, 0.08)';
                                border = '1px solid rgba(239, 68, 68, 0.3)';
                                color = 'var(--danger)';
                              }

                              return (
                                <div key={key} style={{
                                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                                  padding: '0.45rem 0.75rem', borderRadius: '6px',
                                  background: bg, border: border, color: color
                                }}>
                                  <span style={{ fontWeight: 700, fontSize: '0.85rem', minWidth: '18px' }}>{key}</span>
                                  <span style={{ fontSize: '0.9rem', flex: 1 }}>{val}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Coding Answer */}
                        {info.type === 'CODING' && (
                          <div style={{ marginTop: '0.5rem' }}>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.25rem' }}>Candidate's implementation</div>
                            <pre style={{
                              background: 'rgba(0, 0, 0, 0.03)', padding: '1rem', borderRadius: '8px',
                              border: '1px solid var(--glass-border)', fontSize: '0.85rem', fontFamily: 'monospace',
                              overflowX: 'auto', whiteSpace: 'pre-wrap', margin: 0
                            }}>
                              {submitted ? submitted : <em style={{ opacity: 0.6 }}>No code submitted</em>}
                            </pre>
                          </div>
                        )}

                        {/* Essay Answer */}
                        {info.type === 'ESSAY' && (
                          <div style={{ marginTop: '0.5rem' }}>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.25rem' }}>Candidate's essay</div>
                            <div style={{
                              background: 'rgba(0, 0, 0, 0.03)', padding: '1rem', borderRadius: '8px',
                              border: '1px solid var(--glass-border)', fontSize: '0.9rem', lineHeight: 1.6,
                              whiteSpace: 'pre-wrap', margin: 0
                            }}>
                              {submitted ? submitted : <em style={{ opacity: 0.6 }}>No essay submitted</em>}
                            </div>
                            {info.test_cases && info.test_cases.rubric && (
                              <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                <span style={{ fontWeight: 600 }}>Rubric: </span>
                                <MarkdownContent content={info.test_cases.rubric} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {Object.keys(selectedSubmission.submission_breakdown || {}).length === 0 && !loadingSub && (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No questions found for this submission.</div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── EDIT QUESTIONS ────────────────────────────────────────
  if (panel === 'edit') {
    return <EditTestQuestionsView test={selectedTest} onBack={() => { reload(); window.location.hash = `#/employer/tests/${selectedTest?.id || ''}`; }} />;
  }

  return null;
}
