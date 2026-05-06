/**
 * Demo scenarios — narrative pairs (without Otto / with Otto) tied to specific
 * jobs in the demo seed data. Activating a scenario drives the demo state to
 * show the relevant patient, tab, and detail-sheet view.
 *
 * Copy is grounded in real customer feedback: the moments that actually
 * came up when paying users were asked "what would you lose if Otto went
 * away tomorrow." Order is by customer-stated impact, highest first.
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
    id: "scenario-on-hold",
    number: "01",
    title: "\"Where's my order?\" — answered in seconds",
    blurb: "The phone call you used to dread.",
    feature: "Instant lookup",
    withoutOtto:
      "Patient on hold while you walk to the lab, dig through trays, then call the supplier to ask. Repeat for every status call. Staff crowd the lab looking for the same notes.",
    withOtto:
      "Anyone in the office types the patient's name and sees status, last update, and every comment — without leaving their chair. Answer the patient before they finish their question.",
    cta: {
      label: "Show me in the demo",
      activeTab: "all",
      jobId: "job-08",
      detailTab: "overview",
      highlightedJobIds: ["job-08"],
    },
  },
  {
    id: "scenario-backorder",
    number: "02",
    title: "The order that didn't slip through the cracks",
    blurb: "A backorder catches itself — before the patient calls.",
    feature: "Overdue alerts + shared notes",
    withoutOtto:
      "An order sits at the lab too long. Nobody notices until the patient calls — frustrated, considering switching practices. No record of follow-up, no notes from prior calls.",
    withOtto:
      "Otto flags it automatically the day it goes overdue. You call the lab same-day, log the real ETA in comments, and reach out to the patient before they reach you. Every step stays in one thread.",
    cta: {
      label: "Show me in the demo",
      activeTab: "overdue",
      jobId: "job-06",
      detailTab: "comments",
      highlightedJobIds: ["job-06"],
    },
  },
  {
    id: "scenario-direct-ship",
    number: "03",
    title: "Direct-to-patient orders, off the spreadsheet",
    blurb: "Retire the shared Excel — and let a remote manager actually help.",
    feature: "Shared visibility + remote workflow",
    withoutOtto:
      "Direct-ship orders live on an Excel sheet that only some staff can edit. Errors happen, status drifts, the work-from-home manager has to call in to know what's been ordered.",
    withOtto:
      "Front-desk creates the order in Otto the moment they sell it. The remote manager sees it, places it with the supplier, and updates status — no phone call needed. Anyone in the office can answer \"is this in yet?\" in seconds.",
    cta: {
      label: "Show me in the demo",
      activeTab: "all",
      jobId: "job-02",
      detailTab: "overview",
      highlightedJobIds: ["job-02"],
    },
  },
  {
    id: "scenario-family",
    number: "04",
    title: "Three orders, one family, one phone call",
    blurb: "Mom calls about her three kids. No transfer dance.",
    feature: "Linked orders",
    withoutOtto:
      "Each kid's order is a separate hold and a trip to the lab. By the third hold, mom is annoyed.",
    withOtto:
      "Otto links the family's orders. One search shows all three with current status and pickup readiness. One call, three answers, zero holds.",
    cta: {
      label: "Show me in the demo",
      activeTab: "all",
      jobId: "job-03",
      detailTab: "related",
      highlightedJobIds: ["job-03", "job-04", "job-05"],
    },
  },
  {
    id: "scenario-vip",
    number: "05",
    title: "VIP patient, no surprises",
    blurb: "Even the new staffer knows the doctor's friend gets a personal call.",
    feature: "Starring + shared notes",
    withoutOtto:
      "New staffer doesn't know Helen is the doctor's longtime friend. Helen gets a generic \"come pick them up.\" Doctor finds out next week. Awkward.",
    withOtto:
      "Helen's order is starred with a note: \"VIP — doctor wants personal call.\" Anyone opening her job sees it instantly, calls warmly, and logs the conversation for next time.",
    cta: {
      label: "Show me in the demo",
      activeTab: "important",
      jobId: "job-14",
      detailTab: "overview",
      highlightedJobIds: ["job-14"],
    },
  },
];
