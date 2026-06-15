import { Badge } from "@/components/ui/badge";
import { AnalysisStatus } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: AnalysisStatus, className?: string }) {
  const map: Record<AnalysisStatus, { label: string, variant: string }> = {
    queued: { label: "Queued", variant: "bg-gray-500/10 text-gray-500 border-gray-500/20" },
    processing: { label: "Processing", variant: "bg-blue-500/10 text-blue-500 border-blue-500/20" },
    extracting_frames: { label: "Extracting Frames", variant: "bg-purple-500/10 text-purple-500 border-purple-500/20" },
    detecting_features: { label: "Detecting Features", variant: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20" },
    analyzing_patterns: { label: "Analyzing", variant: "bg-amber-500/10 text-amber-500 border-amber-500/20" },
    completed: { label: "Completed", variant: "bg-primary/10 text-primary border-primary/20" },
    failed: { label: "Failed", variant: "bg-destructive/10 text-destructive border-destructive/20" },
  };

  const config = map[status] || map.queued;

  return (
    <Badge variant="outline" className={cn(config.variant, className)}>
      {config.label}
    </Badge>
  );
}
