import React from 'react';
import type { CastGuideEntry, InterfaceTheme } from '../types/office';

interface CastModalProps {
  open: boolean;
  theme: InterfaceTheme;
  castGuide: CastGuideEntry[];
  onClose: () => void;
  onStartStoryReplay: () => void;
}

export const CastModal: React.FC<CastModalProps> = ({
  open,
  theme,
  castGuide,
  onClose,
  onStartStoryReplay,
}) => {
  if (!open) return null;
  const isStark = theme === 'stark';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Studio Architecture Guide">
      <div className="cast-modal">
        <div className="cast-modal-head">
          <div>
            <div className="cast-eyebrow">
              {isStark
                ? '◎ STARK INDUSTRIES // SCION MARK IV ARCHITECTURE'
                : '✨ GOOGLE SCION IN 30 SECONDS'}
            </div>
            <h2>
              {isStark
                ? 'J.A.R.V.I.S. Sub-Core Telemetry Directory'
                : 'Meet Your AI Software Studio Cast'}
            </h2>
            <p className="muted small">
              {isStark
                ? '"Think of Google Scion like the Malibu lab, sir: instead of one overloaded monolith, dedicated AI sub-cores spin up in sealed fabrication bays, verify each other\'s schematics, and dock to zero-watt standby when finished."'
                : 'Think of Google Scion like a cartoon movie studio: instead of one giant robot doing everything, specialized AI teammates wake up only when needed, work in their own private sandboxes, and pass the baton cleanly!'}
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
              <strong>{isStark ? 'Mission Spec Locked ◎' : 'A Wish Arrives 🎪'}</strong>
              <p>
                {isStark
                  ? '"Intake parses the operator brief and locks acceptance criteria before firing up the forge, sir."'
                  : 'A feature or bug enters the studio. The Ringmaster (PM) clarifies what humans want.'}
              </p>
            </div>
          </div>
          <div className="how-arrow">→</div>
          <div className="how-step">
            <span className="how-num">2</span>
            <div>
              <strong>{isStark ? 'Sealed Fabrication Bays ⚡' : 'Private Workshops 🛠️'}</strong>
              <p>
                {isStark
                  ? '"Each sub-core runs in its own isolated Scion container & git worktree—zero cross-contamination."'
                  : 'Each specialist gets their own bubble-wrapped Scion container & git branch—zero collisions!'}
              </p>
            </div>
          </div>
          <div className="how-arrow">→</div>
          <div className="how-step">
            <span className="how-num">3</span>
            <div>
              <strong>{isStark ? 'Flight-Test & Override 🛡️' : 'Owls & Safety Gates 🦉'}</strong>
              <p>
                {isStark
                  ? '"Independent QA & Aegis Firewall inspect every build; live launches always await your executive call, sir."'
                  : 'Independent QA & Security inspect the work, and humans approve big launches.'}
              </p>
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
                <span className="cast-card-emoji">{isStark ? '◎' : member.emoji}</span>
                <div>
                  <div className="cast-card-nick">
                    {isStark ? member.starkCallsign || member.nickname : member.nickname}
                  </div>
                  <div className="tiny muted">
                    {member.roleLabel} · {isStark ? member.starkSector || member.roomTip : member.roomTip}
                  </div>
                </div>
              </div>
              <p className="cast-card-tagline">
                {isStark ? member.starkTagline || member.tagline : member.tagline}
              </p>
              <div className="cast-card-power">
                <strong>{isStark ? 'Sub-core protocol:' : 'Scion superpower:'}</strong>{' '}
                {isStark ? member.starkPower || member.scionPower : member.scionPower}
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
            {isStark ? '⚡ Launch Mission Replay' : '🎬 Watch a Past Sprint in Story Mode'}
          </button>
          <button type="button" className="ghost-btn" onClick={onClose}>
            {isStark ? 'Return to Stark HUD' : 'Back to Studio Floor'}
          </button>
        </div>
      </div>
    </div>
  );
};
