import { useRef, useState, useEffect, useCallback } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Legend,
} from "recharts";
import { Activity } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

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
}

interface AngleTimelineProps {
  frames: Frame[];
  videoUrl?: string | null;
}

const JOINT_TRIPLETS: { label: string; a: string; b: string; c: string; color: string }[] = [
  { label: "L Elbow",    a: "left_shoulder",  b: "left_elbow",  c: "left_wrist",   color: "#00f5d4" },
  { label: "R Elbow",    a: "right_shoulder", b: "right_elbow", c: "right_wrist",  color: "#ffa502" },
  { label: "L Knee",     a: "left_hip",       b: "left_knee",   c: "left_ankle",   color: "#7bed9f" },
  { label: "R Knee",     a: "right_hip",      b: "right_knee",  c: "right_ankle",  color: "#ff6b81" },
  { label: "L Shoulder", a: "left_elbow",     b: "left_shoulder", c: "left_hip",   color: "#a29bfe" },
  { label: "R Shoulder", a: "right_elbow",    b: "right_shoulder", c: "right_hip", color: "#fdcb6e" },
];

function angleDeg(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const bax = ax - bx; const bay = ay - by;
  const bcx = cx - bx; const bcy = cy - by;
  const dot  = bax * bcx + bay * bcy;
  const norm = Math.hypot(bax, bay) * Math.hypot(bcx, bcy);
  if (norm < 1e-6) return 0;
  return Math.round((Math.acos(Math.max(-1, Math.min(1, dot / norm))) * 180) / Math.PI);
}

interface ChartRow { ts: number; [key: string]: number | undefined }

function computeTimeline(frames: Frame[]): ChartRow[] {
  return frames.map((frame) => {
    const kpMap = new Map(frame.keypoints.map((k) => [k.name, k]));
    const row: ChartRow = { ts: frame.timestamp };
    for (const { label, a, b, c } of JOINT_TRIPLETS) {
      const ka = kpMap.get(a); const kb = kpMap.get(b); const kc = kpMap.get(c);
      if (ka && kb && kc && ka.confidence > 0.3 && kb.confidence > 0.3 && kc.confidence > 0.3) {
        row[label] = angleDeg(ka.x, ka.y, kb.x, kb.y, kc.x, kc.y);
      }
    }
    return row;
  });
}

function formatTs(t: number) {
  const s = Math.floor(t); const ms = Math.round((t - s) * 10);
  return `${s}.${ms}s`;
}

export function AngleTimeline({ frames, videoUrl }: AngleTimelineProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cursor, setCursor] = useState<number>(0);
  const [activeJoints, setActiveJoints] = useState<Set<string>>(
    new Set(JOINT_TRIPLETS.map((j) => j.label))
  );

  const data = computeTimeline(frames);

  const toggleJoint = (label: string) => {
    setActiveJoints((prev) => {
      const next = new Set(prev);
      next.has(label) ? next.delete(label) : next.add(label);
      return next;
    });
  };

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => setCursor(v.currentTime);
    v.addEventListener("timeupdate", onTime);
    return () => v.removeEventListener("timeupdate", onTime);
  }, []);

  if (frames.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Joint Angle Timeline</CardTitle>
          <CardDescription>No pose data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const hasVideo = !!videoUrl;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary" />
          Joint Angle Timeline
        </CardTitle>
        <CardDescription>
          Real joint angles (°) computed from MediaPipe pose landmarks, plotted over time.
          {hasVideo && " Scrub the video below to move the cursor."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {JOINT_TRIPLETS.map(({ label, color }) => (
            <button
              key={label}
              onClick={() => toggleJoint(label)}
              className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-opacity"
              style={{
                borderColor: color,
                color: activeJoints.has(label) ? color : "#666",
                opacity: activeJoints.has(label) ? 1 : 0.4,
                background: activeJoints.has(label) ? `${color}18` : "transparent",
              }}
            >
              <span className="w-2 h-2 rounded-full" style={{ background: color }} />
              {label}
            </button>
          ))}
        </div>

        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis
                dataKey="ts"
                tickFormatter={formatTs}
                tick={{ fontSize: 11, fill: "#888" }}
                tickCount={8}
                label={{ value: "Time (s)", position: "insideBottomRight", offset: -4, fontSize: 11, fill: "#888" }}
              />
              <YAxis
                domain={[0, 180]}
                tick={{ fontSize: 11, fill: "#888" }}
                label={{ value: "Angle (°)", angle: -90, position: "insideLeft", fontSize: 11, fill: "#888" }}
              />
              <Tooltip
                formatter={(v: number, name: string) => [`${v}°`, name]}
                labelFormatter={(l: number) => `t=${formatTs(l)}`}
                contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 8, fontSize: 12 }}
              />
              {hasVideo && (
                <ReferenceLine x={cursor} stroke="rgba(255,255,255,0.5)" strokeDasharray="4 3" />
              )}
              {JOINT_TRIPLETS.map(({ label, color }) =>
                activeJoints.has(label) ? (
                  <Line
                    key={label}
                    type="monotone"
                    dataKey={label}
                    stroke={color}
                    strokeWidth={1.5}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                ) : null
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {hasVideo && (
          <div className="rounded-lg overflow-hidden border border-border">
            <video
              ref={videoRef}
              src={videoUrl!}
              controls
              className="w-full max-h-40 object-contain bg-black"
            />
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Click a joint pill to show/hide its line. Only joints detected with confidence &gt; 0.3 are plotted.
        </p>
      </CardContent>
    </Card>
  );
}
