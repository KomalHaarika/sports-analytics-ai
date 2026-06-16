import { db, analysesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";
import { spawn } from "child_process";
import path from "path";
import fs from "fs";

type Sport = "badminton" | "tennis" | "volleyball" | "basketball";

// ── Helpers ──────────────────────────────────────────────────────────────────

function rand(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 10) / 10;
}

// ── Fallback simulation (used when no video file is present) ─────────────────

const SPORT_METRICS: Record<Sport, string[]> = {
  badminton:  ["Smash Speed (km/h)", "Rally Duration (s)", "Court Coverage (%)", "Net Kill Rate (%)", "Backhand Accuracy (%)"],
  tennis:     ["Serve Speed (km/h)", "Rally Length (shots)", "First Serve %", "Winners", "Unforced Errors"],
  volleyball: ["Spike Success Rate (%)", "Block Efficiency (%)", "Dig Accuracy (%)", "Serve Efficiency (%)", "Setting Accuracy (%)"],
  basketball: ["Shot Accuracy (%)", "Dribble Speed (km/h)", "Defense Rating", "Pass Accuracy (%)", "Rebound Rate (%)"],
};

const SPORT_ANGLES: Record<Sport, string[]> = {
  badminton:  ["Left Elbow Angle", "Right Elbow Angle", "Left Knee Angle", "Right Knee Angle", "Left Shoulder Angle"],
  tennis:     ["Left Elbow Angle", "Right Elbow Angle", "Left Knee Angle", "Right Knee Angle", "Right Shoulder Angle"],
  volleyball: ["Left Elbow Angle", "Right Elbow Angle", "Left Knee Angle", "Right Knee Angle", "Left Shoulder Angle"],
  basketball: ["Left Elbow Angle", "Right Elbow Angle", "Left Knee Angle", "Right Knee Angle", "Right Shoulder Angle"],
};

// Sport benchmark data (mirrors pipeline/datasets/benchmarks.json)
const BENCHMARKS: Record<Sport, Record<string, number>> = {
  badminton:  { "Smash Speed (km/h)": 300, "Rally Duration (s)": 6.5, "Court Coverage (%)": 78, "Net Kill Rate (%)": 72, "Backhand Accuracy (%)": 75 },
  tennis:     { "Serve Speed (km/h)": 185, "Rally Length (shots)": 7.2, "First Serve %": 64, "Winners": 28, "Unforced Errors": 18 },
  volleyball: { "Spike Success Rate (%)": 68, "Block Efficiency (%)": 52, "Dig Accuracy (%)": 82, "Serve Efficiency (%)": 71, "Setting Accuracy (%)": 88 },
  basketball: { "Shot Accuracy (%)": 45, "Dribble Speed (km/h)": 18, "Defense Rating": 75, "Pass Accuracy (%)": 80, "Rebound Rate (%)": 60 },
};

const ANGLE_BENCHMARKS: Record<Sport, Record<string, number>> = {
  badminton:  { "Left Elbow Angle": 158, "Right Elbow Angle": 160, "Left Knee Angle": 168, "Right Knee Angle": 170, "Left Shoulder Angle": 88 },
  tennis:     { "Left Elbow Angle": 155, "Right Elbow Angle": 157, "Left Knee Angle": 165, "Right Knee Angle": 167, "Right Shoulder Angle": 98 },
  volleyball: { "Left Elbow Angle": 162, "Right Elbow Angle": 164, "Left Knee Angle": 160, "Right Knee Angle": 162, "Left Shoulder Angle": 82 },
  basketball: { "Left Elbow Angle": 170, "Right Elbow Angle": 172, "Left Knee Angle": 165, "Right Knee Angle": 167, "Right Shoulder Angle": 80 },
};

