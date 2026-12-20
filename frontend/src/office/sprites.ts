import type { OfficeStatus, StoryMood } from '../types/office';
import type { DeskSlot, RoomDef } from './floorplan';

const SKIN_TONES = ['#f5d0b5', '#e8b490', '#c88c68', '#8d5534', '#f8dcc4'];
const HAIR_COLORS = ['#1e293b', '#451a03', '#92400e', '#334155', '#7c2d12', '#d97706'];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function drawRoom(
  ctx: CanvasRenderingContext2D,
  room: RoomDef,
  tick: number,
  activeCount: number
): void {
  const { x, y, w, h } = room;

  // Drop shadow under room card
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  roundRect(ctx, x + 4, y + 6, w, h, 14);
  ctx.fill();

  // Room floor clipped
  ctx.save();
  roundRect(ctx, x, y, w, h, 14);
  ctx.clip();

  ctx.fillStyle = room.floorPrimary;
  ctx.fillRect(x, y, w, h);

  // Subtle floor texture
  if (room.floorPattern === 'wood') {
    ctx.fillStyle = room.floorSecondary;
    for (let py = y; py < y + h; py += 16) {
      if (((py - y) / 16) % 2 === 0) {
        ctx.fillRect(x, py, w, 8);
      }
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 1;
    for (let px = x; px < x + w; px += 48) {
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + h);
      ctx.stroke();
    }
  } else if (room.floorPattern === 'tile') {
    ctx.fillStyle = room.floorSecondary;
    const size = 24;
    for (let py = y; py < y + h; py += size) {
      for (let px = x; px < x + w; px += size) {
        if ((((px - x) / size) + ((py - y) / size)) % 2 === 0) {
          ctx.fillRect(px, py, size, size);
        }
      }
    }
  } else {
    // Cozy lounge rug center
    ctx.fillStyle = room.floorSecondary;
    roundRect(ctx, x + 22, y + 48, w - 44, h - 76, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.06)';
    ctx.lineWidth = 2;
    roundRect(ctx, x + 28, y + 54, w - 56, h - 88, 10);
    ctx.stroke();
  }

  // Top ambient room header strip
  ctx.fillStyle = 'rgba(10, 14, 24, 0.62)';
  ctx.fillRect(x, y, w, 34);
  ctx.fillStyle = room.accent;
  ctx.fillRect(x, y, w, 3);
  ctx.restore();

  // Glass partition border
  ctx.strokeStyle = activeCount > 0 ? `${room.accent}99` : 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = activeCount > 0 ? 2 : 1.5;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();

  // Doorway cutout indicator
  ctx.fillStyle = '#111827';
  const doorW = 54;
  ctx.fillRect(room.door.x - doorW / 2, room.door.y - 3, doorW, 6);
  ctx.fillStyle = `${room.accent}80`;
  ctx.fillRect(room.door.x - doorW / 2 + 6, room.door.y - 1, doorW - 12, 2);

  // Room title + active badge
  ctx.font = '700 11px "Inter", system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.fillText(room.label, x + 14, y + 21);

  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'right';
  const statusTag = activeCount > 0 ? `${activeCount} ACTIVE` : room.subtitle.split(' · ')[0];
  ctx.fillStyle = activeCount > 0 ? room.accent : '#64748b';
  ctx.fillText(statusTag, x + w - 14, y + 21);

  // Furniture props
  for (const prop of room.props) {
    drawProp(ctx, prop, room.accent, tick);
  }

  ctx.restore();
}

