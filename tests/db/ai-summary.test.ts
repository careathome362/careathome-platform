import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createAccount, freshDatabase } from "./harness";

let db: PGlite;
let patient: string;
let other: string;

async function report(creator: string, reviewed = false): Promise<string> {
  const r = await db.query<{ id: string }>(
    `insert into public.reports(patient_id,creator,period_start,period_end,title,summary,source_records,reviewed_at)
     values($1,$1,'2026-12-01','2026-12-08','Care journey report','DEMO / TEMPLATE SUMMARY.','[]',$2) returning id`,
    [creator, reviewed ? new Date().toISOString() : null],
  );
  return r.rows[0].id;
}
const save = (
  user: string,
  id: string,
  text: string,
  model = "ai:claude-opus-5-5",
) =>
  asUser(db, user, (tx) =>
    tx.query("select public.set_ai_summary($1,$2,$3)", [id, text, model]),
  );
const summary =
  "AI-written summary of two recorded visits, based only on the notes below.";

beforeAll(async () => {
  db = await freshDatabase();
  patient = await createAccount(db, "patient", "Patient A");
  other = await createAccount(db, "patient", "Patient B");
}, 120000);

describe("AI summary on a report (FR-056 – FR-063)", () => {
  it("lets the creator store an AI summary on an unreviewed report, labelled with the model, and audits it", async () => {
    const id = await report(patient);
    await save(patient, id, summary);
    const row = (
      await db.query<{
        summary: string;
        adapter: string;
        ai_generated_at: string | null;
      }>(
        "select summary,adapter,ai_generated_at from public.reports where id=$1",
        [id],
      )
    ).rows[0];
    expect(row).toMatchObject({ summary, adapter: "ai:claude-opus-5-5" });
    expect(row.ai_generated_at).not.toBeNull();
    const audit = await db.query(
      "select 1 from public.audit_log where action='report_ai_summary' and target=$1",
      [id],
    );
    expect(audit.rows).toHaveLength(1);
  });

  it("refuses another person's report, a reviewed report, an unknown adapter and empty text", async () => {
    const id = await report(patient);
    await expect(save(other, id, summary)).rejects.toThrow(/not accessible/);
    await expect(
      save(patient, await report(patient, true), summary),
    ).rejects.toThrow(/not accessible/);
    await expect(
      save(patient, id, summary, "local-template-v1"),
    ).rejects.toThrow(/Unknown summary adapter/);
    await expect(save(patient, id, "  short  ")).rejects.toThrow(
      /empty or too long/,
    );
    const row = (
      await db.query<{ adapter: string }>(
        "select adapter from public.reports where id=$1",
        [id],
      )
    ).rows[0];
    expect(row.adapter).toBe("local-template-v1");
  });
});
