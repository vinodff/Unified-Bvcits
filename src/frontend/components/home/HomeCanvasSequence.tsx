"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";
import { clamp01, useNearViewport } from "@/frontend/components/scroll3d/useScrollCanvas";

interface Props {
  frames: string[];
  progress: MotionValue<number>;
  fit: "cover" | "contain";
}

// Keep connections free for navigation, even while scrubbing through a sequence.
const MAX_IN_FLIGHT = 2;
const NEARBY_FRAMES = [0, 1, -1, 2, -2, 3, -3];

export default function HomeCanvasSequence({ frames, progress, fit }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const near = useNearViewport(canvasRef, "400px 0px");

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !near) return;

    const images = new Map<number, HTMLImageElement>();
    let inFlight = 0;
    let raf = 0;
    let lastDrawn = -1;

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };
    const settled = () => {
      inFlight--;
      schedule();
    };

    const render = () => {
      raf = 0;
      const target = Math.floor(clamp01(progress.get()) * (frames.length - 1));
      let closest = -1;
      for (const offset of NEARBY_FRAMES) {
        const index = target + offset;
        if (index < 0 || index >= frames.length) continue;
        const image = images.get(index);
        if (image) {
          if (closest === -1 && image.complete && image.naturalWidth) closest = index;
        } else if (inFlight < MAX_IN_FLIGHT) {
          const next = new Image();
          next.decoding = "async";
          next.fetchPriority = "low";
          next.onload = next.onerror = settled;
          images.set(index, next);
          inFlight++;
          next.src = frames[index];
        }
      }

      const image = images.get(closest);
      if (!image || closest === lastDrawn) return;
      lastDrawn = closest;
      const dpr = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * dpr);
      const height = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const scale = fit === "cover" ? Math.max : Math.min;
      const ratio = scale(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * ratio;
      const h = image.naturalHeight * ratio;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    };

    const resize = () => {
      lastDrawn = -1;
      schedule();
    };
    const unsubscribe = progress.on("change", schedule);
    window.addEventListener("resize", resize);
    schedule();
    return () => {
      unsubscribe();
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(raf);
      for (const image of images.values()) {
        image.onload = image.onerror = null;
        if (!image.complete) image.removeAttribute("src");
      }
    };
  }, [frames, progress, fit, near]);

  return (
    <canvas
      aria-hidden
      ref={canvasRef}
      className={`absolute inset-0 h-full w-full ${fit === "cover" ? "opacity-80" : "mix-blend-multiply"}`}
    />
  );
}
