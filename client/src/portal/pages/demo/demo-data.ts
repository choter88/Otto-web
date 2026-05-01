/**
 * Demo seed data — realistic optometry office scenario.
 * All dates are computed relative to Date.now() so the demo always looks fresh.
 *
 * Office: "Clear Vision Optometry"
 * 4 users, 18 active jobs, 8 archived, 3 flagged, 2 linked groups, ~18 comments.
 */
import {
  DEFAULT_STATUS_COLORS,
  DEFAULT_JOB_TYPE_COLORS,
  DEFAULT_DESTINATION_COLORS,
} from "@/lib/default-colors";
import type {
  DemoUser,
  DemoJob,
  DemoArchivedJob,
  DemoComment,
  DemoStatusHistory,
  DemoNotificationRule,
  DemoJobFlag,
  DemoOfficeSettings,
  DemoLinkedGroup,
} from "./demo-types";

// ── Helpers ──────────────────────────────────────────────
const DAY = 86_400_000;
const HOUR = 3_600_000;
const now = () => Date.now();
const daysAgo = (n: number) => now() - n * DAY;
const hoursAgo = (n: number) => now() - n * HOUR;

const OFFICE_ID = "office-demo";

// ── Users ────────────────────────────────────────────────
export const DEMO_USERS: DemoUser[] = [
  { id: "user-1", firstName: "Sarah", lastName: "Mitchell", role: "owner", email: "sarah@clearvision.com" },
  { id: "user-2", firstName: "James", lastName: "Park", role: "manager", email: "james@clearvision.com" },
  { id: "user-3", firstName: "Maria", lastName: "Santos", role: "staff", email: "maria@clearvision.com" },
  { id: "user-4", firstName: "Tyler", lastName: "Reed", role: "staff", email: "tyler@clearvision.com" },
];

// ── Office Settings ──────────────────────────────────────
export const DEMO_OFFICE_SETTINGS: DemoOfficeSettings = {
  name: "Clear Vision Optometry",
  customStatuses: DEFAULT_STATUS_COLORS.map((c) => ({
    id: c.id,
    label: c.label,
    color: c.hex,
    hsl: c.hsl,
    order: c.order,
  })),
  customJobTypes: DEFAULT_JOB_TYPE_COLORS.map((c) => ({
    id: c.id,
    label: c.label,
    color: c.hex,
    hsl: c.hsl,
    order: c.order,
  })),
  customOrderDestinations: DEFAULT_DESTINATION_COLORS.map((c) => ({
    id: c.id,
    label: c.label,
    color: c.hex,
    hsl: c.hsl,
    order: c.order,
  })),
  customColumns: [
    {
      id: "frame_description",
      name: "Frame Description",
      type: "text",
      active: true,
      editableInWorklist: true,
      order: 1,
    },
    {
      id: "supplier",
      name: "Supplier",
      type: "select",
      active: true,
      editableInWorklist: true,
      options: ["Essilor", "Hoya", "Zeiss", "CooperVision", "Alcon"],
      order: 2,
    },
  ],
};

