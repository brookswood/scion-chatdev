import React, { useEffect, useState } from 'react';
import type { InterfaceTheme, SprintEpisode, StoryBeat } from '../types/office';

interface StoryTheaterProps {
  theme: InterfaceTheme;
  sprints: SprintEpisode[];
  selectedSprintId: string;
  beatIndex: number;
  playing: boolean;
  speed: number;
  storyMode: boolean;
  directorCam: boolean;
  loading: boolean;
  onSelectSprint: (sprintId: string) => void;
  onBeatIndexChange: (next: number) => void;
  onTogglePlay: () => void;
  onCycleSpeed: () => void;
  onToggleStoryMode: () => void;
  onToggleDirectorCam: () => void;
  onOpenCast: () => void;
  onClose: () => void;
}

function moodDotColor(mood: StoryBeat['mood']): string {
  switch (mood) {
    case 'handoff':
      return '#fbbf24';
    case 'celebrate':
      return '#34d399';
    case 'plot_twist':
      return '#ef4444';
    case 'question':
      return '#f59e0b';
    case 'typing':
      return '#38bdf8';
    default:
      return '#a855f7';
  }
}

function pickNarrationVoice(
  voices: SpeechSynthesisVoice[],
  isStark: boolean
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  if (isStark) {
    // Prefer refined British male voices (Paul Bettany / J.A.R.V.I.S. cadence)
    const starkPriority = [
      /daniel.*(premium|enhanced)/i,
      /^daniel\b/i,
      /google uk english male/i,
      /\barthur\b/i,
      /\boliver\b/i,
      /\bmalcolm\b/i,
      /\bjamie\b/i,
      /en[-_]gb/i,
    ];
    for (const pattern of starkPriority) {
      const match = voices.find((v) => pattern.test(v.name) || pattern.test(v.lang));
      if (match) return match;
    }
  } else {
    // Warm, expressive Disney storybook voices
    const storyPriority = [
      /samantha.*(premium|enhanced)/i,
      /^samantha\b/i,
      /google us english/i,
      /\bkaren\b/i,
      /\bmoira\b/i,
      /en[-_]us/i,
    ];
    for (const pattern of storyPriority) {
      const match = voices.find((v) => pattern.test(v.name) || pattern.test(v.lang));
      if (match) return match;
    }
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? voices[0];
}

export const StoryTheater: React.FC<StoryTheaterProps> = ({
  theme,
  sprints,
  selectedSprintId,
  beatIndex,
  playing,
  speed,
  storyMode,
  directorCam,
  loading,
  onSelectSprint,
  onBeatIndexChange,
  onTogglePlay,
  onCycleSpeed,
  onToggleStoryMode,
  onToggleDirectorCam,
  onOpenCast,
  onClose,
}) => {
  const [episodesOpen, setEpisodesOpen] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis.getVoices()
      : []
  );
  const isStark = theme === 'stark';

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => setVoices(window.speechSynthesis.getVoices());
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  const currentSprint =
    sprints.find((s) => s.id === selectedSprintId) ?? sprints[0] ?? null;
  const beats = currentSprint?.beats ?? [];
  const currentBeat = beats[Math.min(beatIndex, Math.max(0, beats.length - 1))] ?? null;

  // Optional browser narrator voice (British J.A.R.V.I.S. in Stark HUD; warm narrator in Studio)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (!voiceEnabled || !currentBeat) return;
    const activeHeadline = isStark
      ? currentBeat.starkHeadline || currentBeat.headline
      : currentBeat.headline;
    const activeNarration = isStark
      ? currentBeat.starkNarration || currentBeat.narration
      : currentBeat.narration;
    const rawSpeech = storyMode ? `${activeHeadline}. ${activeNarration}` : currentBeat.rawText;
    const cleaned = rawSpeech
      .replace(/["“”‘’]/g, '')
      .replace(/J\.A\.R\.V\.I\.S\./g, 'Jarvis')
      .replace(/\/\/|→/g, ', ');

    const utter = new SpeechSynthesisUtterance(cleaned);
    const chosenVoice = pickNarrationVoice(voices, isStark);
    if (chosenVoice) {
      utter.voice = chosenVoice;
      utter.lang = chosenVoice.lang;
    } else if (isStark) {
      utter.lang = 'en-GB';
    }
    utter.pitch = isStark ? 0.88 : 1.06;
    utter.rate = Math.min(1.35, Math.max(0.82, (isStark ? 0.96 : 1.0) * speed));
    window.speechSynthesis.speak(utter);
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [voiceEnabled, currentBeat?.id, storyMode, speed, isStark, voices]);

  // Cancel speech cleanly on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return (
    <>
      {/* Left Episode Picker Filmstrip */}
      {episodesOpen && (
        <aside className="episode-picker" aria-label="Past Sprints and Episodes">
          <div className="episode-picker-head">
            <div>
              <h3>{isStark ? '⚡ MISSION ARCHIVE' : '🎬 Past Sprints'}</h3>
              <span className="tiny muted">
                {loading
                  ? isStark
                    ? 'QUERYING SCION TELEMETRY…'
                    : 'Loading Scion history…'
                  : isStark
                    ? `${sprints.length} RECORDED MISSIONS`
                    : `${sprints.length} playable episode${sprints.length === 1 ? '' : 's'}`}
              </span>
            </div>
            <button
              type="button"
              className="icon-close"
              onClick={() => setEpisodesOpen(false)}
              title="Collapse episode list"
            >
              ‹
            </button>
          </div>

          <div className="episode-list">
            {sprints.map((ep) => {
              const active = ep.id === currentSprint?.id;
              return (
                <button
                  key={ep.id}
                  type="button"
                  className={`episode-card ${active ? 'active' : ''}`}
                  onClick={() => onSelectSprint(ep.id)}
                >
                  <div className="episode-card-top">
                    <span className="episode-badge">{ep.badge}</span>
                    <span className={`episode-outcome ${ep.outcome}`}>
                      {ep.outcome === 'plot_twist'
                        ? '⚡ Plot Twist'
                        : ep.outcome === 'shipped'
                          ? '🏆 Wrapped'
                          : '📼 Reel'}
                    </span>
                  </div>
                  <div className="episode-title">{ep.title}</div>
                  <div className="episode-cast-strip">
                    {ep.cast.slice(0, 6).map((c) => (
                      <span
                        key={c.agentId + c.roleKey}
                        className="cast-pill"
                        style={{ borderColor: c.accentColor }}
                        title={`${c.roleLabel} (${c.nickname})`}
                      >
                        {c.emoji} {c.roleLabel.split(' ')[0]}
                      </span>
                    ))}
                  </div>
                  <div className="episode-meta tiny muted">
                    <span>{ep.beats.length} scenes</span>
                    <span>· {ep.runCount} run{ep.runCount === 1 ? '' : 's'}</span>
                    {ep.messageCount > 0 && <span>· {ep.messageCount} msgs</span>}
                    <span>· {ep.durationLabel}</span>
                  </div>
                </button>
              );
            })}
            {!loading && sprints.length === 0 && (
              <div className="episode-empty muted small">
                No past sprints recorded in this project yet. Try Demo Sprint!
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Floating Disney-Style Storybook Narrator Banner */}
      {currentBeat && (
        <section
          className={`story-card mood-${currentBeat.mood}`}
          aria-live="polite"
        >
          <div className="story-card-header">
            <div className="story-act-group">
              {isStark ? (
                <span className="jarvis-wave" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <span className="story-emoji">{currentBeat.emoji}</span>
              )}
              <span className="story-act-pill">
                {isStark
                  ? `J.A.R.V.I.S. // ${currentBeat.starkActLabel || currentBeat.actLabel}`
                  : currentBeat.actLabel}
              </span>
              <span className="story-step mono tiny">
                {isStark
                  ? `SEQ ${String(currentBeat.stepNumber).padStart(2, '0')}/${String(beats.length).padStart(2, '0')}`
                  : `Scene ${currentBeat.stepNumber} of ${beats.length}`}
              </span>
            </div>
            <div className="story-card-toggles">
              <button
                type="button"
                className={`story-mode-chip ${storyMode ? 'active' : ''}`}
                onClick={onToggleStoryMode}
                title="Switch between plain-English narration and raw Scion telemetry"
              >
                {storyMode
                  ? isStark
                    ? '⚡ J.A.R.V.I.S. Brief'
                    : '🎭 Story Mode'
                  : '🛠️ Raw Dev'}
              </button>
              <button
                type="button"
                className="story-mode-chip"
                onClick={onOpenCast}
                title="Inspect studio AI roles"
              >
                {isStark ? 'Specs' : 'Cast'}
              </button>
            </div>
          </div>

          {storyMode ? (
            <>
              <h3 className="story-headline">
                {isStark
                  ? currentBeat.starkHeadline || currentBeat.headline
                  : currentBeat.headline}
              </h3>
              <p className="story-narration">
                {isStark
                  ? currentBeat.starkNarration || currentBeat.narration
                  : currentBeat.narration}
              </p>
              {(isStark ? currentBeat.starkFunFact || currentBeat.funFact : currentBeat.funFact) && (
                <div className="story-funfact">
                  <span className="funfact-label">
                    {isStark ? '◎ STARK SPEC:' : '💡 How Scion Works:'}
                  </span>{' '}
                  {isStark ? currentBeat.starkFunFact || currentBeat.funFact : currentBeat.funFact}
                </div>
              )}
            </>
          ) : (
            <div className="story-raw-box">
              <div className="mono small">
                <strong>{currentBeat.agentName}</strong> · {currentBeat.roleLabel} ·{' '}
                <span className="muted">{currentBeat.timestamp || '—'}</span>
              </div>
              <pre className="story-raw-pre">{currentBeat.rawText}</pre>
            </div>
          )}
        </section>
      )}

      {/* Bottom Director Controls & Timeline Scrubber */}
      <div className="theater-bar">
        <div className="theater-left">
          <button
            type="button"
            className={`ghost-btn ${episodesOpen ? 'active' : ''}`}
            onClick={() => setEpisodesOpen((v) => !v)}
            title="Show or hide past sprints"
          >
            {isStark ? `⚡ Missions (${sprints.length})` : `🎬 Episodes (${sprints.length})`}
          </button>

          <div className="transport-group">
            <button
              type="button"
              className="transport-btn"
              onClick={() => onBeatIndexChange(Math.max(0, beatIndex - 1))}
              disabled={beatIndex <= 0}
              title="Previous scene"
            >
              ⏮
            </button>
            <button
              type="button"
              className="replay-play-btn"
              onClick={onTogglePlay}
              disabled={beats.length === 0}
            >
              {playing ? '❚❚ Pause' : isStark ? '▶ Engage' : '▶ Play Story'}
            </button>
            <button
              type="button"
              className="transport-btn"
              onClick={() =>
                onBeatIndexChange(Math.min(Math.max(0, beats.length - 1), beatIndex + 1))
              }
              disabled={beatIndex >= beats.length - 1}
              title="Next scene"
            >
              ⏭
            </button>
            <button
              type="button"
              className="transport-btn mono tiny"
              onClick={onCycleSpeed}
              title="Change playback speed"
            >
              {speed}x
            </button>
          </div>
        </div>

        <div className="theater-track">
          <div className="chapter-dots" aria-hidden="true">
            {beats.slice(0, 40).map((b, idx) => (
              <button
                key={b.id}
                type="button"
                className={`chapter-dot ${idx === beatIndex ? 'current' : ''}`}
                style={{ background: moodDotColor(b.mood) }}
                title={`Scene ${b.stepNumber}: ${b.headline}`}
                onClick={() => onBeatIndexChange(idx)}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, beats.length - 1)}
            value={Math.min(beatIndex, Math.max(0, beats.length - 1))}
            onChange={(e) => onBeatIndexChange(Number(e.target.value))}
            disabled={beats.length <= 1}
          />
        </div>

        <div className="theater-right">
          <button
            type="button"
            className={`ghost-btn ${directorCam ? 'active' : ''}`}
            onClick={onToggleDirectorCam}
            title="Auto-follow the active character with theatrical spotlight"
          >
            🎥 Spotlight
          </button>
          <button
            type="button"
            className={`ghost-btn ${voiceEnabled ? 'active' : ''}`}
            onClick={() => setVoiceEnabled((v) => !v)}
            title={
              isStark
                ? 'Enable British J.A.R.V.I.S. voice briefing (Web Speech API)'
                : 'Read storybook narration aloud using browser speech'
            }
          >
            {voiceEnabled
              ? isStark
                ? '🔊 J.A.R.V.I.S. On'
                : '🔊 Voice On'
              : isStark
                ? '🔇 J.A.R.V.I.S.'
                : '🔇 Voice'}
          </button>
          <button type="button" className="ghost-btn" onClick={onClose}>
            Exit
          </button>
        </div>
      </div>
    </>
  );
};
