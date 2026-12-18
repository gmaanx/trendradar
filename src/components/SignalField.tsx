"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// Project a regular grid of sample points into a landscape. Heights are
// illustrative. The two annotations quote the seeded demo's step-zero scores.
const peaks = [
  { x: 0.609, z: 0.57, height: 0.37, width: 0.054, depth: 0.145 },
  { x: 0.778, z: 0.29, height: 0.63, width: 0.069, depth: 0.19 },
  { x: 0.997, z: 0.59, height: 0.31, width: 0.102, depth: 0.13 },
  { x: 0.879, z: 0.92, height: 0.21, width: 0.09, depth: 0.13 },
];

function sample(x: number, z: number) {
  let amplitude = 0;
  for (const peak of peaks) {
    const dx = (x - peak.x) / peak.width;
    const dz = (z - peak.z) / peak.depth;
    amplitude += peak.height * Math.exp(-dx * dx - dz * dz);
  }
  const wave =
    0.047 * Math.sin(16 * x + 7 * z) + 0.019 * Math.cos(34 * x - 9 * z) + 0.006 * Math.sin(76 * x + 9 * z);
  return 0.62 + z * 0.34 - amplitude + wave;
}

export function SignalField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scanTime = useRef(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const terrain = document.createElement("canvas");
    const field = terrain.getContext("2d");
    if (!field) return;
    let width = 0,
      height = 0,
      frame = 0,
      last = -Infinity;
    let visible = true;

    function draw(time: number) {
      if (!ctx || !visible) return;
      if (!paused && !reduced) frame = requestAnimationFrame(draw);
      if (time - last < 40) return;
      if (!paused && Number.isFinite(last)) scanTime.current += time - last;
      last = time;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(terrain, 0, 0);
      if (reduced) return;
      // Only illuminate existing points as the scanner crosses the grid.
      const x = width * (0.31 + 0.86 * ((scanTime.current % 9000) / 9000));
      const light = ctx.createLinearGradient(x - width * 0.12, 0, x + 5, 0);
      light.addColorStop(0, "rgba(132,255,220,0)");
      light.addColorStop(0.97, "rgba(204,255,235,.82)");
      light.addColorStop(1, "rgba(204,255,235,0)");
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, width, height);
    }

    function restart() {
      cancelAnimationFrame(frame);
      last = -Infinity;
      draw(performance.now());
    }
    const observer = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = el.width = terrain.width = Math.floor(el.clientWidth * ratio);
      height = el.height = terrain.height = Math.floor(el.clientHeight * ratio);
      const step = Math.max(2.9 * ratio, width / 400);
      const rows = 114;
      // The viewer sees successive ridges through the gaps in the dot field.
      for (let row = 0; row <= rows; row++) {
        const z = row / rows;
        const depth = Math.sin(Math.PI * (z * 0.92 + 0.04));
        for (let col = 0; col < width / step; col++) {
          const u = (col * step) / width;
          const x = u + (z - 0.4) * (0.19 * (u - 0.7) + 0.036);
          const y = sample(x, z);
          const intensity = Math.max(0, Math.min(1, (0.81 - y) * 1.8));
          const sparkle = 0.72 + 0.28 * Math.sin(col * 13.67 + row * 11.39) ** 4;
          const alpha = (0.25 + 0.7 * intensity + 0.18 * depth) * sparkle;
          const size = (0.95 + z * 0.85 + intensity * 0.53) * ratio;
          field.fillStyle =
            "rgba(" +
            Math.floor(27 + intensity * 98) +
            "," +
            Math.floor(143 + intensity * 112) +
            "," +
            Math.floor(143 + intensity * 73) +
            "," +
            alpha +
            ")";
          field.fillRect(x * width, y * height, size, size);
        }
      }
      restart();
    });
    observer.observe(el);
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    viewport.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      viewport.disconnect();
    };
  }, [paused, reduced]);

  return (
    <div className="signal-field">
      <canvas ref={canvas} aria-hidden="true" />
      {["Sodium-ion batteries", "Local-first AI agents"].map((name, i) => {
        const { x, z } = peaks[i];
        return (
          <div key={name} className="summit" style={{ left: x * 100 + "%", top: sample(x, z) * 100 + "%" }}>
            <span>
              {name} <strong>{["70.3", "83.6"][i]}</strong>
            </span>
          </div>
        );
      })}
      <div className="field-key">
        Simulated scores
        {!reduced && (
          <button
            type="button"
            aria-label={paused ? "Play signal scan" : "Pause signal scan"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={13} /> : <Pause size={13} />}
          </button>
        )}
      </div>
    </div>
  );
}