// ── Active Jobs (18) ─────────────────────────────────────
export const DEMO_JOBS: DemoJob[] = [
  // --- job_created (2) ---
  {
    id: "job-01", orderId: "OD-1042", patientFirstName: "Emily", patientLastName: "Chen",
    trayNumber: "T-118", phone: "(512) 555-0193", jobType: "glasses", status: "job_created",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: hoursAgo(3), customColumnValues: { frame_description: "Ray-Ban RB5154 Clubmaster", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: "Patient prefers thin lenses",
    createdAt: hoursAgo(3), updatedAt: hoursAgo(3),
  },
  {
    id: "job-02", orderId: "OD-1043", patientFirstName: "Marcus", patientLastName: "Williams",
    trayNumber: "T-119", phone: "(512) 555-0287", jobType: "contacts", status: "job_created",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-4",
    statusChangedAt: hoursAgo(1), customColumnValues: { supplier: "CooperVision" },
    isRedoJob: false, originalJobId: null, notes: "Trial pair — Biofinity Toric",
    createdAt: hoursAgo(1), updatedAt: hoursAgo(1),
  },

  // --- ordered (3) — one overdue (10 days old) ---
  {
    id: "job-03", orderId: "OD-1031", patientFirstName: "Rachel", patientLastName: "Thompson",
    trayNumber: "T-107", phone: "(512) 555-0341", jobType: "glasses", status: "ordered",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(10), customColumnValues: { frame_description: "Oakley OX8046 Airdrop", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(11), updatedAt: daysAgo(10),
  },
  {
    id: "job-04", orderId: "OD-1037", patientFirstName: "David", patientLastName: "Thompson",
    trayNumber: "T-112", phone: "(512) 555-0341", jobType: "contacts", status: "ordered",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(5), customColumnValues: { supplier: "Alcon" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(6), updatedAt: daysAgo(5),
  },
  {
    id: "job-05", orderId: "OD-1039", patientFirstName: "Kevin", patientLastName: "Thompson",
    trayNumber: "T-114", phone: "(512) 555-0341", jobType: "sunglasses", status: "ordered",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: daysAgo(4), customColumnValues: { frame_description: "Maui Jim Peahi", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: "Rx sunglasses — polarized",
    createdAt: daysAgo(5), updatedAt: daysAgo(4),
  },

  // --- in_progress (4) — one overdue (18 days old) ---
  {
    id: "job-06", orderId: "OD-1024", patientFirstName: "Linda", patientLastName: "Garcia",
    trayNumber: "T-100", phone: "(512) 555-0422", jobType: "glasses", status: "in_progress",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(18), customColumnValues: { frame_description: "Warby Parker Durand", supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: "Progressive lenses — first time wearer",
    createdAt: daysAgo(21), updatedAt: daysAgo(18),
  },
  {
    id: "job-07", orderId: "OD-1032", patientFirstName: "Jason", patientLastName: "Nguyen",
    trayNumber: "T-108", phone: "(512) 555-0518", jobType: "prescription", status: "in_progress",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: daysAgo(8), customColumnValues: { supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: "Safety glasses for work — ANSI rated",
    createdAt: daysAgo(10), updatedAt: daysAgo(8),
  },
  {
    id: "job-08", orderId: "OD-1035", patientFirstName: "Anika", patientLastName: "Patel",
    trayNumber: "T-110", phone: "(512) 555-0639", jobType: "glasses", status: "in_progress",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(6), customColumnValues: { frame_description: "Tom Ford FT5294", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(8), updatedAt: daysAgo(6),
  },
  {
    id: "job-09", orderId: "OD-1038", patientFirstName: "Raj", patientLastName: "Patel",
    trayNumber: "T-113", phone: "(512) 555-0639", jobType: "glasses", status: "in_progress",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(5), customColumnValues: { frame_description: "Oliver Peoples Gregory Peck", supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: "Reading glasses",
    createdAt: daysAgo(7), updatedAt: daysAgo(5),
  },

  // --- quality_check (3) ---
  {
    id: "job-10", orderId: "OD-1028", patientFirstName: "Susan", patientLastName: "Baker",
    trayNumber: "T-104", phone: "(512) 555-0755", jobType: "glasses", status: "quality_check",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(1), customColumnValues: { frame_description: "Kate Spade Lucyann", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(12), updatedAt: daysAgo(1),
  },
  {
    id: "job-11", orderId: "OD-1033", patientFirstName: "Omar", patientLastName: "Hassan",
    trayNumber: "T-109", phone: "(512) 555-0861", jobType: "sunglasses", status: "quality_check",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-4",
    statusChangedAt: hoursAgo(18), customColumnValues: { frame_description: "Costa Del Mar Fantail", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: "Polarized progressive — verify PD",
    createdAt: daysAgo(9), updatedAt: hoursAgo(18),
  },
  {
    id: "job-12", orderId: "OD-1036", patientFirstName: "Nicole", patientLastName: "Foster",
    trayNumber: "T-111", phone: "(512) 555-0974", jobType: "contacts", status: "quality_check",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: hoursAgo(6), customColumnValues: { supplier: "Alcon" },
    isRedoJob: false, originalJobId: null, notes: "Dailies Total1 Multifocal — verify add power",
    createdAt: daysAgo(7), updatedAt: hoursAgo(6),
  },

  // --- ready_for_pickup (2) ---
  {
    id: "job-13", orderId: "OD-1026", patientFirstName: "Tom", patientLastName: "Rivera",
    trayNumber: "T-102", phone: "(512) 555-1082", jobType: "glasses", status: "ready_for_pickup",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: hoursAgo(4), customColumnValues: { frame_description: "Nike 7091", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: "Patient called — picking up after 3pm today",
    createdAt: daysAgo(14), updatedAt: hoursAgo(4),
  },
  {
    id: "job-14", orderId: "OD-1029", patientFirstName: "Helen", patientLastName: "Wright",
    trayNumber: "T-105", phone: "(512) 555-1198", jobType: "glasses", status: "ready_for_pickup",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(2), customColumnValues: { frame_description: "Gucci GG0027O", supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(16), updatedAt: daysAgo(2),
  },

  // --- completed (2) still active (recent) ---
  {
    id: "job-15", orderId: "OD-1025", patientFirstName: "Brian", patientLastName: "Kim",
    trayNumber: "T-101", phone: "(512) 555-1305", jobType: "contacts", status: "completed",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-4",
    statusChangedAt: hoursAgo(8), customColumnValues: { supplier: "CooperVision" },
    isRedoJob: false, originalJobId: null, notes: "Picked up — patient happy with fit",
    createdAt: daysAgo(10), updatedAt: hoursAgo(8),
  },
  {
    id: "job-16", orderId: "OD-1030", patientFirstName: "Patricia", patientLastName: "Evans",
    trayNumber: "T-106", phone: "(512) 555-1417", jobType: "glasses", status: "completed",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: daysAgo(1), customColumnValues: { frame_description: "Coach HC6065", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(13), updatedAt: daysAgo(1),
  },

  // --- cancelled (1) ---
  {
    id: "job-17", orderId: "OD-1034", patientFirstName: "Derek", patientLastName: "Collins",
    trayNumber: "T-115", phone: "(512) 555-1524", jobType: "sunglasses", status: "cancelled",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(2), customColumnValues: { frame_description: "Ray-Ban RB4165 Justin" },
    isRedoJob: false, originalJobId: null, notes: "Patient changed mind — wants different frame",
    createdAt: daysAgo(8), updatedAt: daysAgo(2),
  },

  // --- redo job (1) ---
  {
    id: "job-18", orderId: "OD-1041", patientFirstName: "Laura", patientLastName: "Mitchell",
    trayNumber: "T-117", phone: "(512) 555-1630", jobType: "glasses", status: "ordered",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(3), customColumnValues: { frame_description: "Prada VPR 16MV", supplier: "Zeiss" },
    isRedoJob: true, originalJobId: "archived-03", notes: "Redo — wrong PD on first cut",
    createdAt: daysAgo(3), updatedAt: daysAgo(3),
  },

  // --- additional overdue jobs (10) for severity variety ---
  // Critical: 7+ days overdue
  {
    id: "job-19", orderId: "OD-1044", patientFirstName: "Janet", patientLastName: "Morrison",
    trayNumber: "T-120", phone: "(512) 555-3001", jobType: "glasses", status: "ordered",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(15), customColumnValues: { frame_description: "Tiffany TF2109HB", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: "Lab not responding to follow-ups",
    createdAt: daysAgo(16), updatedAt: daysAgo(15),
  },
  {
    id: "job-20", orderId: "OD-1045", patientFirstName: "Walter", patientLastName: "Brooks",
    trayNumber: "T-121", phone: "(512) 555-3002", jobType: "prescription", status: "ordered",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: daysAgo(17), customColumnValues: { supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: "Safety Rx — patient needs for work Monday",
    createdAt: daysAgo(18), updatedAt: daysAgo(17),
  },
  {
    id: "job-21", orderId: "OD-1046", patientFirstName: "Gloria", patientLastName: "Reyes",
    trayNumber: "T-122", phone: "(512) 555-3003", jobType: "glasses", status: "in_progress",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(25), customColumnValues: { frame_description: "Chanel CH3281", supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: "Bifocal — lab says complex grinding",
    createdAt: daysAgo(28), updatedAt: daysAgo(25),
  },

  // High: 4-6 days overdue
  {
    id: "job-22", orderId: "OD-1047", patientFirstName: "Philip", patientLastName: "Chang",
    trayNumber: "T-123", phone: "(512) 555-3004", jobType: "sunglasses", status: "ordered",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-4",
    statusChangedAt: daysAgo(12), customColumnValues: { frame_description: "Ray-Ban RB3025 Aviator", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(13), updatedAt: daysAgo(12),
  },
  {
    id: "job-23", orderId: "OD-1048", patientFirstName: "Diane", patientLastName: "Keller",
    trayNumber: "T-124", phone: "(512) 555-3005", jobType: "glasses", status: "ordered",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(13), customColumnValues: { frame_description: "Michael Kors MK4030", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: "Patient called twice asking for update",
    createdAt: daysAgo(14), updatedAt: daysAgo(13),
  },
  {
    id: "job-24", orderId: "OD-1049", patientFirstName: "Roy", patientLastName: "Nakamura",
    trayNumber: "T-125", phone: "(512) 555-3006", jobType: "contacts", status: "in_progress",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: daysAgo(19), customColumnValues: { supplier: "CooperVision" },
    isRedoJob: false, originalJobId: null, notes: "Custom toric — extended lead time",
    createdAt: daysAgo(22), updatedAt: daysAgo(19),
  },

  // Medium: 2-3 days overdue
  {
    id: "job-25", orderId: "OD-1050", patientFirstName: "Sandra", patientLastName: "Hoffman",
    trayNumber: "T-126", phone: "(512) 555-3007", jobType: "glasses", status: "ordered",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    statusChangedAt: daysAgo(9), customColumnValues: { frame_description: "Dolce & Gabbana DG3190", supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(10), updatedAt: daysAgo(9),
  },
  {
    id: "job-26", orderId: "OD-1051", patientFirstName: "Craig", patientLastName: "Vasquez",
    trayNumber: "T-127", phone: "(512) 555-3008", jobType: "prescription", status: "ordered",
    orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-4",
    statusChangedAt: daysAgo(10), customColumnValues: { supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: "Computer glasses — blue light filter",
    createdAt: daysAgo(11), updatedAt: daysAgo(10),
  },

  // Low: 1 day overdue
  {
    id: "job-27", orderId: "OD-1052", patientFirstName: "Pamela", patientLastName: "Dunn",
    trayNumber: "T-128", phone: "(512) 555-3009", jobType: "glasses", status: "ordered",
    orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-2",
    statusChangedAt: daysAgo(8), customColumnValues: { frame_description: "Cartier CT0012O", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: null,
    createdAt: daysAgo(9), updatedAt: daysAgo(8),
  },
  {
    id: "job-28", orderId: "OD-1053", patientFirstName: "Victor", patientLastName: "Okonkwo",
    trayNumber: "T-129", phone: "(512) 555-3010", jobType: "glasses", status: "in_progress",
    orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-3",
    statusChangedAt: daysAgo(15), customColumnValues: { frame_description: "Lindberg Spirit", supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: "Rimless mount — extra care needed",
    createdAt: daysAgo(18), updatedAt: daysAgo(15),
  },
];

// ── Archived Jobs (8) ────────────────────────────────────
export const DEMO_ARCHIVED_JOBS: DemoArchivedJob[] = [
  {
    id: "archived-01", orderId: "OD-1001", patientFirstName: "George", patientLastName: "Adams",
    trayNumber: "T-080", phone: "(512) 555-2001", jobType: "glasses", finalStatus: "completed",
    previousStatus: "ready_for_pickup", orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    originalCreatedAt: daysAgo(60), archivedAt: daysAgo(45),
    customColumnValues: { frame_description: "Oakley Pitchman R", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: null,
  },
  {
    id: "archived-02", orderId: "OD-1005", patientFirstName: "Karen", patientLastName: "Lee",
    trayNumber: "T-084", phone: "(512) 555-2002", jobType: "contacts", finalStatus: "completed",
    previousStatus: "ready_for_pickup", orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-3",
    originalCreatedAt: daysAgo(55), archivedAt: daysAgo(42),
    customColumnValues: { supplier: "Alcon" },
    isRedoJob: false, originalJobId: null, notes: null,
  },
  {
    id: "archived-03", orderId: "OD-1008", patientFirstName: "Laura", patientLastName: "Mitchell",
    trayNumber: "T-087", phone: "(512) 555-1630", jobType: "glasses", finalStatus: "completed",
    previousStatus: "ready_for_pickup", orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-1",
    originalCreatedAt: daysAgo(50), archivedAt: daysAgo(35),
    customColumnValues: { frame_description: "Prada VPR 16MV", supplier: "Zeiss" },
    isRedoJob: false, originalJobId: null, notes: "Original order — PD was wrong, redo ordered",
  },
  {
    id: "archived-04", orderId: "OD-1010", patientFirstName: "Frank", patientLastName: "Zhao",
    trayNumber: "T-089", phone: "(512) 555-2004", jobType: "prescription", finalStatus: "completed",
    previousStatus: "ready_for_pickup", orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-2",
    originalCreatedAt: daysAgo(45), archivedAt: daysAgo(30),
    customColumnValues: { supplier: "Essilor" },
    isRedoJob: false, originalJobId: null, notes: null,
  },
  {
    id: "archived-05", orderId: "OD-1012", patientFirstName: "Megan", patientLastName: "Cooper",
    trayNumber: "T-091", phone: "(512) 555-2005", jobType: "glasses", finalStatus: "cancelled",
    previousStatus: "ordered", orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-4",
    originalCreatedAt: daysAgo(40), archivedAt: daysAgo(32),
    customColumnValues: { frame_description: "Versace VE3186" },
    isRedoJob: false, originalJobId: null, notes: "Insurance denied — patient cancelled",
  },
  {
    id: "archived-06", orderId: "OD-1015", patientFirstName: "Robert", patientLastName: "Singh",
    trayNumber: "T-094", phone: "(512) 555-2006", jobType: "sunglasses", finalStatus: "completed",
    previousStatus: "ready_for_pickup", orderDestination: "premium_optics", officeId: OFFICE_ID, createdBy: "user-3",
    originalCreatedAt: daysAgo(35), archivedAt: daysAgo(22),
    customColumnValues: { frame_description: "Persol PO3019S", supplier: "Hoya" },
    isRedoJob: false, originalJobId: null, notes: null,
  },
  {
    id: "archived-07", orderId: "OD-1018", patientFirstName: "Diana", patientLastName: "Morales",
    trayNumber: "T-097", phone: "(512) 555-2007", jobType: "contacts", finalStatus: "completed",
    previousStatus: "ready_for_pickup", orderDestination: "eyetech_labs", officeId: OFFICE_ID, createdBy: "user-1",
    originalCreatedAt: daysAgo(28), archivedAt: daysAgo(15),
    customColumnValues: { supplier: "CooperVision" },
    isRedoJob: false, originalJobId: null, notes: null,
  },
  {
    id: "archived-08", orderId: "OD-1020", patientFirstName: "Alex", patientLastName: "Turner",
    trayNumber: "T-099", phone: "(512) 555-2008", jobType: "glasses", finalStatus: "cancelled",
    previousStatus: "in_progress", orderDestination: "vision_lab", officeId: OFFICE_ID, createdBy: "user-2",
    originalCreatedAt: daysAgo(25), archivedAt: daysAgo(18),
    customColumnValues: { frame_description: "Burberry BE2150" },
    isRedoJob: false, originalJobId: null, notes: "Frame discontinued — patient chose different style",
  },
];

// ── Comments (~18) ───────────────────────────────────────
export const DEMO_COMMENTS: DemoComment[] = [
  // job-03 (Rachel Thompson — overdue ordered)
  { id: "c-01", jobId: "job-03", authorId: "user-2", content: "Called Vision Lab for ETA — they said 2 more business days.", isOverdueComment: false, createdAt: daysAgo(7) },
  { id: "c-02", jobId: "job-03", authorId: "user-1", content: "Mom phoned asking about all three Thompson orders. Told her Rachel's glasses Thursday, David's contacts already arrived, Kevin's sunglasses ready for pickup.", isOverdueComment: false, createdAt: daysAgo(5) },
  { id: "c-03", jobId: "job-03", authorId: "user-3", content: "Still no update from Vision Lab on Rachel's frames. Following up again tomorrow.", isOverdueComment: false, createdAt: daysAgo(2) },

  // job-04 (David Thompson — ordered, linked)
  { id: "c-thompson-david-1", jobId: "job-04", authorId: "user-3", content: "First contact lens trial for David — small order, single box. EyeTech says 3 business days.", isOverdueComment: false, createdAt: daysAgo(5) },
  { id: "c-thompson-david-2", jobId: "job-04", authorId: "user-1", content: "Mom asked about timing — confirmed she can pick up everything together with Kevin's sunglasses.", isOverdueComment: false, createdAt: daysAgo(3) },

  // job-05 (Kevin Thompson — ordered, linked)
  { id: "c-thompson-kevin-1", jobId: "job-05", authorId: "user-3", content: "Kevin's polarized Maui Jims received from Premium Optics. Frames look great. Holding for family pickup per mom's request.", isOverdueComment: false, createdAt: daysAgo(2) },

  // job-06 (Linda Garcia — overdue in_progress)
  { id: "c-04", jobId: "job-06", authorId: "user-2", content: "Progressive lenses taking longer than usual. Lab says complex Rx.", isOverdueComment: false, createdAt: daysAgo(14) },
  { id: "c-05", jobId: "job-06", authorId: "user-1", content: "Called patient to let her know about the delay. She's fine waiting.", isOverdueComment: false, createdAt: daysAgo(10) },
  { id: "c-06", jobId: "job-06", authorId: "user-3", content: "Lab shipped today! Should arrive by end of week.", isOverdueComment: false, createdAt: daysAgo(3) },

  // job-07 (Jason Nguyen — in_progress)
  { id: "c-07", jobId: "job-07", authorId: "user-3", content: "Safety glasses need ANSI Z87.1 certification sticker. Confirmed with EyeTech.", isOverdueComment: false, createdAt: daysAgo(6) },

  // job-10 (Susan Baker — quality_check)
  { id: "c-08", jobId: "job-10", authorId: "user-4", content: "Lenses look good. Checking frame alignment before calling patient.", isOverdueComment: false, createdAt: daysAgo(1) },

  // job-11 (Omar Hassan — quality_check)
  { id: "c-09", jobId: "job-11", authorId: "user-4", content: "Polarized progressive — double checking PD measurement against chart.", isOverdueComment: false, createdAt: hoursAgo(16) },
  { id: "c-10", jobId: "job-11", authorId: "user-2", content: "PD looks correct. Approved for pickup.", isOverdueComment: false, createdAt: hoursAgo(12) },

  // job-13 (Tom Rivera — ready_for_pickup)
  { id: "c-11", jobId: "job-13", authorId: "user-1", content: "Patient called — will pick up after 3pm today.", isOverdueComment: false, createdAt: hoursAgo(4) },

  // job-14 (Helen Wright — ready_for_pickup)
  { id: "c-12", jobId: "job-14", authorId: "user-3", content: "Left voicemail for patient. Glasses have been ready for 2 days.", isOverdueComment: false, createdAt: daysAgo(1) },
  { id: "c-13", jobId: "job-14", authorId: "user-1", content: "Patient confirmed she'll come in Saturday morning.", isOverdueComment: false, createdAt: hoursAgo(20) },

  // job-18 (Laura Mitchell — redo)
  { id: "c-14", jobId: "job-18", authorId: "user-1", content: "Redo ordered. Original had incorrect PD — lab confirmed they'll rush it.", isOverdueComment: false, createdAt: daysAgo(3) },
  { id: "c-15", jobId: "job-18", authorId: "user-2", content: "Lab says 5 business days for the redo. Faster than usual.", isOverdueComment: false, createdAt: daysAgo(2) },

  // job-08 (Anika Patel — in_progress)
  { id: "c-16", jobId: "job-08", authorId: "user-1", content: "Premium Optics confirmed the Tom Ford frame is in stock.", isOverdueComment: false, createdAt: daysAgo(5) },

  // job-01 (Emily Chen — just created)
  { id: "c-17", jobId: "job-01", authorId: "user-3", content: "Patient wants thinnest lens option. Entered 1.74 index on the lab order.", isOverdueComment: false, createdAt: hoursAgo(2) },

  // job-15 (Brian Kim — completed)
  { id: "c-18", jobId: "job-15", authorId: "user-4", content: "Patient picked up and was happy with the fit. No adjustments needed.", isOverdueComment: false, createdAt: hoursAgo(8) },

  // Comments on critical overdue jobs
  { id: "c-19", jobId: "job-19", authorId: "user-2", content: "Called Vision Lab 3 times. They keep saying 'next week.'", isOverdueComment: false, createdAt: daysAgo(8) },
  { id: "c-20", jobId: "job-19", authorId: "user-1", content: "Escalating to lab manager. This is unacceptable.", isOverdueComment: false, createdAt: daysAgo(4) },
  { id: "c-21", jobId: "job-20", authorId: "user-3", content: "Patient needs these for work. Called EyeTech — they're backed up.", isOverdueComment: false, createdAt: daysAgo(10) },
  { id: "c-22", jobId: "job-21", authorId: "user-1", content: "Premium Optics says the bifocal grind is taking extra time on this Rx.", isOverdueComment: false, createdAt: daysAgo(15) },
  { id: "c-23", jobId: "job-23", authorId: "user-2", content: "Patient called twice this week. Getting frustrated.", isOverdueComment: false, createdAt: daysAgo(5) },
];

// ── Status History ───────────────────────────────────────
export const DEMO_STATUS_HISTORY: DemoStatusHistory[] = [
  // job-01 (just created)
  { id: "h-01", jobId: "job-01", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: hoursAgo(3) },

  // job-02 (just created)
  { id: "h-02", jobId: "job-02", oldStatus: null, newStatus: "job_created", changedBy: "user-4", changedAt: hoursAgo(1) },

  // job-03 (overdue ordered)
  { id: "h-03", jobId: "job-03", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(11) },
  { id: "h-04", jobId: "job-03", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(10) },

  // job-04 (ordered)
  { id: "h-05", jobId: "job-04", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(6) },
  { id: "h-06", jobId: "job-04", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(5) },

  // job-05 (ordered)
  { id: "h-07", jobId: "job-05", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(5) },
  { id: "h-08", jobId: "job-05", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(4) },

  // job-06 (overdue in_progress)
  { id: "h-09", jobId: "job-06", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(21) },
  { id: "h-10", jobId: "job-06", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(20) },
  { id: "h-11", jobId: "job-06", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(18) },

  // job-07 (in_progress)
  { id: "h-12", jobId: "job-07", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(10) },
  { id: "h-13", jobId: "job-07", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(9) },
  { id: "h-14", jobId: "job-07", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(8) },

  // job-08 (in_progress)
  { id: "h-15", jobId: "job-08", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(8) },
  { id: "h-16", jobId: "job-08", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(7) },
  { id: "h-17", jobId: "job-08", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(6) },

  // job-09 (in_progress)
  { id: "h-18", jobId: "job-09", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(7) },
  { id: "h-19", jobId: "job-09", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(6) },
  { id: "h-20", jobId: "job-09", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-1", changedAt: daysAgo(5) },

  // job-10 (quality_check)
  { id: "h-21", jobId: "job-10", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(12) },
  { id: "h-22", jobId: "job-10", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(11) },
  { id: "h-23", jobId: "job-10", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(5) },
  { id: "h-24", jobId: "job-10", oldStatus: "in_progress", newStatus: "quality_check", changedBy: "user-4", changedAt: daysAgo(1) },

  // job-11 (quality_check)
  { id: "h-25", jobId: "job-11", oldStatus: null, newStatus: "job_created", changedBy: "user-4", changedAt: daysAgo(9) },
  { id: "h-26", jobId: "job-11", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-4", changedAt: daysAgo(8) },
  { id: "h-27", jobId: "job-11", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(4) },
  { id: "h-28", jobId: "job-11", oldStatus: "in_progress", newStatus: "quality_check", changedBy: "user-4", changedAt: hoursAgo(18) },

  // job-12 (quality_check)
  { id: "h-29", jobId: "job-12", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(7) },
  { id: "h-30", jobId: "job-12", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(6) },
  { id: "h-31", jobId: "job-12", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(3) },
  { id: "h-32", jobId: "job-12", oldStatus: "in_progress", newStatus: "quality_check", changedBy: "user-3", changedAt: hoursAgo(6) },

  // job-13 (ready_for_pickup)
  { id: "h-33", jobId: "job-13", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(14) },
  { id: "h-34", jobId: "job-13", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(13) },
  { id: "h-35", jobId: "job-13", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(7) },
  { id: "h-36", jobId: "job-13", oldStatus: "in_progress", newStatus: "quality_check", changedBy: "user-4", changedAt: daysAgo(2) },
  { id: "h-37", jobId: "job-13", oldStatus: "quality_check", newStatus: "ready_for_pickup", changedBy: "user-1", changedAt: hoursAgo(4) },

  // job-14 (ready_for_pickup)
  { id: "h-38", jobId: "job-14", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(16) },
  { id: "h-39", jobId: "job-14", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(15) },
  { id: "h-40", jobId: "job-14", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(8) },
  { id: "h-41", jobId: "job-14", oldStatus: "in_progress", newStatus: "quality_check", changedBy: "user-4", changedAt: daysAgo(4) },
  { id: "h-42", jobId: "job-14", oldStatus: "quality_check", newStatus: "ready_for_pickup", changedBy: "user-1", changedAt: daysAgo(2) },

  // job-15 (completed)
  { id: "h-43", jobId: "job-15", oldStatus: null, newStatus: "job_created", changedBy: "user-4", changedAt: daysAgo(10) },
  { id: "h-44", jobId: "job-15", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-4", changedAt: daysAgo(9) },
  { id: "h-45", jobId: "job-15", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(5) },
  { id: "h-46", jobId: "job-15", oldStatus: "in_progress", newStatus: "ready_for_pickup", changedBy: "user-4", changedAt: daysAgo(1) },
  { id: "h-47", jobId: "job-15", oldStatus: "ready_for_pickup", newStatus: "completed", changedBy: "user-4", changedAt: hoursAgo(8) },

  // job-16 (completed)
  { id: "h-48", jobId: "job-16", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(13) },
  { id: "h-49", jobId: "job-16", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(12) },
  { id: "h-50", jobId: "job-16", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(6) },
  { id: "h-51", jobId: "job-16", oldStatus: "in_progress", newStatus: "ready_for_pickup", changedBy: "user-3", changedAt: daysAgo(2) },
  { id: "h-52", jobId: "job-16", oldStatus: "ready_for_pickup", newStatus: "completed", changedBy: "user-1", changedAt: daysAgo(1) },

  // job-17 (cancelled)
  { id: "h-53", jobId: "job-17", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(8) },
  { id: "h-54", jobId: "job-17", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(7) },
  { id: "h-55", jobId: "job-17", oldStatus: "ordered", newStatus: "cancelled", changedBy: "user-2", changedAt: daysAgo(2) },

  // job-18 (redo — ordered)
  { id: "h-56", jobId: "job-18", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(3) },
  { id: "h-57", jobId: "job-18", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(3) },

  // Additional overdue jobs history
  { id: "h-58", jobId: "job-19", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(16) },
  { id: "h-59", jobId: "job-19", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(15) },

  { id: "h-60", jobId: "job-20", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(18) },
  { id: "h-61", jobId: "job-20", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(17) },

  { id: "h-62", jobId: "job-21", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(28) },
  { id: "h-63", jobId: "job-21", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(27) },
  { id: "h-64", jobId: "job-21", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(25) },

  { id: "h-65", jobId: "job-22", oldStatus: null, newStatus: "job_created", changedBy: "user-4", changedAt: daysAgo(13) },
  { id: "h-66", jobId: "job-22", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-4", changedAt: daysAgo(12) },

  { id: "h-67", jobId: "job-23", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(14) },
  { id: "h-68", jobId: "job-23", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(13) },

  { id: "h-69", jobId: "job-24", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(22) },
  { id: "h-70", jobId: "job-24", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(21) },
  { id: "h-71", jobId: "job-24", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(19) },

  { id: "h-72", jobId: "job-25", oldStatus: null, newStatus: "job_created", changedBy: "user-1", changedAt: daysAgo(10) },
  { id: "h-73", jobId: "job-25", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-1", changedAt: daysAgo(9) },

  { id: "h-74", jobId: "job-26", oldStatus: null, newStatus: "job_created", changedBy: "user-4", changedAt: daysAgo(11) },
  { id: "h-75", jobId: "job-26", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-4", changedAt: daysAgo(10) },

  { id: "h-76", jobId: "job-27", oldStatus: null, newStatus: "job_created", changedBy: "user-2", changedAt: daysAgo(9) },
  { id: "h-77", jobId: "job-27", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-2", changedAt: daysAgo(8) },

  { id: "h-78", jobId: "job-28", oldStatus: null, newStatus: "job_created", changedBy: "user-3", changedAt: daysAgo(18) },
  { id: "h-79", jobId: "job-28", oldStatus: "job_created", newStatus: "ordered", changedBy: "user-3", changedAt: daysAgo(17) },
  { id: "h-80", jobId: "job-28", oldStatus: "ordered", newStatus: "in_progress", changedBy: "user-2", changedAt: daysAgo(15) },
];

// ── Notification Rules (2) ───────────────────────────────
export const DEMO_NOTIFICATION_RULES: DemoNotificationRule[] = [
  {
    id: "rule-01", officeId: OFFICE_ID, status: "ordered", maxDays: 7, enabled: true,
    smsEnabled: false, smsTemplate: "", notifyRoles: ["owner", "manager"],
    createdAt: daysAgo(90),
  },
  {
    id: "rule-02", officeId: OFFICE_ID, status: "in_progress", maxDays: 14, enabled: true,
    smsEnabled: false, smsTemplate: "", notifyRoles: ["owner", "manager", "staff"],
    createdAt: daysAgo(90),
  },
];

// ── Flagged / Important Jobs (3) ─────────────────────────
export const DEMO_FLAGS: DemoJobFlag[] = [
  {
    id: "flag-01", jobId: "job-03", userId: "user-1",
    importantNote: "Patient traveling next week \u2014 needs rush",
    importantNoteUpdatedAt: daysAgo(5), createdAt: daysAgo(7),
  },
  {
    id: "flag-02", jobId: "job-08", userId: "user-1",
    importantNote: "Insurance pre-auth pending \u2014 hold shipment until confirmed",
    importantNoteUpdatedAt: daysAgo(4), createdAt: daysAgo(6),
  },
  {
    id: "flag-03", jobId: "job-14", userId: "user-2",
    importantNote: "VIP patient \u2014 doctor requested personal call when ready",
    importantNoteUpdatedAt: daysAgo(3), createdAt: daysAgo(3),
  },
];

// ── Linked Job Groups (2) ────────────────────────────────
export const DEMO_LINKED_GROUPS: DemoLinkedGroup[] = [
  { id: "group-01", jobIds: ["job-03", "job-04", "job-05"] }, // Thompson Family
  { id: "group-02", jobIds: ["job-08", "job-09"] },           // Patel Couple
];
