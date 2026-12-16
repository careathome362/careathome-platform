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
let hina: string;
let ayesha: string;
let admin: string;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-1),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function course(
  first: Date,
  weekdays: number[],
  visits: number,
  provider: string | null = sara,
) {
  const result = await call(
    ayesha,
    "select public.request_course($1,$2,$3::integer[],$4,$5,$6,$7,$8) as id",
    [
      service,
      first.toISOString(),
      weekdays,
      visits,
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
    ],
  );
  return result.rows[0].id as string;
}
async function titles(user: string, id: string) {
  const result = await db.query<{ title: string }>(
    "select title from public.notifications where user_id=$1 and course_id=$2 order by created_at,id",
    [user, id],
  );
  return result.rows.map((row) => row.title);
}
async function visitNotes(user: string, id: string) {
  const result = await db.query(
    "select n.id from public.notifications n join public.bookings b on b.id=n.booking_id where n.user_id=$1 and b.course_id=$2",
    [user, id],
  );
  return result.rows.length;
}

describe("care course notifications", () => {
  it("a 6-visit course request sends one notification to each person", async () => {
    const id = await course(karachiOn(1, 9), [1, 3, 5], 6);
    expect(await titles(sara, id)).toEqual([
      expect.stringMatching(
        /^New care course request: 6 visits, respond by \w{3} \d{2} \w{3}, \d{2}:\d{2} (AM|PM)$/,
      ),
    ]);
    expect(await titles(ayesha, id)).toEqual([
      "Care course request sent to Sara Ahmed",
    ]);
    expect(await visitNotes(sara, id)).toBe(0);
    expect(await visitNotes(ayesha, id)).toBe(0);
  });

  it("a request without a professional tells the patient the care team will choose", async () => {
    const id = await course(karachiOn(2, 9), [2], 2, null);
    expect(await titles(ayesha, id)).toEqual([
      "Care course request received: your care team will find a professional",
    ]);
  });

  it("acceptance confirms the course once for each person", async () => {
    const id = await course(karachiOn(2, 11), [2], 3);
    await call(sara, "select public.accept_course($1)", [id]);
    expect((await titles(ayesha, id)).at(-1)).toBe(
      "Your care course is confirmed",
    );
    expect((await titles(sara, id)).at(-1)).toBe("Care course confirmed");
    expect(await visitNotes(ayesha, id)).toBe(0);
  });

  it("a decline names the professional once", async () => {
    const id = await course(karachiOn(3, 9), [3], 3);
    await call(sara, "select public.decline_course($1,$2)", [
      id,
      "Outside my area",
    ]);
    expect(await titles(ayesha, id)).toEqual([
      "Care course request sent to Sara Ahmed",
      "Sara Ahmed couldn't take this care course",
    ]);
  });

  it("an offer tells the new professional and the patient once", async () => {
    const id = await course(karachiOn(3, 11), [3], 2);
    await call(sara, "select public.decline_course($1,$2)", [
      id,
      "Outside my area",
    ]);
    await call(admin, "select public.offer_course($1,$2,$3)", [
      id,
      hina,
      "Hina covers Wednesdays",
    ]);
    expect(await titles(hina, id)).toEqual([
      expect.stringMatching(/^New care course request: 2 visits, respond by /),
    ]);
    expect((await titles(ayesha, id)).at(-1)).toBe(
      "Care course request sent to Hina Malik",
    );
  });

  it("cancelling tells the patient and the professional once", async () => {
    const id = await course(karachiOn(4, 9), [4], 3);
    await call(sara, "select public.accept_course($1)", [id]);
    await call(ayesha, "select public.cancel_course($1,$2)", [
      id,
      "Moving away",
    ]);
    expect((await titles(ayesha, id)).at(-1)).toBe("Care course cancelled");
    expect((await titles(sara, id)).at(-1)).toBe("Care course cancelled");
    expect(await visitNotes(sara, id)).toBe(0);
  });

  it("expiry sends one course notification", async () => {
    const id = await course(karachiOn(5, 11), [5], 3);
    await db.query(
      "update public.bookings set respond_by=now()-interval '1 minute' where course_id=$1",
      [id],
    );
    await call(admin, "select public.expire_overdue_requests()");
    expect((await titles(ayesha, id)).at(-1)).toBe(
      "No reply yet: your care team is finding a professional for your care course",
    );
    expect((await titles(sara, id)).at(-1)).toBe(
      "A care course request expired without a reply",
    );
    expect(
      (await titles(ayesha, id)).filter((t) => t.startsWith("No reply yet")),
    ).toHaveLength(1);
  });

  it("release sends one course notification", async () => {
    const zara = await verifiedProvider(db, {
      name: "Zara Noor",
      area: "Peshawar",
      serviceId: service,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 60),
    });
    const id = await course(karachiOn(6, 9), [6], 3, zara);
    await call(zara, "select public.accept_course($1)", [id]);
    await call(admin, "select public.verify_provider($1,'Suspended',$2)", [
      zara,
      "Synthetic suspension",
    ]);
    expect(
      (await titles(ayesha, id)).filter(
        (t) => t === "Your care course needs a new professional",
      ),
    ).toHaveLength(1);
  });

  it("provider_requests returns course_id for course visits and null for single visits", async () => {
    const id = await course(karachiOn(7, 9), [7], 2);
    const single = await call(
      ayesha,
      "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
      [
        service,
        karachiOn(7, 15).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        sara,
      ],
    );
    const rows = await call(
      sara,
      "select id,course_id from public.provider_requests()",
    );
    const forCourse = rows.rows.filter((r) => r.course_id === id);
    expect(forCourse).toHaveLength(2);
    expect(
      rows.rows.find((r) => r.id === single.rows[0].id)?.course_id,
    ).toBeNull();
  });
});
