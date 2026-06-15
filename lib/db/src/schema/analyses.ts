import { pgTable, serial, text, integer, real, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const sportEnum = pgEnum("sport", ["badminton", "tennis", "volleyball", "basketball"]);

export const analysisStatusEnum = pgEnum("analysis_status", [
  "queued",
  "processing",
  "extracting_frames",
  "detecting_features",
  "analyzing_patterns",
  "completed",
  "failed",
]);

export const analysesTable = pgTable("analyses", {
  id: serial("id").primaryKey(),
  sport: sportEnum("sport").notNull(),
  title: text("title").notNull(),
  videoFilename: text("video_filename"),
  videoUrl: text("video_url"),
  skeletonVideoUrl: text("skeleton_video_url"),
  status: analysisStatusEnum("status").notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  errorMessage: text("error_message"),
  overallScore: real("overall_score"),
  reportJson: text("report_json"),
  framesJson: text("frames_json"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const insertAnalysisSchema = createInsertSchema(analysesTable).omit({ id: true, createdAt: true, completedAt: true });
export type InsertAnalysis = z.infer<typeof insertAnalysisSchema>;
export type Analysis = typeof analysesTable.$inferSelect;
