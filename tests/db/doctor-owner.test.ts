import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createAccount, freshDatabase } from "./harness";

let db: PGlite;
let admin: string,
  patient: string,
  doctor: string,
  owner: string,
  stranger: string;
const run = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query(sql, params));
const emailOf = async (id: string) =>
  (
    await db.query<{ email: string }>(
      "select email from public.identity_users where id=$1",
      [id],
    )
  ).rows[0].email;

async function reviewedReport(reviewed = true): Promise<string> {
  const r = await db.query<{ id: string }>(
    `insert into public.reports(patient_id,creator,period_start,period_end,title,summary,source_records,reviewed_at)
     values($1,$1,'2026-12-01','2026-12-08','Care journey report','DEMO / TEMPLATE SUMMARY.','[]',$2) returning id`,
    [patient, reviewed ? new Date().toISOString() : null],
  );
  return r.rows[0].id;
}

beforeAll(async () => {
  db = await freshDatabase();
  admin = await createAccount(db, "admin", "Admin");
  patient = await createAccount(db, "patient", "Patient Ali");
  doctor = await createAccount(db, "patient", "Dr Hina");
  owner = await createAccount(db, "patient", "Owner Bilal");
  stranger = await createAccount(db, "patient", "Stranger");
}, 120000);

describe("role changes (SRS 2.3)", () => {
  it("lets an administrator make a fresh account a doctor or owner, and audits it", async () => {
    await run(admin, "select public.set_account_role($1,'doctor')", [doctor]);
    await run(admin, "select public.set_account_role($1,'owner')", [owner]);
    const roles = await db.query<{ id: string; role: string }>(
      "select id,role from public.profiles where id in ($1,$2)",
      [doctor, owner],
    );
    expect(Object.fromEntries(roles.rows.map((r) => [r.id, r.role]))).toEqual({
      [doctor]: "doctor",
      [owner]: "owner",
    });
    const audit = await db.query(
      "select 1 from public.audit_log where action in ('account_role_doctor','account_role_owner')",
    );
    expect(audit.rows).toHaveLength(2);
  });
  it("refuses non-administrators, administrators as targets, other roles, and accounts with care history", async () => {
    await expect(
      run(patient, "select public.set_account_role($1,'owner')", [stranger]),
    ).rejects.toThrow(/Cannot modify/);
    await expect(
      run(admin, "select public.set_account_role($1,'patient')", [admin]),
    ).rejects.toThrow(/Cannot modify/);
    await expect(
      run(admin, "select public.set_account_role($1,'admin')", [stranger]),
    ).rejects.toThrow(/Choose patient/);
    await reviewedReport();
    await expect(
      run(admin, "select public.set_account_role($1,'doctor')", [patient]),
    ).rejects.toThrow(/care history/);
  });
});

describe("sharing a report with a doctor (UC-09)", () => {
  it("shows only reports a patient shared, until they revoke it, and audits each opening", async () => {
    const id = await reviewedReport();
    const share = (
      await run(
        patient,
        "select public.share_report_with_doctor($1,$2,7) as id",
        [id, await emailOf(doctor)],
      )
    ).rows[0] as { id: string };
    const list = await run(doctor, "select * from public.doctor_reports()");
    expect(list.rows).toHaveLength(1);
    expect(list.rows[0]).toMatchObject({
      report_id: id,
      patient_name: "Patient Ali",
    });
    const opened = (
      await run(doctor, "select public.doctor_report($1) as r", [id])
    ).rows[0] as { r: { id: string; summary: string } };
    expect(opened.r.id).toBe(id);
    expect(
      (
        await db.query(
          "select 1 from public.audit_log where action='report_opened_by_doctor' and target=$1",
          [id],
        )
      ).rows,
    ).toHaveLength(1);
    await run(patient, "select public.revoke_doctor_share($1)", [share.id]);
    expect(
      (await run(doctor, "select * from public.doctor_reports()")).rows,
    ).toHaveLength(0);
    await expect(
      run(doctor, "select public.doctor_report($1)", [id]),
    ).rejects.toThrow(/not accessible/);
  });
  it("refuses unreviewed reports, non-doctor addresses, other people's reports and other readers", async () => {
    const draft = await reviewedReport(false);
    await expect(
      run(patient, "select public.share_report_with_doctor($1,$2,7)", [
        draft,
        await emailOf(doctor),
      ]),
    ).rejects.toThrow(/Review your own/);
    const id = await reviewedReport();
    await expect(
      run(patient, "select public.share_report_with_doctor($1,$2,7)", [
        id,
        await emailOf(stranger),
      ]),
    ).rejects.toThrow(/No doctor account/);
    await expect(
      run(stranger, "select public.share_report_with_doctor($1,$2,7)", [
        id,
        await emailOf(doctor),
      ]),
    ).rejects.toThrow(/Review your own/);
    await expect(
      run(patient, "select public.share_report_with_doctor($1,$2,31)", [
        id,
        await emailOf(doctor),
      ]),
    ).rejects.toThrow(/30 days/);
    await expect(
      run(stranger, "select public.doctor_report($1)", [id]),
    ).rejects.toThrow(/not accessible/);
    expect(
      (await run(owner, "select * from public.doctor_reports()")).rows,
    ).toHaveLength(0);
  });
});

describe("the owner's business overview (UC-17, FR-080)", () => {
  it("gives owners and administrators aggregate figures only", async () => {
    const summary = (
      (await run(owner, "select public.owner_summary() as s")).rows[0] as {
        s: Record<string, unknown>;
      }
    ).s;
    expect(summary).toMatchObject({
      bookings: 0,
      completed: 0,
      currency: "PKR",
    });
    expect(Object.keys(summary)).not.toContain("names");
    expect(JSON.stringify(summary)).not.toContain("Patient Ali");
    await run(admin, "select public.owner_summary()");
    await expect(run(patient, "select public.owner_summary()")).rejects.toThrow(
      /Not permitted/,
    );
    await expect(run(doctor, "select public.owner_summary()")).rejects.toThrow(
      /Not permitted/,
    );
  });
});
