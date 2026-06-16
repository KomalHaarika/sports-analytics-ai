import { useRef, useEffect, useCallback } from "react";
import { Activity } from "lucide-react";

interface Keypoint {
  name: string;
  x: number;
  y: number;
  confidence: number;
}

interface Frame {
  frameNumber: number;
  timestamp: number;
  keypoints: Keypoint[];
  actionLabel?: string;
  confidence?: number;
}

interface SkeletonOverlayProps {
  /** URL of the original video (used when no pre-rendered skeleton video exists) */
  videoUrl: string;
  /** Pre-rendered skeleton video URL from the server — shown when available */
  skeletonVideoUrl?: string | null;
  /** Per-frame keypoints from the pipeline */
  frames: Frame[];
}

// COCO-17 connections as index pairs
const CONNECTIONS: [string, string][] = [
  ["nose","left_eye"], ["nose","right_eye"],
  ["left_eye","left_ear"], ["right_eye","right_ear"],
  ["left_shoulder","right_shoulder"],
  ["left_shoulder","left_elbow"], ["left_elbow","left_wrist"],
  ["right_shoulder","right_elbow"], ["right_elbow","right_wrist"],
  ["left_shoulder","left_hip"], ["right_shoulder","right_hip"],
  ["left_hip","right_hip"],
  ["left_hip","left_knee"], ["left_knee","left_ankle"],
  ["right_hip","right_knee"], ["right_knee","right_ankle"],
];

const KP_COLORS: Record<string, string> = {
  nose:"#00f5d4", left_eye:"#00f5d4", right_eye:"#00f5d4",
  left_ear:"#00f5d4", right_ear:"#00f5d4",
  left_shoulder:"#7bed9f", right_shoulder:"#7bed9f",
  left_elbow:"#ffa502", right_elbow:"#ffa502",
  left_wrist:"#ff6b81", right_wrist:"#ff6b81",
  left_hip:"#7bed9f", right_hip:"#7bed9f",
  left_knee:"#ffa502", right_knee:"#ffa502",
  left_ankle:"#ff6b81", right_ankle:"#ff6b81",
};

function nearest(frames: Frame[], time: number): Frame | null {
  if (!frames.length) return null;
  return frames.reduce((best, f) =>
    Math.abs(f.timestamp - time) < Math.abs(best.timestamp - time) ? f : best
  );
}

/** Compute the actual video render rect inside an object-contain video element */
function videoRect(video: HTMLVideoElement) {
  const cw = video.clientWidth  || 1;
  const ch = video.clientHeight || 1;
  const vw = video.videoWidth   || cw;
  const vh = video.videoHeight  || ch;
  const va = vw / vh;
  const ca = cw / ch;
  let rw: number, rh: number, ox: number, oy: number;
  if (va > ca) { rw = cw; rh = cw / va; ox = 0;           oy = (ch - rh) / 2; }
  else         { rh = ch; rw = ch * va; oy = 0;           ox = (cw - rw) / 2; }
  return { rw, rh, ox, oy, cw, ch };
}

function drawFrame(ctx: CanvasRenderingContext2D, frame: Frame, video: HTMLVideoElement) {
  const { rw, rh, ox, oy, cw, ch } = videoRect(video);
  ctx.clearRect(0, 0, cw, ch);

  const kpMap = new Map(frame.keypoints.map((k) => [k.name, k]));
  const px = (x: number) => ox + x * rw;
  const py = (y: number) => oy + y * rh;

  // Draw connections
  ctx.lineWidth = 2.5;
  ctx.lineCap   = "round";
  for (const [a, b] of CONNECTIONS) {
    const ka = kpMap.get(a);
    const kb = kpMap.get(b);
    if (!ka || !kb || ka.confidence < 0.35 || kb.confidence < 0.35) continue;
    ctx.strokeStyle = `rgba(0,245,212,${Math.min(ka.confidence, kb.confidence) * 0.9})`;
    ctx.beginPath();
    ctx.moveTo(px(ka.x), py(ka.y));
    ctx.lineTo(px(kb.x), py(kb.y));
    ctx.stroke();
  }

  // Draw keypoints
  for (const kp of frame.keypoints) {
    if (kp.confidence < 0.35) continue;
    const x = px(kp.x);
    const y = py(kp.y);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle   = KP_COLORS[kp.name] ?? "#00f5d4";
    ctx.globalAlpha = kp.confidence;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth   = 1;
    ctx.stroke();
  }

  // Label
  if (frame.actionLabel) {
    ctx.font      = "bold 12px monospace";
    ctx.fillStyle = "rgba(0,245,212,0.9)";
    ctx.fillText(frame.actionLabel, ox + 8, oy + rh - 10);
  }
}

