import React from 'react';
import type {
  InterfaceTheme,
  MainSurface,
  OfficeSnapshot,
  SeatingMode,
  ViewFilter,
} from '../types/office';

interface TopBarProps {
  snapshot: OfficeSnapshot | null;
  theme: InterfaceTheme;
  surface: MainSurface;
  mode: 'live' | 'demo';
  selectedProjectId: string;
  viewFilter: ViewFilter;
  seatingMode: SeatingMode;
  showAllBubbles: boolean;
  replayOpen: boolean;
  sseConnected: boolean;
  onThemeChange: (theme: InterfaceTheme) => void;
  onSurfaceChange: (surface: MainSurface) => void;
  onModeChange: (mode: 'live' | 'demo') => void;
  onProjectChange: (projectId: string) => void;
  onViewFilterChange: (filter: ViewFilter) => void;
  onSeatingModeChange: (seating: SeatingMode) => void;
  onToggleBubbles: () => void;
  onToggleReplay: () => void;
  onOpenCast: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  snapshot,
  theme,
  surface,
  mode,
  selectedProjectId,
  viewFilter,
  seatingMode,
  showAllBubbles,
  replayOpen,
  sseConnected,
  onThemeChange,
  onSurfaceChange,
  onModeChange,
  onProjectChange,
  onViewFilterChange,
  onSeatingModeChange,
  onToggleBubbles,
  onToggleReplay,
  onOpenCast,
}) => {
  const hubConnected = snapshot?.hub.connected ?? false;
  const counts = snapshot?.counts;
  const scionUrl = snapshot?.scionPublicUrl || '';
  const isStark = theme === 'stark';

  return (
    <header className={`topbar ${isStark ? 'stark-topbar' : ''}`}>
      <div className="topbar-left">
        <div className="brand">
          <span className="brand-mark">{isStark ? '◎' : '◈'}</span>
          <div>
            <div className="brand-title">
              {isStark ? 'STARK // SCION HUD' : 'Scion Virtual Office'}
            </div>
            <div className="brand-sub">
              <span
                className={`status-dot ${
                  mode === 'demo'
                    ? 'demo'
                    : hubConnected && sseConnected
                      ? 'online'
                      : 'offline'
                }`}
              />
              {mode === 'demo'
                ? isStark
                  ? 'SIMULATION_MODE // LIVE_SPRINT'
                  : 'Demo Simulation · Live Sprint'
                : hubConnected
                  ? isStark
                    ? `SCION_CORE v${snapshot?.hub.scionVersion || '0.4'} // ONLINE`
                    : `Scion ${snapshot?.hub.scionVersion || 'Hub'} · Live`
                  : isStark
                    ? 'HUB_LINK // OFFLINE'
                    : 'Scion Hub Unreachable'}
            </div>
          </div>
        </div>

        <div className="segmented theme-switcher" role="group" aria-label="Interface style">
          <button
            type="button"
            className={surface === 'canvas' && theme === 'office' ? 'active' : ''}
            onClick={() => {
              onSurfaceChange('canvas');
              onThemeChange('office');
            }}
            title="ChatDev-style Pixel Virtual Office"
          >
            🏢 Studio
          </button>
          <button
            type="button"
            className={surface === 'canvas' && theme === 'stark' ? 'active stark-tab-active' : ''}
            onClick={() => {
              onSurfaceChange('canvas');
              onThemeChange('stark');
            }}
            title="Tony Stark / J.A.R.V.I.S. Holographic HUD"
          >
            ⚡ Stark HUD
          </button>
          <button
            type="button"
            className={surface === 'project' ? 'active' : ''}
            onClick={() => onSurfaceChange('project')}
            title="Multi-dimensional GitHub Project & Factory Analytics Dashboard"
          >
            📊 GH Project
          </button>
        </div>

        <div className="segmented" role="group" aria-label="Source mode">
          <button
            type="button"
            className={mode === 'live' ? 'active' : ''}
            onClick={() => onModeChange('live')}
          >
            {isStark ? 'LIVE' : 'Live Scion'}
          </button>
          <button
            type="button"
            className={mode === 'demo' ? 'active' : ''}
            onClick={() => onModeChange('demo')}
          >
            {isStark ? 'SIM' : 'Demo Sprint'}
          </button>
        </div>

        {snapshot && snapshot.projects.length > 0 && mode === 'live' && (
          <select
            className="select-pill"
            value={selectedProjectId}
            onChange={(e) => onProjectChange(e.target.value)}
            aria-label="Filter Scion project"
          >
            <option value="">All Projects ({snapshot.projects.length})</option>
            {snapshot.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="topbar-center">
        {counts && (
          <div className="metric-strip">
            <span className="metric working" title="Working agents">
              ● {counts.working} active
            </span>
            {counts.waiting > 0 && (
              <span className="metric waiting" title="Waiting on human input">
                ! {counts.waiting} waiting
              </span>
            )}
            {counts.error > 0 && (
              <span className="metric error" title="Error / limits exceeded">
                ▲ {counts.error} alert
              </span>
            )}
            <span className="metric muted" title="Distinct roles / total runs">
              {counts.roles} roles · {counts.total} runs
            </span>
          </div>
        )}
      </div>

      <div className="topbar-right">
        <div className="segmented" role="group" aria-label="Agent filter">
          <button
            type="button"
            className={viewFilter === 'roles' ? 'active' : ''}
            onClick={() => onViewFilterChange('roles')}
            title="Show latest agent per role"
          >
            Team
          </button>
          <button
            type="button"
            className={viewFilter === 'active' ? 'active' : ''}
            onClick={() => onViewFilterChange('active')}
            title="Show active agents only"
          >
            Active
          </button>
          <button
            type="button"
            className={viewFilter === 'all' ? 'active' : ''}
            onClick={() => onViewFilterChange('all')}
            title="Show all runs"
          >
            All
          </button>
        </div>

        <button
          type="button"
          className={`ghost-btn ${seatingMode === 'desks' ? 'active' : ''}`}
          onClick={() =>
            onSeatingModeChange(seatingMode === 'dynamic' ? 'desks' : 'dynamic')
          }
          title="Toggle dynamic standby vs. all agents engaged"
        >
          {isStark
            ? seatingMode === 'dynamic'
              ? 'Orbital Auto'
              : 'All Engaged'
            : seatingMode === 'dynamic'
              ? 'Dynamic Seating'
              : 'At Desks'}
        </button>

        <button
          type="button"
          className={`ghost-btn ${showAllBubbles ? 'active' : ''}`}
          onClick={onToggleBubbles}
          title="Pin callouts on canvas"
        >
          {isStark ? 'Callouts' : 'Bubbles'}
        </button>

        <button
          type="button"
          className={`story-launch-btn ${replayOpen ? 'active' : ''}`}
          onClick={onToggleReplay}
          title="Watch past sprints & interactions with narration"
        >
          {isStark ? '⚡ Mission Replay' : '🎬 Story Replay'}
        </button>

        <button
          type="button"
          className="ghost-btn"
          onClick={onOpenCast}
          title="Meet the studio cast & how Google Scion works"
        >
          {isStark ? '◎ Core Spec' : '🎭 Meet the Cast'}
        </button>

        {scionUrl && (
          <a
            className="scion-link-btn"
            href={scionUrl}
            target="_blank"
            rel="noreferrer"
          >
            Scion Dashboard ↗
          </a>
        )}
      </div>
    </header>
  );
};
