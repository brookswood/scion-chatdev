import type {
  DepartmentId,
  OfficeAgent,
  OfficeHandoff,
  OfficeStatus,
  SeatingMode,
  StoryMood,
} from '../types/office';
import {
  buildWalkWaypoints,
  HALLWAY_Y,
  ROOM_BY_ID,
  ROOMS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type DeskSlot,
  type Point,
} from './floorplan';
import {
  drawAvatar,
  drawDesk,
  drawFlyingScroll,
  drawHandoffArc,
  drawRoom,
  drawSpeechBubble,
  drawSpotlightOverlay,
} from './sprites';

export interface StoryOverlayState {
  activeAgentId?: string;
  beatId?: string;
  mood?: StoryMood;
  nickname?: string;
  emoji?: string;
  handoffFromId?: string | null;
  handoffToId?: string | null;
  statusByAgent?: Record<string, OfficeStatus>;
  speechByAgent?: Record<string, string>;
  storybookMode?: boolean;
}

export interface AvatarActor {
  agent: OfficeAgent;
  x: number;
  y: number;
  currentRoom: DepartmentId;
  targetRoom: DepartmentId;
  slotId: string;
  waypoints: Point[];
  isWalking: boolean;
  speechText: string;
  speechUpdatedAtMs: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'confetti' | 'sparkle' | 'steam' | 'zzz' | 'note';
  text?: string;
  size: number;
}

const CONFETTI_COLORS = ['#fbbf24', '#34d399', '#ec4899', '#38bdf8', '#a855f7', '#fb7185'];

export class OfficeEngine {
  private actors = new Map<string, AvatarActor>();
  private tick = 0;
  private handoffs: OfficeHandoff[] = [];
  private storyState: StoryOverlayState | undefined;
  private lastBeatId: string | undefined;
  private particles: Particle[] = [];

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

    const usedSlots = new Map<DepartmentId, number>();

    for (const agent of agents) {
      const effectiveStatus =
        storyOverride?.statusByAgent?.[agent.id] ?? agent.officeStatus;
      const shouldSitAtDesk =
        seatingMode === 'desks' ||
        effectiveStatus === 'working' ||
        effectiveStatus === 'waiting' ||
        effectiveStatus === 'error' ||
        storyOverride?.activeAgentId === agent.id ||
        storyOverride?.handoffFromId === agent.id ||
        storyOverride?.handoffToId === agent.id;

      const targetRoom: DepartmentId = shouldSitAtDesk
        ? agent.department
        : 'lounge';

      const roomDef = ROOM_BY_ID[targetRoom];
      const idx = usedSlots.get(targetRoom) ?? 0;
      usedSlots.set(targetRoom, idx + 1);

      const baseSlot: DeskSlot = roomDef.slots[idx % roomDef.slots.length];
      const overflowRow = Math.floor(idx / roomDef.slots.length);
      const targetPoint: Point = {
        x: baseSlot.x + overflowRow * 24,
        y: baseSlot.y + overflowRow * 16,
      };

      const speech =
        storyOverride?.speechByAgent?.[agent.id] ?? agent.latestSpeech;

      const existing = this.actors.get(agent.id);
      if (!existing) {
        this.actors.set(agent.id, {
          agent: { ...agent, officeStatus: effectiveStatus },
          x: targetPoint.x,
          y: targetPoint.y,
          currentRoom: targetRoom,
          targetRoom,
          slotId: baseSlot.id,
          waypoints: [],
          isWalking: false,
          speechText: speech,
          speechUpdatedAtMs: speech ? nowMs : 0,
        });
      } else {
        const prevSpeech = existing.speechText;
        existing.agent = { ...agent, officeStatus: effectiveStatus };
        if (speech && speech !== prevSpeech) {
          existing.speechText = speech;
          existing.speechUpdatedAtMs = nowMs;
        }
        const distToTarget = Math.hypot(
          existing.x - targetPoint.x,
          existing.y - targetPoint.y
        );
        if (existing.targetRoom !== targetRoom || distToTarget > 6) {
          existing.waypoints = buildWalkWaypoints(
            { x: existing.x, y: existing.y },
            existing.currentRoom,
            targetPoint,
            targetRoom
          );
          existing.targetRoom = targetRoom;
          existing.slotId = baseSlot.id;
        }
      }
    }

