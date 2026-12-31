import { useEffect, useRef, useState } from "react";
import "./new-year-navbar.css";

const FONT_URL = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,700;1,700&display=swap";

const BURST_EVERY_MS = 1500;
const BURST_LIFE_MS = 2000;
const PARTICLES = 46;
const FOCAL = 140;

const MAX_TILT_X = 5;
const MAX_TILT_Y = 1.5; // the bar is wide, so even a small turn moves its ends a lot

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

// Points spread evenly over a sphere (Fibonacci lattice).
const SPHERE = Array.from({ length: PARTICLES }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / PARTICLES;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});

interface Burst {
  born: number;
  x: number;
  y: number;
  radius: number;
  spin: number;
  color: string;
}

function startFireworks(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;
  let clock = 0; // stands still while the tab is hidden
  let nextBurst = 0;
  let count = 0;
  let bursts: Burst[] = [];

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    clock += last ? Math.min(now - last, 50) : 16;
    last = now;
    const dark = document.documentElement.classList.contains("dark");
    const colors = dark ? ["#d9b86c", "#f1ecdf", "#c29a45"] : ["#c29a45", "#97722a", "#d4af5f"];

    if (clock >= nextBurst) {
      nextBurst = clock + BURST_EVERY_MS;
      // Alternate sides so two bursts rarely sit on top of each other.
      const side = count % 2 ? 0.55 : 0.05;
      bursts.push({
        born: clock,
        x: width * (side + Math.random() * 0.4),
        y: height * (0.3 + Math.random() * 0.4),
        radius: height * (0.55 + Math.random() * 0.3),
        spin: Math.random() * Math.PI,
        color: colors[count % colors.length],
      });
      count += 1;
    }

    ctx.clearRect(0, 0, width, height);
    bursts = bursts.filter((b) => clock - b.born < BURST_LIFE_MS);
    for (const b of bursts) {
      const t = (clock - b.born) / BURST_LIFE_MS;
      const fade = Math.min(1, t * 8) * (1 - t) ** 1.3;
      const reach = (at: number) => b.radius * (1 - (1 - at) ** 3);
      const turn = b.spin + t * 1.2;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      ctx.strokeStyle = b.color;
      ctx.fillStyle = b.color;
      for (const [px, py, pz] of SPHERE) {
        const rx = px * cos + pz * sin;
        const rz = pz * cos - px * sin;
        const at = (r: number, drop: number) => {
          const scale = FOCAL / (FOCAL + rz * r); // nearer points look bigger
          return { x: b.x + rx * r * scale, y: b.y + (py * r + drop) * scale, scale };
        };
        const head = at(reach(t), t * t * 7);
        const tail = at(reach(Math.max(0, t - 0.08)), Math.max(0, t - 0.08) ** 2 * 7);
        const alpha = fade * Math.min(1, head.scale ** 2) * (dark ? 0.75 : 0.65);
        ctx.globalAlpha = alpha * 0.5;
        ctx.lineWidth = 0.6 * head.scale;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 0.95 * head.scale ** 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };

  const run = () => {
    cancelAnimationFrame(frame);
    last = 0;
    if (!document.hidden) frame = requestAnimationFrame(draw);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  document.addEventListener("visibilitychange", run);
  run();

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange", run);
  };
}

function startTilt(header: HTMLElement) {
  let frame = 0;
  let x = 0;
  let y = 0;
  const apply = () => {
    frame = 0;
    header.style.setProperty("--ny-x", x.toFixed(3));
    header.style.setProperty("--ny-y", y.toFixed(3));
    header.style.transform = x || y
      ? `perspective(1600px) rotateX(${(-y * MAX_TILT_X).toFixed(2)}deg) rotateY(${(x * MAX_TILT_Y).toFixed(2)}deg)`
      : "";
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const clamp = (n: number) => Math.max(-1, Math.min(1, n));
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const box = header.getBoundingClientRect();
    x = clamp(((e.clientX - box.left) / box.width) * 2 - 1);
    y = clamp(((e.clientY - box.top) / box.height) * 2 - 1);
    schedule();
  };
  const leave = () => {
    x = 0;
    y = 0;
    schedule();
  };
  header.addEventListener("pointermove", move, { passive: true });
  header.addEventListener("pointerleave", leave);
  return () => {
    cancelAnimationFrame(frame);
    header.removeEventListener("pointermove", move);
    header.removeEventListener("pointerleave", leave);
    header.style.transform = "";
    header.style.removeProperty("--ny-x");
    header.style.removeProperty("--ny-y");
  };
}

/** Everything behind the navbar's content. Place it as a direct child of the header. */
export function NewYearBackdrop() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const header = rootRef.current?.parentElement;
    if (!header) return;
    const pause = () => header.classList.toggle("ny-paused", document.hidden);
    pause();
    document.addEventListener("visibilitychange", pause);
    const stopTilt = reduced ? undefined : startTilt(header);
    const stopFireworks = !reduced && canvasRef.current ? startFireworks(canvasRef.current) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", pause);
      header.classList.remove("ny-paused");
      stopTilt?.();
      stopFireworks?.();
    };
  }, [reduced]);

  return (
    <div ref={rootRef} className="ny-backdrop" aria-hidden="true">
      <link rel="stylesheet" href={FONT_URL} />
      {!reduced && <canvas ref={canvasRef} className="ny-fireworks" />}
      {!reduced && <div className="ny-sweep" />}
      <div className="ny-line" />
    </div>
  );
}

/** The greeting in the middle of the navbar. It adapts to whatever width the controls leave it. */
export function NewYearGreeting({ year }: { year: string }) {
  return (
    <div className="ny-slot">
      <div className="ny-greeting" role="img" aria-label={`Happy New Year ${year}`}>
        <span className="ny-rule" aria-hidden="true" />
        <span className="ny-gyro" aria-hidden="true">
          <span className="ny-gyro-spin">
            <i />
            <i />
            <i />
          </span>
          <b />
        </span>
        <span className="ny-words" aria-hidden="true">
          <span className="ny-text">Happy New Year</span>
          <span className="ny-year">
            {[...year].map((digit, i) => (
              <span key={`${year}-${i}`} style={{ animationDelay: `${i * 0.18}s` }}>
                {digit}
              </span>
            ))}
          </span>
        </span>
        <span className="ny-rule ny-rule-right" aria-hidden="true" />
      </div>
    </div>
  );
}
