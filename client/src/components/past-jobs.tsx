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
import type { ArchivedJob } from "@shared/schema";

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
        originalJobId: archivedJob.id,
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

  const getStatusBadge = (status: string) => {
    const isCompleted = status === "completed";
    return (
      <Badge className={`status-badge ${isCompleted ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
        {isCompleted ? (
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
    );
  };

  const getTypeBadgeColor = (type: string) => {
    const typeColors: Record<string, string> = {
      contacts: "bg-blue-100 text-blue-800",
      glasses: "bg-green-100 text-green-800",
      sunglasses: "bg-purple-100 text-purple-800",
      prescription: "bg-yellow-100 text-yellow-800",
    };
    return typeColors[type] || "bg-gray-100 text-gray-800";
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
                  <Badge className={`status-badge ${getTypeBadgeColor(job.jobType)}`}>
                    {job.jobType.charAt(0).toUpperCase() + job.jobType.slice(1)}
                  </Badge>
                </TableCell>
                <TableCell>
                  {getStatusBadge(job.finalStatus)}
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