export function drawDesk(
  ctx: CanvasRenderingContext2D,
  slot: DeskSlot,
  accent: string,
  status: OfficeStatus | null,
  tick: number
): void {
  if (slot.deskX === 0 && slot.deskY === 0) return; // lounge seating has no desk
  const dx = slot.deskX;
  const dy = slot.deskY;
  const dw = 84;
  const dh = 40;

  ctx.save();
  // Desk shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, dx + 2, dy + 4, dw, dh, 6);
  ctx.fill();

  // Desk tabletop (warm walnut/slate)
  ctx.fillStyle = '#334155';
  roundRect(ctx, dx, dy, dw, dh, 6);
  ctx.fill();
  ctx.fillStyle = '#3f4f66';
  roundRect(ctx, dx + 2, dy + 2, dw - 4, dh - 6, 5);
  ctx.fill();

  // Dual monitors
  const isLit = status === 'working' || status === 'waiting' || status === 'error';
  const screenColor =
    status === 'working'
      ? '#38bdf8'
      : status === 'waiting'
        ? '#f59e0b'
        : status === 'error'
          ? '#ef4444'
          : '#1e293b';

  // Monitor glow halo when active
  if (isLit) {
    const glow = ctx.createRadialGradient(dx + 42, dy + 16, 4, dx + 42, dy + 16, 46);
    glow.addColorStop(0, `${screenColor}44`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(dx - 8, dy - 14, dw + 16, dh + 30);
  }

  // Left & Right Monitor bezels
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, dx + 10, dy + 5, 28, 16, 2);
  ctx.fill();
  roundRect(ctx, dx + 44, dy + 5, 28, 16, 2);
  ctx.fill();

  // Screen content
  ctx.fillStyle = isLit ? '#0b192c' : '#162032';
  ctx.fillRect(dx + 12, dy + 7, 24, 12);
  ctx.fillRect(dx + 46, dy + 7, 24, 12);

  if (isLit) {
    // Animated mini code lines scrolling on screens
    const shift = Math.floor(tick / 14) % 4;
    for (let i = 0; i < 3; i++) {
      const len = 8 + ((i * 7 + shift * 5) % 13);
      ctx.fillStyle = i === 0 ? accent : screenColor;
      ctx.fillRect(dx + 14, dy + 9 + i * 3, len, 1.8);
      ctx.fillStyle = i === 1 ? '#e2e8f0' : `${screenColor}bb`;
      ctx.fillRect(dx + 48, dy + 9 + i * 3, 18 - (i * 3), 1.8);
    }
  }

  // Keyboard & coffee mug
  ctx.fillStyle = '#1e293b';
  roundRect(ctx, dx + 26, dy + 26, 30, 7, 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(dx + 68, dy + 25, 6, 7);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(dx + 69, dy + 26, 4, 2);

  // Office chair base behind desk
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(slot.x, slot.y + 4, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

export function drawAvatar(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    seed: string;
    accent: string;
    roleLabel: string;
    shortName: string;
    status: OfficeStatus;
    isWalking: boolean;
    isSelected: boolean;
    isHovered: boolean;
    isSpotlight?: boolean;
    mood?: StoryMood;
    nickname?: string;
    emoji?: string;
    runCount: number;
    tick: number;
  }
): void {
  const {
    x,
    y,
    seed,
    accent,
    roleLabel,
    status,
    isWalking,
    isSelected,
    isHovered,
    isSpotlight,
    mood,
    nickname,
    emoji,
    runCount,
    tick,
  } = params;

  const h = hashString(seed);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
  const bob = isWalking
    ? Math.sin(tick * 0.35) * 2.5
    : mood === 'celebrate'
      ? Math.abs(Math.sin(tick * 0.28)) * -6
      : mood === 'plot_twist'
        ? Math.sin(tick * 0.65) * 1.4
        : status === 'working'
          ? Math.sin(tick * 0.18 + h) * 1.1
          : Math.sin(tick * 0.06 + h) * 0.8;

  ctx.save();

  // Golden spotlight ring under star character in Story Mode
  if (isSpotlight) {
    const pulse = 26 + Math.sin(tick * 0.12) * 3;
    ctx.beginPath();
    ctx.arc(x, y + 6, pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Selection or hover halo
  if (isSelected || isHovered) {
    ctx.beginPath();
    ctx.arc(x, y + 6, isSelected ? 22 : 19, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? `${accent}33` : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = isSelected ? accent : '#f8fafc';
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const px = Math.round(x);
  const py = Math.round(y + bob);

  // Legs (animated stride when walking)
  const stride = isWalking ? Math.sin(tick * 0.35) * 3 : 0;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(px - 6, py + 7 + stride, 5, 8);
  ctx.fillRect(px + 1, py + 7 - stride, 5, 8);

  // Studio hoodie / torso
  ctx.fillStyle = accent;
  roundRect(ctx, px - 9, py - 4, 18, 13, 4);
  ctx.fill();
  // Hoodie highlight / lanyard stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(px - 2, py - 3, 4, 10);

  // Arms (typing wiggle when working)
  const armOffset = status === 'working' && !isWalking ? Math.sin(tick * 0.45 + h) * 2 : 0;
  ctx.fillStyle = accent;
  ctx.fillRect(px - 12, py - 2 + armOffset, 4, 8);
  ctx.fillRect(px + 8, py - 2 - armOffset, 4, 8);
  ctx.fillStyle = skin;
  ctx.fillRect(px - 12, py + 5 + armOffset, 4, 3);
  ctx.fillRect(px + 8, py + 5 - armOffset, 4, 3);

  // Head
  ctx.fillStyle = skin;
  roundRect(ctx, px - 8, py - 18, 16, 15, 5);
  ctx.fill();

  // Hair cap (2 subtle styles based on hash)
  ctx.fillStyle = hair;
  roundRect(ctx, px - 9, py - 20, 18, 7, 4);
  ctx.fill();
  if (h % 2 === 0) {
    ctx.fillRect(px - 9, py - 16, 3, 6);
    ctx.fillRect(px + 6, py - 16, 3, 6);
  }

  // Expressive cartoon pixel eyes
  const isBlinking = (tick + (h % 140)) % 180 > 174;
  ctx.fillStyle = '#0f172a';
  if (mood === 'celebrate') {
    // Happy Disney ^ ^ crescent eyes!
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px - 3.5, py - 9, 2.2, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + 3.5, py - 9, 2.2, Math.PI, 0);
    ctx.stroke();
  } else if (mood === 'plot_twist' || status === 'error') {
    // Surprised O O cartoon eyes!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px - 3.6, py - 10, 2.5, 0, Math.PI * 2);
    ctx.arc(px + 3.6, py - 10, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 4.3, py - 10.7, 1.5, 1.5);
    ctx.fillRect(px + 2.9, py - 10.7, 1.5, 1.5);
  } else if (isBlinking) {
    ctx.fillRect(px - 5, py - 10, 3, 1);
    ctx.fillRect(px + 2, py - 10, 3, 1);
  } else {
    ctx.fillRect(px - 5, py - 11, 2.5, 3);
    ctx.fillRect(px + 2.5, py - 11, 2.5, 3);
  }

  // Orbiting cartoon dizzy stars on plot_twist!
  if (mood === 'plot_twist' || (isSpotlight && status === 'error')) {
    for (let s = 0; s < 3; s++) {
      const ang = tick * 0.14 + (s * Math.PI * 2) / 3;
      const sx = px + Math.cos(ang) * 14;
      const sy = py - 24 + Math.sin(ang) * 4;
      ctx.fillStyle = s % 2 === 0 ? '#fbbf24' : '#f87171';
      ctx.font = '700 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', sx, sy);
    }
  }

  // Floating role emoji badge when spotlighted
  if (isSpotlight && emoji) {
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(emoji, px + 16, py - 18 + Math.sin(tick * 0.15) * 2.5);
  }

  // Status beacon above head
  drawStatusBadge(ctx, px, py - 27, status, tick);

  // Compact nameplate pill underneath
  ctx.font = '600 10px "Inter", system-ui, sans-serif';
  const baseTitle = isSpotlight && nickname ? nickname : roleLabel;
  const label = runCount > 1 && !isSpotlight ? `${baseTitle} ×${runCount}` : baseTitle;
  const textW = ctx.measureText(label).width;
  const pillW = Math.min(144, textW + 16);
  const pillX = px - pillW / 2;
  const pillY = y + 21;

  ctx.fillStyle = isSelected ? 'rgba(15, 23, 42, 0.96)' : 'rgba(15, 23, 42, 0.84)';
  roundRect(ctx, pillX, pillY, pillW, 17, 6);
  ctx.fill();
  ctx.strokeStyle = isSelected ? accent : 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Status LED dot inside nameplate
  ctx.fillStyle = statusColor(status);
  ctx.beginPath();
  ctx.arc(pillX + 7, pillY + 8.5, 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f1f5f9';
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, label, pillW - 18), pillX + 13, pillY + 12);

  ctx.restore();
}

function drawStatusBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  status: OfficeStatus,
  tick: number
): void {
  const pulse = Math.sin(tick * 0.16) * 1.8;
  if (status === 'working') {
    // Glowing green activity dots
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, 8 + pulse * 0.5, 0, Math.PI * 2);
    ctx.fill();
    for (let i = -1; i <= 1; i++) {
      const dotBounce = Math.sin(tick * 0.25 + i * 1.1) * 1.8;
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(x + i * 4.5, y + dotBounce, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (status === 'waiting') {
    // Bouncing amber exclamation badge
    const by = y - 2 + Math.abs(Math.sin(tick * 0.14)) * -4;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x, by, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 11px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, by + 4);
  } else if (status === 'error') {
    // Red warning badge + tiny smoke wisps
    const by = y - 2 + pulse * 0.5;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(x, by, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, by + 4);
  } else if (status === 'completed') {
    ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 3, y);
    ctx.lineTo(x - 0.5, y + 2.5);
    ctx.lineTo(x + 3.5, y - 2.5);
    ctx.stroke();
  }
}

export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  accent: string,
  alpha: number
): void {
  if (!text || alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '500 11px "Inter", system-ui, sans-serif';

  const maxWidth = 210;
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth - 18 && line) {
      lines.push(line);
      line = w;
      if (lines.length === 2) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < 2) lines.push(line);
  if (lines.length === 2 && words.join(' ').length > lines.join(' ').length) {
    lines[1] = truncateText(ctx, `${lines[1]}…`, maxWidth - 18);
  }

  const contentW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const bw = Math.min(maxWidth, Math.max(90, contentW + 20));
  const bh = lines.length * 14 + 14;
  const bx = Math.max(12, Math.min(1308 - bw, x - bw / 2));
  const by = Math.max(8, y - bh - 34);

  // Bubble body
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  roundRect(ctx, bx, by, bw, bh, 9);
  ctx.fill();
  ctx.strokeStyle = `${accent}cc`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Pointer triangle
  const tipX = Math.max(bx + 12, Math.min(bx + bw - 12, x));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.beginPath();
  ctx.moveTo(tipX - 5, by + bh - 1);
  ctx.lineTo(tipX + 5, by + bh - 1);
  ctx.lineTo(tipX, by + bh + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  lines.forEach((l, idx) => {
    ctx.fillText(l, bx + 10, by + 17 + idx * 14);
  });
  ctx.restore();
}

export function drawHandoffArc(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  accent: string,
  tick: number,
  isPrimary: boolean
): void {
  ctx.save();
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2 - 42;

  ctx.strokeStyle = isPrimary ? `${accent}aa` : `${accent}44`;
  ctx.lineWidth = isPrimary ? 2.2 : 1.4;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -tick * 0.6;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(midX, midY, to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Animated traveling packet particle along curve
  const t = ((tick * 0.012) % 1 + 1) % 1;
  const px = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * midX + t * t * to.x;
  const py = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * midY + t * t * to.y;

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(px, py, isPrimary ? 4 : 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSpotlightOverlay(
  ctx: CanvasRenderingContext2D,
  target: { x: number; y: number },
  worldW: number,
  worldH: number,
  tick: number
): void {
  ctx.save();
  // Soft cinematic stage dim with bright golden cutout around the star character
  const radius = 148 + Math.sin(tick * 0.08) * 6;
  const grad = ctx.createRadialGradient(
    target.x,
    target.y,
    radius * 0.25,
    target.x,
    target.y,
    radius * 1.9
  );
  grad.addColorStop(0, 'rgba(253, 224, 71, 0.14)');
  grad.addColorStop(0.55, 'rgba(9, 14, 24, 0.08)');
  grad.addColorStop(1, 'rgba(6, 9, 18, 0.44)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, worldW, worldH);

  // Subtle theatrical top spotlight cone
  const coneGrad = ctx.createLinearGradient(target.x, 0, target.x, target.y + 40);
  coneGrad.addColorStop(0, 'rgba(253, 224, 71, 0.16)');
  coneGrad.addColorStop(1, 'rgba(253, 224, 71, 0.0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(target.x - 24, 0);
  ctx.lineTo(target.x + 24, 0);
  ctx.lineTo(target.x + 95, target.y + 38);
  ctx.lineTo(target.x - 95, target.y + 38);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawFlyingScroll(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  tick: number
): void {
  ctx.save();
  const midX = (from.x + to.x) / 2;
  const midY = Math.min(from.y, to.y) - 90;

  // Golden magic rainbow arc
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -tick * 1.4;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y - 10);
  ctx.quadraticCurveTo(midX, midY, to.x, to.y - 10);
  ctx.stroke();
  ctx.setLineDash([]);

  // Flying scroll position along arc
  const t = ((tick * 0.018) % 1 + 1) % 1;
  const px = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * midX + t * t * to.x;
  const py = (1 - t) * (1 - t) * (from.y - 10) + 2 * (1 - t) * t * midY + t * t * (to.y - 10);

  // Sparkle trail behind scroll
  for (let i = 1; i <= 4; i++) {
    const tt = Math.max(0, t - i * 0.045);
    const sx = (1 - tt) * (1 - tt) * from.x + 2 * (1 - tt) * tt * midX + tt * tt * to.x;
    const sy = (1 - tt) * (1 - tt) * (from.y - 10) + 2 * (1 - tt) * tt * midY + tt * tt * (to.y - 10);
    ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#f472b6';
    ctx.globalAlpha = 1 - i * 0.2;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.8 - i * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Crisp pixel scroll icon
  ctx.fillStyle = '#fef3c7';
  roundRect(ctx, px - 12, py - 8, 24, 16, 4);
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(px - 14, py - 6, 4, 12);
  ctx.fillRect(px + 10, py - 6, 4, 12);
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(px, py, 3, 0, Math.PI * 2);
  ctx.fill();

  // Goofy WHOOSH! caption near peak
  ctx.font = '800 10px "Inter", sans-serif';
  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'center';
  ctx.fillText('✨ WHOOSH! HANDOFF!', midX, midY - 6);
  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: RoomDef['props'][number],
  accent: string,
  tick: number
): void {
  if (prop.kind === 'whiteboard') {
    ctx.fillStyle = '#cbd5e1';
    roundRect(ctx, prop.x, prop.y, prop.w, prop.h, 3);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(prop.x + 12, prop.y + 5, 36, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(prop.x + 56, prop.y + 5, 48, 3);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(prop.x + 114, prop.y + 5, 42, 3);
  } else if (prop.kind === 'pinboard') {
    ctx.fillStyle = '#78350f';
    roundRect(ctx, prop.x, prop.y, prop.w, prop.h, 3);
    ctx.fill();
    const swatches = ['#f43f5e', '#f59e0b', '#38bdf8', '#a855f7', '#10b981'];
    swatches.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(prop.x + 14 + idx * 38, prop.y + 3, 24, 9);
    });
  } else if (prop.kind === 'plant') {
    ctx.fillStyle = '#7c2d12';
    roundRect(ctx, prop.x - 8, prop.y + 2, 16, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(prop.x, prop.y - 2, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(prop.x - 4, prop.y - 5, 6, 0, Math.PI * 2);
    ctx.arc(prop.x + 5, prop.y - 4, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.kind === 'server_rack') {
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, prop.x - 14, prop.y - 16, 28, 52, 4);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const blink = ((tick >> 4) + i) % 3 === 0;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(prop.x - 10, prop.y - 10 + i * 11, 20, 7);
      ctx.fillStyle = blink ? '#34d399' : '#38bdf8';
      ctx.fillRect(prop.x + 5, prop.y - 8 + i * 11, 3, 3);
    }
  } else if (prop.kind === 'sofa') {
    ctx.fillStyle = '#4c1d95';
    roundRect(ctx, prop.x, prop.y, prop.w, prop.h, 8);
    ctx.fill();
    ctx.fillStyle = '#5b21b6';
    roundRect(ctx, prop.x + 6, prop.y + 8, prop.w - 12, prop.h - 10, 6);
    ctx.fill();
  } else if (prop.kind === 'coffee_table') {
    ctx.fillStyle = '#475569';
    roundRect(ctx, prop.x, prop.y, prop.w, prop.h, 8);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    roundRect(ctx, prop.x + 3, prop.y + 3, prop.w - 6, prop.h - 6, 6);
    ctx.fill();
    // Coffee cups on table
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(prop.x + 28, prop.y + 18, 4, 0, Math.PI * 2);
    ctx.arc(prop.x + 70, prop.y + 16, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.kind === 'espresso') {
    ctx.fillStyle = '#334155';
    roundRect(ctx, prop.x, prop.y, 60, 26, 5);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    roundRect(ctx, prop.x + 8, prop.y + 5, 22, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(prop.x + 12, prop.y + 8, 6, 4);
    // Steam animation
    const steam = Math.sin(tick * 0.12) * 2;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(prop.x + 42, prop.y + 12);
    ctx.quadraticCurveTo(prop.x + 42 + steam, prop.y + 6, prop.x + 42, prop.y + 1);
    ctx.stroke();
  }
}

export function statusColor(status: OfficeStatus): string {
  switch (status) {
    case 'working':
      return '#34d399';
    case 'waiting':
      return '#f59e0b';
    case 'error':
      return '#ef4444';
    case 'completed':
      return '#38bdf8';
    default:
      return '#94a3b8';
  }
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 2 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}
