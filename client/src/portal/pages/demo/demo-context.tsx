/**
 * Demo data context — provides session-local state + mutations via useReducer.
 * Replaces useAuth + React Query in the real app.
 */
import { createContext, useContext, useReducer, useMemo, type ReactNode } from "react";
import type {
  DemoJob,
  DemoArchivedJob,
  DemoComment,
  DemoStatusHistory,
  DemoNotificationRule,
  DemoJobFlag,
  DemoUser,
  DemoOfficeSettings,
  DemoLinkedGroup,
} from "./demo-types";
import {
  DEMO_USERS,
  DEMO_OFFICE_SETTINGS,
  DEMO_JOBS,
  DEMO_ARCHIVED_JOBS,
  DEMO_COMMENTS,
  DEMO_STATUS_HISTORY,
  DEMO_NOTIFICATION_RULES,
  DEMO_FLAGS,
  DEMO_LINKED_GROUPS,
} from "./demo-data";

// ── State ────────────────────────────────────────────────

interface DemoState {
  jobs: DemoJob[];
  archivedJobs: DemoArchivedJob[];
  comments: DemoComment[];
  statusHistory: DemoStatusHistory[];
  notificationRules: DemoNotificationRule[];
  flags: DemoJobFlag[];
  linkedGroups: DemoLinkedGroup[];
  users: DemoUser[];
  officeSettings: DemoOfficeSettings;
  currentUser: DemoUser;
  activeTab: string;
  selectedJobId: string | null;
  selectedJobDetailTab: string;
  activeScenarioId: string | null;
  highlightedJobIds: string[];
}

const initialState: DemoState = {
  jobs: DEMO_JOBS,
  archivedJobs: DEMO_ARCHIVED_JOBS,
  comments: DEMO_COMMENTS,
  statusHistory: DEMO_STATUS_HISTORY,
  notificationRules: DEMO_NOTIFICATION_RULES,
  flags: DEMO_FLAGS,
  linkedGroups: DEMO_LINKED_GROUPS,
  users: DEMO_USERS,
  officeSettings: DEMO_OFFICE_SETTINGS,
  currentUser: DEMO_USERS[0], // Sarah Mitchell (Owner)
  activeTab: "all",
  selectedJobId: null,
  selectedJobDetailTab: "overview",
  activeScenarioId: null,
  highlightedJobIds: [],
};

// ── Actions ──────────────────────────────────────────────

type DemoAction =
  | { type: "SET_ACTIVE_TAB"; tab: string }
  | { type: "SET_SELECTED_JOB"; jobId: string | null; detailTab?: string }
  | { type: "SET_SELECTED_JOB_DETAIL_TAB"; tab: string }
  | { type: "UPDATE_JOB_STATUS"; jobId: string; newStatus: string }
  | { type: "UPDATE_CUSTOM_COLUMN"; jobId: string; columnId: string; value: any }
  | { type: "ADD_COMMENT"; jobId: string; content: string }
  | { type: "TOGGLE_FLAG"; jobId: string; note?: string }
  | { type: "UPDATE_FLAG_NOTE"; jobId: string; note: string }
  | { type: "ADD_CUSTOM_STATUS"; item: { id: string; label: string; color: string; hsl: string; order: number } }
  | { type: "ADD_CUSTOM_JOB_TYPE"; item: { id: string; label: string; color: string; hsl: string; order: number } }
  | { type: "ADD_CUSTOM_DESTINATION"; item: { id: string; label: string; color: string; hsl: string; order: number } }
  | { type: "ADD_CUSTOM_COLUMN"; column: { id: string; name: string; type: "text" | "select" | "number" | "date"; options?: string[] } }
  | { type: "LINK_JOBS"; jobIds: string[] }
  | { type: "CREATE_JOB"; job: import("./demo-types").DemoJob }
  | {
      type: "ACTIVATE_SCENARIO";
      scenarioId: string;
      activeTab: string;
      jobId: string;
      detailTab: string;
      highlightedJobIds: string[];
    }
  | { type: "CLEAR_SCENARIO" };

