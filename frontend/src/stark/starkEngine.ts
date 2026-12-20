import type { StoryOverlayState } from '../office/engine';
import type {
  DepartmentId,
  OfficeAgent,
  OfficeHandoff,
  OfficeStatus,
  SeatingMode,
} from '../types/office';

export const STARK_WIDTH = 1360;
export const STARK_HEIGHT = 820;
export const CORE_X = STARK_WIDTH / 2;
export const CORE_Y = STARK_HEIGHT / 2 + 16;

// Canonical Stark Industries semantic colors (Cantina Creative + Animal Logic)
const CYAN = '#00e5ff';
const AMBER = '#ffb300';
const CRIMSON = '#ff2a4b';
const EMERALD = '#00f5d4';

interface SectorDef {
  id: Exclude<DepartmentId, 'lounge'>;
  code: string;
  label: string;
  centerAngleDeg: number; // 0 = right, -90 = top
  spanDeg: number;
}

const SECTORS: SectorDef[] = [
  { id: 'strategy', code: 'SEC-01', label: 'STRATEGY & PM', centerAngleDeg: -135, spanDeg: 64 },
  { id: 'design', code: 'SEC-02', label: 'DESIGN & UX', centerAngleDeg: -50, spanDeg: 64 },
  { id: 'architecture', code: 'SEC-03', label: 'ARCHITECTURE', centerAngleDeg: 18, spanDeg: 64 },
  { id: 'engineering', code: 'SEC-04', label: 'ENGINEERING', centerAngleDeg: 95, spanDeg: 78 },
  { id: 'qa_release', code: 'SEC-05', label: 'QA & SECURITY', centerAngleDeg: 170, spanDeg: 64 },
];

const SECTOR_BY_ID: Record<Exclude<DepartmentId, 'lounge'>, SectorDef> = SECTORS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<Exclude<DepartmentId, 'lounge'>, SectorDef>
);

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface StarkNodeActor {
  agent: OfficeAgent;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  hexAddr: string;
  speechText: string;
  speechUpdatedAtMs: number;
  energy: number; // 0..1 smooth transition for active aura
}

interface DataPulse {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  speed: number;
  color: string;
  viaCore: boolean;
}

function hashHex(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return '0x' + ((h >>> 0) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

function generateFibonacciSphere(count: number): Vec3[] {
  const pts: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
    });
  }
  return pts;
}

const SPHERE_POINTS = generateFibonacciSphere(56);
// Precompute nearby synaptic neighbors on the unit sphere for crisp neural filaments
const SPHERE_EDGES: Array<[number, number]> = [];
for (let i = 0; i < SPHERE_POINTS.length; i++) {
  for (let j = i + 1; j < SPHERE_POINTS.length; j++) {
    const a = SPHERE_POINTS[i];
    const b = SPHERE_POINTS[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (d < 0.62) {
      SPHERE_EDGES.push([i, j]);
    }
  }
}

// 3D Octahedron vertices/edges for agent holographic sub-cores
const OCTA_VERTS: Vec3[] = [
  { x: 0, y: 1, z: 0 },
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: -1, z: 0 },
];
const OCTA_EDGES: Array<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [5, 1], [5, 2], [5, 3], [5, 4],
  [1, 2], [2, 3], [3, 4], [4, 1],
];

function semanticColor(status: OfficeStatus): string {
  switch (status) {
    case 'error':
      return CRIMSON;
    case 'waiting':
      return AMBER;
    case 'working':
      return AMBER;
    case 'completed':
      return EMERALD;
    default:
      return CYAN;
  }
}

export class StarkEngine {
  private actors = new Map<string, StarkNodeActor>();
  private handoffs: OfficeHandoff[] = [];
  private storyState: StoryOverlayState | undefined;
  private pulses: DataPulse[] = [];
  private tick = 0;
  private lastBeatId: string | undefined;
  private coreHoloImg: HTMLImageElement | null = null;
  private backdropImg: HTMLImageElement | null = null;

  constructor() {
    if (typeof Image !== 'undefined') {
      const core = new Image();
      core.src = '/stark/jarvis-core-holo.jpg';
      core.onload = () => {
        this.coreHoloImg = core;
      };
      const bg = new Image();
      bg.src = '/stark/stark-table-backdrop.jpg';
      bg.onload = () => {
        this.backdropImg = bg;
      };
    }
  }