    // Trigger celebratory confetti / dramatic steam bursts whenever a new Story Beat starts!
    if (storyOverride?.beatId && storyOverride.beatId !== this.lastBeatId) {
      this.lastBeatId = storyOverride.beatId;
      const star = storyOverride.activeAgentId
        ? this.actors.get(storyOverride.activeAgentId)
        : undefined;
      if (star) {
        if (storyOverride.mood === 'celebrate') {
          this.burstConfetti(star.x, star.y - 18, 28);
        } else if (storyOverride.mood === 'plot_twist') {
          this.burstSteam(star.x, star.y - 20, 12);
        } else if (storyOverride.mood === 'sparkle' || storyOverride.mood === 'handoff') {
          this.burstSparkles(star.x, star.y - 16, 12);
        }
      }
    }
  }

  private burstConfetti(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 1.4 + Math.random() * 2.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.2,
        life: 0,
        maxLife: 55 + Math.floor(Math.random() * 35),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        kind: 'confetti',
        size: 3 + Math.random() * 3,
      });
    }
  }

  private burstSparkles(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * (0.7 + Math.random() * 1.1),
        vy: -0.9 - Math.random() * 1.2,
        life: 0,
        maxLife: 45 + Math.floor(Math.random() * 25),
        color: i % 2 === 0 ? '#fde047' : '#38bdf8',
        kind: 'sparkle',
        text: i % 3 === 0 ? '✦' : '★',
        size: 11,
      });
    }
  }

  private burstSteam(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.7 - Math.random() * 0.9,
        life: 0,
        maxLife: 48 + Math.floor(Math.random() * 25),
        color: 'rgba(203, 213, 225, 0.7)',
        kind: 'steam',
        size: 5 + Math.random() * 5,
      });
    }
  }

  step(): void {
    this.tick += 1;
    const speed = 4.6;
    for (const actor of this.actors.values()) {
      if (actor.waypoints.length === 0) {
        actor.isWalking = false;
        actor.currentRoom = actor.targetRoom;
      } else {
        const next = actor.waypoints[0];
        const dx = next.x - actor.x;
        const dy = next.y - actor.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= speed) {
          actor.x = next.x;
          actor.y = next.y;
          actor.waypoints.shift();
          if (actor.waypoints.length === 0) {
            actor.isWalking = false;
            actor.currentRoom = actor.targetRoom;
          }
        } else {
          actor.x += (dx / dist) * speed;
          actor.y += (dy / dist) * speed;
          actor.isWalking = true;
        }
      }

      // Ambient goofy particles!
      if (!actor.isWalking) {
        if (actor.agent.officeStatus === 'working' && this.tick % 28 === 0) {
          this.particles.push({
            x: actor.x + (Math.random() - 0.5) * 22,
            y: actor.y - 24,
            vx: (Math.random() - 0.5) * 0.35,
            vy: -0.65,
            life: 0,
            maxLife: 50,
            color: actor.agent.accentColor,
            kind: 'note',
            text: Math.random() > 0.5 ? '✦' : '♪',
            size: 10,
          });
        } else if (actor.currentRoom === 'lounge' && this.tick % 95 === 0) {
          this.particles.push({
            x: actor.x + 8,
            y: actor.y - 22,
            vx: 0.2,
            vy: -0.45,
            life: 0,
            maxLife: 65,
            color: '#94a3b8',
            kind: 'zzz',
            text: 'z',
            size: 10,
          });
        } else if (actor.agent.officeStatus === 'error' && this.tick % 36 === 0) {
          this.particles.push({
            x: actor.x + (Math.random() - 0.5) * 14,
            y: actor.y - 26,
            vx: (Math.random() - 0.5) * 0.4,
            vy: -0.55,
            life: 0,
            maxLife: 44,
            color: 'rgba(148, 163, 184, 0.6)',
            kind: 'steam',
            size: 5,
          });
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += 1;
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === 'confetti') {
        p.vy += 0.08;
        p.vx *= 0.98;
      } else if (p.kind === 'steam') {
        p.size += 0.1;
      }
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }
    if (this.particles.length > 140) {
      this.particles.splice(0, this.particles.length - 140);
    }
  }

  hitTest(worldX: number, worldY: number): OfficeAgent | null {
    const sorted = Array.from(this.actors.values()).sort((a, b) => b.y - a.y);
    for (const actor of sorted) {
      if (Math.hypot(worldX - actor.x, worldY - actor.y) <= 26) {
        return actor.agent;
      }
    }
    return null;
  }

  getActorPosition(agentId: string): Point | null {
    const actor = this.actors.get(agentId);
    return actor ? { x: actor.x, y: actor.y } : null;
  }

  render(
    ctx: CanvasRenderingContext2D,
    selectedAgentId: string | null,
    hoveredAgentId: string | null,
    showAllBubbles: boolean
  ): void {
    // Outer studio background
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle drafting grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x < WORLD_WIDTH; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < WORLD_HEIGHT; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }

    // Central studio hallway runner
    ctx.fillStyle = '#141c2d';
    ctx.fillRect(36, HALLWAY_Y - 34, WORLD_WIDTH - 72, 68);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(36, HALLWAY_Y - 34, WORLD_WIDTH - 72, 68);
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.18)';
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(56, HALLWAY_Y);
    ctx.lineTo(WORLD_WIDTH - 56, HALLWAY_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    const activeByRoom = new Map<DepartmentId, number>();
    const statusBySlot = new Map<string, OfficeStatus>();
    for (const actor of this.actors.values()) {
      if (actor.agent.officeStatus === 'working' || actor.agent.officeStatus === 'waiting') {
        activeByRoom.set(
          actor.targetRoom,
          (activeByRoom.get(actor.targetRoom) ?? 0) + 1
        );
      }
      if (!actor.isWalking) {
        statusBySlot.set(actor.slotId, actor.agent.officeStatus);
      }
    }

    // 1. Rooms & Desks
    for (const room of ROOMS) {
      drawRoom(ctx, room, this.tick, activeByRoom.get(room.id) ?? 0);
      for (const slot of room.slots) {
        drawDesk(
          ctx,
          slot,
          room.accent,
          statusBySlot.get(slot.id) ?? null,
          this.tick
        );
      }
    }

    // 2. Ambient Handoff Arcs
    const visibleHandoffs = this.handoffs
      .filter((h) => this.actors.has(h.fromAgentId) && this.actors.has(h.toAgentId))
      .slice(0, 6);

    visibleHandoffs.forEach((handoff, idx) => {
      const from = this.actors.get(handoff.fromAgentId);
      const to = this.actors.get(handoff.toAgentId);
      if (!from || !to) return;
      drawHandoffArc(
        ctx,
        { x: from.x, y: from.y - 6 },
        { x: to.x, y: to.y - 6 },
        from.agent.accentColor,
        this.tick + idx * 17,
        idx === 0
      );
    });

    // 3. Theatrical Spotlight Beam when in Story Mode
    const starId = this.storyState?.activeAgentId;
    const starActor = starId ? this.actors.get(starId) : undefined;
    if (this.storyState?.storybookMode && starActor) {
      drawSpotlightOverlay(
        ctx,
        { x: starActor.x, y: starActor.y },
        WORLD_WIDTH,
        WORLD_HEIGHT,
        this.tick
      );
    }

    // 4. Dramatic Flying Scroll on active Handoff Beat!
    if (this.storyState?.handoffFromId && this.storyState?.handoffToId) {
      const src = this.actors.get(this.storyState.handoffFromId);
      const dst = this.actors.get(this.storyState.handoffToId);
      if (src && dst) {
        drawFlyingScroll(
          ctx,
          { x: src.x, y: src.y },
          { x: dst.x, y: dst.y },
          this.tick
        );
      }
    }

    // 5. Avatars sorted back-to-front by Y
    const sortedActors = Array.from(this.actors.values()).sort(
      (a, b) => a.y - b.y
    );
    for (const actor of sortedActors) {
      const isStar = Boolean(starId && actor.agent.id === starId);
      drawAvatar(ctx, {
        x: actor.x,
        y: actor.y,
        seed: actor.agent.roleKey + actor.agent.name,
        accent: actor.agent.accentColor,
        roleLabel: actor.agent.roleLabel,
        shortName: actor.agent.name,
        status: actor.agent.officeStatus,
        isWalking: actor.isWalking,
        isSelected: actor.agent.id === selectedAgentId,
        isHovered: actor.agent.id === hoveredAgentId,
        isSpotlight: isStar && Boolean(this.storyState?.storybookMode),
        mood: isStar ? this.storyState?.mood : undefined,
        nickname: isStar ? this.storyState?.nickname : undefined,
        emoji: isStar ? this.storyState?.emoji : undefined,
        runCount: actor.agent.runCount,
        tick: this.tick,
      });
    }

    // 6. Cartoon Particle Effects (confetti, sparkles, steam, Zzz, notes)
    this.renderParticles(ctx);

    // 7. Speech Bubbles (prioritize spotlight/selected/hovered/working, with collision avoidance)
    const nowMs = Date.now();
    const speechCandidates = sortedActors
      .filter((a) => Boolean(a.speechText))
      .map((actor) => {
        const isStar = Boolean(starId && actor.agent.id === starId);
        const isFocus =
          isStar ||
          actor.agent.id === selectedAgentId ||
          actor.agent.id === hoveredAgentId;
        const ageSec = (nowMs - actor.speechUpdatedAtMs) / 1000;
        const isFresh = ageSec < 16;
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
      .slice(0, this.storyState?.storybookMode ? 2 : showAllBubbles ? 5 : 3);

    const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const { actor, isFocus } of speechCandidates) {
      const approxW = 216;
      const approxH = 48;
      let bubbleY = actor.y;
      let fits = true;
      for (let attempt = 0; attempt < 3; attempt++) {
        const bx = Math.max(12, Math.min(1308 - approxW, actor.x - approxW / 2));
        const by = Math.max(8, bubbleY - approxH - 34);
        const collides = placedBoxes.some(
          (b) =>
            bx < b.x + b.w + 8 &&
            bx + approxW + 8 > b.x &&
            by < b.y + b.h + 6 &&
            by + approxH + 6 > b.y
        );
        if (!collides) {
          placedBoxes.push({ x: bx, y: by, w: approxW, h: approxH });
          fits = true;
          break;
        }
        bubbleY -= approxH + 10;
        fits = false;
      }
      if (!fits && !isFocus) continue;
      drawSpeechBubble(
        ctx,
        actor.x,
        bubbleY,
        actor.speechText,
        actor.agent.accentColor,
        isFocus ? 1 : 0.92
      );
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.65);
      } else if (p.kind === 'steam') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.font = `700 ${p.size}px "Inter", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(p.text || '✦', p.x, p.y);
      }
    }
    ctx.restore();
  }
}