function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "SET_ACTIVE_TAB":
      return { ...state, activeTab: action.tab };

    case "SET_SELECTED_JOB":
      return {
        ...state,
        selectedJobId: action.jobId,
        selectedJobDetailTab: action.detailTab ?? "overview",
      };

    case "SET_SELECTED_JOB_DETAIL_TAB":
      return { ...state, selectedJobDetailTab: action.tab };

    case "ACTIVATE_SCENARIO":
      return {
        ...state,
        activeScenarioId: action.scenarioId,
        activeTab: action.activeTab,
        selectedJobId: action.jobId,
        selectedJobDetailTab: action.detailTab,
        highlightedJobIds: action.highlightedJobIds,
      };

    case "CLEAR_SCENARIO":
      return { ...state, activeScenarioId: null, highlightedJobIds: [] };

    case "UPDATE_JOB_STATUS": {
      const job = state.jobs.find((j) => j.id === action.jobId);
      if (!job || job.status === action.newStatus) return state;
      const now = Date.now();
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId
            ? { ...j, status: action.newStatus, statusChangedAt: now, updatedAt: now }
            : j,
        ),
        statusHistory: [
          ...state.statusHistory,
          {
            id: `h-demo-${now}`,
            jobId: action.jobId,
            oldStatus: job.status,
            newStatus: action.newStatus,
            changedBy: state.currentUser.id,
            changedAt: now,
          },
        ],
      };
    }

    case "UPDATE_CUSTOM_COLUMN": {
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId
            ? {
                ...j,
                customColumnValues: { ...j.customColumnValues, [action.columnId]: action.value },
                updatedAt: Date.now(),
              }
            : j,
        ),
      };
    }

    case "ADD_COMMENT": {
      const now = Date.now();
      return {
        ...state,
        comments: [
          ...state.comments,
          {
            id: `c-demo-${now}`,
            jobId: action.jobId,
            authorId: state.currentUser.id,
            content: action.content,
            isOverdueComment: false,
            createdAt: now,
          },
        ],
      };
    }

    case "TOGGLE_FLAG": {
      const existing = state.flags.find((f) => f.jobId === action.jobId);
      if (existing) {
        return { ...state, flags: state.flags.filter((f) => f.jobId !== action.jobId) };
      }
      return {
        ...state,
        flags: [
          ...state.flags,
          {
            id: `flag-demo-${Date.now()}`,
            jobId: action.jobId,
            userId: state.currentUser.id,
            importantNote: action.note || "",
            importantNoteUpdatedAt: Date.now(),
            createdAt: Date.now(),
          },
        ],
      };
    }

    case "UPDATE_FLAG_NOTE": {
      return {
        ...state,
        flags: state.flags.map((f) =>
          f.jobId === action.jobId
            ? { ...f, importantNote: action.note, importantNoteUpdatedAt: Date.now() }
            : f,
        ),
      };
    }

    case "ADD_CUSTOM_STATUS": {
      return {
        ...state,
        officeSettings: {
          ...state.officeSettings,
          customStatuses: [...state.officeSettings.customStatuses, action.item],
        },
      };
    }

    case "ADD_CUSTOM_JOB_TYPE": {
      return {
        ...state,
        officeSettings: {
          ...state.officeSettings,
          customJobTypes: [...state.officeSettings.customJobTypes, action.item],
        },
      };
    }

    case "ADD_CUSTOM_DESTINATION": {
      return {
        ...state,
        officeSettings: {
          ...state.officeSettings,
          customOrderDestinations: [...state.officeSettings.customOrderDestinations, action.item],
        },
      };
    }

    case "ADD_CUSTOM_COLUMN": {
      return {
        ...state,
        officeSettings: {
          ...state.officeSettings,
          customColumns: [
            ...state.officeSettings.customColumns,
            {
              ...action.column,
              active: true,
              editableInWorklist: true,
              order: state.officeSettings.customColumns.length + 1,
            },
          ],
        },
      };
    }

    case "CREATE_JOB": {
      return {
        ...state,
        jobs: [action.job, ...state.jobs],
        statusHistory: [
          ...state.statusHistory,
          {
            id: `h-new-${action.job.id}`,
            jobId: action.job.id,
            oldStatus: null,
            newStatus: action.job.status,
            changedBy: state.currentUser.id,
            changedAt: action.job.createdAt,
          },
        ],
      };
    }

    case "LINK_JOBS": {
      if (action.jobIds.length < 2) return state;
      // Check if any selected job is already in a group — merge
      const existingGroup = state.linkedGroups.find((g) =>
        action.jobIds.some((id) => g.jobIds.includes(id)),
      );
      if (existingGroup) {
        const mergedArr = Array.from(new Set(existingGroup.jobIds.concat(action.jobIds)));
        return {
          ...state,
          linkedGroups: state.linkedGroups.map((g) =>
            g.id === existingGroup.id ? { ...g, jobIds: mergedArr } : g,
          ),
        };
      }
      return {
        ...state,
        linkedGroups: [
          ...state.linkedGroups,
          { id: `group-demo-${Date.now()}`, jobIds: action.jobIds },
        ],
      };
    }

    default:
      return state;
  }
}

