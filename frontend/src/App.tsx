import React, { useEffect, useMemo, useState } from 'react';
import { ActivityTicker } from './components/ActivityTicker';
import { AgentDrawer } from './components/AgentDrawer';
import { CastModal } from './components/CastModal';
import { OfficeCanvas } from './components/OfficeCanvas';
import { ProjectDashboard } from './components/ProjectDashboard';
import { StarkCanvas } from './components/StarkCanvas';
import { StarkSvgLayers } from './components/StarkSvgLayers';
import { StoryTheater } from './components/StoryTheater';
import { TopBar } from './components/TopBar';
import type { StoryOverlayState } from './office/engine';
import type {
  CastGuideEntry,
  GitHubDashboardData,
  InterfaceTheme,
  MainSurface,
  OfficeAgent,
  OfficeSnapshot,
  OfficeStatus,
  SeatingMode,
  SprintEpisode,
  SprintsPayload,
  ViewFilter,
} from './types/office';

function initialModeFromUrl(): 'live' | 'demo' {
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'demo' ? 'demo' : 'live';
}

function initialThemeFromUrl(): InterfaceTheme {
  const params = new URLSearchParams(window.location.search);
  const v = (params.get('view') || params.get('theme') || '').toLowerCase();
  return v === 'stark' ? 'stark' : 'office';
}

function initialSurfaceFromUrl(): MainSurface {
  const params = new URLSearchParams(window.location.search);
  const v = (params.get('view') || params.get('surface') || '').toLowerCase();
  return v === 'project' || v === 'github' ? 'project' : 'canvas';
}

const SPEEDS = [0.75, 1, 1.5, 2];

