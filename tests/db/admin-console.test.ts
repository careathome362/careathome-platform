// Admin console (migration 045): search, bulk support updates and "mark all read".
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let admin: string;
let ayesha: string;
let sara: string;
let tickets: string[];

const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const fails = (user: string | null, sql: string, params: unknown[] = []) =>
  expect(call(user, sql, params)).rejects.toThrow();

beforeAll(async () => {
  db = await freshDatabase();
  const service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(48),
  });
  admin = await createAccount(db, "admin", "Admin");
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  tickets = [];
  for (const subject of ["Payment question", "Visit time change", "Other"]) {
    const r = await db.query<{ id: string }>(
      "insert into public.support_requests(user_id,subject,message) values($1,$2,'Synthetic message text') returning id",
      [ayesha, subject],
    );
    tickets.push(r.rows[0].id);
  }
  for (let i = 0; i < 3; i++)
    await db.query(
      "insert into public.notifications(user_id,title,body,event_key) values($1,'Synthetic','Synthetic body',$2)",
      [ayesha, "test:" + i],
    );
});

describe("admin search", () => {
  it("finds professionals, people and support by a few letters", async () => {
    const { rows } = await call(
      admin,
      "select * from public.admin_search('sara')",
    );
    expect(rows.some((r) => r.kind === "professional" && r.id === sara)).toBe(
      true,
    );
    const people = await call(
      admin,
      "select * from public.admin_search('ayesha')",
    );
    expect(
      people.rows.some((r) => r.kind === "person" && r.id === ayesha),
    ).toBe(true);
    expect(people.rows.some((r) => r.kind === "support")).toBe(true);
  });

  it("treats wildcards literally, ignores very short searches and audits each search", async () => {
    const wild = await call(admin, "select * from public.admin_search('%%')");
    expect(wild.rows).toHaveLength(0);
    const short = await call(admin, "select * from public.admin_search('a')");
    expect(short.rows).toHaveLength(0);
    const audit = await db.query(
      "select count(*)::int as n from public.audit_log where actor=$1 and action='admin_search'",
      [admin],
    );
    expect((audit.rows[0] as { n: number }).n).toBeGreaterThanOrEqual(2);
  });

  it("is for administrators only", async () => {
    await fails(ayesha, "select * from public.admin_search('sara')");
    await fails(sara, "select * from public.admin_search('sara')");
    await fails(null, "select * from public.admin_search('sara')");
  });
});

describe("bulk support status", () => {
  it("updates many conversations at once and audits each", async () => {
    const { rows } = await call(
      admin,
      "select public.admin_bulk_support_status($1::uuid[],'Resolved') as n",
      [tickets.slice(0, 2)],
    );
    expect(rows[0].n).toBe(2);
    const statuses = await db.query<{ status: string }>(
      "select status from public.support_requests where id=any($1::uuid[]) order by subject",
      [tickets],
    );
    expect(statuses.rows.map((r) => r.status).sort()).toEqual([
      "Open",
      "Resolved",
      "Resolved",
    ]);
    const audit = await db.query(
      "select count(*)::int as n from public.audit_log where action='support_updated' and target=any($1::uuid[])",
      [tickets.slice(0, 2)],
    );
    expect((audit.rows[0] as { n: number }).n).toBe(2);
  });

  it("refuses bad statuses, empty or oversized lists and non-admins", async () => {
    await fails(
      admin,
      "select public.admin_bulk_support_status($1::uuid[],'Done')",
      [tickets],
    );
    await fails(
      admin,
      "select public.admin_bulk_support_status('{}'::uuid[],'Open')",
    );
    const many = Array.from({ length: 101 }, () => tickets[0]);
    await fails(
      admin,
      "select public.admin_bulk_support_status($1::uuid[],'Open')",
      [many],
    );
    await fails(
      ayesha,
      "select public.admin_bulk_support_status($1::uuid[],'Resolved')",
      [tickets],
    );
  });
});

describe("mark all notifications read", () => {
  it("marks only the caller's own unread notifications", async () => {
    await db.query(
      "insert into public.notifications(user_id,title,body,event_key) values($1,'Synthetic','Synthetic body','admin:1')",
      [admin],
    );
    const { rows } = await call(
      ayesha,
      "select public.mark_all_notifications_read() as n",
    );
    expect(rows[0].n).toBe(3);
    const left = await db.query(
      "select count(*)::int as n from public.notifications where user_id=$1 and read_at is null",
      [admin],
    );
    expect((left.rows[0] as { n: number }).n).toBe(1);
    await fails(null, "select public.mark_all_notifications_read()");
  });
});
