import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Star, MessageSquare, AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {format} from "date-fns";

interface FlaggedJob {
  id: string;
  orderId: string;
  patientFirstInitial: string;
  patientLastName: string;
  phone: string | null;
  jobType: string;
  status: string;
  orderDestination: string;
  officeId: string;
  createdBy: string | null;
  statusChangedAt: string;
  customColumnValues: any;
  isRedoJob: boolean;
  originalJobId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  flaggedBy: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

interface JobComment {
  id: string;
  content: string;
  isOverdueComment: boolean;
  createdAt: string;
  author: {
    firstName: string;
    lastName: string;
  };
}

export default function ImportantJobs() {
  const { toast } = useToast();
  const [expandedJobs, setExpandedJobs] = useState<Set<string>>(new Set());
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [loadingSummaries, setLoadingSummaries] = useState<Set<string>>(new Set());

  const { data: flaggedJobs, isLoading } = useQuery<FlaggedJob[]>({
    queryKey: ["/api/jobs/flagged"],
  });

  const { data: officeData } = useQuery({
    queryKey: ["/api/user"],
    select: (data: any) => data?.officeId ? { officeId: data.officeId } : null,
  });

  const { data: office } = useQuery({
    queryKey: ["/api/offices", officeData?.officeId],
    enabled: !!officeData?.officeId,
  });

  const unflagMutation = useMutation({
    mutationFn: async (jobId: string) => {
      return apiRequest("DELETE", `/api/jobs/${jobId}/flag`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/flagged"] });
      toast({
        title: "Success",
        description: "Job unflagged successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to unflag job",
        variant: "destructive",
      });
    },
  });

  const toggleExpand = (jobId: string) => {
    setExpandedJobs((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(jobId)) {
        newSet.delete(jobId);
      } else {
        newSet.add(jobId);
        // Load summary and comments if not already loaded
        if (!summaries[jobId]) {
          loadSummary(jobId);
        }
      }
      return newSet;
    });
  };

  const loadSummary = async (jobId: string) => {
    setLoadingSummaries((prev) => new Set(prev).add(jobId));
    try {
      const response = await apiRequest("POST", `/api/jobs/${jobId}/summary`, {});
      const data = await response.json();
      setSummaries((prev) => ({ ...prev, [jobId]: data.summary }));
    } catch (error) {
      console.error("Failed to load summary:", error);
      setSummaries((prev) => ({ ...prev, [jobId]: "Unable to generate summary." }));
    } finally {
      setLoadingSummaries((prev) => {
        const newSet = new Set(prev);
        newSet.delete(jobId);
        return newSet;
      });
    }
  };

  const getStatusLabel = (statusId: string) => {
    const status = office?.settings?.customStatuses?.find((s: any) => s.id === statusId);
    return status?.label || statusId;
  };

  const getJobTypeLabel = (jobTypeId: string) => {
    const jobType = office?.settings?.customJobTypes?.find((t: any) => t.id === jobTypeId);
    return jobType?.label || jobTypeId;
  };

  const getDestinationLabel = (destId: string) => {
    const destination = office?.settings?.destinations?.find((d: any) => d.id === destId);
    return destination?.label || destId;
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6 space-y-4" data-testid="page-important-jobs">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Important Jobs</h1>
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-64" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!flaggedJobs || flaggedJobs.length === 0) {
    return (
      <div className="container mx-auto p-6" data-testid="page-important-jobs">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Important Jobs</h1>
        </div>
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Star className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-xl font-semibold mb-2">No jobs flagged as important</p>
            <p className="text-muted-foreground text-center max-w-md">
              Star jobs from the All Jobs page to track them here. You and your team can flag jobs that need special attention.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-4" data-testid="page-important-jobs">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Important Jobs</h1>
          <p className="text-muted-foreground mt-1">
            Jobs flagged by you or your team ({flaggedJobs.length} total)
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {flaggedJobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            isExpanded={expandedJobs.has(job.id)}
            summary={summaries[job.id]}
            isLoadingSummary={loadingSummaries.has(job.id)}
            onToggleExpand={() => toggleExpand(job.id)}
            onUnflag={() => unflagMutation.mutate(job.id)}
            getStatusLabel={getStatusLabel}
            getJobTypeLabel={getJobTypeLabel}
            getDestinationLabel={getDestinationLabel}
          />
        ))}
      </div>
    </div>
  );
}

interface JobCardProps {
  job: FlaggedJob;
  isExpanded: boolean;
  summary?: string;
  isLoadingSummary: boolean;
  onToggleExpand: () => void;
  onUnflag: () => void;
  getStatusLabel: (statusId: string) => string;
  getJobTypeLabel: (jobTypeId: string) => string;
  getDestinationLabel: (destId: string) => string;
}

function JobCard({
  job,
  isExpanded,
  summary,
  isLoadingSummary,
  onToggleExpand,
  onUnflag,
  getStatusLabel,
  getJobTypeLabel,
  getDestinationLabel,
}: JobCardProps) {
  const { data: comments } = useQuery<JobComment[]>({
    queryKey: ["/api/jobs", job.id, "comments"],
    enabled: isExpanded,
  });

  const patientName = `${job.patientFirstInitial}. ${job.patientLastName}`;
  const statusLabel = getStatusLabel(job.status);
  const jobTypeLabel = getJobTypeLabel(job.jobType);
  const destinationLabel = getDestinationLabel(job.orderDestination);

  return (
    <Card className="hover:shadow-md transition-shadow" data-testid={`card-job-${job.id}`}>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <CardTitle className="text-xl" data-testid={`text-patient-${job.id}`}>
                {patientName}
              </CardTitle>
              <Badge variant="outline" data-testid={`badge-job-type-${job.id}`}>
                {jobTypeLabel}
              </Badge>
              <Badge data-testid={`badge-status-${job.id}`}>{statusLabel}</Badge>
            </div>
            <CardDescription className="flex items-center gap-4 flex-wrap">
              <span>Order ID: {job.orderId}</span>
              <span>Destination: {destinationLabel}</span>
              <span>Created: {format(new Date(job.createdAt), "MMM d, yyyy")}</span>
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onUnflag}
              data-testid={`button-unflag-${job.id}`}
            >
              <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
          <span>
            Flagged by: {job.flaggedBy.firstName} {job.flaggedBy.lastName}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isExpanded ? (
          <>
            {isLoadingSummary ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating AI summary...</span>
              </div>
            ) : summary ? (
              <div className="bg-muted/50 rounded-lg p-4" data-testid={`summary-${job.id}`}>
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">AI Summary</span>
                </div>
                <p className="text-sm leading-relaxed">{summary}</p>
              </div>
            ) : null}

            {comments && comments.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  <span className="font-semibold text-sm">
                    Comments ({comments.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="border rounded-lg p-3 text-sm"
                      data-testid={`comment-${comment.id}`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <span className="font-medium">
                          {comment.author.firstName} {comment.author.lastName}
                        </span>
                        <div className="flex items-center gap-2">
                          {comment.isOverdueComment && (
                            <Badge variant="destructive" className="text-xs">
                              <AlertTriangle className="h-3 w-3 mr-1" />
                              OVERDUE
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(comment.createdAt), "MMM d, h:mm a")}
                          </span>
                        </div>
                      </div>
                      <p className="text-muted-foreground">{comment.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={onToggleExpand}
              className="w-full"
              data-testid={`button-collapse-${job.id}`}
            >
              Show Less
            </Button>
          </>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleExpand}
            className="w-full"
            data-testid={`button-expand-${job.id}`}
          >
            <Sparkles className="h-4 w-4 mr-2" />
            Show AI Summary & Comments
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