  syncAgents(
    agents: OfficeAgent[],
    handoffs: OfficeHandoff[],
    seatingMode: SeatingMode,
    storyOverride?: StoryOverlayState
  ): void {
    this.handoffs = handoffs;
    this.storyState = storyOverride;
    const nowMs = Date.now();
    const keepIds = new Set(agents.map((a) => a.id));

    for (const id of Array.from(this.actors.keys())) {
      if (!keepIds.has(id)) {
        this.actors.delete(id);
      }
    }

    // Group agents by department sector to distribute cleanly along sector orbital arcs
    const byDept = new Map<Exclude<DepartmentId, 'lounge'>, OfficeAgent[]>();
    for (const a of agents) {
      const list = byDept.get(a.department) ?? [];
      list.push(a);
      byDept.set(a.department, list);
    }

    for (const [dept, list] of byDept.entries()) {
      const sector = SECTOR_BY_ID[dept];
      const count = list.length;

      list.forEach((agent, idx) => {
        const effectiveStatus =
          storyOverride?.statusByAgent?.[agent.id] ?? agent.officeStatus;
        const isFocused =
          storyOverride?.activeAgentId === agent.id ||
          storyOverride?.handoffFromId === agent.id ||
          storyOverride?.handoffToId === agent.id;
        const isEngaged =
          seatingMode === 'desks' ||
          effectiveStatus === 'working' ||
          effectiveStatus === 'waiting' ||
          effectiveStatus === 'error' ||
          isFocused;

        // Spread agents evenly inside sector arc
        const t = count === 1 ? 0 : (idx / (count - 1)) - 0.5;
        const angleDeg = sector.centerAngleDeg + t * Math.min(sector.spanDeg, count * 22);
        const rad = (angleDeg * Math.PI) / 180;
        const ringRadius = isEngaged ? 212 : 292;
        // Slight elliptical projection to fit widescreen Stark table cleanly inside viewport
        const targetX = CORE_X + Math.cos(rad) * ringRadius * 1.34;
        const targetY = CORE_Y + Math.sin(rad) * ringRadius * 0.86;

        const speech =
          storyOverride?.speechByAgent?.[agent.id] ?? agent.latestSpeech;

        const existing = this.actors.get(agent.id);
        if (!existing) {
          this.actors.set(agent.id, {
            agent: { ...agent, officeStatus: effectiveStatus },
            x: targetX,
            y: targetY,
            targetX,
            targetY,
            hexAddr: hashHex(agent.id + agent.name),
            speechText: speech,
            speechUpdatedAtMs: speech ? nowMs : 0,
            energy: isEngaged ? 1 : 0.25,
          });
        } else {
          const prevSpeech = existing.speechText;
          existing.agent = { ...agent, officeStatus: effectiveStatus };
          existing.targetX = targetX;
          existing.targetY = targetY;
          if (speech && speech !== prevSpeech) {
            existing.speechText = speech;
            existing.speechUpdatedAtMs = nowMs;
          }
        }
      });
    }

    // Fire dramatic synaptic energy bursts on new Story Beat!
    if (storyOverride?.beatId && storyOverride.beatId !== this.lastBeatId) {
      this.lastBeatId = storyOverride.beatId;
      const fromActor = storyOverride.handoffFromId
        ? this.actors.get(storyOverride.handoffFromId)
        : undefined;
      const toActor = storyOverride.handoffToId
        ? this.actors.get(storyOverride.handoffToId)
        : storyOverride.activeAgentId
          ? this.actors.get(storyOverride.activeAgentId)
          : undefined;

      if (fromActor && toActor) {
        for (let i = 0; i < 4; i++) {
          this.pulses.push({
            fromX: fromActor.x,
            fromY: fromActor.y,
            toX: toActor.x,
            toY: toActor.y,
            t: -i * 0.14,
            speed: 0.022,
            color: AMBER,
            viaCore: true,
          });
        }
      } else if (toActor) {
        const pulseColor =
          storyOverride.mood === 'plot_twist'
            ? CRIMSON
            : storyOverride.mood === 'celebrate'
              ? EMERALD
              : CYAN;
        for (let i = 0; i < 3; i++) {
          this.pulses.push({
            fromX: CORE_X,
            fromY: CORE_Y,
            toX: toActor.x,
            toY: toActor.y,
            t: -i * 0.16,
            speed: 0.026,
            color: pulseColor,
            viaCore: false,
          });
        }
      }
    }
  }

