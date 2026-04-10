/**
 * Demo type definitions — mirrors @shared/schema types without drizzle-orm dependencies.
 * These are plain TypeScript interfaces used exclusively by the demo feature.
 */

export interface DemoUser {
  id: string;
  firstName: string;
  lastName: string;
  role: "owner" | "manager" | "staff" | "view_only";
  email: string;
}

export interface DemoJob {
  id: string;
  orderId: string;
  patientFirstName: string;
  patientLastName: string;
  trayNumber: string | null;
  phone: string | null;
  jobType: string;
  status: string;
  orderDestination: string;
  officeId: string;
  createdBy: string;
  statusChangedAt: number; // epoch ms
  customColumnValues: Record<string, any>;
  isRedoJob: boolean;
  originalJobId: string | null;
  notes: string | null;
  createdAt: number; // epoch ms
  updatedAt: number; // epoch ms
}

export interface DemoArchivedJob {
  id: string;
  orderId: string;
  patientFirstName: string;
  patientLastName: string;
  trayNumber: string | null;
  phone: string | null;
  jobType: string;
  finalStatus: string;
  previousStatus: string | null;
  orderDestination: string;
  officeId: string;
  createdBy: string;
  originalCreatedAt: number; // epoch ms
  archivedAt: number; // epoch ms
  customColumnValues: Record<string, any>;
  isRedoJob: boolean;
  originalJobId: string | null;
  notes: string | null;
}

export interface DemoComment {
  id: string;
  jobId: string;
  authorId: string;
  content: string;
  isOverdueComment: boolean;
  createdAt: number; // epoch ms
}

export interface DemoStatusHistory {
  id: string;
  jobId: string;
  oldStatus: string | null;
  newStatus: string;
  changedBy: string;
  changedAt: number; // epoch ms
}

export interface DemoNotificationRule {
  id: string;
  officeId: string;
  status: string;
  maxDays: number;
  enabled: boolean;
  smsEnabled: boolean;
  smsTemplate: string;
  notifyRoles: string[];
  createdAt: number; // epoch ms
}

export interface DemoJobFlag {
  id: string;
  jobId: string;
  userId: string;
  importantNote: string;
  importantNoteUpdatedAt: number; // epoch ms
  createdAt: number; // epoch ms
}

export interface DemoCustomItem {
  id: string;
  label: string;
  color: string; // hex
  hsl?: string;
  order: number;
}

export interface DemoCustomColumn {
  id: string;
  name: string;
  type: "text" | "select" | "number" | "date";
  active: boolean;
  editableInWorklist: boolean;
  options?: string[];
  order: number;
}

export interface DemoOfficeSettings {
  name: string;
  customStatuses: DemoCustomItem[];
  customJobTypes: DemoCustomItem[];
  customOrderDestinations: DemoCustomItem[];
  customColumns: DemoCustomColumn[];
}

export interface DemoLinkedGroup {
  id: string;
  jobIds: string[];
}
