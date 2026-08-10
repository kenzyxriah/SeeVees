import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import CreateTestView from './CreateTestView';
import ManageTestsView from './ManageTestsView';
import QuestionBankView from './QuestionBankView';

export default function EmployerDashboard({ activeTab }) {
  const [tests, setTests] = useState([]);
  const [stats, setStats] = useState({
    totalTests: 0,
    inProgress: 0,
    totalSubmissions: 0,
    passRate: 0
  });

  const [testsStart, setTestsStart] = useState(0);
  const [hasMoreTests, setHasMoreTests] = useState(true);
  const [loadingMoreTests, setLoadingMoreTests] = useState(false);

  const loadDashboardData = async () => {
    try {
      setLoadingMoreTests(true);
      const testsRes = await api.get(`/employer/tests?start=0&limit=30`);
      if (testsRes.data.succeeded) {
        const items = testsRes.data.entity.items || [];
        setTests(items);
        setTestsStart(0);
        setHasMoreTests(items.length < testsRes.data.entity.total_count);
        
        let inProgress = 0;
        items.forEach(t => {
          inProgress += (t.in_progress_count || 0);
        });

        const subsPromises = items.map(t => api.get(`/employer/tests/${t.id}/submissions`));
        const subsResults = await Promise.all(subsPromises);
        
        let totalSubmissions = 0;
        let totalPassed = 0;
        subsResults.forEach(res => {
          if (res.data.succeeded) {
            const subs = res.data.entity.items || [];
            totalSubmissions += subs.length;
            totalPassed += subs.filter(s => s.is_passed).length;
          }
        });
        
        const passRate = totalSubmissions > 0 ? Math.round((totalPassed / totalSubmissions) * 100) : 0;
        
        setStats({
          totalTests: testsRes.data.entity.total_count,
          inProgress,
          totalSubmissions,
          passRate
        });
      }
    } catch (e) { console.error(e); }
    finally { setLoadingMoreTests(false); }
  };

  const loadMoreTests = async () => {
    if (loadingMoreTests || !hasMoreTests) return;
    setLoadingMoreTests(true);
    try {
      const nextStart = testsStart + 30;
      const testsRes = await api.get(`/employer/tests?start=${nextStart}&limit=30`);
      if (testsRes.data.succeeded) {
        const items = testsRes.data.entity.items || [];
        setTests(prev => [...prev, ...items]);
        setTestsStart(nextStart);
        setHasMoreTests(tests.length + items.length < testsRes.data.entity.total_count);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMoreTests(false);
    }
  };

  // Sync data load with activeTab changes & hash changes
  useEffect(() => {
    loadDashboardData();
  }, [activeTab]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', width: '100%' }}>
      {/* Overview Stats Bar at the Top (Horizontal) */}
      {activeTab === 'create' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', width: '100%' }}>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total Assessments</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stats.totalTests}</span>
          </div>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>In Progress</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stats.inProgress}</span>
          </div>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Candidates Evaluated</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800 }}>{stats.totalSubmissions}</span>
          </div>
          <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Average Pass Rate</span>
            <span style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--success)' }}>{stats.passRate}%</span>
          </div>
        </div>
      )}

      {/* Content area: spans the full width of the horizontal cards above */}
      <div style={{ width: '100%', minHeight: '400px' }}>
        {activeTab === 'create' && <CreateTestView onSuccess={() => { window.location.hash = '#/employer/tests'; loadDashboardData(); }} />}
        {activeTab === 'tests' && (
          <ManageTestsView 
            tests={tests} 
            reload={loadDashboardData} 
            loadMoreTests={loadMoreTests}
            hasMoreTests={hasMoreTests}
            loadingMoreTests={loadingMoreTests}
          />
        )}
        {activeTab === 'templates' && <QuestionBankView />}
      </div>
    </div>
  );
}
