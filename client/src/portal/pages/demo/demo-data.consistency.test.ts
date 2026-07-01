import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_STATUS_COLORS,
  DEFAULT_DESTINATION_COLORS,
} from "@/lib/default-colors";
import {
  DEMO_JOBS,
  DEMO_ARCHIVED_JOBS,
  DEMO_COMMENTS,
} from "@/portal/pages/demo/demo-data";

const STALE_LABELS = [
  "In Progress",
  "Completed",
  "Job Created",
  "Vision Lab",
  "EyeTech Labs",
  "Premium Optics",
];

test("every job status id resolves to a default status", () => {
  const ids = new Set(DEFAULT_STATUS_COLORS.map((s) => s.id));
  for (const j of DEMO_JOBS) {
    assert.ok(ids.has(j.status), `job ${j.id} has unknown status "${j.status}"`);
  }
  for (const a of DEMO_ARCHIVED_JOBS) {
    assert.ok(ids.has(a.finalStatus), `archived ${a.id} finalStatus "${a.finalStatus}"`);
    if (a.previousStatus) {
      assert.ok(ids.has(a.previousStatus), `archived ${a.id} previousStatus "${a.previousStatus}"`);
    }
  }
});

test("every order destination id resolves to a default destination", () => {
  const ids = new Set(DEFAULT_DESTINATION_COLORS.map((d) => d.id));
  for (const j of DEMO_JOBS) {
    assert.ok(ids.has(j.orderDestination), `job ${j.id} destination "${j.orderDestination}"`);
  }
  for (const a of DEMO_ARCHIVED_JOBS) {
    assert.ok(ids.has(a.orderDestination), `archived ${a.id} destination "${a.orderDestination}"`);
  }
});

test("default pipeline uses optical-lab vocabulary and includes Delayed", () => {
  const labels = DEFAULT_STATUS_COLORS.map((s) => s.label);
  assert.ok(labels.includes("Lab Processing"), "expected 'Lab Processing'");
  assert.ok(labels.includes("Dispensed"), "expected 'Dispensed'");
  assert.ok(labels.includes("Delayed"), "expected 'Delayed'");
});

test("no stale vocabulary remains in default labels", () => {
  const labels = [
    ...DEFAULT_STATUS_COLORS.map((s) => s.label),
    ...DEFAULT_DESTINATION_COLORS.map((d) => d.label),
  ];
  for (const stale of STALE_LABELS) {
    assert.ok(!labels.includes(stale), `stale label still present: "${stale}"`);
  }
});

test("no stale lab names remain in demo comment text", () => {
  const staleInText = ["Vision Lab", "EyeTech", "Premium Optics"];
  for (const c of DEMO_COMMENTS) {
    for (const s of staleInText) {
      assert.ok(!c.content.includes(s), `comment ${c.id} still names "${s}"`);
    }
  }
});
