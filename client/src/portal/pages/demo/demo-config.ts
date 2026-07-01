// ponytail: single booking constant. Swap for the real scheduling link
// (cal.com / Calendly) when the founder provides it — this is the only
// place the URL lives.
export const BOOK_DEMO_URL = "https://cal.com/otto/demo";

export type DemoClipKey = "tracking" | "order_sheets" | "analytics";

// Drop a 60–90s clip URL here when produced. null → the teaser shows the
// "book a demo" CTA instead of a video, so launch never blocks on video.
export const DEMO_CLIPS: Record<DemoClipKey, string | null> = {
  tracking: null,
  order_sheets: null,
  analytics: null,
};
