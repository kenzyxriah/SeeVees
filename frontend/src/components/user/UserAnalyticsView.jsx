import React, { useState, useEffect, useMemo } from 'react';
import api from '../../utils/api';
import { getErrorMessage } from '../../utils/errors';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
} from 'recharts';

const INDIGO = '#6366f1';
const PURPLE = '#a855f7';
const SUCCESS = '#059669';
const DANGER = '#dc2626';
const AMBER = '#f59e0b';

const TYPE_COLORS = { MCQ: INDIGO, CODING: PURPLE, ESSAY: AMBER };

const formatDateShort = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const formatDateFull = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '0.75rem 1rem', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', fontSize: '0.85rem' }}>
      {label !== undefined && (
        <div style={{ fontWeight: 700, marginBottom: '0.25rem', color: 'var(--text-main)' }}>{label}</div>
      )}
      {payload.map((p, idx) => (
        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: p.color || p.payload?.fill }} />
          <span>{p.name}:</span>
          <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
};

function KpiCard({ label, value, sub, accent, icon }) {
  return (
    <div className="flat-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', margin: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span style={{ width: '34px', height: '34px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: `linear-gradient(135deg, ${accent}22, ${accent}0a)`, color: accent, flexShrink: 0 }}>
          {icon}
        </span>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</span>
      </div>
      <div style={{ fontSize: '1.9rem', fontWeight: 800, lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{sub}</div>}
    </div>
  );
}

export default function UserAnalyticsView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchAnalytics = async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/users/analytics${refresh ? '?refresh=true' : ''}`);
      if (res.data.succeeded) {
        setData(res.data.entity);
      } else {
        setError(res.data.message || 'Could not load analytics.');
      }
    } catch (e) {
      setError(getErrorMessage(e) || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics(false);
  }, []);

  const timeline = useMemo(() => (data?.score_timeline || []).map((p) => ({
    ...p,
    dateLabel: formatDateShort(p.date),
  })), [data]);

  const perTest = useMemo(() => {
    const tests = data?.per_test || [];
    return tests.map((t) => ({
      ...t,
      name: t.title.length > 22 ? `${t.title.slice(0, 22)}…` : t.title,
    })).reverse().slice(0, 6);
  }, [data]);

  const typeSpread = useMemo(() => (data?.type_spread || []).filter((t) => t.attempted > 0), [data]);

  const passFail = useMemo(() => {
    const s = data?.summary || {};
    return [
      { name: 'Passed', value: s.assigned_passed || 0, color: SUCCESS },
      { name: 'Failed', value: s.assigned_failed || 0, color: DANGER },
      { name: 'Not Taken', value: s.assigned_not_taken || 0, color: '#9ca3af' },
    ];
  }, [data]);

  const summary = data?.summary;

  if (loading) {
    return (
      <div className="flat-card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
        Loading analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--danger)', fontSize: '0.9rem' }}>
        {error}
      </div>
    );
  }

  if (!summary || summary.total_submissions === 0) {
    return (
      <div className="flat-card" style={{ textAlign: 'center', padding: '3rem' }}>
        <div style={{ fontSize: '2.2rem', marginBottom: '0.5rem' }}>📊</div>
        <h3 style={{ margin: '0 0 0.5rem' }}>No analytics yet</h3>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Take a test to start seeing your performance here.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="flat-card" style={{ margin: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>Analytics</h2>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Your performance across quizzes and assessments.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={() => fetchAnalytics(true)}
          style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
        >
          Refresh
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <KpiCard
          label="Attempts"
          value={summary.total_submissions}
          sub={`${summary.tests_taken} distinct quizzes`}
          accent={INDIGO}
          icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>}
        />
        <KpiCard
          label="Avg Score"
          value={`${summary.average_score}%`}
          sub={`Median ${summary.median_score}%`}
          accent={PURPLE}
          icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="M7 14l4-5 4 3 5-7"/></svg>}
        />
        <KpiCard
          label="Pass Rate"
          value={`${summary.pass_rate}%`}
          sub={`${summary.passed} passed · ${summary.failed} failed`}
          accent={SUCCESS}
          icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>}
        />
        <KpiCard
          label="Best Score"
          value={`${summary.best_score}%`}
          sub={`Latest ${summary.latest_score}%`}
          accent={AMBER}
          icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12l4 6-10 13L2 9z"/><path d="M11 3L8 9l4 13 4-13-3-6"/><path d="M2 9h20"/></svg>}
        />
        <KpiCard
          label="Accuracy"
          value={`${summary.accuracy}%`}
          sub={`${summary.questions_correct}/${summary.questions_attempted} questions`}
          accent={INDIGO}
          icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>}
        />
        <KpiCard
          label="Assigned"
          value={summary.assigned_count}
          sub={`${summary.own_count} taken on your own`}
          accent={DANGER}
          icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M21 8v8h-2v-6H5v6H3V8z"/><path d="M3 16v5h5"/><path d="M16 21h5v-5"/></svg>}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div className="flat-card" style={{ margin: 0 }}>
          <h3 style={{ margin: '0 0 1rem' }}>Score Trend</h3>
          {timeline.length > 0 ? (
            <div style={{ height: '260px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={INDIGO} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={INDIGO} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef0f4" vertical={false} />
                  <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="score_pct" name="Score" stroke={INDIGO} strokeWidth={2.5} fill="url(#scoreGradient)" dot={{ r: 3, fill: INDIGO, strokeWidth: 0 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>Not enough data yet.</p>
          )}
        </div>

        <div className="flat-card" style={{ margin: 0 }}>
          <h3 style={{ margin: '0 0 1rem' }}>Performance by Test</h3>
          {perTest.length > 0 ? (
            <div className="no-scrollbar" style={{ maxHeight: '260px', overflowY: 'auto', overflowX: 'hidden' }}>
              <div style={{ height: `${Math.max(260, perTest.length * 40)}px` }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perTest} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f4" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11, fill: '#4b5563' }} tickLine={false} axisLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="avg_score" name="Avg score" radius={[0, 6, 6, 0]} barSize={18}>
                      {perTest.map((t, idx) => (
                        <Cell key={idx} fill={idx % 2 === 0 ? INDIGO : PURPLE} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>Not enough data yet.</p>
          )}
        </div>

        <div className="flat-card" style={{ margin: 0 }}>
          <h3 style={{ margin: '0 0 1rem' }}>Question Type Breakdown</h3>
          {typeSpread.length > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ width: '180px', height: '180px', position: 'relative', flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={typeSpread} dataKey="attempted" nameKey="type" innerRadius={56} outerRadius={82} paddingAngle={3} strokeWidth={0}>
                      {typeSpread.map((t) => (
                        <Cell key={t.type} fill={TYPE_COLORS[t.type] || '#9ca3af'} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', flex: 1, minWidth: '140px' }}>
                {typeSpread.map((t) => (
                  <div key={t.type} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: TYPE_COLORS[t.type] || '#9ca3af', flexShrink: 0 }} />
                    <span style={{ flex: 1, fontWeight: 500 }}>{t.type}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{t.attempted}</span>
                    <span style={{ fontWeight: 700, minWidth: '42px', textAlign: 'right' }}>{t.accuracy}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>Not enough data yet.</p>
          )}
        </div>

        <div className="flat-card" style={{ margin: 0 }}>
          <h3 style={{ margin: '0 0 1rem' }}>Pass / Fail</h3>
          {summary.total_submissions > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ width: '180px', height: '180px', position: 'relative', flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={passFail} dataKey="value" nameKey="name" innerRadius={56} outerRadius={82} paddingAngle={3} strokeWidth={0}>
                      {passFail.map((p) => (
                        <Cell key={p.name} fill={p.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                 <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                   <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{summary.assigned_pass_rate}%</div>
                   <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>pass rate</div>
                 </div>
               </div>
               <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', flex: 1, minWidth: '140px' }}>
                 {passFail.map((p) => (
                   <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem' }}>
                     <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: p.color, flexShrink: 0 }} />
                     <span style={{ flex: 1, fontWeight: 500 }}>{p.name}</span>
                     <span style={{ fontWeight: 700 }}>{p.value}</span>
                   </div>
                 ))}
               </div>
             </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>Not enough data yet.</p>
          )}
        </div>
      </div>

      {(data?.recent_submissions || []).length > 0 && (
        <div className="flat-card" style={{ margin: 0 }}>
          <h3 style={{ margin: '0 0 1rem' }}>Recent Submissions</h3>
          <div className="no-scrollbar" style={{ display: 'flex', flexDirection: 'column' }}>
            {data.recent_submissions.map((sub, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.7rem 0', borderBottom: idx === data.recent_submissions.length - 1 ? 'none' : '1px solid var(--glass-border)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{formatDateFull(sub.date)}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span
                    style={{
                      fontSize: '1rem',
                      fontWeight: 800,
                      color: (() => {
                        const score = parseFloat(sub.score_pct);
                        if (score < 50) return '#dc2626';
                        if (score < 75) return '#f59e0b';
                        return '#10b981';
                      })()
                    }}
                  >
                    {sub.score_pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
