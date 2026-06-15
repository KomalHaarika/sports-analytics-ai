import { Router, type IRouter } from "express";
import { db, analysesTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/dashboard", async (_req, res): Promise<void> => {
  const all = await db.select().from(analysesTable).orderBy(desc(analysesTable.createdAt));

  const totalAnalyses = all.length;
  const completedAnalyses = all.filter((a) => a.status === "completed").length;
  const processingAnalyses = all.filter(
    (a) => !["completed", "failed"].includes(a.status)
  ).length;

  const completed = all.filter((a) => a.status === "completed" && a.overallScore != null);
  const avgOverallScore =
    completed.length > 0
      ? Math.round((completed.reduce((acc, a) => acc + (a.overallScore ?? 0), 0) / completed.length) * 10) / 10
      : null;

  const sports = ["badminton", "tennis", "volleyball", "basketball"] as const;
  const bySport = sports.map((sport) => {
    const sportItems = all.filter((a) => a.sport === sport);
    const sportCompleted = sportItems.filter((a) => a.overallScore != null);
    const avgScore =
      sportCompleted.length > 0
        ? Math.round((sportCompleted.reduce((acc, a) => acc + (a.overallScore ?? 0), 0) / sportCompleted.length) * 10) / 10
        : null;
    return { sport, count: sportItems.length, avgScore };
  });

  const recentAnalyses = all.slice(0, 5).map((row) => ({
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
  }));

  res.json({ totalAnalyses, completedAnalyses, processingAnalyses, avgOverallScore, bySport, recentAnalyses });
});

export default router;
