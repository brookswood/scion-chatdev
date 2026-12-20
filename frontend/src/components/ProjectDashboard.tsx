import React, { useMemo, useState } from 'react';
import type {
  DimensionRow,
  GitHubDashboardData,
  GitHubIssueItem,
  InterfaceTheme,
} from '../types/office';

interface ProjectDashboardProps {
  data: GitHubDashboardData | null;
  loading: boolean;
  theme: InterfaceTheme;
  onRefresh: () => void;
  onReplaySprint: (sprintId: string) => void;
}

function impactColor(key: string): string {
  switch (key.toLowerCase()) {
    case 'blocked':
    case 'critical':
    case 'p0':
      return '#ff2a4b';
    case 'degraded':
    case 'high':
      return '#ffb300';
    case 'idea':
    case 'enhancement':
      return '#a855f7';
    case 'cosmetic':
    case 'low':
      return '#38bdf8';
    default:
      return '#64748b';
  }
}

function categoryColor(key: string): string {
  switch (key.toLowerCase()) {
    case 'bug':
      return '#f43f5e';
    case 'feature':
      return '#00e5ff';
    case 'docs':
      return '#34d399';
    case 'account':
      return '#f59e0b';
    default:
      return '#818cf8';
  }
}

function formatDateShort(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const ProjectDashboard: React.FC<ProjectDashboardProps> = ({
  data,
  loading,
  theme,
  onRefresh,
  onReplaySprint,
}) => {
  const [stateFilter, setStateFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'factory' | 'scion'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [impactFilter, setImpactFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'cycle' | 'runs'>('newest');
  const [selectedIssue, setSelectedIssue] = useState<GitHubIssueItem | null>(null);

  const isStark = theme === 'stark';

  const filteredIssues = useMemo(() => {
    const items = data?.issues ?? [];
    const q = search.trim().toLowerCase();
    const out = items.filter((item) => {
      if (stateFilter !== 'all' && item.state !== stateFilter) return false;
      if (scopeFilter === 'factory' && !item.isFactory && item.scionRuns.length === 0) return false;
      if (scopeFilter === 'scion' && item.scionRuns.length === 0) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (impactFilter && item.impact !== impactFilter) return false;
      if (sourceFilter && item.source !== sourceFilter) return false;
      if (q) {
        const hay = `#${item.number} ${item.title} ${item.labels.join(' ')} ${item.milestone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...out];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.number - b.number);
    } else if (sortBy === 'cycle') {
      sorted.sort((a, b) => (b.cycleHours ?? -1) - (a.cycleHours ?? -1));
    } else if (sortBy === 'runs') {
      sorted.sort((a, b) => b.scionRuns.length - a.scionRuns.length || b.number - a.number);
    } else {
      sorted.sort((a, b) => b.number - a.number);
    }
    return sorted;
  }, [
    data,
    stateFilter,
    scopeFilter,
    categoryFilter,
    impactFilter,
    sourceFilter,
    search,
    sortBy,
  ]);

  const hasActiveFilter =
    stateFilter !== 'all' ||
    scopeFilter !== 'all' ||
    Boolean(categoryFilter || impactFilter || sourceFilter || search);

  const clearFilters = () => {
    setStateFilter('all');
    setScopeFilter('all');
    setCategoryFilter('');
    setImpactFilter('');
    setSourceFilter('');
    setSearch('');
  };

  if (loading && !data) {
    return (
      <div className="gh-dashboard loading-center">
        <div className="gh-panel">
          {isStark ? 'SYNCING GITHUB REPOSITORY TELEMETRY…' : 'Loading GitHub Project analytics…'}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { kpis, funnel, dimensions, timeline } = data;
  const maxDayVal = Math.max(
    1,
    ...timeline.map((d) => Math.max(d.opened, d.closed, d.mergedPrs))
  );

  const renderDimensionBars = (
    title: string,
    rows: DimensionRow[],
    activeKey: string,
    onSelect: (key: string) => void,
    colorFn: (key: string) => string
  ) => {
    const maxTotal = Math.max(1, ...rows.map((r) => r.total));
    return (
      <div className="gh-panel">
        <div className="gh-panel-head">
          <h3>{title}</h3>
          {activeKey && (
            <button type="button" className="gh-clear-chip" onClick={() => onSelect('')}>
              Clear: {activeKey} ✕
            </button>
          )}
        </div>
        <div className="gh-bars">
          {rows.slice(0, 7).map((row) => {
            const isSelected = activeKey === row.key;
            const c = colorFn(row.key);
            const totalPct = Math.round((row.total / maxTotal) * 100);
            const openPct = row.total ? Math.round((row.open / row.total) * 100) : 0;
            return (
              <button
                key={row.key}
                type="button"
                className={`gh-bar-row ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelect(isSelected ? '' : row.key)}
                title={`Click to filter by ${row.key} (${row.open} open, ${row.closed} closed)`}
              >
                <div className="gh-bar-labels">
                  <span className="gh-bar-key">{row.key}</span>
                  <span className="mono tiny muted">
                    {row.open > 0 ? `${row.open} open · ` : ''}
                    {row.total} total
                  </span>
                </div>
                <div className="gh-bar-track">
                  <div
                    className="gh-bar-fill"
                    style={{ width: `${Math.max(4, totalPct)}%`, background: c }}
                  >
                    {openPct > 0 && (
                      <span
                        className="gh-bar-open-cap"
                        style={{ width: `${openPct}%` }}
                        title={`${row.open} open`}
                      />
                    )}
                  </div>
                </div>
              </button>
            );
          })}
          {rows.length === 0 && <div className="tiny muted">No data yet.</div>}
        </div>
      </div>
    );
  };

  return (
    <div className="gh-dashboard">
      {/* Header Strip */}
      <div className="gh-header-bar">
        <div>
          <div className="gh-eyebrow">
            {isStark
              ? '◎ STARK MISSION CONTROL // MULTI-DIMENSIONAL GITHUB TELEMETRY'
              : '📊 GitHub Project Holistic & Drill-Down Analytics'}
          </div>
          <h2>
            {data.repo || 'GitHub Repository Not Configured'}{' '}
            <span className="gh-mode-tag">{data.mode === 'demo' ? 'DEMO DATA' : 'LIVE SYNC'}</span>
          </h2>
        </div>
        <div className="gh-header-actions">
          {hasActiveFilter && (
            <button type="button" className="ghost-btn" onClick={clearFilters}>
              Reset All Filters
            </button>
          )}
          <button type="button" className="ghost-btn" onClick={onRefresh} disabled={loading}>
            {loading ? 'Refreshing…' : '↻ Refresh GitHub'}
          </button>
        </div>
      </div>

      {data.error && (
        <div className="gh-alert">
          <strong>GitHub Notice:</strong> {data.error}
        </div>
      )}

      {/* Holistic Executive KPI Ribbon */}
      <section className="gh-kpi-grid">
        <div className="gh-kpi-card">
          <div className="gh-kpi-label">Total Tracked Issues</div>
          <div className="gh-kpi-value">{kpis.totalIssues}</div>
          <div className="gh-kpi-sub">
            <span className="kpi-open">{kpis.openIssues} open</span> ·{' '}
            <span className="kpi-closed">{kpis.closedIssues} resolved ({kpis.closureRatePct}%)</span>
          </div>
        </div>

        <div className="gh-kpi-card">
          <div className="gh-kpi-label">Factory Automated</div>
          <div className="gh-kpi-value accent">{kpis.factoryIssues}</div>
          <div className="gh-kpi-sub">
            {kpis.scionLinkedIssues} matched directly to Scion runs
          </div>
        </div>

        <div className="gh-kpi-card">
          <div className="gh-kpi-label">Pull Requests Merged</div>
          <div className="gh-kpi-value green">{kpis.mergedPrs}</div>
          <div className="gh-kpi-sub">{kpis.openPrs} open PRs in flight</div>
        </div>

        <div className="gh-kpi-card">
          <div className="gh-kpi-label">Median Cycle Time</div>
          <div className="gh-kpi-value">{kpis.medianCycleLabel}</div>
          <div className="gh-kpi-sub">Issue opened → resolved</div>
        </div>

        <div className={`gh-kpi-card ${kpis.highImpactOpen > 0 ? 'alert' : ''}`}>
          <div className="gh-kpi-label">High-Impact Open</div>
          <div className="gh-kpi-value">{kpis.highImpactOpen}</div>
          <div className="gh-kpi-sub">blocked / degraded / critical</div>
        </div>
      </section>

      {/* Multi-Dimensional Analytics Grid */}
      <section className="gh-analytics-grid">
        {/* Dimension 1: Category */}
        {renderDimensionBars(
          'By Category (click to filter)',
          dimensions.categories,
          categoryFilter,
          setCategoryFilter,
          categoryColor
        )}

        {/* Dimension 2: Impact / Severity */}
        {renderDimensionBars(
          'By Impact / Severity',
          dimensions.impacts,
          impactFilter,
          setImpactFilter,
          impactColor
        )}

        {/* Dimension 3: Intake Source */}
        {renderDimensionBars(
          'By Intake Source',
          dimensions.sources,
          sourceFilter,
          setSourceFilter,
          () => (isStark ? '#00e5ff' : '#6366f1')
        )}

        {/* Dimension 4: End-to-End Factory Pipeline Funnel */}
        <div className="gh-panel">
          <div className="gh-panel-head">
            <h3>Factory Delivery Funnel</h3>
            <span className="tiny muted">Intake → Scion → Merge</span>
          </div>
          <div className="gh-funnel">
            {funnel.map((step) => (
              <div key={step.stage} className="gh-funnel-row">
                <div className="gh-bar-labels">
                  <span>{step.stage}</span>
                  <span className="mono tiny">
                    {step.count} ({step.pct}%)
                  </span>
                </div>
                <div className="gh-bar-track">
                  <div
                    className="gh-bar-fill funnel"
                    style={{ width: `${Math.max(4, Math.min(100, step.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dimension 5: Daily Throughput Timeline */}
        <div className="gh-panel span-2">
          <div className="gh-panel-head">
            <h3>Daily Velocity (Opened vs. Resolved vs. PRs Merged)</h3>
            <div className="gh-legend tiny">
              <span className="leg-dot opened" /> Opened
              <span className="leg-dot closed" /> Resolved
              <span className="leg-dot merged" /> PR Merged
            </div>
          </div>
          <div className="gh-timeline-chart">
            {timeline.map((day) => (
              <div
                key={day.date}
                className="gh-day-col"
                title={`${day.date}: ${day.opened} opened, ${day.closed} resolved, ${day.mergedPrs} PRs merged`}
              >
                <div className="gh-day-bars">
                  <span
                    className="day-bar opened"
                    style={{ height: `${Math.round((day.opened / maxDayVal) * 90)}px` }}
                  />
                  <span
                    className="day-bar closed"
                    style={{ height: `${Math.round((day.closed / maxDayVal) * 90)}px` }}
                  />
                  <span
                    className="day-bar merged"
                    style={{ height: `${Math.round((day.mergedPrs / maxDayVal) * 90)}px` }}
                  />
                </div>
                <span className="gh-day-label mono">{day.date.slice(5)}</span>
              </div>
            ))}
            {timeline.length === 0 && <div className="tiny muted">No recent timeline activity.</div>}
          </div>
        </div>

        {/* Dimension 6: Scion Specialist Utilization */}
        <div className="gh-panel">
          <div className="gh-panel-head">
            <h3>Scion Specialist Activity</h3>
            <span className="tiny muted">Runs joined by #issue</span>
          </div>
          <div className="gh-chip-cloud">
            {dimensions.specialists.map((sp) => (
              <span key={sp.key} className="gh-stat-chip">
                <strong>{sp.key}</strong>
                <span className="mono">{sp.count}</span>
              </span>
            ))}
            {dimensions.specialists.length === 0 && (
              <span className="tiny muted">No issue-linked Scion runs yet.</span>
            )}
          </div>
        </div>
      </section>

      {/* Granular Drill-Down Explorer */}
      <section className="gh-panel gh-explorer">
        <div className="gh-explorer-controls">
          <div className="gh-explorer-title">
            <h3>Issue &amp; Factory Drill-Down</h3>
            <span className="mono tiny muted">
              Showing {filteredIssues.length} of {data.issues.length}
            </span>
          </div>

          <div className="gh-filter-bar">
            <input
              type="search"
              className="gh-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search #number, title, label…"
            />

            <div className="segmented">
              {(['all', 'open', 'closed'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={stateFilter === s ? 'active' : ''}
                  onClick={() => setStateFilter(s)}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="segmented">
              <button
                type="button"
                className={scopeFilter === 'all' ? 'active' : ''}
                onClick={() => setScopeFilter('all')}
              >
                All
              </button>
              <button
                type="button"
                className={scopeFilter === 'factory' ? 'active' : ''}
                onClick={() => setScopeFilter('factory')}
              >
                Factory
              </button>
              <button
                type="button"
                className={scopeFilter === 'scion' ? 'active' : ''}
                onClick={() => setScopeFilter('scion')}
              >
                Has Scion Runs
              </button>
            </div>

            <select
              className="select-pill"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort issues"
            >
              <option value="newest">Newest #</option>
              <option value="oldest">Oldest #</option>
              <option value="runs">Most Scion Runs</option>
              <option value="cycle">Longest Cycle Time</option>
            </select>
          </div>
        </div>

        <div className="gh-table-wrap">
          <table className="gh-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Issue &amp; Labels</th>
                <th>Stage</th>
                <th>Category</th>
                <th>Impact</th>
                <th>Scion Runs</th>
                <th>PRs</th>
                <th>Cycle</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.slice(0, 120).map((issue) => (
                <tr
                  key={issue.number}
                  className={selectedIssue?.number === issue.number ? 'selected' : ''}
                  onClick={() => setSelectedIssue(issue)}
                >
                  <td className="mono">#{issue.number}</td>
                  <td>
                    <div className="gh-issue-title">{issue.title}</div>
                    <div className="gh-issue-labels">
                      {issue.labels.slice(0, 4).map((l) => (
                        <span key={l} className="gh-mini-label">
                          {l}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className={`gh-stage-pill stage-${issue.stage}`}>
                      {issue.stage.replace('_', ' ')}
                    </span>
                  </td>
                  <td>
                    <span className="mono tiny" style={{ color: categoryColor(issue.category) }}>
                      {issue.category}
                    </span>
                  </td>
                  <td>
                    <span className="mono tiny" style={{ color: impactColor(issue.impact) }}>
                      {issue.impact}
                    </span>
                  </td>
                  <td className="mono">
                    {issue.scionRuns.length > 0 ? (
                      <span className="gh-run-badge">{issue.scionRuns.length} run(s)</span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="mono">
                    {issue.linkedPrs.length > 0
                      ? issue.linkedPrs.map((p) => `#${p.number}`).join(', ')
                      : '—'}
                  </td>
                  <td className="mono tiny">{issue.cycleLabel}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="gh-row-actions">
                      {issue.sprintId && (
                        <button
                          type="button"
                          className="gh-replay-chip"
                          onClick={() => onReplaySprint(issue.sprintId!)}
                          title="Watch this issue's Scion sprint in Story/Mission Replay"
                        >
                          ▶ Replay
                        </button>
                      )}
                      {issue.url && (
                        <a
                          href={issue.url}
                          target="_blank"
                          rel="noreferrer"
                          className="gh-ext-chip"
                        >
                          GH ↗
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredIssues.length === 0 && (
                <tr>
                  <td colSpan={9} className="muted small" style={{ textAlign: 'center', padding: 24 }}>
                    No issues match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Issue-to-Scion Detail Slide-Over Drawer */}
      {selectedIssue && (
        <aside className="agent-drawer gh-detail-drawer" aria-label="Issue Detail">
          <div className="drawer-header">
            <div>
              <div className="mono tiny muted">
                #{selectedIssue.number} · {selectedIssue.state.toUpperCase()} · Opened{' '}
                {formatDateShort(selectedIssue.createdAt)}
              </div>
              <h2 style={{ margin: '4px 0 0 0', fontSize: 15 }}>{selectedIssue.title}</h2>
            </div>
            <button
              type="button"
              className="icon-close"
              onClick={() => setSelectedIssue(null)}
              aria-label="Close detail"
            >
              ✕
            </button>
          </div>

          <div className="drawer-badges">
            <span className={`gh-stage-pill stage-${selectedIssue.stage}`}>
              {selectedIssue.stage.replace('_', ' ')}
            </span>
            <span className="pill neutral">{selectedIssue.category}</span>
            <span className="pill neutral">impact: {selectedIssue.impact}</span>
            <span className="pill neutral">cycle: {selectedIssue.cycleLabel}</span>
          </div>

          <div className="drawer-actions" style={{ display: 'flex', gap: 8 }}>
            {selectedIssue.url && (
              <a
                href={selectedIssue.url}
                target="_blank"
                rel="noreferrer"
                className="primary-link-btn"
                style={{ flex: 1 }}
              >
                Open Issue on GitHub ↗
              </a>
            )}
            {selectedIssue.sprintId && (
              <button
                type="button"
                className="story-launch-btn"
                onClick={() => onReplaySprint(selectedIssue.sprintId!)}
              >
                ▶ Replay Sprint
              </button>
            )}
          </div>

          {selectedIssue.linkedPrs.length > 0 && (
            <section className="drawer-section">
              <h3>Linked Pull Requests</h3>
              <ul className="message-list">
                {selectedIssue.linkedPrs.map((pr) => (
                  <li key={pr.number} className="message-item">
                    <div className="message-meta">
                      <span className="mono">
                        PR #{pr.number} · {pr.state.toUpperCase()}
                      </span>
                      {pr.url && (
                        <a href={pr.url} target="_blank" rel="noreferrer" className="gh-ext-chip">
                          View PR ↗
                        </a>
                      )}
                    </div>
                    <p>{pr.title}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="drawer-section">
            <h3>Linked Scion Factory Runs ({selectedIssue.scionRuns.length})</h3>
            {selectedIssue.scionRuns.length === 0 ? (
              <p className="muted small">No Scion agent runs matched issue #{selectedIssue.number}.</p>
            ) : (
              <ul className="message-list">
                {selectedIssue.scionRuns.map((run) => (
                  <li key={run.id} className="message-item">
                    <div className="message-meta">
                      <span className="mono">{run.roleLabel}</span>
                      <span className={`pill status-${run.officeStatus}`}>{run.officeStatus}</span>
                    </div>
                    <div className="mono tiny muted" style={{ marginBottom: 4 }}>
                      {run.name}
                    </div>
                    <div className="tiny muted">
                      {run.model || 'default'} {run.activity ? `· ${run.activity}` : ''}
                    </div>
                    {run.scionUrl && (
                      <a
                        href={run.scionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="gh-ext-chip"
                        style={{ display: 'inline-block', marginTop: 6 }}
                      >
                        Open in Scion ↗
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {selectedIssue.bodyPreview && (
            <section className="drawer-section">
              <h3>Issue Brief</h3>
              <pre className="story-raw-pre" style={{ maxHeight: 220 }}>
                {selectedIssue.bodyPreview}
              </pre>
            </section>
          )}
        </aside>
      )}
    </div>
  );
};
