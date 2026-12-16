import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  karachiOn,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let service: string;
let sara: string;
let ayesha: string;
let bilal: string;
let admin: string;
let admin2: string;
let visit: string;

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const report = (
  user: string,
  category: string,
  description: string,
  target: { booking?: string; course?: string; thread?: string } = {},
) =>
  call(user, "select public.report_concern($1,$2,$3,$4,$5) as id", [
    category,
    description,
    target.booking ?? null,
    target.course ?? null,
    target.thread ?? null,
  ]);
const titles = async (user: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 order by created_at,id",
      [user],
    )
  ).rows.map((r) => r.title);

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Demo Administrator");
  admin2 = await createAccount(db, "admin", "Second Administrator");
  const v = await call(
    ayesha,
    "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
    [
      service,
      karachiOn(1, 10).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      sara,
    ],
  );
  visit = v.rows[0].id as string;
  await call(sara, "select public.accept_booking($1)", [visit]);
});

describe("reporting a concern", () => {
  it("the patient and the accepted professional can report a visit", async () => {
    const one = await report(
      ayesha,
      "Service quality",
      "The visit started forty minutes late.",
      { booking: visit },
    );
    const two = await report(
      sara,
      "Professional conduct",
      "The family asked me to do tasks outside the service.",
      { booking: visit },
    );
    expect(one.rows[0].id).toBeTruthy();
    expect(two.rows[0].id).toBeTruthy();
    expect(await titles(ayesha)).toContain("We received your report");
  });

  it("visits, courses and chats you are not part of are refused", async () => {
    await expect(
      report(bilal, "Other", "I want to report this visit.", {
        booking: visit,
      }),
    ).rejects.toThrow(
      "You can only report visits, courses or chats you are part of",
    );
    await expect(
      report(bilal, "Inappropriate message", "Reporting someone else's chat.", {
        thread: visit,
      }),
    ).rejects.toThrow(
      "You can only report visits, courses or chats you are part of",
    );
  });

  it("the reported professional and other people cannot read the report", async () => {
    const r = await report(
      ayesha,
      "Privacy",
      "The professional shared my address with someone.",
      { booking: visit },
    );
    const id = r.rows[0].id;
    for (const user of [sara, bilal]) {
      const seen = await call(
        user,
        "select id from public.concern_reports where id=$1",
        [id],
      );
      expect(seen.rows).toHaveLength(0);
    }
    const own = await call(
      ayesha,
      "select id from public.concern_reports where id=$1",
      [id],
    );
    expect(own.rows).toHaveLength(1);
    const byAdmin = await call(
      admin,
      "select reporter from public.concern_reports where id=$1",
      [id],
    );
    expect(byAdmin.rows[0].reporter).toBe(ayesha);
  });

  it("safety concerns are urgent and notify every administrator", async () => {
    const r = await report(
      ayesha,
      "Safety concern",
      "The professional arrived and seemed unwell to work.",
      { booking: visit },
    );
    const row = await db.query<{ urgent: boolean }>(
      "select urgent from public.concern_reports where id=$1",
      [r.rows[0].id],
    );
    expect(row.rows[0].urgent).toBe(true);
    expect(await titles(admin)).toContain("Urgent safety concern reported");
    expect(await titles(admin2)).toContain("Urgent safety concern reported");
  });

  it("category and description are checked", async () => {
    const message =
      "Choose a category and describe the concern in 10 to 2,000 characters";
    await expect(
      report(ayesha, "Complaint", "A valid long description.", {
        booking: visit,
      }),
    ).rejects.toThrow(message);
    await expect(
      report(ayesha, "Other", "too short", { booking: visit }),
    ).rejects.toThrow(message);
    await expect(
      report(ayesha, "Other", "x".repeat(2001), { booking: visit }),
    ).rejects.toThrow(message);
  });

  it("at most 5 reports a day", async () => {
    const zainab = await createAccount(db, "patient", "Zainab Ali");
    for (let i = 0; i < 5; i++)
      await report(zainab, "Other", `General concern number ${i + 1}.`);
    await expect(
      report(zainab, "Other", "One concern too many today."),
    ).rejects.toThrow("You can report at most 5 concerns a day");
  });
});

