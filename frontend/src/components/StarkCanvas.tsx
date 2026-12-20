import React, { useEffect, useRef, useState } from 'react';
import type { StoryOverlayState } from '../office/engine';
import { STARK_HEIGHT, STARK_WIDTH, StarkEngine } from '../stark/starkEngine';
import type {
  OfficeAgent,
  OfficeHandoff,
  SeatingMode,
} from '../types/office';

interface StarkCanvasProps {
  agents: OfficeAgent[];
  handoffs: OfficeHandoff[];
  seatingMode: SeatingMode;
  selectedAgentId: string | null;
  focusAgentId: string | null;
  directorFollowAgentId: string | null;
  showAllBubbles: boolean;
  storyOverlay?: StoryOverlayState;
  onSelectAgent: (agent: OfficeAgent | null) => void;
}

export const StarkCanvas: React.FC<StarkCanvasProps> = ({
  agents,
  handoffs,
  seatingMode,
  selectedAgentId,
  focusAgentId,
  directorFollowAgentId,
  showAllBubbles,
  storyOverlay,
  onSelectAgent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StarkEngine>(new StarkEngine());
  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(selectedAgentId);
  const showBubblesRef = useRef<boolean>(showAllBubbles);
  const directorTargetRef = useRef<string | null>(directorFollowAgentId);

  const [hoveredAgent, setHoveredAgent] = useState<OfficeAgent | null>(null);
  const cameraRef = useRef({ x: 0, y: 0, scale: 1, initialized: false });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, camX: 0, camY: 0, moved: false });

  selectedIdRef.current = selectedAgentId;
  showBubblesRef.current = showAllBubbles;
  directorTargetRef.current = directorFollowAgentId;

  const fitCamera = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const scale = Math.min(
      (rect.width - 20) / STARK_WIDTH,
      (rect.height - 16) / STARK_HEIGHT,
      1.2
    );
    const clamped = Math.max(0.45, scale);
    cameraRef.current = {
      scale: clamped,
      x: (rect.width - STARK_WIDTH * clamped) / 2,
      y: (rect.height - STARK_HEIGHT * clamped) / 2,
      initialized: true,
    };
  };

  useEffect(() => {
    engineRef.current.syncAgents(agents, handoffs, seatingMode, storyOverlay);
  }, [agents, handoffs, seatingMode, storyOverlay]);

  useEffect(() => {
    if (!focusAgentId || !containerRef.current) return;
    const pos = engineRef.current.getActorPosition(focusAgentId);
    if (!pos) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nextScale = Math.max(cameraRef.current.scale, 1.0);
    cameraRef.current = {
      ...cameraRef.current,
      scale: nextScale,
      x: rect.width / 2 - pos.x * nextScale,
      y: rect.height / 2 - pos.y * nextScale,
      initialized: true,
    };
  }, [focusAgentId]);

  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const resize = () => {
      const rect = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      if (!cameraRef.current.initialized) {
        fitCamera();
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    let rafId = 0;
    const loop = () => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = window.devicePixelRatio || 1;
        engineRef.current.step();

        // Smooth Stark Target-Lock Camera tracking during Sprint Replay
        if (directorTargetRef.current && !dragRef.current.active && containerRef.current) {
          const targetPos = engineRef.current.getActorPosition(directorTargetRef.current);
          if (targetPos) {
            const rect = containerRef.current.getBoundingClientRect();
            // Gently blend between core and target so J.A.R.V.I.S. core stays in frame!
            const blendX = targetPos.x * 0.45 + (STARK_WIDTH / 2) * 0.55;
            const blendY = targetPos.y * 0.45 + (STARK_HEIGHT / 2) * 0.55;
            const desiredScale = Math.min(1.06, Math.max(0.76, rect.width / 1380));
            const desiredX = rect.width * 0.56 - blendX * desiredScale;
            const desiredY = rect.height * 0.54 - blendY * desiredScale;
            const cam = cameraRef.current;
            cam.scale += (desiredScale - cam.scale) * 0.05;
            cam.x += (desiredX - cam.x) * 0.06;
            cam.y += (desiredY - cam.y) * 0.06;
          }
        }

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#030812';
        ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);

        const cam = cameraRef.current;
        ctx.translate(cam.x, cam.y);
        ctx.scale(cam.scale, cam.scale);
        engineRef.current.render(
          ctx,
          selectedIdRef.current,
          hoveredIdRef.current,
          showBubblesRef.current
        );
        ctx.restore();
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: (sx - cam.x) / cam.scale,
      y: (sy - cam.y) / cam.scale,
    };
  };

  const handlePointerDown: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
      moved: false,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
      cameraRef.current = {
        ...cameraRef.current,
        x: dragRef.current.camX + dx,
        y: dragRef.current.camY + dy,
      };
      return;
    }
    const world = screenToWorld(e.clientX, e.clientY);
    const hit = engineRef.current.hitTest(world.x, world.y);
    hoveredIdRef.current = hit?.id ?? null;
    setHoveredAgent(hit);
  };

  const handlePointerUp: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag) {
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = engineRef.current.hitTest(world.x, world.y);
      onSelectAgent(hit);
    }
  };

  const handleWheel: React.WheelEventHandler<HTMLCanvasElement> = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextScale = Math.min(2.2, Math.max(0.42, cam.scale * factor));
    const wx = (sx - cam.x) / cam.scale;
    const wy = (sy - cam.y) / cam.scale;
    cameraRef.current = {
      ...cam,
      scale: nextScale,
      x: sx - wx * nextScale,
      y: sy - wy * nextScale,
    };
  };

  const zoomBy = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const cam = cameraRef.current;
    const nextScale = Math.min(2.2, Math.max(0.42, cam.scale * factor));
    const wx = (cx - cam.x) / cam.scale;
    const wy = (cy - cam.y) / cam.scale;
    cameraRef.current = {
      ...cam,
      scale: nextScale,
      x: cx - wx * nextScale,
      y: cy - wy * nextScale,
    };
  };

  return (
    <div ref={containerRef} className="office-canvas-wrap stark-canvas-wrap">
      <canvas
        ref={canvasRef}
        className={hoveredAgent ? 'office-canvas pointer' : 'office-canvas'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          hoveredIdRef.current = null;
          setHoveredAgent(null);
        }}
        onWheel={handleWheel}
      />

      <div className="canvas-zoom-controls">
        <button type="button" onClick={() => zoomBy(1.18)} title="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomBy(0.85)} title="Zoom out">
          −
        </button>
        <button type="button" onClick={fitCamera} title="Recenter Stark Core">
          Fit
        </button>
      </div>

      {hoveredAgent && (
        <div className="canvas-hover-hint stark-hover-hint">
          <span className="mono">TARGET_LOCK //</span>
          <strong>{hoveredAgent.roleLabel.toUpperCase()}</strong>
          <span className="muted">[{hoveredAgent.officeStatus.toUpperCase()}]</span>
        </div>
      )}
    </div>
  );
};
