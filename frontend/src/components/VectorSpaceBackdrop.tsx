import React, { useEffect, useRef } from "react";
import type { ThemeMode } from "./TopBar";

interface VectorSpaceBackdropProps {
  theme: ThemeMode;
  pulseKey?: number;
}

interface VecNode {
  bx: number;
  by: number;
  bz: number;
  amp: number;
  speed: number;
  phaseX: number;
  phaseY: number;
  phaseZ: number;
  size: number;
}

interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
  scale: number;
}

const NODE_COUNT = 75;
const PULSE_DURATION_MS = 700;
const FOV = 560;
const CAMERA_Z = 540;
const EDGE_RATIO = 0.42;

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildNodes(count: number): VecNode[] {
  const rand = createRng(20260417);
  const nodes: VecNode[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const yNorm = 1 - 2 * t;
    const ring = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.45;
    const radius = 0.34 + Math.cbrt(rand()) * 0.66;

    nodes.push({
      bx: Math.cos(theta) * ring * radius,
      by: yNorm * radius * 0.88,
      bz: Math.sin(theta) * ring * radius,
      amp: 0.018 + rand() * 0.022,
      speed: 0.25 + rand() * 0.35,
      phaseX: rand() * Math.PI * 2,
      phaseY: rand() * Math.PI * 2,
      phaseZ: rand() * Math.PI * 2,
      size: 0.85 + rand() * 0.85,
    });
  }
  return nodes;
}

const STATIC_NODES = buildNodes(NODE_COUNT);

function rotateAndProject(
  x: number,
  y: number,
  z: number,
  cosY: number,
  sinY: number,
  cosX: number,
  sinX: number,
  cx: number,
  cy: number
): ProjectedPoint | null {
  const rx = x * cosY - z * sinY;
  const rz1 = x * sinY + z * cosY;
  const ry = y * cosX - rz1 * sinX;
  const rz = y * sinX + rz1 * cosX;

  const denom = CAMERA_Z + rz;
  if (denom <= 60) return null;
  const scale = FOV / denom;
  return {
    x: cx + rx * scale,
    y: cy + ry * scale,
    z: rz,
    scale,
  };
}

