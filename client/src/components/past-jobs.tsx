import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Undo, RotateCcw, CheckCircle, XCircle } from "lucide-react";
import { format } from "date-fns";
import { useState } from "react";
import type { ArchivedJob, Office } from "@shared/schema";
import { useQuery } from "@tanstack/react-query";
import { getDefaultStatusColor, getDefaultJobTypeColor, getDefaultDestinationColor, getColorForBadge } from "@/lib/default-colors";

interface PastJobsProps {
  jobs: ArchivedJob[];
  searchQuery?: string;
}

export default function PastJobs({ jobs, searchQuery = "" }: PastJobsProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedRestoreStatus, setSelectedRestoreStatus] = useState<Record<string, string>>({});

  const { data: office } = useQuery<Office>({
    queryKey: ["/api/offices", user?.officeId],
    enabled: !!user?.officeId,
  });

  const restoreJobMutation = useMutation({
    mutationFn: async ({ id, newStatus }: { id: string; newStatus: string }) => {
      const res = await apiRequest("POST", `/api/jobs/archived/${id}/restore`, {
        newStatus,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/archived"] });
      toast({
        title: "Success",
        description: "Job restored successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const redoJobMutation = useMutation({
    mutationFn: async (archivedJob: ArchivedJob) => {
      const res = await apiRequest("POST", "/api/jobs", {
        patientFirstInitial: archivedJob.patientFirstInitial,
        patientLastName: archivedJob.patientLastName,
        phone: archivedJob.phone,
        jobType: archivedJob.jobType,
        status: "job_created",
        orderDestination: archivedJob.orderDestination,
        isRedoJob: true,
        notes: `Redo of order ${archivedJob.orderId}`,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      toast({
        title: "Success",
        description: "Redo job created successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const filteredJobs = jobs.filter(job => {
    const matchesSearch = searchQuery === "" || 
      job.patientLastName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.orderId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.phone.includes(searchQuery.replace(/\D/g, ''));
    
    const matchesStatus = statusFilter === "all" || job.finalStatus === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const handleRestoreJob = (job: ArchivedJob) => {
    const newStatus = selectedRestoreStatus[job.id] || "job_created";
    restoreJobMutation.mutate({ id: job.id, newStatus });
  };

  const handleRedoJob = (job: ArchivedJob) => {
    redoJobMutation.mutate(job);
  };

  const getTypeBadgeColor = (type: string) => {
    const customJobTypes = (office?.settings as any)?.customJobTypes || [];
    const customType = customJobTypes.find((t: any) => t.id === type);
    if (customType) {
      const colorValue = customType.hsl || customType.color || customType.hex;
      if (colorValue) {
        return getColorForBadge(colorValue);
      }
    }
    
    const defaultColor = getDefaultJobTypeColor(type);
    if (defaultColor) {
      return getColorForBadge(defaultColor.hsl);
    }
    
    return { background: 'hsl(0 0% 90% / 0.15)', text: 'hsl(0 0% 40%)' };
  };

  const getStatusBadgeColor = (status: string) => {
    const customStatuses = (office?.settings as any)?.customStatuses || [];
    const customStatus = customStatuses.find((s: any) => s.id === status);
    if (customStatus) {
      const colorValue = customStatus.hsl || customStatus.color || customStatus.hex;
      if (colorValue) {
        return getColorForBadge(colorValue);
      }
    }
    
    const defaultColor = getDefaultStatusColor(status);
    if (defaultColor) {
      return getColorForBadge(defaultColor.hsl);
    }
    
    return { background: 'hsl(0 0% 90% / 0.15)', text: 'hsl(0 0% 40%)' };
  };

  const getDestinationBadgeColor = (destination: string) => {
    const customOrderDestinations = (office?.settings as any)?.customOrderDestinations || [];
    const customDestination = customOrderDestinations.find((d: any) => d.label === destination);
    if (customDestination) {
      const colorValue = customDestination.hsl || customDestination.color || customDestination.hex;
      if (colorValue) {
        return getColorForBadge(colorValue);
      }
    }
    
    const defaultColor = getDefaultDestinationColor(destination);
    if (defaultColor) {
      return getColorForBadge(defaultColor.hsl);
    }
    
    return { background: 'hsl(0 0% 90% / 0.15)', text: 'hsl(0 0% 40%)' };
  };

  if (filteredJobs.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <div className="space-y-4">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-muted rounded-full">
              <span className="text-2xl">📋</span>
            </div>
            <h3 className="text-lg font-semibold">No Past Jobs</h3>
            <p className="text-muted-foreground">
              Completed and cancelled jobs will appear here for easy access and reference.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-past-jobs">
      {/* Header */}
      <div className="flex items-center justify-between p-6 pb-4 border-b border-border">
        <div>
          <h2 className="text-lg font-semibold">Past Jobs</h2>
          <p className="text-sm text-muted-foreground mt-1">
            View archived completed and cancelled jobs
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-auto" data-testid="select-past-status-filter">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Past Jobs Table */}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order ID</TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>Job Type</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead>Final Status</TableHead>
              <TableHead>Completed Date</TableHead>
              <TableHead>Original Date</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredJobs.map((job) => (
              <TableRow 
                key={job.id} 
                className="table-row-hover"
                data-testid={`row-past-job-${job.id}`}
              >
                <TableCell>
                  <span className="font-mono text-sm font-medium text-primary">
                    {job.orderId}
                  </span>
                </TableCell>
                <TableCell>
                  <span className="font-medium">
                    {job.patientFirstInitial}. {job.patientLastName}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge 
                    className="status-badge border-0"
                    style={{
                      backgroundColor: getTypeBadgeColor(job.jobType).background,
                      color: getTypeBadgeColor(job.jobType).text
                    }}
                  >
                    {job.jobType.charAt(0).toUpperCase() + job.jobType.slice(1)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge 
                    className="status-badge border-0"
                    style={{
                      backgroundColor: getDestinationBadgeColor(job.orderDestination).background,
                      color: getDestinationBadgeColor(job.orderDestination).text
                    }}
                  >
                    {job.orderDestination}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge 
                    className="status-badge border-0"
                    style={{
                      backgroundColor: getStatusBadgeColor(job.finalStatus).background,
                      color: getStatusBadgeColor(job.finalStatus).text
                    }}
                  >
                    {job.finalStatus === "completed" ? (
                      <>
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Completed
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3 w-3 mr-1" />
                        Cancelled
                      </>
                    )}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  <div>{format(new Date(job.archivedAt), 'MMM d, yyyy')}</div>
                  <div className="text-xs">{format(new Date(job.archivedAt), 'h:mm a')}</div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {format(new Date(job.originalCreatedAt), 'MMM d, yyyy')}
                </TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <div className="flex items-center gap-1">
                      <Select
                        value={selectedRestoreStatus[job.id] || "job_created"}
                        onValueChange={(value) => setSelectedRestoreStatus({
                          ...selectedRestoreStatus,
                          [job.id]: value
                        })}
                      >
                        <SelectTrigger className="w-32 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="job_created">Job Created</SelectItem>
                          <SelectItem value="ordered">Ordered</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="ready_for_pickup">Ready for Pickup</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleRestoreJob(job)}
                        disabled={restoreJobMutation.isPending}
                        data-testid={`button-restore-${job.id}`}
                      >
                        <Undo className="mr-1 h-3 w-3" />
                        Restore
                      </Button>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleRedoJob(job)}
                      disabled={redoJobMutation.isPending}
                      data-testid={`button-redo-${job.id}`}
                    >
                      <RotateCcw className="mr-1 h-3 w-3" />
                      Redo
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between p-6 pt-4 border-t border-border">
        <p className="text-sm text-muted-foreground">
          Showing {filteredJobs.length} archived jobs
        </p>
      </div>
    </Card>
  );
}
