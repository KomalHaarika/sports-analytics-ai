import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { db, analysesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import {
  CreateAnalysisBody,
  GetAnalysisParams,
  DeleteAnalysisParams,
  GetAnalysisStatusParams,
  GetAnalysisReportParams,
  GetAnalysisFramesParams,
} from "@workspace/api-zod";
import { runPipeline } from "../lib/pipeline";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const uploadsDir = path.resolve(workspaceRoot, "artifacts/api-server/uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, unique + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".mp4", ".avi", ".mov", ".mkv", ".webm"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only video files are allowed"));
    }
  },
});

function toAnalysisResponse(row: typeof analysesTable.$inferSelect) {
  return {
    id: row.id,
    sport: row.sport,
    title: row.title,
    videoFilename: row.videoFilename ?? null,
    videoUrl: row.videoUrl ?? null,
    skeletonVideoUrl: row.skeletonVideoUrl ?? null,
    status: row.status,
    progress: row.progress,
    errorMessage: row.errorMessage ?? null,
    overallScore: row.overallScore ?? null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

router.get("/analyses", async (_req, res): Promise<void> => {
  const analyses = await db.select().from(analysesTable).orderBy(desc(analysesTable.createdAt));
  res.json(analyses.map(toAnalysisResponse));
});

router.post("/analyses", upload.single("video"), async (req, res): Promise<void> => {
  const parsed = CreateAnalysisBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid analysis input");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { sport, title } = parsed.data;
  const videoFilename = req.file ? req.file.filename : null;
  const videoUrl = videoFilename ? `/api/uploads/${videoFilename}` : null;

  const [analysis] = await db
    .insert(analysesTable)
    .values({ sport, title, videoFilename, videoUrl, status: "queued", progress: 0 })
    .returning();

  req.log.info({ analysisId: analysis.id, sport }, "Analysis created, starting pipeline");

  runPipeline(analysis.id, sport, title, videoFilename, uploadsDir).catch((err) =>
    logger.error({ err, analysisId: analysis.id }, "Unhandled pipeline error")
  );

  res.status(201).json(toAnalysisResponse(analysis));
});

router.get("/analyses/:id", async (req, res): Promise<void> => {
  const params = GetAnalysisParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [analysis] = await db.select().from(analysesTable).where(eq(analysesTable.id, params.data.id));
  if (!analysis) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }

  res.json(toAnalysisResponse(analysis));
});

router.delete("/analyses/:id", async (req, res): Promise<void> => {
  const params = DeleteAnalysisParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db.delete(analysesTable).where(eq(analysesTable.id, params.data.id)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }

  if (deleted.videoFilename) {
    const filePath = path.join(uploadsDir, deleted.videoFilename);
    fs.unlink(filePath, (err) => {
      if (err && err.code !== "ENOENT") {
        logger.warn({ err, file: filePath }, "Failed to delete video file");
      }
    });
  }

  res.sendStatus(204);
});

router.get("/analyses/:id/status", async (req, res): Promise<void> => {
  const params = GetAnalysisStatusParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [analysis] = await db.select().from(analysesTable).where(eq(analysesTable.id, params.data.id));
  if (!analysis) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }

  const stageLabels: Record<string, string> = {
    queued: "Waiting in queue",
    processing: "Initializing pipeline",
    extracting_frames: "Extracting video frames",
    detecting_features: "Detecting poses and objects",
    analyzing_patterns: "Analyzing temporal patterns",
    completed: "Analysis complete",
    failed: "Pipeline failed",
  };

  res.json({
    id: analysis.id,
    status: analysis.status,
    progress: analysis.progress,
    stage: stageLabels[analysis.status] ?? analysis.status,
    errorMessage: analysis.errorMessage ?? null,
  });
});

router.get("/analyses/:id/report", async (req, res): Promise<void> => {
  const params = GetAnalysisReportParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [analysis] = await db.select().from(analysesTable).where(eq(analysesTable.id, params.data.id));
  if (!analysis) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }

  if (analysis.status !== "completed" || !analysis.reportJson) {
    res.status(409).json({ error: "Analysis not yet completed" });
    return;
  }

  res.json(JSON.parse(analysis.reportJson));
});

router.get("/analyses/:id/frames", async (req, res): Promise<void> => {
  const params = GetAnalysisFramesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [analysis] = await db.select().from(analysesTable).where(eq(analysesTable.id, params.data.id));
  if (!analysis) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }

  if (!analysis.framesJson) {
    res.json([]);
    return;
  }

  res.json(JSON.parse(analysis.framesJson));
});

router.get("/uploads/:filename", (req, res): void => {
  const filename = req.params.filename as string;
  if (!/^[\w.-]+$/.test(filename)) {
    res.status(400).json({ error: "Invalid filename" });
    return;
  }

  const filePath = path.join(uploadsDir, filename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  res.sendFile(filePath);
});

export default router;