export const App: React.FC = () => {
  const [theme, setTheme] = useState<InterfaceTheme>(initialThemeFromUrl);
  const [surface, setSurface] = useState<MainSurface>(initialSurfaceFromUrl);
  const [mode, setMode] = useState<'live' | 'demo'>(initialModeFromUrl);
  const [ghData, setGhData] = useState<GitHubDashboardData | null>(null);
  const [ghLoading, setGhLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<OfficeSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [viewFilter, setViewFilter] = useState<ViewFilter>('roles');
  const [seatingMode, setSeatingMode] = useState<SeatingMode>('desks');
  const [showAllBubbles, setShowAllBubbles] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [focusAgentId, setFocusAgentId] = useState<string | null>(null);

  // Storybook Theater & Past Sprint Replay state
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [castModalOpen, setCastModalOpen] = useState(false);
  const [sprintsLoading, setSprintsLoading] = useState(false);
  const [sprints, setSprints] = useState<SprintEpisode[]>([]);
  const [sprintAgents, setSprintAgents] = useState<OfficeAgent[]>([]);
  const [castGuide, setCastGuide] = useState<CastGuideEntry[]>([]);
  const [selectedSprintId, setSelectedSprintId] = useState('');
  const [beatIndex, setBeatIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1); // 1x default
  const [storyMode, setStoryMode] = useState(true); // Goofy Disney Explainer on by default!
  const [directorCam, setDirectorCam] = useState(true);

  const speed = SPEEDS[speedIdx];

  // Fetch live snapshot + SSE stream
  useEffect(() => {
    let closed = false;
    setSseConnected(false);

    const query = new URLSearchParams({ mode });
    if (selectedProjectId && mode === 'live') {
      query.set('project', selectedProjectId);
    }

    fetch(`/api/snapshot?${query.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: OfficeSnapshot | null) => {
        if (!closed && data) {
          setSnapshot(data);
        }
      })
      .catch(() => {});

    if (selectedProjectId && mode === 'live') {
      const timer = window.setInterval(() => {
        fetch(`/api/snapshot?${query.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data: OfficeSnapshot | null) => {
            if (!closed && data) {
              setSnapshot(data);
              setSseConnected(true);
            }
          })
          .catch(() => setSseConnected(false));
      }, 2500);
      return () => {
        closed = true;
        window.clearInterval(timer);
      };
    }

    const es = new EventSource(`/api/stream?mode=${mode}`);
    es.onopen = () => {
      if (!closed) setSseConnected(true);
    };
    es.addEventListener('snapshot', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as OfficeSnapshot;
        if (!closed) {
          setSnapshot(data);
          setSseConnected(true);
        }
      } catch {
        // ignore malformed frame
      }
    });
    es.onerror = () => {
      if (!closed) setSseConnected(false);
    };

    return () => {
      closed = true;
      es.close();
    };
  }, [mode, selectedProjectId]);

  useEffect(() => {
    if (mode === 'demo') {
      setSeatingMode('dynamic');
    }
  }, [mode]);

  const loadGitHubDashboard = (forceRefresh = false) => {
    setGhLoading(true);
    const params = new URLSearchParams({ mode });
    if (forceRefresh) params.set('refresh', 'true');
    fetch(`/api/github/dashboard?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: GitHubDashboardData | null) => {
        if (payload) setGhData(payload);
      })
      .catch(() => {})
      .finally(() => setGhLoading(false));
  };

  useEffect(() => {
    if (surface !== 'project') return;
    loadGitHubDashboard(false);
  }, [surface, mode]);

  // Fetch all past Sprints + Cast Guide whenever Theater or Cast Modal opens
  useEffect(() => {
    if (!theaterOpen && !castModalOpen) return;
    let cancelled = false;
    setSprintsLoading(true);
    const params = new URLSearchParams({ mode });
    if (selectedProjectId && mode === 'live') {
      params.set('project', selectedProjectId);
    }
    fetch(`/api/sprints?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SprintsPayload | null) => {
        if (cancelled || !data) return;
        setSprints(data.sprints || []);
        setCastGuide(data.castGuide || []);
        setSprintAgents(data.agents || []);
        if (data.sprints && data.sprints.length > 0) {
          setSelectedSprintId((prev) =>
            data.sprints.some((s) => s.id === prev) ? prev : data.sprints[0].id
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSprintsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [theaterOpen, castModalOpen, mode, selectedProjectId]);

  const currentSprint = useMemo(
    () => sprints.find((s) => s.id === selectedSprintId) ?? sprints[0] ?? null,
    [sprints, selectedSprintId]
  );

  const beats = currentSprint?.beats ?? [];
  const currentBeat = beats[Math.min(beatIndex, Math.max(0, beats.length - 1))] ?? null;

  // Auto-advance storybook beats when Playing
  useEffect(() => {
    if (!theaterOpen || !playing || beats.length <= 1) return;
    const intervalMs = Math.max(1200, Math.round(3600 / speed));
    const id = window.setInterval(() => {
      setBeatIndex((prev) => {
        if (prev >= beats.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [theaterOpen, playing, beats.length, speed]);

  // Keynote-friendly keyboard navigation in Story Theater (Space, Left, Right)
  useEffect(() => {
    if (!theaterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setBeatIndex((i) => Math.min(Math.max(0, beats.length - 1), i + 1));
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setBeatIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [theaterOpen, beats.length]);

  const visibleAgents = useMemo(() => {
    // In Story Theater, focus the floor on the selected Episode's actual cast!
    if (theaterOpen && currentSprint) {
      const pool = sprintAgents.length > 0 ? sprintAgents : snapshot?.agents ?? [];
      const epIdSet = new Set(currentSprint.agentIds);
      const epAgents = pool.filter((a) => epIdSet.has(a.id));
      if (epAgents.length > 0) {
        // For "Full Studio Reel", keep latest per role so 36+ runs stay readable
        if (currentSprint.id === 'full-studio-reel') {
          return epAgents.filter((a) => a.isRoleRepresentative);
        }
        return epAgents;
      }
    }
    const all = snapshot?.agents ?? [];
    if (viewFilter === 'active') {
      return all.filter((a) => a.officeStatus === 'working' || a.officeStatus === 'waiting');
    }
    if (viewFilter === 'roles') {
      return all.filter((a) => a.isRoleRepresentative);
    }
    return all;
  }, [theaterOpen, currentSprint, sprintAgents, snapshot, viewFilter]);

  const storyOverlay: StoryOverlayState | undefined = useMemo(() => {
    if (!theaterOpen || !currentBeat || beats.length === 0) return undefined;
    const statusByAgent: Record<string, OfficeStatus> = {};
    const speechByAgent: Record<string, string> = {};

    // Initialize everyone in this episode as chilling in the lounge until their turn arrives!
    for (const a of visibleAgents) {
      statusByAgent[a.id] = 'idle';
    }

    const endIdx = Math.min(beatIndex, beats.length - 1);
    for (let i = 0; i <= endIdx; i++) {
      const b = beats[i];
      if (!b.agentId) continue;
      if (b.kind === 'agent_spawn' || b.kind === 'handoff') {
        statusByAgent[b.agentId] = 'working';
      } else if (b.kind === 'complete') {
        statusByAgent[b.agentId] = 'completed';
      } else if (b.kind === 'plot_twist') {
        statusByAgent[b.agentId] = 'error';
      } else if (b.kind === 'waiting') {
        statusByAgent[b.agentId] = 'waiting';
      } else if (b.kind === 'message') {
        statusByAgent[b.agentId] = b.status;
      }
    }

    speechByAgent[currentBeat.agentId] = storyMode
      ? theme === 'stark'
        ? currentBeat.starkSpeechBubble || currentBeat.speechBubble
        : currentBeat.speechBubble
      : currentBeat.rawText.slice(0, 110);

    return {
      activeAgentId: currentBeat.agentId,
      beatId: currentBeat.id,
      mood: currentBeat.mood,
      nickname:
        theme === 'stark'
          ? currentBeat.starkCallsign || currentBeat.nickname
          : currentBeat.nickname,
      emoji: currentBeat.emoji,
      handoffFromId: currentBeat.handoffFromId ?? null,
      handoffToId: currentBeat.handoffToId ?? null,
      statusByAgent,
      speechByAgent,
      storybookMode: storyMode,
    };
  }, [theaterOpen, currentBeat, beats, beatIndex, visibleAgents, storyMode, theme]);

  const selectedAgent = useMemo(() => {
    if (!selectedAgentId) return null;
    const pool = theaterOpen && sprintAgents.length > 0 ? sprintAgents : snapshot?.agents ?? [];
    return pool.find((a) => a.id === selectedAgentId) ?? null;
  }, [selectedAgentId, theaterOpen, sprintAgents, snapshot]);

  const handleSendMessage = async (agent: OfficeAgent, text: string) => {
    const resp = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        agentName: agent.name,
        projectId: agent.projectId || undefined,
        mode,
      }),
    });
    if (!resp.ok) {
      const detail = await resp.json().catch(() => ({ detail: 'Request failed' }));
      throw new Error(detail.detail || `HTTP ${resp.status}`);
    }
  };

  const openTheater = () => {
    setSelectedAgentId(null);
    setBeatIndex(0);
    setTheaterOpen(true);
    setPlaying(true);
  };

  const handleThemeChange = (next: InterfaceTheme) => {
    setTheme(next);
    const url = new URL(window.location.href);
    url.searchParams.set('view', next);
    window.history.replaceState({}, '', url.toString());
  };

  const handleSurfaceChange = (next: MainSurface) => {
    setSurface(next);
    const url = new URL(window.location.href);
    url.searchParams.set('view', next === 'project' ? 'project' : theme);
    window.history.replaceState({}, '', url.toString());
  };

  const jumpToSprintReplay = (sprintId: string) => {
    setSurface('canvas');
    setSelectedAgentId(null);
    setSelectedSprintId(sprintId);
    setBeatIndex(0);
    setTheaterOpen(true);
    setPlaying(true);
  };

  const progressPct =
    theaterOpen && beats.length > 0
      ? Math.round(((beatIndex + 1) / beats.length) * 100)
      : visibleAgents.length > 0
        ? Math.round(
            (visibleAgents.filter((a) => a.officeStatus === 'completed').length /
              visibleAgents.length) *
              100
          )
        : 0;

  return (
    <div className={`app-shell theme-${theme}`}>
      <TopBar
        snapshot={snapshot}
        theme={theme}
        surface={surface}
        mode={mode}
        selectedProjectId={selectedProjectId}
        viewFilter={viewFilter}
        seatingMode={seatingMode}
        showAllBubbles={showAllBubbles}
        replayOpen={theaterOpen}
        sseConnected={sseConnected}
        onThemeChange={handleThemeChange}
        onSurfaceChange={handleSurfaceChange}
        onModeChange={(next) => {
          setMode(next);
          setSelectedAgentId(null);
          setSelectedSprintId('');
          setBeatIndex(0);
          setPlaying(false);
        }}
        onProjectChange={setSelectedProjectId}
        onViewFilterChange={setViewFilter}
        onSeatingModeChange={setSeatingMode}
        onToggleBubbles={() => setShowAllBubbles((v) => !v)}
        onToggleReplay={() => {
          if (surface === 'project') {
            setSurface('canvas');
            openTheater();
            return;
          }
          if (theaterOpen) {
            setTheaterOpen(false);
            setPlaying(false);
          } else {
            openTheater();
          }
        }}
        onOpenCast={() => setCastModalOpen(true)}
      />

      <main
        className={`studio-stage ${selectedAgent ? 'drawer-open' : ''} ${
          theaterOpen ? 'theater-open' : ''
        } ${surface === 'project' ? 'project-surface' : ''}`}
      >
        {surface === 'project' ? (
          <ProjectDashboard
            data={ghData}
            loading={ghLoading}
            theme={theme}
            onRefresh={() => loadGitHubDashboard(true)}
            onReplaySprint={jumpToSprintReplay}
          />
        ) : (
          <>
            {snapshot && !snapshot.hub.connected && mode === 'live' && (
              <div className="banner-notice">
                <span>
                  Scion Hub at <code>{snapshot.hub.endpoint}</code> is unreachable (
                  {snapshot.hub.error || 'connection failed'}).
                </span>
                <button type="button" onClick={() => setMode('demo')}>
                  Preview Demo Sprint
                </button>
              </div>
            )}

            {theme === 'stark' ? (
              <>
                <StarkCanvas
                  agents={visibleAgents}
                  handoffs={theaterOpen ? [] : snapshot?.handoffs ?? []}
                  seatingMode={theaterOpen ? 'dynamic' : seatingMode}
                  selectedAgentId={selectedAgentId}
                  focusAgentId={focusAgentId}
                  directorFollowAgentId={
                    theaterOpen && directorCam && currentBeat ? currentBeat.agentId : null
                  }
                  showAllBubbles={showAllBubbles || theaterOpen}
                  storyOverlay={storyOverlay}
                  onSelectAgent={(agent) => {
                    setSelectedAgentId(agent?.id ?? null);
                  }}
                />
                <StarkSvgLayers
                  snapshot={snapshot}
                  visibleAgents={visibleAgents}
                  activeMood={currentBeat?.mood}
                  progressPct={progressPct}
                  replayOpen={theaterOpen}
                />
              </>
            ) : (
              <OfficeCanvas
                agents={visibleAgents}
                handoffs={theaterOpen ? [] : snapshot?.handoffs ?? []}
                seatingMode={theaterOpen ? 'dynamic' : seatingMode}
                selectedAgentId={selectedAgentId}
                focusAgentId={focusAgentId}
                directorFollowAgentId={
                  theaterOpen && directorCam && currentBeat ? currentBeat.agentId : null
                }
                showAllBubbles={showAllBubbles || theaterOpen}
                storyOverlay={storyOverlay}
                onSelectAgent={(agent) => {
                  setSelectedAgentId(agent?.id ?? null);
                }}
              />
            )}

            {!theaterOpen && (
              <ActivityTicker
                messages={snapshot?.messages ?? []}
                onFocusAgentId={(agentId) => {
                  setSelectedAgentId(agentId);
                  setFocusAgentId(agentId);
                  window.setTimeout(() => setFocusAgentId(null), 150);
                }}
              />
            )}

            <AgentDrawer
              agent={selectedAgent}
              mode={mode}
              allowSendMessage={snapshot?.allowSendMessage ?? false}
              onClose={() => setSelectedAgentId(null)}
              onSendMessage={handleSendMessage}
            />

            {theaterOpen && (
              <StoryTheater
                theme={theme}
                sprints={sprints}
                selectedSprintId={currentSprint?.id ?? ''}
                beatIndex={beatIndex}
                playing={playing}
                speed={speed}
                storyMode={storyMode}
                directorCam={directorCam}
                loading={sprintsLoading}
                onSelectSprint={(id) => {
                  setSelectedSprintId(id);
                  setBeatIndex(0);
                  setPlaying(true);
                }}
                onBeatIndexChange={(idx) => {
                  setPlaying(false);
                  setBeatIndex(idx);
                }}
                onTogglePlay={() => {
                  if (beatIndex >= beats.length - 1) {
                    setBeatIndex(0);
                  }
                  setPlaying((p) => !p);
                }}
                onCycleSpeed={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
                onToggleStoryMode={() => setStoryMode((v) => !v)}
                onToggleDirectorCam={() => setDirectorCam((v) => !v)}
                onOpenCast={() => setCastModalOpen(true)}
                onClose={() => {
                  setTheaterOpen(false);
                  setPlaying(false);
                }}
              />
            )}
          </>
        )}

        <CastModal
          open={castModalOpen}
          theme={theme}
          castGuide={castGuide}
          onClose={() => setCastModalOpen(false)}
          onStartStoryReplay={() => {
            setSurface('canvas');
            openTheater();
          }}
        />
      </main>
    </div>
  );
};
