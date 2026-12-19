import React, { useEffect, useMemo, useState } from 'react';
import { ActivityTicker } from './components/ActivityTicker';
import { AgentDrawer } from './components/AgentDrawer';
import { OfficeCanvas } from './components/OfficeCanvas';
import { ReplayBar } from './components/ReplayBar';
import { TopBar } from './components/TopBar';
import type {
  OfficeAgent,
  OfficeSnapshot,
  OfficeStatus,
  ReplayEvent,
  SeatingMode,
  ViewFilter,
} from './types/office';

function initialModeFromUrl(): 'live' | 'demo' {
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'demo' ? 'demo' : 'live';
}

export const App: React.FC = () => {
  const [mode, setMode] = useState<'live' | 'demo'>(initialModeFromUrl);
  const [snapshot, setSnapshot] = useState<OfficeSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [viewFilter, setViewFilter] = useState<ViewFilter>('roles');
  const [seatingMode, setSeatingMode] = useState<SeatingMode>('desks');
  const [showAllBubbles, setShowAllBubbles] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [focusAgentId, setFocusAgentId] = useState<string | null>(null);

  // Replay state
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayEvents, setReplayEvents] = useState<ReplayEvent[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);

  // Fetch initial snapshot + subscribe to SSE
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

    // When filtering a specific project, poll; otherwise stream live SSE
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

  // Switch automatically to dynamic seating when entering Demo mode for lively walking animations
  useEffect(() => {
    if (mode === 'demo') {
      setSeatingMode('dynamic');
    }
  }, [mode]);

  // Load replay timeline when Replay mode opens
  useEffect(() => {
    if (!replayOpen) {
      setReplayPlaying(false);
      return;
    }
    const params = new URLSearchParams({ mode });
    if (selectedProjectId && mode === 'live') {
      params.set('project', selectedProjectId);
    }
    fetch(`/api/replay?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((payload: { events: ReplayEvent[] }) => {
        const evs = payload.events || [];
        setReplayEvents(evs);
        setReplayIndex(Math.max(0, evs.length - 1));
      })
      .catch(() => setReplayEvents([]));
  }, [replayOpen, mode, selectedProjectId]);

  // Auto-advance replay playback
  useEffect(() => {
    if (!replayOpen || !replayPlaying || replayEvents.length <= 1) return;
    const id = window.setInterval(() => {
      setReplayIndex((prev) => {
        if (prev >= replayEvents.length - 1) {
          setReplayPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1250);
    return () => window.clearInterval(id);
  }, [replayOpen, replayPlaying, replayEvents.length]);

  const visibleAgents = useMemo(() => {
    const all = snapshot?.agents ?? [];
    if (viewFilter === 'active') {
      return all.filter((a) => a.officeStatus === 'working' || a.officeStatus === 'waiting');
    }
    if (viewFilter === 'roles') {
      return all.filter((a) => a.isRoleRepresentative);
    }
    return all;
  }, [snapshot, viewFilter]);

  const replayOverride = useMemo(() => {
    if (!replayOpen || replayEvents.length === 0) return undefined;
    const statusByAgent: Record<string, OfficeStatus> = {};
    const speechByAgent: Record<string, string> = {};
    let activeAgentId: string | undefined;

    for (let i = 0; i <= Math.min(replayIndex, replayEvents.length - 1); i++) {
      const ev = replayEvents[i];
      if (!ev.agentId) continue;
      if (ev.kind === 'agent_spawn') {
        statusByAgent[ev.agentId] = 'working';
      } else if (ev.kind === 'agent_state') {
        statusByAgent[ev.agentId] = ev.status;
      } else if (ev.kind === 'message') {
        speechByAgent[ev.agentId] = ev.text;
        statusByAgent[ev.agentId] = 'working';
      }
      if (i === replayIndex) {
        activeAgentId = ev.agentId;
        speechByAgent[ev.agentId] = ev.text;
      }
    }
    return { activeAgentId, statusByAgent, speechByAgent };
  }, [replayOpen, replayEvents, replayIndex]);

  const selectedAgent = useMemo(() => {
    if (!selectedAgentId || !snapshot) return null;
    return snapshot.agents.find((a) => a.id === selectedAgentId) ?? null;
  }, [selectedAgentId, snapshot]);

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

  return (
    <div className="app-shell">
      <TopBar
        snapshot={snapshot}
        mode={mode}
        selectedProjectId={selectedProjectId}
        viewFilter={viewFilter}
        seatingMode={seatingMode}
        showAllBubbles={showAllBubbles}
        replayOpen={replayOpen}
        sseConnected={sseConnected}
        onModeChange={(next) => {
          setMode(next);
          setSelectedAgentId(null);
          setReplayOpen(false);
        }}
        onProjectChange={setSelectedProjectId}
        onViewFilterChange={setViewFilter}
        onSeatingModeChange={setSeatingMode}
        onToggleBubbles={() => setShowAllBubbles((v) => !v)}
        onToggleReplay={() => setReplayOpen((v) => !v)}
      />

      <main className={`studio-stage ${selectedAgent ? 'drawer-open' : ''}`}>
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

        <OfficeCanvas
          agents={visibleAgents}
          handoffs={snapshot?.handoffs ?? []}
          seatingMode={replayOpen ? 'dynamic' : seatingMode}
          selectedAgentId={selectedAgentId}
          focusAgentId={focusAgentId}
          showAllBubbles={showAllBubbles || replayOpen}
          replayOverride={replayOverride}
          onSelectAgent={(agent) => {
            setSelectedAgentId(agent?.id ?? null);
          }}
        />

        {!replayOpen && (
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

        {replayOpen && (
          <ReplayBar
            events={replayEvents}
            index={replayIndex}
            playing={replayPlaying}
            onIndexChange={(idx) => {
              setReplayPlaying(false);
              setReplayIndex(idx);
            }}
            onTogglePlay={() => {
              if (replayIndex >= replayEvents.length - 1) {
                setReplayIndex(0);
              }
              setReplayPlaying((v) => !v);
            }}
            onClose={() => setReplayOpen(false)}
          />
        )}
      </main>
    </div>
  );
};
