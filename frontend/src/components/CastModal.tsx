import React from 'react';
import type { CastGuideEntry } from '../types/office';

interface CastModalProps {
  open: boolean;
  castGuide: CastGuideEntry[];
  onClose: () => void;
  onStartStoryReplay: () => void;
}

export const CastModal: React.FC<CastModalProps> = ({
  open,
  castGuide,
  onClose,
  onStartStoryReplay,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Meet the Studio Cast">
      <div className="cast-modal">
        <div className="cast-modal-head">
          <div>
            <div className="cast-eyebrow">✨ GOOGLE SCION IN 30 SECONDS</div>
            <h2>Meet Your AI Software Studio Cast</h2>
            <p className="muted small">
              Think of Google Scion like a cartoon movie studio: instead of one giant robot doing everything,
              specialized AI teammates wake up only when needed, work in their own private sandboxes, and pass the baton cleanly!
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="how-it-works-strip">
          <div className="how-step">
            <span className="how-num">1</span>
            <div>
              <strong>A Wish Arrives 🎪</strong>
              <p>A feature or bug enters the studio. The Ringmaster (PM) clarifies what humans want.</p>
            </div>
          </div>
          <div className="how-arrow">→</div>
          <div className="how-step">
            <span className="how-num">2</span>
            <div>
              <strong>Private Workshops 🛠️</strong>
              <p>Each specialist gets their own bubble-wrapped Scion container &amp; git branch—zero collisions!</p>
            </div>
          </div>
          <div className="how-arrow">→</div>
          <div className="how-step">
            <span className="how-num">3</span>
            <div>
              <strong>Owls &amp; Safety Gates 🦉</strong>
              <p>Independent QA &amp; Security inspect the work, and humans approve big launches.</p>
            </div>
          </div>
        </div>

        <div className="cast-grid">
          {castGuide.map((member) => (
            <div
              key={member.roleKey}
              className={`cast-card ${member.seenInHub ? 'featured' : ''}`}
            >
              <div className="cast-card-top">
                <span className="cast-card-emoji">{member.emoji}</span>
                <div>
                  <div className="cast-card-nick">{member.nickname}</div>
                  <div className="tiny muted">
                    {member.roleLabel} · {member.roomTip}
                  </div>
                </div>
              </div>
              <p className="cast-card-tagline">{member.tagline}</p>
              <div className="cast-card-power">
                <strong>Scion superpower:</strong> {member.scionPower}
              </div>
            </div>
          ))}
        </div>

        <div className="cast-modal-footer">
          <button
            type="button"
            className="primary-story-btn"
            onClick={() => {
              onClose();
              onStartStoryReplay();
            }}
          >
            🎬 Watch a Past Sprint in Story Mode
          </button>
          <button type="button" className="ghost-btn" onClick={onClose}>
            Back to Studio Floor
          </button>
        </div>
      </div>
    </div>
  );
};
