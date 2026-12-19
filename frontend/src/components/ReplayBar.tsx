import React from 'react';
import type { ReplayEvent } from '../types/office';

interface ReplayBarProps {
  events: ReplayEvent[];
  index: number;
  playing: boolean;
  onIndexChange: (next: number) => void;
  onTogglePlay: () => void;
  onClose: () => void;
}

export const ReplayBar: React.FC<ReplayBarProps> = ({
  events,
  index,
  playing,
  onIndexChange,
  onTogglePlay,
  onClose,
}) => {
  const current = events[index];

  return (
    <div className="replay-bar">
      <div className="replay-controls">
        <button
          type="button"
          className="replay-play-btn"
          onClick={onTogglePlay}
          disabled={events.length === 0}
        >
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <span className="mono tiny muted">
          {events.length > 0 ? `${index + 1} / ${events.length}` : '0 events'}
        </span>
      </div>

      <div className="replay-track">
        <input
          type="range"
          min={0}
          max={Math.max(0, events.length - 1)}
          value={Math.min(index, Math.max(0, events.length - 1))}
          onChange={(e) => onIndexChange(Number(e.target.value))}
          disabled={events.length <= 1}
        />
        <div className="replay-caption">
          {current ? (
            <>
              <strong>{current.roleLabel}</strong>
              <span>{current.text}</span>
            </>
          ) : (
            <span className="muted">No historical events yet.</span>
          )}
        </div>
      </div>

      <button type="button" className="ghost-btn" onClick={onClose}>
        Exit Replay
      </button>
    </div>
  );
};
