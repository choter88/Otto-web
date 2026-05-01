// Mirrors: otto-job-tracker/client/src/lib/lifecycle.ts
// Pure helpers for the LifecycleTrack component.

export type StatusItem = {
  id: string;
  label: string;
  color?: string;
  hsl?: string;
  order?: number;
};

export const MAX_SEGMENTS_BEFORE_METER = 8;
export const CANCELLED_STATUS_ID = "cancelled";

export function buildTrackStatuses(allStatuses: StatusItem[]): StatusItem[] {
  if (!Array.isArray(allStatuses)) return [];
  const filtered = allStatuses.filter((s) => s && s.id !== CANCELLED_STATUS_ID);
  return filtered
    .map((s, idx) => ({ ...s, _idx: idx }))
    .sort((a, b) => {
      const ao = typeof a.order === "number" ? a.order : a._idx;
      const bo = typeof b.order === "number" ? b.order : b._idx;
      return ao - bo;
    })
    .map(({ _idx: _, ...rest }) => rest as StatusItem);
}

export function getStepIndex(track: StatusItem[], statusId: string): number {
  if (statusId === CANCELLED_STATUS_ID) return -1;
  return track.findIndex((s) => s.id === statusId);
}

export type LifecycleVariant = "segments" | "meter";

export function chooseVariant(track: StatusItem[], availableWidthPx?: number): LifecycleVariant {
  if (track.length > MAX_SEGMENTS_BEFORE_METER) return "meter";
  if (typeof availableWidthPx === "number") {
    const minSegmentSpace = track.length * 14 + (track.length - 1) * 4 + 12;
    if (availableWidthPx < minSegmentSpace) return "meter";
  }
  return "segments";
}

export function progressFraction(track: StatusItem[], statusId: string): number {
  if (statusId === CANCELLED_STATUS_ID) return 0;
  const idx = getStepIndex(track, statusId);
  if (idx < 0) return 0;
  if (track.length <= 1) return idx >= 0 ? 1 : 0;
  return idx / (track.length - 1);
}

export function isCancelled(statusId: string): boolean {
  return statusId === CANCELLED_STATUS_ID;
}