export const VectorSpaceBackdrop: React.FC<VectorSpaceBackdropProps> = ({
  theme,
  pulseKey = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const pulseStartRef = useRef<number | null>(null);
  const lastPulseKeyRef = useRef<number>(pulseKey);
  const drawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    drawStaticRef.current?.();
  }, [theme]);

  useEffect(() => {
    if (pulseKey !== lastPulseKeyRef.current) {
      lastPulseKeyRef.current = pulseKey;
      if (pulseKey > 0) {
        pulseStartRef.current = performance.now();
      }
    }
  }, [pulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let paused = document.hidden;
    let angleY = 0.35;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let mouseX = 0;
    let mouseY = 0;
    let lastTime = performance.now();

    const worldCoords: { x: number; y: number; z: number }[] = STATIC_NODES.map(() => ({
      x: 0,
      y: 0,
      z: 0,
    }));
    const projected: (ProjectedPoint | null)[] = STATIC_NODES.map(() => null);
    const drawOrder: number[] = STATIC_NODES.map((_, i) => i);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const renderFrame = (now: number, isStatic: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const isDark = themeRef.current === "dark";
      const minDim = Math.min(width, height);
      const sphereRadius = Math.max(180, Math.min(340, minDim * 0.42));
      const axisLen = sphereRadius * 1.18;
      const edgeThresh = sphereRadius * EDGE_RATIO;
      const edgeThreshSq = edgeThresh * edgeThresh;

      const t = isStatic ? 0 : now * 0.001;
      const yaw = angleY + mouseX * 0.18;
      const pitch = -0.22 + mouseY * 0.14;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosX = Math.cos(pitch);
      const sinX = Math.sin(pitch);
      const cx = width * 0.5 + mouseX * 14;
      const cy = height * 0.48 + mouseY * 10;

      // Orthogonal 3D coordinate axes (X, Y, Z) meeting at origin
      const axes: [number, number, number][] = [
        [axisLen, 0, 0],
        [0, axisLen, 0],
        [0, 0, axisLen],
      ];
      ctx.lineWidth = 1;
      for (let i = 0; i < axes.length; i++) {
        const [ax, ay, az] = axes[i];
        const neg = rotateAndProject(-ax, -ay, -az, cosY, sinY, cosX, sinX, cx, cy);
        const pos = rotateAndProject(ax, ay, az, cosY, sinY, cosX, sinX, cx, cy);
        if (!neg || !pos) continue;
        ctx.beginPath();
        ctx.moveTo(neg.x, neg.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.strokeStyle = isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(24, 24, 27, 0.05)";
        ctx.stroke();
      }

      // Compute world & projected positions for all nodes
      for (let i = 0; i < STATIC_NODES.length; i++) {
        const n = STATIC_NODES[i];
        const wx = (n.bx + Math.sin(t * n.speed + n.phaseX) * n.amp) * sphereRadius;
        const wy = (n.by + Math.sin(t * n.speed * 0.9 + n.phaseY) * n.amp) * sphereRadius;
        const wz = (n.bz + Math.cos(t * n.speed * 0.8 + n.phaseZ) * n.amp) * sphereRadius;
        worldCoords[i].x = wx;
        worldCoords[i].y = wy;
        worldCoords[i].z = wz;
        projected[i] = rotateAndProject(wx, wy, wz, cosY, sinY, cosX, sinX, cx, cy);
      }

      // Faint depth-faded connecting edges for nearby 3D pairs
      ctx.lineWidth = 0.85;
      for (let i = 0; i < STATIC_NODES.length; i++) {
        const p1 = projected[i];
        if (!p1) continue;
        const w1 = worldCoords[i];
        for (let j = i + 1; j < STATIC_NODES.length; j++) {
          const p2 = projected[j];
          if (!p2) continue;
          const w2 = worldCoords[j];
          const dx = w1.x - w2.x;
          const dy = w1.y - w2.y;
          const dz = w1.z - w2.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq > edgeThreshSq) continue;

          const distFactor = 1 - Math.sqrt(distSq) / edgeThresh;
          const avgDepth = (p1.z + p2.z) * 0.5;
          const depthFactor = Math.max(0.18, Math.min(1, 0.65 - avgDepth / (sphereRadius * 2.2)));
          const alpha = isDark
            ? distFactor * depthFactor * 0.085
            : distFactor * depthFactor * 0.045;
          if (alpha < 0.008) continue;

          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = isDark
            ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
            : `rgba(24, 24, 27, ${alpha.toFixed(3)})`;
          ctx.stroke();
        }
      }

      // Sort nodes back-to-front
      drawOrder.sort((a, b) => (projected[b]?.z ?? 0) - (projected[a]?.z ?? 0));

      // Draw central query-origin node and optional pulse ring
      const origin = rotateAndProject(0, 0, 0, cosY, sinY, cosX, sinX, cx, cy);
      let pulseProgress = -1;
      if (!isStatic && pulseStartRef.current !== null) {
        const elapsed = now - pulseStartRef.current;
        if (elapsed >= PULSE_DURATION_MS) {
          pulseStartRef.current = null;
        } else if (elapsed >= 0) {
          pulseProgress = elapsed / PULSE_DURATION_MS;
        }
      }

      if (origin && pulseProgress >= 0) {
        const eased = 1 - Math.pow(1 - pulseProgress, 3);
        const maxRing = Math.max(120, minDim * 0.34);
        const ringR = 6 + eased * maxRing;
        const ringAlpha = (1 - pulseProgress) * (isDark ? 0.52 : 0.12);
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = isDark
          ? `rgba(232, 93, 63, ${ringAlpha.toFixed(3)})`
          : `rgba(194, 65, 36, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.75 - eased * 0.9;
        ctx.stroke();
      }

      if (origin) {
        const glowRadius = 38 * origin.scale * (pulseProgress >= 0 ? 1 + (1 - pulseProgress) * 0.35 : 1);
        const grad = ctx.createRadialGradient(
          origin.x,
          origin.y,
          0,
          origin.x,
          origin.y,
          glowRadius
        );
        if (isDark) {
          grad.addColorStop(0, "rgba(232, 93, 63, 0.28)");
          grad.addColorStop(0.45, "rgba(232, 93, 63, 0.08)");
          grad.addColorStop(1, "rgba(232, 93, 63, 0)");
        } else {
          grad.addColorStop(0, "rgba(194, 65, 36, 0.09)");
          grad.addColorStop(1, "rgba(194, 65, 36, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(origin.x, origin.y, Math.max(2.2, 3.2 * origin.scale), 0, Math.PI * 2);
        ctx.fillStyle = isDark ? "rgba(232, 93, 63, 0.88)" : "rgba(24, 24, 27, 0.12)";
        ctx.fill();
      }

      // Draw document nodes
      for (let k = 0; k < drawOrder.length; k++) {
        const idx = drawOrder[k];
        const p = projected[idx];
        if (!p) continue;
        const n = STATIC_NODES[idx];
        const depthNorm = Math.max(0, Math.min(1, 0.55 - p.z / (sphereRadius * 2)));
        const r = Math.max(0.9, n.size * (0.9 + depthNorm * 0.85) * Math.min(1.3, p.scale));

        if (isDark) {
          const alpha = 0.16 + depthNorm * 0.42;
          if (depthNorm > 0.68) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 2.8, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(45, 212, 191, ${(alpha * 0.14).toFixed(3)})`;
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
          ctx.fill();
        } else {
          const alpha = 0.045 + depthNorm * 0.075;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.9, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(24, 24, 27, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
      }
    };

    const drawStatic = () => {
      renderFrame(performance.now(), true);
    };
    drawStaticRef.current = drawStatic;

    const tick = (now: number) => {
      if (paused || motionQuery.matches) {
        rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) * 0.001));
      lastTime = now;
      angleY += dt * 0.075;
      mouseX += (targetMouseX - mouseX) * 0.045;
      mouseY += (targetMouseY - mouseY) * 0.045;
      renderFrame(now, false);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (motionQuery.matches) {
        drawStatic();
        return;
      }
      if (rafId === null && !paused) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      resize();
      if (motionQuery.matches || paused) {
        drawStatic();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (motionQuery.matches || width === 0 || height === 0) return;
      targetMouseX = (e.clientX / width) * 2 - 1;
      targetMouseY = (e.clientY / height) * 2 - 1;
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (paused && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!paused) {
        startLoop();
      }
    };

    const handleMotionChange = () => {
      if (motionQuery.matches) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        drawStatic();
      } else {
        startLoop();
      }
    };

    resize();
    startLoop();

    window.addEventListener("resize", handleResize);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      drawStaticRef.current = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
};
