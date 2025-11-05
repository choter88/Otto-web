import OpenAI from "openai";
import type { Job, JobCommentWithAuthor } from "@shared/schema";
import { storage } from "./storage";
import { db } from "./db";
import { jobStatusHistory, users } from "@shared/schema";
import { eq } from "drizzle-orm";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

interface StatusHistoryEntry {
  oldStatus: string | null;
  newStatus: string;
  changedAt: Date;
  changedBy: {
    firstName: string;
    lastName: string;
  };
}

export async function generateJobSummary(jobId: string, officeSettings: any): Promise<string> {
  try {
    // Fetch job details
    const job = await storage.getJob(jobId);
    if (!job) {
      throw new Error("Job not found");
    }

    // Fetch comments
    const comments = await storage.getJobComments(jobId);

    // Fetch status history
    const statusHistory = await db
      .select({
        oldStatus: jobStatusHistory.oldStatus,
        newStatus: jobStatusHistory.newStatus,
        changedAt: jobStatusHistory.changedAt,
        changedBy: {
          firstName: users.firstName,
          lastName: users.lastName,
        },
      })
      .from(jobStatusHistory)
      .innerJoin(users, eq(users.id, jobStatusHistory.changedBy))
      .where(eq(jobStatusHistory.jobId, jobId))
      .orderBy(jobStatusHistory.changedAt);

    // Build context for AI
    const context = buildJobContext(job, comments, statusHistory, officeSettings);

    // Generate summary using OpenAI
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are an assistant that summarizes job orders for an optometry practice. 
Your goal is to provide a clear, concise summary of the job's current state, highlighting:
- Current status and what it means
- Any issues or delays mentioned in comments
- Important updates or next steps
- Who flagged/marked this job as important and when

Keep the summary brief (2-4 sentences) and professional. Focus on what staff need to know at a glance.`,
        },
        {
          role: "user",
          content: context,
        },
      ],
      max_tokens: 300,
      temperature: 0.7,
    });

    const summary = response.choices[0]?.message?.content || "Unable to generate summary.";
    return summary;
  } catch (error) {
    console.error("Error generating job summary:", error);
    throw error;
  }
}

function buildJobContext(
  job: Job,
  comments: JobCommentWithAuthor[],
  statusHistory: StatusHistoryEntry[],
  officeSettings: any
): string {
  const patientName = `${job.patientFirstInitial}. ${job.patientLastName}`;
  
  // Get job type label
  const jobTypeLabel = officeSettings?.customJobTypes?.find((t: any) => t.id === job.jobType)?.label || job.jobType;
  
  // Get status label
  const statusLabel = officeSettings?.customStatuses?.find((s: any) => s.id === job.status)?.label || job.status;
  
  // Get destination label
  const destinationLabel = officeSettings?.destinations?.find((d: any) => d.id === job.orderDestination)?.label || job.orderDestination;

  // Calculate days in current status
  const daysInStatus = Math.floor(
    (Date.now() - new Date(job.statusChangedAt).getTime()) / (1000 * 60 * 60 * 24)
  );

  let context = `Job Order: ${job.orderId}
Patient: ${patientName}
Job Type: ${jobTypeLabel}
Current Status: ${statusLabel} (for ${daysInStatus} days)
Destination: ${destinationLabel}
Created: ${new Date(job.createdAt).toLocaleDateString()}
`;

  if (job.notes) {
    context += `\nNotes: ${job.notes}`;
  }

  if (statusHistory.length > 0) {
    context += `\n\nStatus History (${statusHistory.length} changes):`;
    statusHistory.slice(-5).forEach((entry) => {
      const changeDesc = entry.oldStatus 
        ? `${entry.oldStatus} → ${entry.newStatus}`
        : `Created as ${entry.newStatus}`;
      context += `\n- ${changeDesc} by ${entry.changedBy.firstName} ${entry.changedBy.lastName} on ${new Date(entry.changedAt).toLocaleDateString()}`;
    });
  }

  if (comments.length > 0) {
    context += `\n\nComments (${comments.length} total):`;
    comments.slice(-5).forEach((comment) => {
      const overdueFlag = comment.isOverdueComment ? " [OVERDUE]" : "";
      context += `\n- ${comment.author.firstName} ${comment.author.lastName}${overdueFlag}: "${comment.content}" (${new Date(comment.createdAt).toLocaleDateString()})`;
    });
  }

  return context;
}
