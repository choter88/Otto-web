import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { X, Send, Trash2, Pencil, Check } from "lucide-react";
import { format } from "date-fns";
import type { Job, JobComment } from "@shared/schema";

interface CommentsSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: Job;
}

export default function CommentsSidebar({ open, onOpenChange, job }: CommentsSidebarProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");

  const { data: comments = [], isLoading } = useQuery<(JobComment & { author: any })[]>({
    queryKey: ["/api/jobs", job.id, "comments"],
    enabled: !!job?.id,
  });

  const { data: office } = useQuery({
    queryKey: ["/api/offices", user?.officeId],
    enabled: !!user?.officeId,
  });

  const addCommentMutation = useMutation({
    mutationFn: async (content: string) => {
      const res = await apiRequest("POST", `/api/jobs/${job.id}/comments`, {
        content: content.trim(),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs", job.id, "comments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/unread-comments"] });
      setNewComment("");
      toast({
        title: "Success",
        description: "Comment added successfully.",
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

  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => {
      await apiRequest("DELETE", `/api/jobs/comments/${commentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs", job.id, "comments"] });
      toast({
        title: "Success",
        description: "Comment deleted successfully.",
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

  const updateCommentMutation = useMutation({
    mutationFn: async ({ commentId, content }: { commentId: string; content: string }) => {
      const res = await apiRequest("PUT", `/api/jobs/comments/${commentId}`, {
        content: content.trim(),
        jobId: job.id,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs", job.id, "comments"] });
      setEditingCommentId(null);
      setEditContent("");
      toast({
        title: "Success",
        description: "Comment updated successfully.",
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

  const markAsReadMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const res = await apiRequest("PUT", `/api/jobs/${jobId}/comment-reads`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/unread-comments"] });
    },
  });

  useEffect(() => {
    if (open && job?.id) {
      markAsReadMutation.mutate(job.id);
    }
  }, [open, job?.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newComment.trim()) {
      addCommentMutation.mutate(newComment);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (newComment.trim()) {
        addCommentMutation.mutate(newComment);
      }
    }
  };

  const handleDeleteComment = (commentId: string) => {
    if (confirm("Are you sure you want to delete this comment?")) {
      deleteCommentMutation.mutate(commentId);
    }
  };

  const handleEditComment = (comment: JobComment) => {
    setEditingCommentId(comment.id);
    setEditContent(comment.content);
  };

  const handleSaveEdit = () => {
    if (editingCommentId && editContent.trim()) {
      updateCommentMutation.mutate({ 
        commentId: editingCommentId, 
        content: editContent 
      });
    }
  };

  const handleCancelEdit = () => {
    setEditingCommentId(null);
    setEditContent("");
  };

  const getInitials = (firstName?: string, lastName?: string) => {
    if (!firstName && !lastName) return "?";
    return `${firstName?.[0] || ""}${lastName?.[0] || ""}`.toUpperCase();
  };

  if (!open) return null;

  return (
    <div
      className="fixed top-0 right-0 h-full w-96 bg-card border-l border-border shadow-hard animate-slide-in-right z-50 flex flex-col"
      data-testid="sidebar-comments"
    >
      {/* Header */}
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-lg">Comments</h3>
          <p className="text-sm text-muted-foreground">
            Order #{job.orderId}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onOpenChange(false)}
          data-testid="button-close-comments"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Comments List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            Loading comments...
          </div>
        ) : comments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No comments yet. Be the first to add one!
          </div>
        ) : (
          comments.map((comment: JobComment & { author: any }) => (
            <div key={comment.id} className="flex gap-3 group" data-testid={`comment-${comment.id}`}>
              <div className="w-8 h-8 bg-primary/20 rounded-full flex items-center justify-center text-primary font-semibold text-sm flex-shrink-0">
                {getInitials(comment.author?.firstName, comment.author?.lastName)}
              </div>
              <div className="flex-1">
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="font-semibold text-sm">
                    {comment.author?.firstName} {comment.author?.lastName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(comment.createdAt), 'MMM d, h:mm a')}
                  </span>
                  {comment.authorId === user?.id && editingCommentId !== comment.id && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 opacity-0 group-hover:opacity-100"
                        onClick={() => handleEditComment(comment)}
                        data-testid={`button-edit-comment-${comment.id}`}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 opacity-0 group-hover:opacity-100"
                        onClick={() => handleDeleteComment(comment.id)}
                        data-testid={`button-delete-comment-${comment.id}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
                {editingCommentId === comment.id ? (
                  <div className="space-y-2">
                    <Textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="resize-none"
                      rows={3}
                      data-testid={`textarea-edit-comment-${comment.id}`}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={handleSaveEdit}
                        disabled={!editContent.trim() || updateCommentMutation.isPending}
                        data-testid={`button-save-comment-${comment.id}`}
                      >
                        <Check className="h-3 w-3 mr-1" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleCancelEdit}
                        disabled={updateCommentMutation.isPending}
                        data-testid={`button-cancel-edit-${comment.id}`}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-foreground bg-muted p-3 rounded-lg">
                    {comment.content}
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Comment Input */}
      <div className="p-4 border-t border-border">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Add a comment... (Press Enter to send, Shift+Enter for new line)"
            className="flex-1 resize-none"
            rows={2}
            data-testid="textarea-new-comment"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!newComment.trim() || addCommentMutation.isPending}
            data-testid="button-send-comment"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
