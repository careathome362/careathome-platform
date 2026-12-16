import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import Anthropic from "@anthropic-ai/sdk";
import {
  aiSummaryEnabled,
  deidentifiedVisits,
  writeAiSummary,
} from "../../src/modules/reports/ai-summary";
import type { RecordEntry } from "../../src/modules/care/types";

const record = (extra: Partial<RecordEntry> = {}): RecordEntry => ({
  id: "11111111-1111-1111-1111-111111111111",
  booking_id: "22222222-2222-2222-2222-222222222222",
  patient_id: "33333333-3333-3333-3333-333333333333",
  provider_id: "44444444-4444-4444-4444-444444444444",
  service_id: "55555555-5555-5555-5555-555555555555",
  visit_at: "2026-12-05T05:00:00Z",
  observations: "Walked 20 metres with a frame.",
  patient_report: "Less pain at night.",
  notes: "",
  mobility_minutes: 15,
  author_name: "Nurse Ayesha Khan",
  created_at: "2026-12-05T06:00:00Z",
  ...extra,
});
const fake = (create: (...args: unknown[]) => unknown) =>
  ({ beta: { messages: { create: vi.fn(create) } } }) as unknown as Anthropic;
const period = { from: "2026-12-01", to: "2026-12-08" };

describe("AI summary (FR-056 – FR-063, NFR-008)", () => {
  it("is off unless switched on with a key", () => {
    expect(aiSummaryEnabled({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(
      aiSummaryEnabled({
        CARE_SUMMARY_ADAPTER: "claude",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      aiSummaryEnabled({
        CARE_SUMMARY_ADAPTER: "claude",
        ANTHROPIC_API_KEY: "k",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(true);
  });

  it("sends visit text only: no names, ids or record metadata", () => {
    const text = deidentifiedVisits([record()], "Asia/Karachi");
    expect(text).toContain("Visit 1 — 2026-12-05");
    expect(text).toContain("Professional's observations: Walked 20 metres");
    expect(text).toContain("Patient-reported: Less pain at night.");
    expect(text).not.toContain("Ayesha");
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it("returns the model's text", async () => {
    const client = fake(async () => ({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: "Over one visit (Visit 1) the professional observed walking with a frame.",
        },
      ],
    }));
    await expect(
      writeAiSummary([record()], period, "Asia/Karachi", client),
    ).resolves.toEqual({
      ok: true,
      text: "Over one visit (Visit 1) the professional observed walking with a frame.",
    });
  });

  it("never throws: refusals, empty answers, timeouts and network errors keep the template summary", async () => {
    const refusal = fake(async () => ({ stop_reason: "refusal", content: [] }));
    expect(await writeAiSummary([record()], period, "UTC", refusal)).toEqual({
      ok: false,
      reason: "declined",
    });
    const empty = fake(async () => ({
      stop_reason: "end_turn",
      content: [{ type: "text", text: " " }],
    }));
    expect(await writeAiSummary([record()], period, "UTC", empty)).toEqual({
      ok: false,
      reason: "empty",
    });
    const timeout = fake(async () => {
      throw new Anthropic.APIConnectionTimeoutError();
    });
    expect(await writeAiSummary([record()], period, "UTC", timeout)).toEqual({
      ok: false,
      reason: "timeout",
    });
    const broken = fake(async () => {
      throw new Error("socket closed");
    });
    expect(await writeAiSummary([record()], period, "UTC", broken)).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(await writeAiSummary([], period, "UTC", broken)).toEqual({
      ok: false,
      reason: "no records",
    });
  });
});
