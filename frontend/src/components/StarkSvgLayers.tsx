import React from 'react';
import type { OfficeAgent, OfficeSnapshot, StoryMood } from '../types/office';

interface StarkSvgLayersProps {
  snapshot: OfficeSnapshot | null;
  visibleAgents: OfficeAgent[];
  activeMood?: StoryMood;
  progressPct: number;
  replayOpen: boolean;
}

const DEPARTMENTS = [
  { id: 'strategy', code: 'S1', label: 'STRATEGY' },
  { id: 'design', code: 'S2', label: 'DESIGN' },
  { id: 'architecture', code: 'S3', label: 'ARCH' },
  { id: 'engineering', code: 'S4', label: 'ENG' },
  { id: 'qa_release', code: 'S5', label: 'QA/SEC' },
] as const;

/**
 * Interactive Layered SVG Stark HUD Overlay.
 * Each semantic <g id="layer-*"> maps directly to live Google Scion telemetry
 * and composites cleanly over the Nano Banana holographic artwork & 3D J.A.R.V.I.S. canvas.
 */
export const StarkSvgLayers: React.FC<StarkSvgLayersProps> = ({
  snapshot,
  visibleAgents,
  activeMood,
  progressPct,
  replayOpen,
}) => {
  const isAlert =
    activeMood === 'plot_twist' ||
    visibleAgents.some((a) => a.officeStatus === 'error');
  const primary = isAlert ? '#ff2a4b' : '#00e5ff';
  const accent = isAlert ? '#ff2a4b' : '#ffb300';

  const activeCount = visibleAgents.filter(
    (a) => a.officeStatus === 'working' || a.officeStatus === 'waiting'
  ).length;
  const verifiedCount = visibleAgents.filter(
    (a) => a.officeStatus === 'completed'
  ).length;

  return (
    <svg
      className="stark-svg-layers"
      viewBox="0 0 1440 840"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <filter id="stark-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="stark-scan-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={primary} stopOpacity="0" />
          <stop offset="50%" stopColor={primary} stopOpacity="0.55" />
          <stop offset="100%" stopColor={primary} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* LAYER 1: Outer Avionics Visor Frame & Perimeter Calibration Rulers */}
      <g id="layer-visor-frame" stroke={primary} fill="none" opacity={isAlert ? 0.68 : 0.34}>
        {/* Top & Bottom hairline telemetry rails */}
        <line x1="60" y1="14" x2="1380" y2="14" stroke="url(#stark-scan-grad)" strokeWidth="1" />
        <line x1="60" y1="826" x2="1380" y2="826" stroke="url(#stark-scan-grad)" strokeWidth="1" />

        {/* Calibrated degree ruler ticks along top edge */}
        {Array.from({ length: 37 }).map((_, i) => {
          const x = 180 + i * 30;
          const major = i % 6 === 0;
          return (
            <line
              key={i}
              x1={x}
              y1="14"
              x2={x}
              y2={major ? '24' : '19'}
              strokeWidth={major ? '1.3' : '0.8'}
            />
          );
        })}

        {/* Chamfered 45-degree visor corner locks */}
        <path d="M 16 62 L 16 26 L 28 14 L 74 14" strokeWidth="1.8" />
        <path d="M 1424 62 L 1424 26 L 1412 14 L 1366 14" strokeWidth="1.8" />
        <path d="M 16 778 L 16 814 L 28 826 L 74 826" strokeWidth="1.8" />
        <path d="M 1424 778 L 1424 814 L 1412 826 L 1366 826" strokeWidth="1.8" />
      </g>

      {/* LAYER 2: Live Mapped Department Sector Telemetry Gauges (Top-Left Industrial Widget) */}
      {!replayOpen && (
        <g id="layer-sector-gauges" transform="translate(26, 36)">
          <path
            d="M 10 0 L 222 0 L 232 10 L 232 142 L 222 152 L 0 152 L 0 10 Z"
            fill="rgba(3, 12, 26, 0.72)"
            stroke={primary}
            strokeOpacity="0.45"
            strokeWidth="1.1"
          />
          <text
            x="12"
            y="18"
            fill={primary}
            fontFamily="JetBrains Mono, monospace"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1.2"
          >
            SCION SECTOR TELEMETRY
          </text>
          <line x1="12" y1="24" x2="220" y2="24" stroke={primary} strokeOpacity="0.25" />

          {DEPARTMENTS.map((dept, idx) => {
            const deptAgents = visibleAgents.filter((a) => a.department === dept.id);
            const deptActive = deptAgents.some(
              (a) => a.officeStatus === 'working' || a.officeStatus === 'waiting'
            );
            const deptErr = deptAgents.some((a) => a.officeStatus === 'error');
            const fillPct =
              deptAgents.length === 0
                ? 0.08
                : deptActive
                  ? 1
                  : deptErr
                    ? 0.85
                    : Math.min(0.75, 0.28 + deptAgents.length * 0.14);
            const barColor = deptErr ? '#ff2a4b' : deptActive ? '#ffb300' : '#00e5ff';
            const y = 42 + idx * 22;

            return (
              <g key={dept.id} id={`layer-sector-${dept.id}`}>
                <text
                  x="12"
                  y={y}
                  fill="#cbd5e1"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9"
                >
                  {dept.code} {dept.label}
                </text>
                <rect
                  x="96"
                  y={y - 7}
                  width="96"
                  height="6"
                  rx="1"
                  fill="rgba(0, 229, 255, 0.12)"
                />
                <rect
                  x="96"
                  y={y - 7}
                  width={Math.round(96 * fillPct)}
                  height="6"
                  rx="1"
                  fill={barColor}
                  filter="url(#stark-glow)"
                />
                <text
                  x="220"
                  y={y}
                  textAnchor="end"
                  fill={barColor}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9"
                  fontWeight="700"
                >
                  {deptAgents.length}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* LAYER 3: Bottom-Right Arc Reactor Status Telemetry Widget */}
      {!replayOpen && (
        <g id="layer-arc-telemetry" transform="translate(1208, 690)">
          <path
            d="M 10 0 L 204 0 L 204 106 L 194 116 L 0 116 L 0 10 Z"
            fill="rgba(3, 12, 26, 0.72)"
            stroke={accent}
            strokeOpacity="0.48"
            strokeWidth="1.1"
          />
          <text
            x="12"
            y="18"
            fill={accent}
            fontFamily="JetBrains Mono, monospace"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1"
          >
            ARC CORE // MATRIX
          </text>
          <text
            x="12"
            y="40"
            fill="#e2f4ff"
            fontFamily="Rajdhani, sans-serif"
            fontSize="14"
            fontWeight="700"
          >
            {activeCount} ENGAGED · {verifiedCount} VERIFIED
          </text>
          <text
            x="12"
            y="57"
            fill="#94a3b8"
            fontFamily="JetBrains Mono, monospace"
            fontSize="9"
          >
            HUB: {snapshot?.hub.connected ? 'LINK_OK' : 'OFFLINE'} · v{snapshot?.hub.scionVersion || '0.4'}
          </text>
          {/* Mini segmented progress gauge */}
          <rect x="12" y="70" width="180" height="7" fill="rgba(0, 229, 255, 0.14)" />
          <rect
            x="12"
            y="70"
            width={Math.max(16, Math.round(180 * Math.min(1, progressPct / 100)))}
            height="7"
            fill={accent}
            filter="url(#stark-glow)"
          />
          <text
            x="12"
            y="96"
            fill={primary}
            fontFamily="JetBrains Mono, monospace"
            fontSize="8.5"
            opacity="0.85"
          >
            ISOLATION: CONTAINER + WORKTREE
          </text>
        </g>
      )}
    </svg>
  );
};
