import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { RecordEntry } from "@/modules/care/types";

/**
 * Optional AI-written report summary (SRS v1.1 FR-056 – FR-063, NFR-008, NFR-017).
 *
 * Off unless CARE_SUMMARY_ADAPTER=claude and ANTHROPIC_API_KEY are set: the decision to send care notes to an
 * outside AI service is the client's. Only de-identified text leaves the server: visit number, date, the
 * professional's observations and notes, what the patient reported, mobility minutes and amendments. No
 * names, ids, addresses or contact details. Free text written by people can still contain a name.
 */
export const AI_MODEL = "claude-opus-5-5";
export const AI_ADAPTER = "ai:" + AI_MODEL;
const TIMEOUT_MS = 45_000;

export function aiSummaryEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.CARE_SUMMARY_ADAPTER === "claude" && !!env.ANTHROPIC_API_KEY;
}

type Amendment = { content?: string; reason?: string; created_at?: string };

/** The only text sent to the AI service. */
export function deidentifiedVisits(
  records: RecordEntry[],
  timeZone: string,
): string {
  const day = (iso: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  return records
    .map((r, i) => {
      const amendments = (
        (r as unknown as { amendments?: Amendment[] }).amendments ?? []
      )
        .map(
          (a) =>
            `  - Amendment: ${a.content ?? ""} (reason: ${a.reason ?? ""})`,
        )
        .join("\n");
      return [
        `Visit ${i + 1} — ${day(r.visit_at)}`,
        `Professional's observations: ${r.observations}`,
        r.notes ? `Professional's notes: ${r.notes}` : "",
        r.patient_report ? `Patient-reported: ${r.patient_report}` : "",
        typeof r.mobility_minutes === "number"
          ? `Mobility minutes: ${r.mobility_minutes}`
          : "",
        amendments,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

const SYSTEM = `You write short recovery summaries for a home-care platform in Pakistan, for the patient and the people they choose to share with.
Use only the visit notes provided. Do not add facts, guess causes, diagnose, suggest or change treatment, or predict recovery.
Keep the professional's observations separate from what the patient reported, and say which is which.
Refer to visits by number, for example (Visit 2), so every statement can be checked against the notes.
If notes conflict or are unclear, say so plainly. Plain English, no headings, at most 180 words.`;

export type AiSummaryResult =
  { ok: true; text: string } | { ok: false; reason: string };

/** Never throws: any failure leaves the template summary and the source records unchanged (FR-063). */
export async function writeAiSummary(
  records: RecordEntry[],
  period: { from: string; to: string },
  timeZone: string,
  client: Anthropic = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 }),
): Promise<AiSummaryResult> {
  if (!records.length) return { ok: false, reason: "no records" };
  try {
    const response = await client.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Reporting period: ${period.from} to ${period.to}.\n\n${deidentifiedVisits(records, timeZone)}`,
        },
      ],
    });
    if (response.stop_reason === "refusal")
      return { ok: false, reason: "declined" };
    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("")
      .trim();
    if (text.length < 20) return { ok: false, reason: "empty" };
    return { ok: true, text: text.slice(0, 7500) };
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError)
      return { ok: false, reason: "busy" };
    if (error instanceof Anthropic.APIConnectionTimeoutError)
      return { ok: false, reason: "timeout" };
    if (error instanceof Anthropic.APIError)
      return { ok: false, reason: "service " + (error.status ?? "error") };
    return { ok: false, reason: "unavailable" };
  }
}
