/**
 * Demo scenarios — narrative pairs (without Otto / with Otto) tied to specific
 * jobs in the demo seed data. Activating a scenario drives the demo state to
 * show the relevant patient, tab, and detail-sheet view.
 */

export interface DemoScenario {
  id: string;
  number: string;
  title: string;
  blurb: string;
  feature: string; // tag, e.g. "Linked orders", "Overdue alerts", "Important flags"
  withoutOtto: string;
  withOtto: string;
  cta: {
    label: string;
    activeTab: string; // demo tab to switch to
    jobId: string; // job to open in the detail sheet
    detailTab: "overview" | "comments" | "related";
    highlightedJobIds: string[];
  };
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "scenario-family",
    number: "01",
    title: "The family that came in together",
    blurb: "Mom calls asking about her three kids' orders.",
    feature: "Linked orders",
    withoutOtto:
      "The Thompson family came in together for exams last week. Today, Rachel Thompson's mom calls asking about her daughter's glasses. The optician puts her on hold, runs to the lab to check the tray, comes back. Then mom asks about her son David's contacts — back on hold, back to the lab. Then her other son Kevin's sunglasses — on hold one more time. Three holds, three trips, one frustrated patient.",
    withOtto:
      "Optician opens Otto and searches for Thompson. All three linked orders show up in one view: Rachel's glasses (still at Vision Lab), David's contacts (arrived, comments confirm), Kevin's sunglasses (ready for pickup, already pulled aside). Maria left a comment on David's order yesterday confirming mom wants the full family pickup together. The optician answers all three questions in one call — without putting mom on hold once.",
    cta: {
      label: "Show me in the demo",
      activeTab: "all",
      jobId: "job-03",
      detailTab: "related",
      highlightedJobIds: ["job-03", "job-04", "job-05"],
    },
  },
  {
    id: "scenario-backorder",
    number: "02",
    title: "The backorder that didn't slip",
    blurb: "Lab delays don't surprise anyone — staff or patients.",
    feature: "Overdue alerts + shared notes",
    withoutOtto:
      "Linda Garcia's progressive lenses are running long at Vision Lab. No one notices until day 18 when Linda calls asking why she hasn't heard back. The front desk has no idea, runs to ask the manager, who has to go check with the lab. Meanwhile Linda is on hold for ten minutes, hearing nothing but apologies. By the time anyone can answer her, she's already considering switching practices.",
    withOtto:
      "Otto's overdue rule fires automatically when the order sits in 'In Progress' too long. James calls Vision Lab the same day, gets the real story (complex Rx, extended grind), adds a comment so the whole team can see. He proactively calls Linda — 'we caught a delay, here's what's happening, we'll let you know the moment it ships.' Linda is impressed, not frustrated. When the lab ships three weeks later, the comment thread is already there: every step documented, no surprises.",
    cta: {
      label: "Show me in the demo",
      activeTab: "overdue",
      jobId: "job-06",
      detailTab: "comments",
      highlightedJobIds: ["job-06"],
    },
  },
  {
    id: "scenario-vip",
    number: "03",
    title: "VIP patient, no surprises",
    blurb: "The doctor's friend never gets a generic update.",
    feature: "Important flags + notes",
    withoutOtto:
      "Helen Wright is a longtime patient and a personal friend of the doctor — but the new staff member who picks up her call doesn't know that. She gives Helen a perfunctory 'they're ready, come pick them up whenever' and hangs up. Helen mentions it to the doctor next week. The doctor is unhappy. The new staffer feels terrible. Nobody had told her.",
    withOtto:
      "Helen's order is starred, with a note from James: 'VIP patient — doctor requested personal call when ready.' Even the brand-new staffer sees the star and the note immediately when she opens Helen's job. She personally calls Helen, mentions the doctor wanted to make sure things were perfect, and confirms a Saturday morning pickup. Comments thread shows the voicemail attempt and Helen's confirmation — a complete record any colleague can pick up cold.",
    cta: {
      label: "Show me in the demo",
      activeTab: "important",
      jobId: "job-14",
      detailTab: "overview",
      highlightedJobIds: ["job-14"],
    },
  },
];
