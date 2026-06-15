import { useListAnalyses, useDeleteAnalysis } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/status-badge";
import { SportIcon } from "@/components/sport-icon";
import { format } from "date-fns";
import { Trash2, Eye } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListAnalysesQueryKey } from "@workspace/api-client-react";

export default function Analyses() {
  const { data: analyses, isLoading } = useListAnalyses();
  const deleteAnalysis = useDeleteAnalysis();
  const queryClient = useQueryClient();

  const handleDelete = (id: number) => {
    if (confirm("Delete this analysis?")) {
      deleteAnalysis.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAnalysesQueryKey() });
        }
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Analysis Archive</h1>
          <p className="text-muted-foreground mt-2">All processed and queued video analyses.</p>
        </div>
        <Link href="/upload">
          <Button>New Analysis</Button>
        </Link>
      </div>

      <div className="border rounded-lg bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sport</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">Loading...</TableCell>
              </TableRow>
            ) : analyses?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No analyses found.</TableCell>
              </TableRow>
            ) : (
              analyses?.map((analysis) => (
                <TableRow key={analysis.id}>
                  <TableCell>
                    <SportIcon sport={analysis.sport} className="w-8 h-8" />
                  </TableCell>
                  <TableCell className="font-medium">{analysis.title}</TableCell>
                  <TableCell><StatusBadge status={analysis.status} /></TableCell>
                  <TableCell>
                    {analysis.overallScore ? (
                      <span className="font-bold text-primary">{analysis.overallScore}</span>
                    ) : "-"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(analysis.createdAt), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Link href={`/analyses/${analysis.id}`}>
                      <Button variant="ghost" size="icon">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </Link>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(analysis.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
