import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Upload as UploadIcon, FileVideo, X } from "lucide-react";
import { useListSports, AnalysisInputSport } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function Upload() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: sports } = useListSports();
  
  const [title, setTitle] = useState("");
  const [sport, setSport] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !sport || !file) {
      toast({ title: "Missing fields", description: "Please fill all fields.", variant: "destructive" });
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("sport", sport);
      formData.append("video", file);

      const res = await fetch("/api/analyses", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error("Upload failed");
      
      const data = await res.json();
      toast({ title: "Analysis started", description: "Your video is queued for processing." });
      setLocation(`/analyses/${data.id}`);
    } catch (error) {
      toast({ title: "Error", description: "Upload failed.", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Upload Footage</h1>
        <p className="text-muted-foreground mt-2">Submit raw video for AI pipeline processing.</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleUpload} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="title">Analysis Title</Label>
              <Input id="title" placeholder="e.g., Match against Team X - Q3" value={title} onChange={(e) => setTitle(e.target.value)} disabled={isUploading} required />
            </div>

            <div className="space-y-2">
              <Label>Sport Category</Label>
              <Select value={sport} onValueChange={setSport} disabled={isUploading}>
                <SelectTrigger>
                  <SelectValue placeholder="Select sport..." />
                </SelectTrigger>
                <SelectContent>
                  {sports?.map(s => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                  {!sports && Object.values(AnalysisInputSport).map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Video File</Label>
              <div 
                className="border-2 border-dashed border-border rounded-lg p-12 text-center hover:bg-muted/50 transition-colors cursor-pointer"
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => document.getElementById('video-upload')?.click()}
              >
                {file ? (
                  <div className="flex flex-col items-center space-y-2">
                    <FileVideo className="h-10 w-10 text-primary" />
                    <span className="font-medium">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{(file.size / (1024 * 1024)).toFixed(2)} MB</span>
                    <Button type="button" variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                      <X className="h-4 w-4 mr-2" /> Remove
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center space-y-2 text-muted-foreground">
                    <UploadIcon className="h-10 w-10 mb-2" />
                    <span className="font-medium text-foreground">Click or drag video file</span>
                    <span className="text-xs">MP4, MOV, WebM up to 500MB</span>
                  </div>
                )}
                <input 
                  id="video-upload" 
                  type="file" 
                  accept="video/*" 
                  className="hidden" 
                  onChange={(e) => e.target.files && setFile(e.target.files[0])}
                  disabled={isUploading}
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isUploading || !file || !title || !sport}>
              {isUploading ? "Uploading..." : "Start Analysis Pipeline"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