// ── Context ──────────────────────────────────────────────

interface DemoContextValue extends DemoState {
  dispatch: React.Dispatch<DemoAction>;
  // Computed
  overdueJobs: DemoJob[];
  flaggedJobIds: Set<string>;
  commentCounts: Record<string, number>;
  getJobComments: (jobId: string) => DemoComment[];
  getJobHistory: (jobId: string) => DemoStatusHistory[];
  getJobLinkedGroup: (jobId: string) => DemoLinkedGroup | undefined;
  getUserById: (userId: string) => DemoUser | undefined;
  isJobOverdue: (job: DemoJob) => boolean;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(demoReducer, initialState);

  const notificationRulesMap = useMemo(() => {
    const map: Record<string, DemoNotificationRule> = {};
    for (const rule of state.notificationRules) {
      if (rule.enabled) map[rule.status] = rule;
    }
    return map;
  }, [state.notificationRules]);

  const isJobOverdue = useMemo(() => {
    return (job: DemoJob) => {
      const rule = notificationRulesMap[job.status];
      if (!rule) return false;
      const cutoff = Date.now() - rule.maxDays * 86_400_000;
      return job.statusChangedAt <= cutoff;
    };
  }, [notificationRulesMap]);

  const overdueJobs = useMemo(
    () => state.jobs.filter((j) => isJobOverdue(j)),
    [state.jobs, isJobOverdue],
  );

  const flaggedJobIds = useMemo(
    () => new Set(state.flags.map((f) => f.jobId)),
    [state.flags],
  );

  const commentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of state.comments) {
      counts[c.jobId] = (counts[c.jobId] || 0) + 1;
    }
    return counts;
  }, [state.comments]);

  const getJobComments = useMemo(() => {
    return (jobId: string) =>
      state.comments
        .filter((c) => c.jobId === jobId)
        .sort((a, b) => a.createdAt - b.createdAt);
  }, [state.comments]);

  const getJobHistory = useMemo(() => {
    return (jobId: string) =>
      state.statusHistory
        .filter((h) => h.jobId === jobId)
        .sort((a, b) => a.changedAt - b.changedAt);
  }, [state.statusHistory]);

  const getJobLinkedGroup = useMemo(() => {
    return (jobId: string) => state.linkedGroups.find((g) => g.jobIds.includes(jobId));
  }, [state.linkedGroups]);

  const getUserById = useMemo(() => {
    const map = new Map(state.users.map((u) => [u.id, u]));
    return (userId: string) => map.get(userId);
  }, [state.users]);

  const value: DemoContextValue = {
    ...state,
    dispatch,
    overdueJobs,
    flaggedJobIds,
    commentCounts,
    getJobComments,
    getJobHistory,
    getJobLinkedGroup,
    getUserById,
    isJobOverdue,
  };

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemoContext() {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemoContext must be used within DemoProvider");
  return ctx;
}
