import type {
  DepartmentId,
  OfficeAgent,
  OfficeHandoff,
  OfficeStatus,
  SeatingMode,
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
  drawHandoffArc,
  drawRoom,
  drawSpeechBubble,
} from './sprites';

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

export class OfficeEngine {
  private actors = new Map<string, AvatarActor>();
  private tick = 0;
  private handoffs: OfficeHandoff[] = [];

  syncAgents(
    agents: OfficeAgent[],
    handoffs: OfficeHandoff[],
    seatingMode: SeatingMode,
    replayOverride?: {
      activeAgentId?: string;
      statusByAgent?: Record<string, OfficeStatus>;
      speechByAgent?: Record<string, string>;
    }
  ): void {
    this.handoffs = handoffs;
    const nowMs = Date.now();
    const keepIds = new Set(agents.map((a) => a.id));

    for (const id of Array.from(this.actors.keys())) {
      if (!keepIds.has(id)) {
        this.actors.delete(id);
      }
    }

    // Track per-room slot usage so avatars never stack on the exact same chair.
    const usedSlots = new Map<DepartmentId, number>();

    for (const agent of agents) {
      const effectiveStatus =
        replayOverride?.statusByAgent?.[agent.id] ?? agent.officeStatus;
      const shouldSitAtDesk =
        seatingMode === 'desks' ||
        effectiveStatus === 'working' ||
        effectiveStatus === 'waiting' ||
        effectiveStatus === 'error' ||
        replayOverride?.activeAgentId === agent.id;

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
        replayOverride?.speechByAgent?.[agent.id] ?? agent.latestSpeech;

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
  }

  step(): void {
    this.tick += 1;
    const speed = 4.2;
    for (const actor of this.actors.values()) {
      if (actor.waypoints.length === 0) {
        actor.isWalking = false;
        actor.currentRoom = actor.targetRoom;
        continue;
      }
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
  }

  hitTest(worldX: number, worldY: number): OfficeAgent | null {
    // Check front-to-back (bottom y first)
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

    // Active count & slot occupancy map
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

    // 2. Handoff Arcs between visible actors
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

    // 3. Avatars sorted back-to-front by Y
    const sortedActors = Array.from(this.actors.values()).sort(
      (a, b) => a.y - b.y
    );
    for (const actor of sortedActors) {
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
        runCount: actor.agent.runCount,
        tick: this.tick,
      });
    }

    // 4. Speech Bubbles (prioritize selected/hovered/working/most recent, with collision avoidance)
    const nowMs = Date.now();
    const speechCandidates = sortedActors
      .filter((a) => Boolean(a.speechText))
      .map((actor) => {
        const isFocus =
          actor.agent.id === selectedAgentId || actor.agent.id === hoveredAgentId;
        const ageSec = (nowMs - actor.speechUpdatedAtMs) / 1000;
        const isFresh = ageSec < 16;
        const isActive =
          actor.agent.officeStatus === 'working' ||
          actor.agent.officeStatus === 'waiting';
        const score =
          (isFocus ? 1000 : 0) +
          (isActive ? 200 : 0) +
          (isFresh ? 100 : 0) +
          actor.agent.latestSpeechTs * 1e-9;
        return { actor, isFocus, isFresh, isActive, score };
      })
      .filter((c) => showAllBubbles || c.isFocus || c.isActive || c.isFresh)
      .sort((a, b) => b.score - a.score)
      .slice(0, showAllBubbles ? 5 : 3);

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
}