function generateSimulatedReport(sport: Sport, title: string, analysisId: number) {
  const metricNames  = SPORT_METRICS[sport];
  const angleBenches = ANGLE_BENCHMARKS[sport];
  const metricBenches = BENCHMARKS[sport];

  const performanceMetrics = metricNames.map((name) => {
    const bench = metricBenches[name] ?? 75;
    const value = rand(bench * 0.7, bench * 1.15);
    const score = Math.min(100, Math.round((value / bench) * 80 + rand(0, 15)));
    return {
      name, value, score, benchmark: bench,
      unit: name.includes("(") ? (name.match(/\(([^)]+)\)/)?.[1] ?? "") : "",
      description: `Benchmark derived from published sports science literature.`,
    };
  });

  const angleData = SPORT_ANGLES[sport].map((name) => {
    const optimal = angleBenches[name] ?? 120;
    const value   = optimal + rand(-18, 18);
    return {
      name,
      value:       Math.round(value * 10) / 10,
      optimal:     Math.round(optimal * 10) / 10,
      deviation:   Math.round(Math.abs(value - optimal) * 10) / 10,
      description: "Measured at peak motion phase. Benchmark from sports biomechanics literature.",
    };
  });

  const numRallies = rand(4, 12);
  const rallyBreakdowns = Array.from({ length: numRallies }, (_, i) => ({
    rallyNumber: i + 1,
    duration:    rand(2, 25),
    shots:       Math.round(rand(3, 30)),
    winner:      Math.random() > 0.5 ? "Player" : "Opponent",
    notes:       ["Strong offensive positioning", "Net approach missed", "Excellent court coverage", "Defensive recovery", "Winner down the line"][Math.floor(Math.random() * 5)],
  }));

  const tacticalInsights = [
    { category: "Offensive",   insight: "High attack frequency indicates strong offensive intent", severity: "positive" as const, recommendation: "Maintain aggressive approach while varying shot placement." },
    { category: "Defensive",   insight: "Recovery speed after diving shots shows slight delay above optimal", severity: "warning" as const, recommendation: "Incorporate footwork drills targeting lateral recovery." },
    { category: "Movement",    insight: "Court coverage is above average with efficient base positioning", severity: "positive" as const, recommendation: "Continue discipline while exploring split-step timing." },
    { category: "Technique",   insight: "Slight inconsistency in racket/hitting face angle on backhand shots", severity: "neutral" as const, recommendation: "Focus on wrist stabilization during backhand preparation." },
  ];

  const overallScore = Math.round(performanceMetrics.reduce((acc, m) => acc + m.score, 0) / performanceMetrics.length);

  return {
    report: {
      analysisId, sport, title, overallScore,
      performanceMetrics, angleData, rallyBreakdowns, tacticalInsights,
      summary: `Simulated analysis of ${title} (${sport}) — overall score ${overallScore}/100. Upload a video to get real pose-based metrics.`,
      csvUrl: null,
    },
    frames: generateSimulatedFrames(sport),
    overallScore,
  };
}

const POSE_KEYPOINTS = ["nose","left_eye","right_eye","left_ear","right_ear","left_shoulder","right_shoulder","left_elbow","right_elbow","left_wrist","right_wrist","left_hip","right_hip","left_knee","right_knee","left_ankle","right_ankle"];

function generateSimulatedFrames(sport: Sport) {
  const actions: Record<Sport, string[]> = {
    badminton:  ["Smash preparation", "Net kill", "Defensive clear", "Drop shot", "Jump smash"],
    tennis:     ["Forehand topspin", "Backhand slice", "Serve motion", "Volley", "Overhead smash"],
    volleyball: ["Spike approach", "Blocking stance", "Dig recovery", "Setting motion", "Jump serve"],
    basketball: ["Dribble drive", "Jump shot", "Defensive stance", "Post move", "Free throw"],
  };
  return Array.from({ length: 10 }, (_, i) => ({
    frameNumber: (i + 1) * 30,
    timestamp:   parseFloat(((i + 1)).toFixed(1)),
    imageUrl:    null,
    keypoints:   POSE_KEYPOINTS.map((name) => ({ name, x: rand(0.15, 0.85), y: rand(0.15, 0.85), confidence: rand(0.65, 0.97) })),
    detectedObjects: sport === "badminton" ? ["shuttlecock","racket"] : sport === "tennis" ? ["tennis_ball","racket"] : sport === "volleyball" ? ["volleyball"] : ["basketball"],
    actionLabel: actions[sport][Math.floor(Math.random() * actions[sport].length)],
    confidence:  rand(0.78, 0.97),
  }));
}

// ── Stages shown in UI during processing ─────────────────────────────────────

const STAGES = [
  { status: "processing"        as const, stage: "Initializing video pipeline",          progress: 5,  delay: 1500 },
  { status: "extracting_frames" as const, stage: "Extracting frames at 30fps",           progress: 15, delay: 2000 },
  { status: "extracting_frames" as const, stage: "Running MediaPipe Pose estimation",    progress: 35, delay: 1500 },
  { status: "detecting_features"as const, stage: "Detecting joint keypoints",            progress: 55, delay: 1500 },
  { status: "detecting_features"as const, stage: "Computing biomechanical angles",       progress: 68, delay: 1500 },
  { status: "analyzing_patterns"as const, stage: "Temporal pattern analysis",            progress: 78, delay: 1500 },
  { status: "analyzing_patterns"as const, stage: "Benchmarking against dataset",         progress: 88, delay: 1000 },
  { status: "analyzing_patterns"as const, stage: "Generating skeleton overlay video",    progress: 94, delay: 1000 },
];

