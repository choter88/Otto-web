import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Filter, SortAsc, Plus, Edit, Trash2, MessageSquare, Phone } from "lucide-react";
import JobDialog from "./job-dialog";
import CommentsSidebar from "./comments-sidebar";
import type { Job } from "@shared/schema";
import { format } from "date-fns";

interface JobsTableProps {
  jobs: Job[];
  loading?: boolean;
  searchQuery?: string;
}

export default function JobsTable({ jobs, loading, searchQuery = "" }: JobsTableProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [destinationFilter, setDestinationFilter] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [jobDialogOpen, setJobDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | undefined>();
  const [commentsSidebarOpen, setCommentsSidebarOpen] = useState(false);
  const [selectedJobForComments, setSelectedJobForComments] = useState<Job | undefined>();

  const { data: office } = useQuery({
    queryKey: ["/api/offices", user?.officeId],
    enabled: !!user?.officeId,
  });

  const updateJobMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<Job> }) => {
      const res = await apiRequest("PUT", `/api/jobs/${id}`, updates);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/archived"] });
      toast({
        title: "Success",
        description: "Job status updated successfully.",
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

  const deleteJobMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/jobs/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      toast({
        title: "Success",
        description: "Job deleted successfully.",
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

  // Filter and sort jobs
  const filteredJobs = jobs.filter(job => {
    const matchesSearch = searchQuery === "" || 
      job.patientLastName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.orderId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.phone.includes(searchQuery.replace(/\D/g, ''));
    
    const matchesStatus = statusFilter === "all" || job.status === statusFilter;
    const matchesType = typeFilter === "all" || job.jobType === typeFilter;
    const matchesDestination = destinationFilter === "all" || job.orderDestination === destinationFilter;
    
    return matchesSearch && matchesStatus && matchesType && matchesDestination;
  }).sort((a, b) => {
    const aValue = a[sortBy as keyof Job] as any;
    const bValue = b[sortBy as keyof Job] as any;
    
    if (sortOrder === "asc") {
      return aValue > bValue ? 1 : -1;
    } else {
      return aValue < bValue ? 1 : -1;
    }
  });

  const handleStatusChange = (jobId: string, newStatus: string) => {
    updateJobMutation.mutate({ 
      id: jobId, 
      updates: { status: newStatus as any } 
    });
  };

  const handleDeleteJob = (jobId: string) => {
    if (confirm("Are you sure you want to delete this job?")) {
      deleteJobMutation.mutate(jobId);
    }
  };

  const handleEditJob = (job: Job) => {
    setEditingJob(job);
    setJobDialogOpen(true);
  };

  const handleOpenComments = (job: Job) => {
    setSelectedJobForComments(job);
    setCommentsSidebarOpen(true);
  };

  const getStatusBadgeColor = (status: string) => {
    const statusColors: Record<string, string> = {
      job_created: "bg-gray-100 text-gray-800",
      ordered: "bg-yellow-100 text-yellow-800",
      in_progress: "bg-blue-100 text-blue-800",
      quality_check: "bg-cyan-100 text-cyan-800",
      ready_for_pickup: "bg-green-100 text-green-800",
      completed: "bg-green-200 text-green-900",
      cancelled: "bg-red-100 text-red-800",
    };
    return statusColors[status] || "bg-gray-100 text-gray-800";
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

  const customStatuses = office?.settings?.customStatuses || [];
  const customJobTypes = office?.settings?.customJobTypes || [];
  const customOrderDestinations = office?.settings?.customOrderDestinations || [];

  if (loading) {
    return (
      <Card>
        <CardContent className="p-8">
          <div className="text-center">Loading jobs...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card data-testid="card-jobs-table">
        {/* Table Header with Actions */}
        <div className="flex items-center justify-between p-6 pb-4 border-b border-border">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold">All Jobs</h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" data-testid="button-filter">
                <Filter className="mr-2 h-4 w-4" />
                Filter
              </Button>
              <Button variant="outline" size="sm" data-testid="button-sort">
                <SortAsc className="mr-2 h-4 w-4" />
                Sort
              </Button>
            </div>
          </div>
          <Button onClick={() => {
            setEditingJob(undefined);
            setJobDialogOpen(true);
          }} data-testid="button-new-job">
            <Plus className="mr-2 h-4 w-4" />
            New Job
          </Button>
        </div>

        {/* Filters Row */}
        <div className="flex flex-wrap gap-3 p-6 pb-4">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-auto min-w-[150px]" data-testid="select-status-filter">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {customStatuses.length > 0 ? (
                customStatuses.map((status: any) => (
                  <SelectItem key={status.id} value={status.id}>
                    {status.label}
                  </SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="job_created">Job Created</SelectItem>
                  <SelectItem value="ordered">Ordered</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="ready_for_pickup">Ready for Pickup</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-auto min-w-[150px]" data-testid="select-type-filter">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {customJobTypes.length > 0 ? (
                customJobTypes.map((type: any) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.label}
                  </SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="contacts">Contacts</SelectItem>
                  <SelectItem value="glasses">Glasses</SelectItem>
                  <SelectItem value="sunglasses">Sunglasses</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>

          <Select value={destinationFilter} onValueChange={setDestinationFilter}>
            <SelectTrigger className="w-auto min-w-[150px]" data-testid="select-destination-filter">
              <SelectValue placeholder="All Destinations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Destinations</SelectItem>
              {customOrderDestinations.length > 0 ? (
                customOrderDestinations.map((dest: any) => (
                  <SelectItem key={dest.id} value={dest.label}>
                    {dest.label}
                  </SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="Vision Lab">Vision Lab</SelectItem>
                  <SelectItem value="EyeTech Labs">EyeTech Labs</SelectItem>
                  <SelectItem value="Premium Optics">Premium Optics</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>

          <label className="flex items-center gap-2 px-3 py-2 bg-muted rounded-md cursor-pointer">
            <Checkbox
              checked={overdueOnly}
              onCheckedChange={setOverdueOnly}
              data-testid="checkbox-overdue-only"
            />
            <span className="text-sm">Overdue Only</span>
          </label>
        </div>

        {/* Jobs Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={selectedJobs.length === filteredJobs.length}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setSelectedJobs(filteredJobs.map(job => job.id));
                      } else {
                        setSelectedJobs([]);
                      }
                    }}
                    data-testid="checkbox-select-all"
                  />
                </TableHead>
                <TableHead className="cursor-pointer hover:text-primary" onClick={() => setSortBy("orderId")}>
                  Order ID
                </TableHead>
                <TableHead className="cursor-pointer hover:text-primary" onClick={() => setSortBy("patientLastName")}>
                  Patient
                </TableHead>
                <TableHead>Job Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="cursor-pointer hover:text-primary" onClick={() => setSortBy("createdAt")}>
                  Created
                </TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredJobs.map((job) => (
                <TableRow 
                  key={job.id} 
                  className="table-row-hover cursor-pointer"
                  onClick={() => handleEditJob(job)}
                  data-testid={`row-job-${job.id}`}
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedJobs.includes(job.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedJobs([...selectedJobs, job.id]);
                        } else {
                          setSelectedJobs(selectedJobs.filter(id => id !== job.id));
                        }
                      }}
                    />
                  </TableCell>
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
                      {customJobTypes.find((t: any) => t.id === job.jobType)?.label || 
                       job.jobType.charAt(0).toUpperCase() + job.jobType.slice(1)}
                    </Badge>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Select
                      value={job.status}
                      onValueChange={(newStatus) => handleStatusChange(job.id, newStatus)}
                    >
                      <SelectTrigger className="w-auto border-none p-1 h-auto">
                        <Badge className={`status-badge ${getStatusBadgeColor(job.status)}`}>
                          {customStatuses.find((s: any) => s.id === job.status)?.label || 
                           job.status.replace('_', ' ').split(' ').map(word => 
                             word.charAt(0).toUpperCase() + word.slice(1)
                           ).join(' ')}
                        </Badge>
                      </SelectTrigger>
                      <SelectContent>
                        {customStatuses.length > 0 ? (
                          customStatuses.map((status: any) => (
                            <SelectItem key={status.id} value={status.id}>
                              {status.label}
                            </SelectItem>
                          ))
                        ) : (
                          <>
                            <SelectItem value="job_created">Job Created</SelectItem>
                            <SelectItem value="ordered">Ordered</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="quality_check">Quality Check</SelectItem>
                            <SelectItem value="ready_for_pickup">Ready for Pickup</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {job.orderDestination}
                  </TableCell>
                  <TableCell>
                    <a
                      href={`tel:${job.phone}`}
                      className="text-sm text-primary hover:underline flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Phone className="h-3 w-3" />
                      {job.phone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3')}
                    </a>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <div>{format(new Date(job.createdAt), 'MMM d, yyyy')}</div>
                    <div className="text-xs">{format(new Date(job.createdAt), 'h:mm a')}</div>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleOpenComments(job)}
                        data-testid={`button-comments-${job.id}`}
                      >
                        <MessageSquare className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleEditJob(job)}
                        data-testid={`button-edit-${job.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleDeleteJob(job.id)}
                        data-testid={`button-delete-${job.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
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
            Showing {filteredJobs.length} of {jobs.length} jobs
          </p>
        </div>

        {/* Bulk Actions */}
        {selectedJobs.length > 0 && (
          <div className="p-4 bg-muted border-t border-border">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                {selectedJobs.length} jobs selected
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" data-testid="button-bulk-update">
                  Update Status
                </Button>
                <Button variant="destructive" size="sm" data-testid="button-bulk-delete">
                  Delete Selected
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Job Dialog */}
      <JobDialog
        open={jobDialogOpen}
        onOpenChange={setJobDialogOpen}
        job={editingJob}
      />

      {/* Comments Sidebar */}
      {selectedJobForComments && (
        <CommentsSidebar
          open={commentsSidebarOpen}
          onOpenChange={setCommentsSidebarOpen}
          job={selectedJobForComments}
        />
      )}
    </>
  );
}
