"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./HalftoneOrb.module.css";

type HalftoneOrbProps = {
  size?: number;
  className?: string;
  boost?: number;
  interactive?: boolean;
  intro?: boolean;
};

const DISC_FILL = "#17130D";
const RING_COLOR = "#5A4416";
const GOLD = { r: 232, g: 200, b: 104 }; // #E8C868
const IVORY = { r: 255, g: 244, b: 214 }; // #FFF4D6
const DEEP_GOLD = { r: 154, g: 107, b: 18 }; // #9A6B12

function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function mixColor(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }, t: number): string {
  const r = Math.round(lerp(a.r, b.r, t));
  const g = Math.round(lerp(a.g, b.g, t));
  const bb = Math.round(lerp(a.b, b.b, t));
  return `rgb(${r},${g},${bb})`;
}
function easeOutCubic(t: number): number { const u = 1 - clamp01(t); return 1 - u * u * u; }
function easeInOutCubic(t: number): number {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}
// deterministic pseudo-random in [0,1)
function hash01(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function pointCountForSize(size: number): number {
  if (size <= 60) return 250;
  if (size <= 150) return 700;
  return 1700;
}

function buildFibonacciSphere(n: number): Float32Array {
  // interleaved x,y,z
  const points = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const denom = Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i) / denom;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * golden;
    const j = i * 3;
    points[j] = Math.cos(theta) * r;
    points[j + 1] = y;
    points[j + 2] = Math.sin(theta) * r;
  }
  return points;
}

function buildBlastOffsets(n: number): Float32Array {
  // 3 values per point: dx,dy,dz (unit direction * length factor 0.9..1.7)
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // random direction
    const u = hash01(i, 1) * 2 - 1;
    const a = hash01(i, 2) * Math.PI * 2;
    const rr = Math.sqrt(Math.max(0, 1 - u * u));
    const dx = rr * Math.cos(a);
    const dy = u;
    const dz = rr * Math.sin(a);
    const len = 0.9 + hash01(i, 3) * 0.8; // 0.9..1.7
    out[i * 3] = dx * len;
    out[i * 3 + 1] = dy * len;
    out[i * 3 + 2] = dz * len;
  }
  return out;
}

function buildDelays(n: number): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = hash01(i, 7) * 0.35;
  return out;
}

function buildColorRamp(): string[] {
  // 24 color strings along deep gold -> gold -> ivory
  const colors: string[] = [];
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    colors.push(t < 0.5
      ? mixColor(DEEP_GOLD, GOLD, t / 0.5)
      : mixColor(GOLD, IVORY, (t - 0.5) / 0.5));
  }
  return colors;
}