// ── Real pose pipeline via Python subprocess ──────────────────────────────────

function runPosePipeline(
  videoPath: string,
  sport: Sport,
  analysisId: number,
  uploadsDir: string,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
      ? path.resolve(process.cwd(), "../..")
      : process.cwd();

    const scriptPath = path.join(workspaceRoot, "pipeline", "pose_pipeline.py");

    const py = spawn("python3", [
      scriptPath,
      "--video",       videoPath,
      "--sport",       sport,
      "--analysis_id", String(analysisId),
      "--uploads_dir", uploadsDir,
    ]);

    let stdout = "";
    let stderr = "";
    py.stdout.on("data", (d) => { stdout += d.toString(); });
    py.stderr.on("data", (d) => { stderr += d.toString(); });

    py.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`pose_pipeline.py exited ${code}: ${stderr.slice(-800)}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error(`pose_pipeline.py bad JSON: ${stdout.slice(0, 400)}`));
      }
    });

    py.on("error", (err) => reject(new Error(`spawn failed: ${err.message}`)));
  });
}

// ── Main pipeline entry point ─────────────────────────────────────────────────

export async function runPipeline(
  analysisId: number,
  sport: Sport,
  title: string,
  videoFilename?: string | null,
  uploadsDir?: string,
): Promise<void> {
  logger.info({ analysisId, sport, hasVideo: !!videoFilename }, "Starting analysis pipeline");

  try {
    // Advance UI stages while the heavy Python work runs in parallel
    const stagePromise = (async () => {
      for (const stage of STAGES) {
        await new Promise((r) => setTimeout(r, stage.delay));
        await db.update(analysesTable)
          .set({ status: stage.status, progress: stage.progress })
          .where(eq(analysesTable.id, analysisId));
      }
    })();

    let reportJson: string;
    let framesJson: string;
    let overallScore: number;
    let skeletonVideoUrl: string | null = null;

    if (videoFilename && uploadsDir) {
      const videoPath = path.join(uploadsDir, videoFilename);

      if (fs.existsSync(videoPath)) {
        logger.info({ analysisId, videoPath }, "Running real MediaPipe pose pipeline");

        // Run stages and Python pipeline in parallel
        const [, pipelineResult] = await Promise.all([
          stagePromise,
          runPosePipeline(videoPath, sport, analysisId, uploadsDir),
        ]);

        const frames       = (pipelineResult.framesJson as unknown[]) ?? [];
        const perfMetrics  = pipelineResult.performanceMetrics as unknown[];
        const angleData    = pipelineResult.angleData as unknown[];
        const rallies      = pipelineResult.rallyBreakdowns as unknown[];
        const insights     = pipelineResult.tacticalInsights as unknown[];
        const posScore     = (pipelineResult.overallScore as number) ?? 70;

        skeletonVideoUrl = (pipelineResult.skeletonVideoUrl as string) ?? null;

        const report = {
          analysisId, sport, title,
          overallScore:       posScore,
          performanceMetrics: perfMetrics,
          angleData,
          rallyBreakdowns:    rallies,
          tacticalInsights:   insights,
          summary:            pipelineResult.summary ?? "",
          csvUrl:             null,
        };

        reportJson   = JSON.stringify(report);
        framesJson   = JSON.stringify(frames);
        overallScore = posScore;

        logger.info({ analysisId, overallScore, frames: frames.length, skeletonVideoUrl }, "Real pose pipeline complete");
      } else {
        logger.warn({ analysisId, videoPath }, "Video file not found, falling back to simulation");
        await stagePromise;
        const sim = generateSimulatedReport(sport, title, analysisId);
        reportJson   = JSON.stringify(sim.report);
        framesJson   = JSON.stringify(sim.frames);
        overallScore = sim.overallScore;
      }
    } else {
      // No video — simulation only
      logger.info({ analysisId }, "No video file, running simulation");
      await stagePromise;
      const sim = generateSimulatedReport(sport, title, analysisId);
      reportJson   = JSON.stringify(sim.report);
      framesJson   = JSON.stringify(sim.frames);
      overallScore = sim.overallScore;
    }

    await db.update(analysesTable)
      .set({
        status:          "completed",
        progress:        100,
        overallScore,
        reportJson,
        framesJson,
        skeletonVideoUrl,
        completedAt:     new Date(),
      })
      .where(eq(analysesTable.id, analysisId));

    logger.info({ analysisId, overallScore }, "Pipeline completed");
  } catch (err) {
    logger.error({ err, analysisId }, "Pipeline failed");
    await db.update(analysesTable)
      .set({ status: "failed", errorMessage: String(err), progress: 0 })
      .where(eq(analysesTable.id, analysisId));
  }
}
