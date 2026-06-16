import { useState, useEffect } from "react";
import { useRoute } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetAnalysis, getGetAnalysisQueryKey,
  useGetAnalysisStatus, getGetAnalysisStatusQueryKey,
  useGetAnalysisReport, getGetAnalysisReportQueryKey,
  useGetAnalysisFrames, getGetAnalysisFramesQueryKey
} from "@workspace/api-client-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, RadialBarChart, RadialBar } from "recharts";
import { AlertTriangle, Info, CheckCircle, Video, Activity, ListChecks, FileJson, AlertCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SkeletonOverlay } from "@/components/skeleton-overlay";
import { AngleTimeline } from "@/components/angle-timeline";

export default function AnalysisDetail() {
  const [, params] = useRoute("/analyses/:id");
  const id = parseInt(params?.id || "0", 10);

  const queryClient = useQueryClient();

  const { data: analysis, isLoading: isLoadingAnalysis } = useGetAnalysis(id, {
    query: { enabled: !!id, queryKey: getGetAnalysisQueryKey(id) }
  });

  const isCompleted = analysis?.status === "completed";
  const isFailed = analysis?.status === "failed";
  const isProcessing = analysis && !isCompleted && !isFailed;

  const { data: statusData } = useGetAnalysisStatus(id, {
    query: { 
      enabled: !!id && !!isProcessing, 
      queryKey: getGetAnalysisStatusQueryKey(id),
      refetchInterval: isProcessing ? 2000 : false,
      select: (data) => data,
    }
  });

  // When polling detects the pipeline has finished, refetch the main analysis record
  // so the Pipeline tab and status badge reflect the completed state immediately.
  useEffect(() => {
    if (statusData && (statusData.status === "completed" || statusData.status === "failed" || statusData.progress >= 100)) {
      queryClient.invalidateQueries({ queryKey: getGetAnalysisQueryKey(id) });
    }
  }, [statusData?.status, statusData?.progress]);

  const { data: report, isLoading: isLoadingReport } = useGetAnalysisReport(id, {
    query: { enabled: !!id && isCompleted, queryKey: getGetAnalysisReportQueryKey(id) }
  });

  const { data: frames, isLoading: isLoadingFrames } = useGetAnalysisFrames(id, {
    query: { enabled: !!id && isCompleted, queryKey: getGetAnalysisFramesQueryKey(id) }
  });

  if (isLoadingAnalysis) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-1/3" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  if (!analysis) {
    return <div>Analysis not found.</div>;
  }

  const currentStatus = isProcessing && statusData ? statusData : analysis;
  const progress = isProcessing && statusData ? statusData.progress : (isCompleted ? 100 : analysis.progress);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{analysis.title}</h1>
          <p className="text-muted-foreground capitalize">Sport: {analysis.sport}</p>
        </div>
        <div className="flex items-center space-x-4">
          <StatusBadge status={analysis.status} className="text-lg py-1 px-3" />
          {isCompleted && analysis.overallScore !== null && analysis.overallScore !== undefined && (
            <div className="flex items-center space-x-2 bg-primary/10 text-primary px-4 py-2 rounded-lg border border-primary/20">
              <span className="text-sm font-medium uppercase tracking-wider">Score</span>
              <span className="text-2xl font-bold">{analysis.overallScore}</span>
            </div>
          )}
        </div>
      </div>

      {isFailed && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Analysis Failed</AlertTitle>
          <AlertDescription>
            {analysis.errorMessage || "An unknown error occurred during processing."}
          </AlertDescription>
        </Alert>
      )}

      {isProcessing && (
        <Card className="border-primary/20 shadow-sm shadow-primary/10">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center text-primary">
              <Activity className="w-4 h-4 mr-2 animate-pulse" /> 
              Processing Pipeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-foreground">{statusData?.stage || analysis.status.replace('_', ' ')}</span>
                <span className="text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue={isCompleted ? "overview" : "pipeline"} className="space-y-6">
        <TabsList className="grid grid-cols-4 w-full max-w-2xl bg-card border border-border">
          <TabsTrigger value="overview" disabled={!isCompleted}>Overview</TabsTrigger>
          <TabsTrigger value="frames" disabled={!isCompleted}>Key Frames</TabsTrigger>
          <TabsTrigger value="report" disabled={!isCompleted}>Full Report</TabsTrigger>
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="overflow-hidden bg-black border-border shadow-md">
              <div className="aspect-video bg-zinc-900 relative group flex items-center justify-center">
                {analysis.videoUrl ? (
                  <video src={analysis.videoUrl} controls className="w-full h-full object-contain" />
                ) : (
                  <div className="text-zinc-500 flex flex-col items-center">
                    <Video className="w-12 h-12 mb-2 opacity-50" />
                    <p>Original Video Source</p>
                  </div>
                )}
              </div>
            </Card>

            <Card className="overflow-hidden bg-black border-border shadow-md">
              <div className="aspect-video bg-zinc-900 relative">
                {(analysis.videoUrl || analysis.skeletonVideoUrl) && frames ? (
                  <SkeletonOverlay
                    videoUrl={analysis.videoUrl ?? ""}
                    skeletonVideoUrl={analysis.skeletonVideoUrl}
                    frames={frames ?? []}
                  />
                ) : (
                  <div className="flex items-center justify-center w-full h-full text-zinc-500 flex-col">
                    <Activity className="w-12 h-12 mb-2 opacity-50" />
                    <p>Pose Estimation Overlay</p>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {report && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="col-span-1 lg:col-span-2">
                <CardHeader>
                  <CardTitle>Tactical Insights</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {report.tacticalInsights.map((insight, idx) => (
                      <div key={idx} className={cn("p-4 rounded-lg border", 
                        insight.severity === 'positive' ? "bg-green-500/10 border-green-500/20 text-green-700 dark:text-green-400" :
                        insight.severity === 'warning' ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400" :
                        "bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400"
                      )}>
                        <div className="flex items-start">
                          {insight.severity === 'positive' ? <CheckCircle className="w-5 h-5 mr-3 mt-0.5 flex-shrink-0" /> :
                           insight.severity === 'warning' ? <AlertTriangle className="w-5 h-5 mr-3 mt-0.5 flex-shrink-0" /> :
                           <Info className="w-5 h-5 mr-3 mt-0.5 flex-shrink-0" />}
                          <div>
                            <h4 className="font-semibold capitalize text-foreground">{insight.category}</h4>
                            <p className="mt-1 text-sm">{insight.insight}</p>
                            <p className="mt-2 text-sm font-medium opacity-80">Recommendation: {insight.recommendation}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="col-span-1">
                <CardHeader>
                  <CardTitle>Performance Metrics</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-6">
                    {report.performanceMetrics.slice(0, 4).map((metric, idx) => (
                      <div key={idx} className="space-y-2">
                        <div className="flex justify-between items-end">
                          <span className="text-sm font-medium">{metric.name}</span>
                          <span className="text-xs text-muted-foreground">{metric.value} {metric.unit}</span>
                        </div>
                        <div className="relative h-2 w-full bg-muted rounded-full overflow-hidden">
                          <div 
                            className="absolute top-0 left-0 h-full bg-primary rounded-full" 
                            style={{ width: `${Math.min(100, (metric.value / metric.benchmark) * 100)}%` }}
                          />
                          <div 
                            className="absolute top-0 w-0.5 h-full bg-destructive z-10" 
                            style={{ left: `${Math.min(100, (metric.benchmark / (Math.max(metric.value, metric.benchmark) * 1.2)) * 100)}%` }}
                            title={`Benchmark: ${metric.benchmark}`}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">{metric.description}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="frames">
          <Card>
            <CardHeader>
              <CardTitle>Analyzed Key Frames</CardTitle>
              <CardDescription>Critical moments extracted and analyzed by the vision model.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingFrames ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1,2,3,4,5,6].map(i => <Skeleton key={i} className="aspect-video w-full rounded-md" />)}
                </div>
              ) : frames && frames.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {frames.map((frame, idx) => (
                    <div key={idx} className="group relative rounded-md overflow-hidden border border-border bg-card">
                      <div className="aspect-video bg-zinc-900">
                        {frame.imageUrl ? (
                          <img src={frame.imageUrl} alt={`Frame ${frame.frameNumber}`} className="w-full h-full object-cover" />
                        ) : (
                          <div className="flex items-center justify-center w-full h-full text-zinc-600">No Image</div>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="flex justify-between items-center mb-2">
                          <Badge variant="outline" className="font-mono text-xs">{frame.timestamp.toFixed(2)}s</Badge>
                          <span className="text-xs text-muted-foreground">Frame {frame.frameNumber}</span>
                        </div>
                        <p className="text-sm font-medium line-clamp-1">{frame.actionLabel}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {frame.detectedObjects.map((obj, i) => (
                            <Badge key={i} variant="secondary" className="text-[10px] px-1.5 py-0">
                              {obj}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  No key frames extracted for this analysis.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="report" className="space-y-6">
          {report ? (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Biomechanical Angles</CardTitle>
                    <CardDescription>Deviation from optimal technique angles.</CardDescription>
                  </CardHeader>
                  <CardContent className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={report.angleData}>
                        <PolarGrid stroke="hsl(var(--border))" />
                        <PolarAngleAxis dataKey="name" tick={{ fill: "hsl(var(--foreground))", fontSize: 12 }} />
                        <PolarRadiusAxis angle={30} domain={[0, 180]} tick={{ fill: "hsl(var(--muted-foreground))" }} />
                        <Radar name="Actual" dataKey="value" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.4} />
                        <Radar name="Optimal" dataKey="optimal" stroke="hsl(var(--muted-foreground))" fill="transparent" strokeDasharray="5 5" />
                        <RechartsTooltip 
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "hsl(var(--foreground))" }}
                          itemStyle={{ color: "hsl(var(--foreground))" }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Metrics vs Benchmarks</CardTitle>
                  </CardHeader>
                  <CardContent className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.performanceMetrics} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                        <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                        <YAxis dataKey="name" type="category" width={100} tick={{ fill: "hsl(var(--foreground))", fontSize: 12 }} />
                        <RechartsTooltip 
                          cursor={{ fill: "hsl(var(--muted))" }}
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "hsl(var(--foreground))" }}
                        />
                        <Bar dataKey="value" name="Actual" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                        <Bar dataKey="benchmark" name="Benchmark" fill="hsl(var(--muted-foreground))" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Rally Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Rally #</TableHead>
                          <TableHead>Duration</TableHead>
                          <TableHead>Shots</TableHead>
                          <TableHead>Winner</TableHead>
                          <TableHead>Notes</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {report.rallyBreakdowns.map((rally) => (
                          <TableRow key={rally.rallyNumber}>
                            <TableCell className="font-medium">{rally.rallyNumber}</TableCell>
                            <TableCell>{rally.duration}s</TableCell>
                            <TableCell>{rally.shots}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{rally.winner}</Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">{rally.notes}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              {frames && frames.length > 0 && (
                <AngleTimeline frames={frames} videoUrl={analysis.videoUrl} />
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <FileJson className="w-5 h-5 mr-2" />
                    Raw Report Data
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-zinc-950 text-zinc-300 p-4 rounded-md overflow-x-auto font-mono text-xs">
                    <pre>{JSON.stringify(report, null, 2)}</pre>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              Report data is not available yet.
            </div>
          )}
        </TabsContent>

        <TabsContent value="pipeline">
          <Card>
            <CardHeader>
              <CardTitle>Processing Pipeline</CardTitle>
              <CardDescription>System log of analysis tasks.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-8">
                <div className="relative">
                  <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-border -z-10" />
                  <ul className="space-y-6">
                    {[
                      { status: 'queued', label: 'Queued' },
                      { status: 'processing', label: 'Initializing Resources' },
                      { status: 'extracting_frames', label: 'Frame Extraction' },
                      { status: 'detecting_features', label: 'Pose Estimation & Detection' },
                      { status: 'analyzing_patterns', label: 'Pattern Analysis' },
                      { status: 'completed', label: 'Completed' }
                    ].map((step, index) => {
                      // Determine if step is done, current, or pending based on progress/status
                      const statusOrder = ['queued', 'processing', 'extracting_frames', 'detecting_features', 'analyzing_patterns', 'completed', 'failed'];
                      const currentStatusIndex = statusOrder.indexOf(analysis.status);
                      const stepIndex = statusOrder.indexOf(step.status);
                      
                      const isDone = stepIndex < currentStatusIndex || analysis.status === 'completed';
                      const isCurrent = stepIndex === currentStatusIndex && analysis.status !== 'completed' && analysis.status !== 'failed';
                      const isPending = stepIndex > currentStatusIndex && analysis.status !== 'failed';

                      return (
                        <li key={index} className="flex items-start">
                          <div className={cn(
                            "flex items-center justify-center w-8 h-8 rounded-full border-2 bg-background z-10",
                            isDone ? "border-primary text-primary" : 
                            isCurrent ? "border-blue-500 text-blue-500" : 
                            "border-muted text-muted-foreground"
                          )}>
                            {isDone ? <CheckCircle className="w-4 h-4" /> : 
                             isCurrent ? <Activity className="w-4 h-4 animate-pulse" /> : 
                             <span className="text-xs">{index + 1}</span>}
                          </div>
                          <div className="ml-4 mt-1">
                            <h4 className={cn("text-sm font-semibold", isPending && "text-muted-foreground")}>{step.label}</h4>
                            {isCurrent && (
                              <p className="text-xs text-muted-foreground mt-1">
                                {statusData?.stage || "Processing..."} ({progress}%)
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