  step(): void {
    this.tick += 1;

    for (const actor of this.actors.values()) {
      // Smooth spring glide between standby ring and active tactical ring
      actor.x += (actor.targetX - actor.x) * 0.09;
      actor.y += (actor.targetY - actor.y) * 0.09;
      const desiredEnergy =
        actor.agent.officeStatus === 'working' ||
        actor.agent.officeStatus === 'waiting' ||
        actor.agent.officeStatus === 'error' ||
        actor.agent.id === this.storyState?.activeAgentId
          ? 1
          : 0.25;
      actor.energy += (desiredEnergy - actor.energy) * 0.08;
    }

    // Periodic ambient telemetry pulses from active nodes to J.A.R.V.I.S. core
    if (this.tick % 45 === 0) {
      for (const actor of this.actors.values()) {
        if (actor.agent.officeStatus === 'working' || actor.agent.id === this.storyState?.activeAgentId) {
          this.pulses.push({
            fromX: actor.x,
            fromY: actor.y,
            toX: CORE_X,
            toY: CORE_Y,
            t: 0,
            speed: 0.02,
            color: actor.agent.officeStatus === 'error' ? CRIMSON : AMBER,
            viaCore: false,
          });
        }
      }
    }

    for (let i = this.pulses.length - 1; i >= 0; i--) {
      this.pulses[i].t += this.pulses[i].speed;
      if (this.pulses[i].t > 1.05) {
        this.pulses.splice(i, 1);
      }
    }
    if (this.pulses.length > 48) {
      this.pulses.splice(0, this.pulses.length - 48);
    }
  }

  hitTest(worldX: number, worldY: number): OfficeAgent | null {
    for (const actor of this.actors.values()) {
      if (Math.hypot(worldX - actor.x, worldY - actor.y) <= 34) {
        return actor.agent;
      }
    }
    return null;
  }

  getActorPosition(agentId: string): { x: number; y: number } | null {
    const actor = this.actors.get(agentId);
    return actor ? { x: actor.x, y: actor.y } : null;
  }

  render(
    ctx: CanvasRenderingContext2D,
    selectedAgentId: string | null,
    hoveredAgentId: string | null,
    showAllBubbles: boolean
  ): void {
    const isAlert =
      this.storyState?.mood === 'plot_twist' ||
      Array.from(this.actors.values()).some(
        (a) => a.agent.officeStatus === 'error' && a.agent.id === this.storyState?.activeAgentId
      );
    const primaryHue = isAlert ? CRIMSON : CYAN;
    const coreHue =
      this.storyState?.mood === 'plot_twist'
        ? CRIMSON
        : this.storyState?.mood === 'celebrate'
          ? EMERALD
          : AMBER;

    // 1. Deep Obsidian Optical Void + Nano Banana Stark Workshop Backdrop + Volumetric Radial Bloom
    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, STARK_WIDTH, STARK_HEIGHT);