describe("handling a concern", () => {
  // Earlier tests used up part of the patient's daily report limit; treat those as two days old.
  beforeAll(async () => {
    await db.query(
      "update public.concern_reports set created_at=now()-interval '2 days' where reporter=$1",
      [ayesha],
    );
  });
  it("statuses move forward, closing needs an outcome, and the reporter hears each change", async () => {
    const r = await report(
      ayesha,
      "Payment",
      "I was asked to pay extra in cash at the door.",
      { booking: visit },
    );
    const id = r.rows[0].id;
    await call(admin, "select public.update_concern($1,'In review',null)", [
      id,
    ]);
    await expect(
      call(admin, "select public.update_concern($1,'Resolved',null)", [id]),
    ).rejects.toThrow("An outcome note is required");
    await call(admin, "select public.update_concern($1,'Resolved',$2)", [
      id,
      "We refunded the extra amount and spoke to the professional.",
    ]);
    await expect(
      call(admin, "select public.update_concern($1,'Open',null)", [id]),
    ).rejects.toThrow("Invalid status change");
    await expect(
      call(ayesha, "select public.update_concern($1,'Dismissed','x')", [id]),
    ).rejects.toThrow("Not permitted");
    const t = await titles(ayesha);
    expect(t).toContain("Update on your report: In review");
    expect(t).toContain("Update on your report: Resolved");
    const own = await call(
      ayesha,
      "select status,outcome from public.concern_reports where id=$1",
      [id],
    );
    expect(own.rows[0]).toEqual({
      status: "Resolved",
      outcome: "We refunded the extra amount and spoke to the professional.",
    });
  });

  it("notes are for administrators only", async () => {
    const r = await report(
      ayesha,
      "Other",
      "Something else about this visit.",
      { booking: visit },
    );
    const id = r.rows[0].id;
    await call(admin, "select public.add_concern_note($1,$2)", [
      id,
      "Called the patient; following up tomorrow.",
    ]);
    await expect(
      call(ayesha, "select public.add_concern_note($1,$2)", [id, "Me too"]),
    ).rejects.toThrow("Not permitted");
    const asPatient = await call(
      ayesha,
      "select id from public.concern_notes where report_id=$1",
      [id],
    );
    expect(asPatient.rows).toHaveLength(0);
    const asAdmin = await call(
      admin,
      "select body from public.concern_notes where report_id=$1",
      [id],
    );
    expect(asAdmin.rows).toEqual([
      { body: "Called the patient; following up tomorrow." },
    ]);
  });

  it("a reported chat is readable by administrators from that report only, and every view is audited", async () => {
    await call(ayesha, "select public.send_message($1,$2)", [
      visit,
      "Please do not message me at night.",
    ]);
    const r = await report(
      ayesha,
      "Inappropriate message",
      "Messages after midnight.",
      { thread: visit },
    );
    const id = r.rows[0].id;
    const transcript = await call(
      admin,
      "select * from public.reported_chat($1)",
      [id],
    );
    expect(transcript.rows.map((m) => m.body)).toEqual([
      "Please do not message me at night.",
    ]);
    await expect(
      call(sara, "select * from public.reported_chat($1)", [id]),
    ).rejects.toThrow("Not permitted");
    const other = await report(
      ayesha,
      "Other",
      "A visit report without a chat.",
      { booking: visit },
    );
    const none = await call(admin, "select * from public.reported_chat($1)", [
      other.rows[0].id,
    ]);
    expect(none.rows).toHaveLength(0);
    const audit = await db.query(
      "select id from public.audit_log where action='reported_chat_viewed' and target=$1",
      [id],
    );
    expect(audit.rows.length).toBeGreaterThanOrEqual(1);
  });
});