/** Canvas overlay on the original video — synced to playback time */
function CanvasOverlay({ videoUrl, frames }: { videoUrl: string; frames: Frame[] }) {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const syncSize = useCallback(() => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    // Set internal canvas resolution to match CSS display size
    c.width  = v.clientWidth  || 640;
    c.height = v.clientHeight || 360;
  }, []);

  const render = useCallback((time: number) => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const frame = nearest(frames, time);
    if (frame) drawFrame(ctx, frame, v);
  }, [frames]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    const onTime     = () => render(v.currentTime);
    const onMeta     = () => { syncSize(); render(0); };
    const onSeeked   = () => render(v.currentTime);

    v.addEventListener("timeupdate",      onTime);
    v.addEventListener("loadedmetadata",  onMeta);
    v.addEventListener("seeked",          onSeeked);

    const ro = new ResizeObserver(() => { syncSize(); render(v.currentTime); });
    ro.observe(v);

    if (v.readyState >= 1) { syncSize(); render(v.currentTime); }

    return () => {
      v.removeEventListener("timeupdate",     onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("seeked",         onSeeked);
      ro.disconnect();
    };
  }, [render, syncSize]);

  return (
    <div className="relative w-full h-full bg-zinc-950">
      <video ref={videoRef} src={videoUrl} controls muted
        className="w-full h-full object-contain" />
      <canvas ref={canvasRef}
        className="absolute inset-0 pointer-events-none"
        style={{ width: "100%", height: "100%", mixBlendMode: "screen" }} />
      <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/70 text-[#00f5d4] text-xs font-mono px-2 py-1 rounded pointer-events-none select-none">
        <Activity className="w-3 h-3" />
        Live Pose Overlay
      </div>
    </div>
  );
}

/** Shows the pre-rendered skeleton video from the server */
function SkeletonVideo({ skeletonVideoUrl }: { skeletonVideoUrl: string }) {
  return (
    <div className="relative w-full h-full bg-zinc-950">
      <video src={skeletonVideoUrl} controls muted loop
        className="w-full h-full object-contain"
        onError={(e) => {
          // Hide on error so parent can fall back
          (e.currentTarget as HTMLVideoElement).style.display = "none";
        }}
      />
      <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/70 text-[#00f5d4] text-xs font-mono px-2 py-1 rounded pointer-events-none select-none">
        <Activity className="w-3 h-3" />
        Skeleton Overlay Video
      </div>
    </div>
  );
}

export function SkeletonOverlay({ videoUrl, skeletonVideoUrl, frames }: SkeletonOverlayProps) {
  // Prefer the server-rendered skeleton video; fall back to canvas overlay
  if (skeletonVideoUrl) {
    return <SkeletonVideo skeletonVideoUrl={skeletonVideoUrl} />;
  }
  if (videoUrl && frames.length > 0) {
    return <CanvasOverlay videoUrl={videoUrl} frames={frames} />;
  }
  return (
    <div className="flex items-center justify-center w-full h-full text-zinc-500 flex-col">
      <Activity className="w-12 h-12 mb-2 opacity-40" />
      <p className="text-sm">Pose Estimation Overlay</p>
      <p className="text-xs mt-1 opacity-60">Upload a video to enable</p>
    </div>
  );
}