    if (this.backdropImg) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = isAlert ? 0.28 : 0.44;
      ctx.drawImage(this.backdropImg, 0, 0, STARK_WIDTH, STARK_HEIGHT);
      ctx.restore();
    }

    const bgGrad = ctx.createRadialGradient(CORE_X, CORE_Y, 40, CORE_X, CORE_Y, 640);
    bgGrad.addColorStop(0, isAlert ? 'rgba(255, 42, 75, 0.14)' : 'rgba(255, 179, 0, 0.10)');
    bgGrad.addColorStop(0.35, 'rgba(0, 229, 255, 0.06)');
    bgGrad.addColorStop(1, 'rgba(3, 8, 18, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, STARK_WIDTH, STARK_HEIGHT);

    // 2. Holographic Perspective CAD Grid & Calibration Perimeter
    this.drawCadGrid(ctx, primaryHue);
    this.drawSectorArcs(ctx, primaryHue);

    // 3. Synaptic Conduits (Live handoffs + Story handoffs + node-to-core tethers)
    this.drawCoreTethers(ctx, primaryHue);
    this.drawHandoffConduits(ctx);
    this.drawDataPulses(ctx);

    // 4. Central 3D Volumetric J.A.R.V.I.S. Neural Core + Arc Reactor Rings
    this.drawJarvisCore(ctx, coreHue, primaryHue);

    // 5. Orbital AI Specialist Holographic Sub-Cores
    const starId = this.storyState?.activeAgentId;
    for (const actor of this.actors.values()) {
      const isSelected = actor.agent.id === selectedAgentId;
      const isHovered = actor.agent.id === hoveredAgentId;
      const isSpotlight = Boolean(starId && actor.agent.id === starId);
      this.drawAgentSubCore(ctx, actor, isSelected, isHovered, isSpotlight);
    }

    // 6. Holographic Callout Telemetry Plates (collision-avoiding)
    this.drawCalloutPlates(ctx, selectedAgentId, hoveredAgentId, showAllBubbles);

    // 7. Avionics Perimeter Frame & Scrolling Micro-Telemetry
    this.drawPerimeterHud(ctx, primaryHue, isAlert);
  }

  private drawCadGrid(ctx: CanvasRenderingContext2D, hue: string): void {
    ctx.save();

    // Subtle orthogonal CAD hairlines
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let x = 40; x < STARK_WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x, STARK_HEIGHT - 24);
      ctx.stroke();
    }
    for (let y = 24; y < STARK_HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(STARK_WIDTH - 40, y);
      ctx.stroke();
    }

    // Elliptical orbital tracks (Active Tactical Ring + Outer Standby Ring)
    const rings = [
      { r: 212, dash: [6, 6], alpha: 0.22, label: 'TACTICAL ORBIT // ACTIVE' },
      { r: 292, dash: [2, 8], alpha: 0.14, label: 'STANDBY PERIMETER // 0W' },
    ];
    for (const ring of rings) {
      ctx.strokeStyle = hue;
      ctx.globalAlpha = ring.alpha;
      ctx.lineWidth = 1.2;
      ctx.setLineDash(ring.dash);
      ctx.beginPath();
      ctx.ellipse(CORE_X, CORE_Y, ring.r * 1.34, ring.r * 0.86, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Rotating subtle radar sweep beam
    const sweepAng = (this.tick * 0.008) % (Math.PI * 2);
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = hue;
    ctx.beginPath();
    ctx.moveTo(CORE_X, CORE_Y);
    ctx.ellipse(
      CORE_X,
      CORE_Y,
      360 * 1.42,
      360 * 0.92,
      0,
      sweepAng - 0.25,
      sweepAng
    );
    ctx.closePath();
    ctx.fill();

    // Calibrated crosshair axes
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = hue;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(CORE_X - 540, CORE_Y);
    ctx.lineTo(CORE_X - 130, CORE_Y);
    ctx.moveTo(CORE_X + 130, CORE_Y);
    ctx.lineTo(CORE_X + 540, CORE_Y);
    ctx.moveTo(CORE_X, CORE_Y - 350);
    ctx.lineTo(CORE_X, CORE_Y - 130);
    ctx.moveTo(CORE_X, CORE_Y + 130);
    ctx.lineTo(CORE_X, CORE_Y + 350);
    ctx.stroke();

    ctx.restore();
  }

  private drawSectorArcs(ctx: CanvasRenderingContext2D, hue: string): void {
    ctx.save();
    for (const sector of SECTORS) {
      const startRad = ((sector.centerAngleDeg - sector.spanDeg / 2 + 4) * Math.PI) / 180;
      const endRad = ((sector.centerAngleDeg + sector.spanDeg / 2 - 4) * Math.PI) / 180;
      const midRad = (sector.centerAngleDeg * Math.PI) / 180;

      const hasActive = Array.from(this.actors.values()).some(
        (a) =>
          a.agent.department === sector.id &&
          (a.agent.officeStatus === 'working' ||
            a.agent.officeStatus === 'waiting' ||
            a.agent.id === this.storyState?.activeAgentId)
      );

      const rx = 338 * 1.34;
      const ry = 338 * 0.86;
      ctx.strokeStyle = hasActive ? AMBER : hue;
      ctx.globalAlpha = hasActive ? 0.58 : 0.18;
      ctx.lineWidth = hasActive ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.ellipse(CORE_X, CORE_Y, rx, ry, 0, startRad, endRad);
      ctx.stroke();

      // Sector label along outer perimeter
      const lx = CORE_X + Math.cos(midRad) * (rx + 16);
      const ly = CORE_Y + Math.sin(midRad) * (ry + 16);
      ctx.globalAlpha = hasActive ? 0.95 : 0.52;
      ctx.font = '700 11px "Rajdhani", "Inter", sans-serif';
      ctx.fillStyle = hasActive ? AMBER : CYAN;
      ctx.textAlign = 'center';
      ctx.fillText(`${sector.code} // ${sector.label}`, lx, ly);
    }
    ctx.restore();
  }

  private drawJarvisCore(
    ctx: CanvasRenderingContext2D,
    coreHue: string,
    ringHue: string
  ): void {
    ctx.save();
    const cx = CORE_X;
    const cy = CORE_Y;

    // 1. Nano Banana Symmetrical J.A.R.V.I.S. Holographic Core Artwork (circular clipped, screen-blended & rotating)
    if (this.coreHoloImg) {
      ctx.save();
      ctx.translate(cx, cy);
      const size = 276;
      // Circular clip eliminates any faint rotated square bounding edge
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.47, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(this.tick * 0.0028);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.88;
      if (coreHue === CRIMSON) {
        ctx.filter = 'hue-rotate(-45deg) saturate(1.8)';
      } else if (coreHue === EMERALD) {
        ctx.filter = 'hue-rotate(110deg) saturate(1.25)';
      }
      ctx.drawImage(this.coreHoloImg, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    // 2. Outer counter-rotating Arc Reactor telemetry rings
    const r1 = 114;
    const r2 = 96;
    const r3 = 78;

    // Segmented outer ring (clockwise)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.tick * 0.006);
    ctx.strokeStyle = ringHue;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a0 = (i * Math.PI * 2) / 12 + 0.06;
      const a1 = a0 + 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, r1, a0, a1);
      ctx.stroke();
    }
    // Fine degree calibration ticks
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.32;
    for (let i = 0; i < 72; i++) {
      const ang = (i * Math.PI * 2) / 72;
      const len = i % 6 === 0 ? 7 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * (r1 + 4), Math.sin(ang) * (r1 + 4));
      ctx.lineTo(Math.cos(ang) * (r1 + 4 + len), Math.sin(ang) * (r1 + 4 + len));
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating golden-amber J.A.R.V.I.S. cognitive ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.tick * 0.011);
    ctx.strokeStyle = coreHue;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([28, 12, 8, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Reactive J.A.R.V.I.S. Acoustic/Neural Waveform Ring
    const waveEnergy =
      this.storyState?.activeAgentId ||
      Array.from(this.actors.values()).some((a) => a.agent.officeStatus === 'working')
        ? 1.0
        : 0.38;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = coreHue;
    ctx.lineWidth = 1.6;
    const bars = 64;
    for (let i = 0; i < bars; i++) {
      const ang = (i * Math.PI * 2) / bars;
      const amp =
        (Math.sin(this.tick * 0.14 + i * 0.55) * 0.5 +
          Math.cos(this.tick * 0.09 - i * 1.1) * 0.5 +
          1.0) *
        8.5 *
        waveEnergy;
      ctx.globalAlpha = 0.35 + 0.45 * waveEnergy;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r3, Math.sin(ang) * r3);
      ctx.lineTo(Math.cos(ang) * (r3 + amp), Math.sin(ang) * (r3 + amp));
      ctx.stroke();
    }
    ctx.restore();

    // 3. Animal Logic 3D-Projected Golden-Amber Volumetric Neural Sphere!
    const rotY = this.tick * 0.012;
    const rotX = 0.35 + Math.sin(this.tick * 0.005) * 0.25;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const sphereR = 64;

    const projected = SPHERE_POINTS.map((p) => {
      // Rotate around Y then X
      const x1 = p.x * cosY - p.z * sinY;
      const z1 = p.x * sinY + p.z * cosY;
      const y2 = p.y * cosX - z1 * sinX;
      const z2 = p.y * sinX + z1 * cosX;
      const scale = 2.4 / (2.4 - z2 * 0.65);
      return {
        x: cx + x1 * sphereR * scale,
        y: cy + y2 * sphereR * scale,
        z: z2,
      };
    });

    // Core inner volumetric glow
    const coreGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 74);
    coreGlow.addColorStop(0, `${coreHue}55`);
    coreGlow.addColorStop(0.55, `${coreHue}1c`);
    coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fill();

    // Synaptic neural filaments
    ctx.lineWidth = 0.9;
    for (const [ia, ib] of SPHERE_EDGES) {
      const a = projected[ia];
      const b = projected[ib];
      const depth = ((a.z + b.z) * 0.5 + 1) * 0.5; // 0 (back) .. 1 (front)
      ctx.strokeStyle = coreHue;
      ctx.globalAlpha = 0.08 + depth * 0.45;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Glowing synaptic nodes
    for (let i = 0; i < projected.length; i++) {
      const p = projected[i];
      const depth = (p.z + 1) * 0.5;
      const pulse = ((this.tick + i * 7) % 90) < 12 ? 1.5 : 0;
      ctx.fillStyle = pulse > 0 ? '#ffffff' : coreHue;
      ctx.globalAlpha = 0.2 + depth * 0.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.3 + depth * 1.5 + pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center core label beneath the sphere
    ctx.globalAlpha = 0.92;
    ctx.font = '700 11px "Rajdhani", sans-serif';
    ctx.fillStyle = coreHue;
    ctx.textAlign = 'center';
    const coreStateLabel =
      this.storyState?.mood === 'plot_twist'
        ? 'GUARDRAIL // HALT'
        : this.storyState?.handoffToId
          ? 'SYNAPTIC // HANDOFF'
          : waveEnergy > 0.7
            ? 'J.A.R.V.I.S. // ACTIVE'
            : 'SCION CORE // NOMINAL';
    ctx.fillText(coreStateLabel, cx, cy + r1 + 24);

    ctx.restore();
  }

  private drawCoreTethers(ctx: CanvasRenderingContext2D, hue: string): void {
    ctx.save();
    for (const actor of this.actors.values()) {
      const isHot = actor.energy > 0.6;
      ctx.strokeStyle = isHot ? semanticColor(actor.agent.officeStatus) : hue;
      ctx.globalAlpha = isHot ? 0.34 : 0.09;
      ctx.lineWidth = isHot ? 1.5 : 0.9;
      ctx.setLineDash(isHot ? [6, 4] : [2, 6]);
      ctx.lineDashOffset = -this.tick * (isHot ? 0.65 : 0.18);
      ctx.beginPath();
      ctx.moveTo(CORE_X, CORE_Y);
      ctx.lineTo(actor.x, actor.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawHandoffConduits(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    // 1. Live mode subtle inter-AI handoff arcs
    const visible = this.handoffs
      .filter((h) => this.actors.has(h.fromAgentId) && this.actors.has(h.toAgentId))
      .slice(0, 5);
    for (const h of visible) {
      const src = this.actors.get(h.fromAgentId);
      const dst = this.actors.get(h.toAgentId);
      if (!src || !dst) continue;
      ctx.strokeStyle = CYAN;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -this.tick * 0.7;
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.quadraticCurveTo(CORE_X, CORE_Y, dst.x, dst.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 2. Story Replay primary high-voltage Synaptic Handoff Beam!
    if (this.storyState?.handoffFromId && this.storyState?.handoffToId) {
      const src = this.actors.get(this.storyState.handoffFromId);
      const dst = this.actors.get(this.storyState.handoffToId);
      if (src && dst) {
        ctx.strokeStyle = AMBER;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2.8;
        ctx.shadowColor = AMBER;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.quadraticCurveTo(CORE_X, CORE_Y, dst.x, dst.y);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Animated streaming packet chevron
        const t = ((this.tick * 0.022) % 1 + 1) % 1;
        const px = (1 - t) * (1 - t) * src.x + 2 * (1 - t) * t * CORE_X + t * t * dst.x;
        const py = (1 - t) * (1 - t) * src.y + 2 * (1 - t) * t * CORE_Y + t * t * dst.y;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // High-contrast chamfered pill tag on beam
        const midX = (src.x + dst.x) * 0.5;
        const midY = (src.y + dst.y) * 0.5 - 26;
        const tag = '>> SYNAPTIC_TRANSFER // HANDOFF_LOCK';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const tw = ctx.measureText(tag).width + 18;
        ctx.fillStyle = 'rgba(3, 10, 22, 0.90)';
        ctx.fillRect(midX - tw / 2, midY - 12, tw, 17);
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 1;
        ctx.strokeRect(midX - tw / 2, midY - 12, tw, 17);
        ctx.fillStyle = AMBER;
        ctx.textAlign = 'center';
        ctx.fillText(tag, midX, midY);
      }
    }
    ctx.restore();
  }

  private drawDataPulses(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.pulses) {
      if (p.t < 0 || p.t > 1) continue;
      let px: number;
      let py: number;
      if (p.viaCore) {
        const u = 1 - p.t;
        px = u * u * p.fromX + 2 * u * p.t * CORE_X + p.t * p.t * p.toX;
        py = u * u * p.fromY + 2 * u * p.t * CORE_Y + p.t * p.t * p.toY;
      } else {
        px = p.fromX + (p.toX - p.fromX) * p.t;
        py = p.fromY + (p.toY - p.fromY) * p.t;
      }
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAgentSubCore(
    ctx: CanvasRenderingContext2D,
    actor: StarkNodeActor,
    isSelected: boolean,
    isHovered: boolean,
    isSpotlight: boolean
  ): void {
    const { x, y, agent } = actor;
    const color = semanticColor(agent.officeStatus);
    const active = actor.energy > 0.6 || isSpotlight || isSelected;
    const r = active ? 24 : 18;

    ctx.save();

    // Soft radial hologram glow
    const glow = ctx.createRadialGradient(x, y, 2, x, y, r * 2.1);
    glow.addColorStop(0, `${color}${active ? '44' : '1f'}`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Outer Container Isolation Shield Ring (segmented Arc)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.tick * (active ? 0.025 : 0.008));
    ctx.strokeStyle = color;
    ctx.globalAlpha = active ? 0.9 : 0.42;
    ctx.lineWidth = active ? 2 : 1.2;
    ctx.setLineDash([12, 5, 4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Inner solid containment ring
    ctx.strokeStyle = color;
    ctx.globalAlpha = active ? 0.65 : 0.28;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r - 2, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating 3D Wireframe Octahedron Nucleus
    const ry = this.tick * (active ? 0.04 : 0.014) + x * 0.01;
    const rx = 0.55;
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const nr = r * 0.68;

    const pts = OCTA_VERTS.map((v) => {
      const x1 = v.x * cy - v.z * sy;
      const z1 = v.x * sy + v.z * cy;
      const y2 = v.y * cx - z1 * sx;
      return { x: x + x1 * nr, y: y + y2 * nr };
    });

    ctx.strokeStyle = active ? '#ffffff' : color;
    ctx.globalAlpha = active ? 0.85 : 0.55;
    ctx.lineWidth = 1.1;
    for (const [a, b] of OCTA_EDGES) {
      ctx.beginPath();
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
      ctx.stroke();
    }

    // Center plasma spark
    ctx.fillStyle = color;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, active ? 3.5 : 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Target Lock Corner Brackets [ ] on spotlight / selection / hover
    if (isSpotlight || isSelected || isHovered) {
      const b = r + 14 + (isSpotlight ? Math.sin(this.tick * 0.16) * 2.5 : 0);
      const len = 10;
      ctx.strokeStyle = isSpotlight ? AMBER : isSelected ? CYAN : '#ffffff';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.95;
      // Top-left, top-right, bottom-left, bottom-right brackets
      const corners = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];
      for (const [dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(x + dx * b, y + dy * (b - len));
        ctx.lineTo(x + dx * b, y + dy * b);
        ctx.lineTo(x + dx * (b - len), y + dy * b);
        ctx.stroke();
      }
    }

    // Crisp Stark Micro-Telemetry Label beneath node
    ctx.globalAlpha = active ? 0.98 : 0.7;
    ctx.font = '700 11px "Rajdhani", sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    const roleTag = agent.roleLabel.toUpperCase();
    ctx.fillText(roleTag, x, y + r + 20);

    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = color;
    const statusShort =
      agent.officeStatus === 'error'
        ? 'LIMIT_HALT'
        : agent.officeStatus === 'working'
          ? 'ENGAGED'
          : agent.officeStatus === 'waiting'
            ? 'INPUT_REQ'
            : agent.officeStatus === 'completed'
              ? 'VERIFIED'
              : 'STANDBY';
    const countSuffix = agent.runCount > 1 && !isSpotlight ? ` ×${agent.runCount}` : '';
    ctx.fillText(`${actor.hexAddr} // ${statusShort}${countSuffix}`, x, y + r + 31);

    ctx.restore();
  }

  private drawCalloutPlates(
    ctx: CanvasRenderingContext2D,
    selectedAgentId: string | null,
    hoveredAgentId: string | null,
    showAllBubbles: boolean
  ): void {
    const starId = this.storyState?.activeAgentId;
    const nowMs = Date.now();
    const candidates = Array.from(this.actors.values())
      .filter((a) => Boolean(a.speechText))
      .map((actor) => {
        const isStar = Boolean(starId && actor.agent.id === starId);
        const isFocus =
          isStar ||
          actor.agent.id === selectedAgentId ||
          actor.agent.id === hoveredAgentId;
        const isFresh = (nowMs - actor.speechUpdatedAtMs) / 1000 < 16;
        const isActive =
          actor.agent.officeStatus === 'working' ||
          actor.agent.officeStatus === 'waiting';
        const score =
          (isStar ? 2000 : 0) +
          (isFocus ? 1000 : 0) +
          (isActive ? 200 : 0) +
          (isFresh ? 100 : 0) +
          actor.agent.latestSpeechTs * 1e-9;
        return { actor, isFocus, isFresh, isActive, score };
      })
      .filter((c) => showAllBubbles || c.isFocus || c.isActive || c.isFresh)
      .sort((a, b) => b.score - a.score)
      .slice(0, this.storyState ? 1 : showAllBubbles ? 4 : 2);

    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const { actor, isFocus } of candidates) {
      const color = semanticColor(actor.agent.officeStatus);
      const pw = 236;
      const ph = 54;
      const preferRight = actor.x < CORE_X;
      let px = preferRight ? actor.x + 42 : actor.x - 42 - pw;
      let py = actor.y - 68;
      px = Math.max(20, Math.min(STARK_WIDTH - pw - 20, px));
      py = Math.max(20, Math.min(STARK_HEIGHT - ph - 20, py));

      const overlaps = placed.some(
        (b) => px < b.x + b.w + 8 && px + pw + 8 > b.x && py < b.y + b.h + 8 && py + ph + 8 > b.y
      );
      if (overlaps && !isFocus) continue;
      placed.push({ x: px, y: py, w: pw, h: ph });

      ctx.save();
      // 45° elbow leader line from sub-core to callout plate
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(actor.x, actor.y - 16);
      ctx.lineTo(actor.x + (preferRight ? 22 : -22), py + ph / 2);
      ctx.lineTo(preferRight ? px : px + pw, py + ph / 2);
      ctx.stroke();

      // Chamfered Stark Glass Plate
      const cut = 9;
      ctx.fillStyle = 'rgba(4, 14, 28, 0.90)';
      ctx.beginPath();
      ctx.moveTo(px + cut, py);
      ctx.lineTo(px + pw, py);
      ctx.lineTo(px + pw, py + ph - cut);
      ctx.lineTo(px + pw - cut, py + ph);
      ctx.lineTo(px, py + ph);
      ctx.lineTo(px, py + cut);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Plate header + wrapped message snippet
      ctx.globalAlpha = 1;
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(`COMMS // ${actor.agent.roleLabel.toUpperCase()}`, px + 10, py + 15);

      ctx.font = '500 11px "Inter", sans-serif';
      ctx.fillStyle = '#e2f4ff';
      const words = actor.speechText.split(/\s+/);
      const lines: string[] = [];
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > pw - 20 && cur) {
          lines.push(cur);
          cur = word;
          if (lines.length === 2) break;
        } else {
          cur = test;
        }
      }
      if (cur && lines.length < 2) lines.push(cur);
      if (lines.length === 2 && lines.join(' ').length < actor.speechText.length) {
        let l2 = lines[1];
        while (l2.length > 3 && ctx.measureText(`${l2}…`).width > pw - 20) {
          l2 = l2.slice(0, -1);
        }
        lines[1] = `${l2}…`;
      }
      if (lines[0]) ctx.fillText(lines[0], px + 10, py + 31);
      if (lines[1]) ctx.fillText(lines[1], px + 10, py + 45);
      ctx.restore();
    }
  }

  private drawPerimeterHud(
    ctx: CanvasRenderingContext2D,
    hue: string,
    isAlert: boolean
  ): void {
    ctx.save();
    ctx.strokeStyle = hue;
    ctx.fillStyle = hue;
    ctx.globalAlpha = isAlert ? 0.65 : 0.28;
    ctx.lineWidth = 1.5;

    // 4 outer visor corner brackets
    const m = 18;
    const arm = 26;
    const corners = [
      [m, m, 1, 1],
      [STARK_WIDTH - m, m, -1, 1],
      [m, STARK_HEIGHT - m, 1, -1],
      [STARK_WIDTH - m, STARK_HEIGHT - m, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * arm, cy);
      ctx.stroke();
    }

    // Subtle left/right scrolling telemetry micro-readout (Cantina Creative "data as text")
    ctx.font = '500 8.5px "JetBrains Mono", monospace';
    ctx.globalAlpha = 0.34;
    ctx.textAlign = 'left';
    const baseHex = (this.tick >> 3) % 256;
    for (let i = 0; i < 6; i++) {
      const code = ((baseHex + i * 37) & 0xfff).toString(16).toUpperCase().padStart(3, '0');
      ctx.fillText(`SYS_0x${code} :: OK`, 26, 70 + i * 13);
    }

    ctx.textAlign = 'right';
    ctx.fillText(`SCION_LINK :: ACTIVE`, STARK_WIDTH - 26, 70);
    ctx.fillText(`ISO_SANDBOX :: ENFORCED`, STARK_WIDTH - 26, 83);
    ctx.fillText(
      `TELEMETRY :: ${isAlert ? 'GUARDRAIL_ALERT' : 'NOMINAL'}`,
      STARK_WIDTH - 26,
      96
    );
    ctx.restore();
  }
}