export function HalftoneOrb({ size, className, boost = 1, interactive = false, intro = false }: HalftoneOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boostRef = useRef(boost);
  const [observed, setObserved] = useState<number>(0);
  const measured = typeof size === "number" && size > 0 ? Math.max(40, Math.round(size)) : (observed > 0 ? observed : 120);
  const pointCount = pointCountForSize(measured);
  const points = useMemo(() => buildFibonacciSphere(pointCount), [pointCount]);
  const blastOffsets = useMemo(() => buildBlastOffsets(pointCount), [pointCount]);
  const delays = useMemo(() => buildDelays(pointCount), [pointCount]);
  const colorRamp = useMemo(() => buildColorRamp(), []);

  useEffect(() => { boostRef.current = boost; }, [boost]);

  useEffect(() => {
    if (typeof size === "number" && size > 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const update = () => {
      const rect = canvas.getBoundingClientRect();
      const next = Math.round(Math.min(rect.width, rect.height));
      if (next > 0) setObserved((prev) => (prev === next ? prev : next));
    };
    update();
    const raf = window.requestAnimationFrame(update);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(update);
      ro.observe(canvas);
    }
    window.addEventListener("resize", update);
    return () => { window.cancelAnimationFrame(raf); window.removeEventListener("resize", update); ro?.disconnect(); };
  }, [size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = typeof window !== "undefined" ? Math.min(2, Math.max(1, window.devicePixelRatio || 1)) : 1;
    const drawSize = Math.max(40, Math.round(measured));
    const px = Math.round(drawSize * dpr);
    canvas.width = px;
    canvas.height = px;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = drawSize <= 100;
    const minFrameMs = small ? 1000 / 30 : 0; // ~30fps for small orbs
    const radiusPx = (px / 2) - dpr * 2;
    const cx = px / 2;
    const cy = px / 2;
    const sizeScale = drawSize / 250; // scale radii with size prop (250px baseline)

    // Fixed light direction (-0.45, -0.55, 0.7), normalized
    const lLen = Math.hypot(-0.45, -0.55, 0.7) || 1;
    const Lx = -0.45 / lLen;
    const Ly = -0.55 / lLen;
    const Lz = 0.7 / lLen;

    let raf = 0;
    let visible = true;
    let tabVisible = typeof document !== "undefined" ? document.visibilityState === "visible" : true;
    let running = false;
    let currentBoost = 1;
    let yaw = prefersReduced ? 0.6 : 0;
    let velocity = 0; // rad/ms for inertia
    let dragging = false;
    let lastPointerX = 0;
    let lastDragTime = 0;
    let lastFrameTime = 0;
    let lastDrawTime = -Infinity;
    let accumTime = 0; // for intro timeline

    // scratch buffers (intro mode)
    const n = points.length;
    const sx = new Float32Array(n);
    const sy = new Float32Array(n);
    const sz = new Float32Array(n);
    const sr = new Float32Array(n);
    const ss = new Float32Array(n); // shade 0..1
    // bucketed path drawing: 24 color buckets + 1 back bucket
    const bucketCounts = new Int16Array(25);
    // store indices per bucket in a flat array (25 * n worst case impossible, but 25*n small)
    const bucketIdx = new Uint16Array(25 * n);

    const drawOrbFrame = (timeMs: number, yawVal: number) => {
      const target = boostRef.current;
      currentBoost += (target - currentBoost) * 0.08;
      if (Math.abs(target - currentBoost) < 0.002) currentBoost = target;

      const tilt = 0.38 + Math.sin(timeMs * 0.00021) * 0.08;
      const cosTilt = Math.cos(tilt);
      const sinTilt = Math.sin(tilt);
      const cosYaw = Math.cos(yawVal);
      const sinYaw = Math.sin(yawVal);

      ctx.clearRect(0, 0, px, px);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = DISC_FILL;
      ctx.fill();
      ctx.lineWidth = 1 * dpr;
      ctx.strokeStyle = RING_COLOR;
      ctx.stroke();
      ctx.clip();

      // Back-facing points first (z <= 0)
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        const pxp = points[j]; const pyp = points[j + 1]; const pzp = points[j + 2];
        const x1 = pxp * cosYaw + pzp * sinYaw;
        const y1 = pyp;
        const z1 = -pxp * sinYaw + pzp * cosYaw;
        const x2 = x1;
        const y2 = y1 * cosTilt - z1 * sinTilt;
        const z2 = y1 * sinTilt + z1 * cosTilt;
        if (z2 > 0) continue;
        const dotR = 0.9 * dpr * sizeScale;
        ctx.beginPath();
        ctx.fillStyle = "rgba(154,107,18,0.28)";
        ctx.arc(cx + x2 * radiusPx, cy + y2 * radiusPx, Math.max(0.3 * dpr, dotR), 0, Math.PI * 2);
        ctx.fill();
      }

      // Front-facing points
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        const pxp = points[j]; const pyp = points[j + 1]; const pzp = points[j + 2];
        const x1 = pxp * cosYaw + pzp * sinYaw;
        const y1 = pyp;
        const z1 = -pxp * sinYaw + pzp * cosYaw;
        const x2 = x1;
        const y2 = y1 * cosTilt - z1 * sinTilt;
        const z2 = y1 * sinTilt + z1 * cosTilt;
        if (z2 <= 0) continue;
        const shade = Math.max(0, x2 * Lx + y2 * Ly + z2 * Lz);
        const perspective = 1 / (1 - z2 * 0.12);
        const dotR = (0.35 + 3.3 * Math.pow(shade, 1.15)) * (0.55 + 0.45 * z2) * perspective * currentBoost * dpr * sizeScale;
        if (dotR < 0.45 * dpr) continue;
        const color = shade > 0.55
          ? mixColor(GOLD, IVORY, (shade - 0.55) / 0.45)
          : mixColor(DEEP_GOLD, GOLD, shade / 0.55);
        ctx.beginPath();
        ctx.fillStyle = color;
        ctx.arc(cx + x2 * radiusPx, cy + y2 * radiusPx, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawIntroFrame = (timeMs: number) => {
      const target = boostRef.current;
      currentBoost += (target - currentBoost) * 0.08;
      if (Math.abs(target - currentBoost) < 0.002) currentBoost = target;

      const cycle = 17000;
      const t = ((timeMs % cycle) + cycle) % cycle;

      // weight w (0 chain, 1 orb)
      let w = 0;
      if (t < 4500) w = 0;
      else if (t < 5400) w = easeOutCubic((t - 4500) / 900) * 0.15; // blast begins to loosen
      else if (t < 7800) w = 0.15 + 0.85 * easeInOutCubic((t - 5400) / 2400);
      else if (t < 15000) w = 1;
      else w = 1 - easeInOutCubic((t - 15000) / 2000);

      const swayYaw = Math.sin(t * 0.0006) * 0.55;
      // yaw accumulates continuously at 0.00035 rad/ms in the loop; blend with chain sway.
      const yawVal = lerp(swayYaw, yaw, w);

      const tiltOrb = 0.38 + Math.sin(t * 0.00021) * 0.08;
      const tiltChain = 0.18;
      const tilt = lerp(tiltChain, tiltOrb, w);
      const cosTilt = Math.cos(tilt);
      const sinTilt = Math.sin(tilt);
      const cosYaw = Math.cos(yawVal);
      const sinYaw = Math.sin(yawVal);

      // blast amount
      const blastP = t >= 4500 && t < 5400 ? easeOutCubic((t - 4500) / 900) : (t >= 5400 && t < 7800 ? 1 - easeInOutCubic((t - 5400) / 2400) : 0);

      // chain tightness (tighten to 0.92 from 3700ms)
      const chainTighten = t >= 3700 && t < 4500 ? (t - 3700) / 800 : (t < 3700 ? 0 : 1);
      const cScale = lerp(1, 0.92, clamp01(chainTighten));

      // Prepare disc
      ctx.clearRect(0, 0, px, px);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.closePath();
      const discAlpha = 0.25 + 0.75 * w;
      ctx.globalAlpha = discAlpha;
      ctx.fillStyle = DISC_FILL;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1 * dpr;
      ctx.strokeStyle = RING_COLOR;
      ctx.globalAlpha = 0.25 + 0.75 * w;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.clip();

      // blast flash + rings
      if (t >= 4500 && t < 5600) {
        const fp = (t - 4500) / 1100;
        const alpha = (1 - fp) * 0.35;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radiusPx * (0.2 + fp * 1.1));
        grad.addColorStop(0, `rgba(255,244,214,${alpha})`);
        grad.addColorStop(0.35, `rgba(232,200,104,${alpha * 0.6})`);
        grad.addColorStop(1, "rgba(232,200,104,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(cx - radiusPx, cy - radiusPx, radiusPx * 2, radiusPx * 2);

        for (let ring = 0; ring < 2; ring++) {
          const rp = clamp01((t - 4500 - ring * 120) / 900);
          if (rp <= 0 || rp >= 1) continue;
          ctx.beginPath();
          ctx.arc(cx, cy, radiusPx * (0.2 + rp * 1.05), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(232,200,104,${(1 - rp) * 0.55})`;
          ctx.lineWidth = (2.2 - rp * 1.4) * dpr;
          ctx.stroke();
        }
      }

      // Compute per-dot positions/radii/colors into scratch buffers
      bucketCounts.fill(0);
      const twoPi = Math.PI * 2;
      const R = radiusPx * 0.62 * cScale; // lemniscate scale

      for (let i = 0; i < n; i++) {
        // chain position (lemniscate)
        const a = (twoPi * i) / n + t * 0.0009;
        const sinA = Math.sin(a);
        const cosA = Math.cos(a);
        const d = 1 + sinA * sinA;
        const cxp = (1.5 * R * cosA) / d;
        const cyp = (1.5 * R * sinA * cosA) / d;
        const czp = 0.5 * R * sinA;

        // sphere target position (unit sphere scaled)
        const pi = i * 3;
        const spx = points[pi];
        const spy = points[pi + 1];
        const spz = points[pi + 2];
        const tx = spx * radiusPx;
        const ty = spy * radiusPx;
        const tz = spz * radiusPx;

        // blast offset
        const bo = blastOffsets;
        const bx = bo[i * 3] * radiusPx * 1.35;
        const by = bo[i * 3 + 1] * radiusPx * 1.35;
        const bz = bo[i * 3 + 2] * radiusPx * 1.35;

        // morph progress per-dot (for 5400-7800 and reverse 15000-17000)
        let m = 0;
        if (t >= 5400 && t < 7800) {
          const local = (t - 5400) / 2400;
          m = easeInOutCubic(clamp01((local - delays[i]) / (1 - 0.35)));
        } else if (t >= 7800 && t < 15000) {
          m = 1;
        } else if (t >= 15000) {
          const local = (t - 15000) / 2000;
          m = 1 - easeInOutCubic(clamp01((local - delays[i] * 0.5) / (1 - 0.175)));
        } else {
          m = 0;
        }

        // base position blends chain -> sphere
        let pxp = lerp(cxp, tx, m);
        let pyp = lerp(cyp, ty, m);
        let pzp = lerp(czp, tz, m);
        // add blast
        if (blastP > 0) {
          pxp = pxp + bx * blastP;
          pyp = pyp + by * blastP;
          pzp = pzp + bz * blastP;
        }

        // rotate point
        let rx: number, ry: number, rz: number;
        if (m >= 1) {
          // pure sphere (pixels scaled by radiusPx)
          const ux = spx;
          const uy = spy;
          const uz = spz;
          const rx1 = ux * cosYaw + uz * sinYaw;
          const ry1 = uy;
          const rz1 = -ux * sinYaw + uz * cosYaw;
          rx = rx1;
          ry = ry1 * cosTilt - rz1 * sinTilt;
          rz = ry1 * sinTilt + rz1 * cosTilt;
          // to pixel
          sx[i] = cx + rx * radiusPx;
          sy[i] = cy + ry * radiusPx;
          sz[i] = rz;
        } else {
          // blend in pixel space for chain/blast/morph
          // rotate chain/blended point around Y (yaw) and X (tilt) in 3D
          const qx = pxp;
          const qy = pyp;
          const qz = pzp;
          const qx1 = qx * cosYaw + qz * sinYaw;
          const qy1 = qy;
          const qz1 = -qx * sinYaw + qz * cosYaw;
          const qx2 = qx1;
          const qy2 = qy1 * cosTilt - qz1 * sinTilt;
          const qz2 = qy1 * sinTilt + qz1 * cosTilt;
          sx[i] = cx + qx2;
          sy[i] = cy + qy2;
          // normalize z to [-1,1] range for shading/perspective
          sz[i] = clamp01((qz2 / (radiusPx || 1) + 1) / 2) * 2 - 1;
          rx = qx2 / (radiusPx || 1);
          ry = qy2 / (radiusPx || 1);
          rz = sz[i];
        }

        // shade
        const shadeOrb = Math.max(0, rx * Lx + ry * Ly + rz * Lz);
        const chainShade = 0.45 + 0.25 * ((Math.sin(a * 2) + 1) / 2);
        const shade = lerp(chainShade, shadeOrb, w);
        ss[i] = shade;

        // radius
        const group = Math.floor(i / 6) % 2;
        const chainR = (group === 0 ? 1.2 : 2.2) * dpr * sizeScale;
        const perspective = 1 / (1 - clamp01(rz) * 0.12);
        const orbR = (0.35 + 3.3 * Math.pow(shadeOrb, 1.15)) * (0.55 + 0.45 * Math.max(-1, rz)) * perspective * currentBoost * dpr * sizeScale;
        const dotR = lerp(chainR, orbR, w);
        sr[i] = dotR;
      }

      // Draw back-facing first (cross-fade with w)
      const backAlpha = smoothstep(0.35, 0.9, w);
      if (backAlpha > 0.001) {
        ctx.globalAlpha = backAlpha;
        ctx.fillStyle = "rgba(154,107,18,0.28)";
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (sz[i] > 0) continue;
          const r = 0.9 * dpr * sizeScale;
          if (r < 0.2) continue;
          ctx.moveTo(sx[i] + r, sy[i]);
          ctx.arc(sx[i], sy[i], r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Front dots bucketed by color (24 buckets)
      // reset counts
      for (let b = 0; b < 24; b++) bucketCounts[b] = 0;
      for (let i = 0; i < n; i++) {
        // in intro, draw all dots (including "back" in chain) except when fully orb? 
        // Use w to decide: when w small, draw all; when w large, skip back-facing.
        if (w > 0.7 && sz[i] <= 0) continue;
        const r = sr[i];
        if (r < 0.45 * dpr) continue;
        const shade = ss[i];
        const bi = Math.min(23, Math.max(0, Math.floor(shade * 23.999)));
        const slot = bi * n + bucketCounts[bi];
        bucketIdx[slot] = i;
        bucketCounts[bi] = bucketCounts[bi] + 1;
      }
      for (let b = 0; b < 24; b++) {
        const count = bucketCounts[b];
        if (count <= 0) continue;
        ctx.fillStyle = colorRamp[b];
        ctx.beginPath();
        const base = b * n;
        for (let k = 0; k < count; k++) {
          const i = bucketIdx[base + k];
          const r = sr[i];
          ctx.moveTo(sx[i] + r, sy[i]);
          ctx.arc(sx[i], sy[i], r, 0, Math.PI * 2);
        }
        ctx.fill();
      }

      ctx.restore();
    };

    const shouldRun = () => !prefersReduced && visible && tabVisible;

    const loop = (now: number) => {
      if (!shouldRun()) { running = false; return; }
      if (lastFrameTime === 0) lastFrameTime = now;
      const dt = Math.min(50, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;
      accumTime += dt;

      if (!dragging) {
        yaw += 0.00035 * dt;
        if (Math.abs(velocity) > 0.000001) {
          yaw += velocity * dt;
          const decay = Math.exp(-dt / 450); // time constant ~450ms
          velocity *= decay;
          if (Math.abs(velocity) < 0.000001) velocity = 0;
        }
      }

      if (minFrameMs === 0 || now - lastDrawTime >= minFrameMs) {
        if (intro) drawIntroFrame(accumTime);
        else drawOrbFrame(accumTime, yaw);
        lastDrawTime = now;
      }
      raf = window.requestAnimationFrame(loop);
    };

    const start = () => {
      if (running || !shouldRun()) return;
      running = true;
      lastFrameTime = 0; // avoid time jump on resume
      raf = window.requestAnimationFrame(loop);
    };
    const stop = () => { running = false; window.cancelAnimationFrame(raf); };
    const onVis = () => {
      tabVisible = document.visibilityState === "visible";
      if (shouldRun()) start(); else { stop(); if (intro) drawIntroFrame(accumTime); else drawOrbFrame(accumTime, yaw); }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        if (shouldRun()) start(); else { stop(); if (intro) drawIntroFrame(accumTime); else drawOrbFrame(accumTime, yaw); }
      });
      io.observe(canvas);
    }

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = true;
      lastPointerX = e.clientX;
      lastDragTime = performance.now();
      velocity = 0;
      canvas.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!interactive || !dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastPointerX;
      const dtp = Math.max(1, now - lastDragTime);
      const deltaYaw = dx * 0.005;
      yaw += deltaYaw;
      velocity = deltaYaw / dtp;
      lastPointerX = e.clientX;
      lastDragTime = now;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    };

    if (interactive) {
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);
    }

    document.addEventListener("visibilitychange", onVis);
    if (intro) drawIntroFrame(0); else drawOrbFrame(0, prefersReduced ? 0.6 : 0);
    if (!prefersReduced) start();

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
      io?.disconnect();
      if (interactive) {
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerUp);
      }
    };
  }, [measured, points, blastOffsets, delays, colorRamp, interactive, intro]);

  return (
    <canvas
      ref={canvasRef}
      className={className ?? styles.canvas}
      aria-hidden="true"
      style={interactive ? { touchAction: "pan-y", cursor: "grab" } : undefined}
    />
  );
}
