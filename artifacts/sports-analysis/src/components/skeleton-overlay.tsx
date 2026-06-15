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
  videoUrl: string;
  frames: Frame[];
}

const SKELETON_CONNECTIONS: [string, string][] = [
  ["nose", "left_eye"],
  ["nose", "right_eye"],
  ["left_eye", "left_ear"],
  ["right_eye", "right_ear"],
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"],
  ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"],
  ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"],
  ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
  ["left_hip", "left_knee"],
  ["left_knee", "left_ankle"],
  ["right_hip", "right_knee"],
  ["right_knee", "right_ankle"],
];

const KEYPOINT_COLORS: Record<string, string> = {
  nose: "#00f5d4", left_eye: "#00f5d4", right_eye: "#00f5d4",
  left_ear: "#00f5d4", right_ear: "#00f5d4",
  left_shoulder: "#7bed9f", right_shoulder: "#7bed9f",
  left_elbow: "#ffa502", right_elbow: "#ffa502",
  left_wrist: "#ff6b81", right_wrist: "#ff6b81",
  left_hip: "#7bed9f", right_hip: "#7bed9f",
  left_knee: "#ffa502", right_knee: "#ffa502",
  left_ankle: "#ff6b81", right_ankle: "#ff6b81",
};

function findNearestFrame(frames: Frame[], time: number): Frame | null {
  if (!frames.length) return null;
  return frames.reduce((closest, frame) =>
    Math.abs(frame.timestamp - time) < Math.abs(closest.timestamp - time)
      ? frame : closest
  );
}

function getVideoRect(video: HTMLVideoElement) {
  const cw = video.clientWidth;
  const ch = video.clientHeight;
  const vw = video.videoWidth || cw;
  const vh = video.videoHeight || ch;

  const videoAspect = vw / vh;
  const containerAspect = cw / ch;

  let renderW: number, renderH: number, offsetX: number, offsetY: number;

  if (videoAspect > containerAspect) {
    renderW = cw;
    renderH = cw / videoAspect;
    offsetX = 0;
    offsetY = (ch - renderH) / 2;
  } else {
    renderH = ch;
    renderW = ch * videoAspect;
    offsetX = (cw - renderW) / 2;
    offsetY = 0;
  }

  return { renderW, renderH, offsetX, offsetY, cw, ch };
}

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  video: HTMLVideoElement
) {
  const { renderW, renderH, offsetX, offsetY, cw, ch } = getVideoRect(video);
  ctx.clearRect(0, 0, cw, ch);

  const kpMap = new Map<string, Keypoint>();
  for (const kp of frame.keypoints) kpMap.set(kp.name, kp);

  const toX = (nx: number) => offsetX + nx * renderW;
  const toY = (ny: number) => offsetY + ny * renderH;

  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";

  for (const [a, b] of SKELETON_CONNECTIONS) {
    const kpA = kpMap.get(a);
    const kpB = kpMap.get(b);
    if (!kpA || !kpB || kpA.confidence < 0.4 || kpB.confidence < 0.4) continue;

    const alpha = Math.min(kpA.confidence, kpB.confidence);
    ctx.strokeStyle = `rgba(0, 245, 212, ${alpha * 0.85})`;
    ctx.beginPath();
    ctx.moveTo(toX(kpA.x), toY(kpA.y));
    ctx.lineTo(toX(kpB.x), toY(kpB.y));
    ctx.stroke();
  }

  for (const kp of frame.keypoints) {
    if (kp.confidence < 0.4) continue;
    const color = KEYPOINT_COLORS[kp.name] ?? "#00f5d4";
    const x = toX(kp.x);
    const y = toY(kp.y);

    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = kp.confidence;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (frame.actionLabel) {
    const labelX = offsetX + 8;
    const labelY = offsetY + renderH - 10;
    ctx.font = "bold 13px monospace";
    ctx.fillStyle = "rgba(0,245,212,0.9)";
    ctx.fillText(frame.actionLabel, labelX, labelY);
  }
}

export function SkeletonOverlay({ videoUrl, frames }: SkeletonOverlayProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const syncCanvasSize = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.clientWidth;
    canvas.height = video.clientHeight;
  }, []);

  const renderFrame = useCallback(
    (time: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const frame = findNearestFrame(frames, time);
      if (!frame) return;
      drawSkeleton(ctx, frame, video);
    },
    [frames]
  );

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const onTimeUpdate = () => renderFrame(video.currentTime);
    const onSeeked = () => renderFrame(video.currentTime);
    const onLoadedMetadata = () => {
      syncCanvasSize();
      renderFrame(0);
    };
    const onResize = () => {
      syncCanvasSize();
      renderFrame(video.currentTime);
    };

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("seeked", onSeeked);

    const ro = new ResizeObserver(onResize);
    ro.observe(video);

    if (video.readyState >= 1) {
      syncCanvasSize();
      renderFrame(video.currentTime);
    }

    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("seeked", onSeeked);
      ro.disconnect();
    };
  }, [renderFrame, syncCanvasSize]);

  return (
    <div className="relative w-full h-full bg-zinc-950">
      <video
        ref={videoRef}
        src={videoUrl}
        controls
        muted
        className="w-full h-full object-contain"
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none"
        style={{ mixBlendMode: "screen", width: "100%", height: "100%" }}
      />
      <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/60 text-[#00f5d4] text-xs font-mono px-2 py-1 rounded pointer-events-none">
        <Activity className="w-3 h-3" />
        Pose Estimation
      </div>
    </div>
  );
}
