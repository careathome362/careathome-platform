// Security QA (December 16): one account must never read or change another account's care data.
// Every attacker below is a real role in the app: another patient, an unrelated (verified) professional,
// a professional still waiting for verification, a doctor and a platform owner.
import { randomUUID } from "node:crypto";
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
let service: string, sara: string, hina: string, ayesha: string;
const attackers: Record<string, string> = {};
let visit: string,
  completed: string,
  payment: string,
  report: string,
  record: string;

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  attackers.patient = await createAccount(db, "patient", "Other Patient");
  attackers.professional = hina;
  attackers.pendingProfessional = await createAccount(
    db,
    "provider",
    "Pending Nurse",
  );
  attackers.doctor = await createAccount(db, "patient", "Dr Doctor");
  attackers.owner = await createAccount(db, "patient", "Platform Owner");
  await db.query("update public.profiles set role='doctor' where id=$1", [
    attackers.doctor,
  ]);
  await db.query("update public.profiles set role='owner' where id=$1", [
    attackers.owner,
  ]);

  const book = async (hours: number) => {
    const r = await call(
      ayesha,
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(hours).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        sara,
      ],
    );
    const id = r.rows[0].id as string;
    await call(sara, "select public.accept_booking($1)", [id]);
    return id;
  };
  visit = await book(24 * 6);
  completed = await book(24 * 7);
  // Move the second visit to now, then Sara starts and finishes it, so it has a record and a payment.
  await db.query(
    "update public.bookings set starts_at=now()+interval '10 minutes',ends_at=now()+interval '70 minutes',busy_until=now()+interval '100 minutes' where id=$1",
    [completed],
  );
  await call(sara, "select public.start_visit($1,null,null,null)", [completed]);
  record = (
    await call(
      sara,
      "select public.complete_visit($1,'Synthetic observation.','Synthetic report.','Synthetic notes.',10,null,null,null) as id",
      [completed],
    )
  ).rows[0].id as string;
  payment = (
    await call(ayesha, "select public.start_payment($1,'Card') as id", [visit])
  ).rows[0].id as string;
  report = (
    await call(
      ayesha,
      "select public.create_report($1,(now()-interval '1 day')::date,(now()+interval '1 day')::date) as id",
      [ayesha],
    )
  ).rows[0].id as string;
}, 120000);

describe("cross-account access (security QA)", () => {
  it("shows other accounts none of the patient's bookings, payments, records or reports", async () => {
    // Control: the patient and her own professional do see them.
    expect(
      (await call(ayesha, "select count(*)::int as n from public.bookings"))
        .rows[0].n,
    ).toBe(2);
    expect(
      (await call(ayesha, "select count(*)::int as n from public.reports"))
        .rows[0].n,
    ).toBe(1);
    expect(
      (
        await call(
          sara,
          "select count(*)::int as n from public.session_records",
        )
      ).rows[0].n,
    ).toBe(1);
    for (const [who, id] of Object.entries(attackers)) {
      for (const table of [
        "bookings",
        "payments",
        "reports",
        "session_records",
        "booking_history",
        "payment_history",
        "patient_profiles",
      ]) {
        const rows = (
          await call(
            id,
            `select count(*)::int as n from public.${table} where ${table === "patient_profiles" ? "id" : table === "booking_history" ? "booking_id" : table === "payment_history" ? "payment_id" : "patient_id"}=any($1)`,
            [
              table === "booking_history"
                ? [visit, completed]
                : table === "payment_history"
                  ? [payment]
                  : [ayesha],
            ],
          )
        ).rows[0].n;
        expect({ who, table, rows }).toEqual({ who, table, rows: 0 });
      }
    }
  });

  it("refuses every change another account tries on the patient's visit, payment, record or report", async () => {
    const attempts: [string, unknown[]][] = [
      ["select public.cancel_booking($1,'Probe reason')", [visit]],
      ["select public.cancel_visit($1,'other','Probe note')", [visit]],
      [
        "select public.reschedule_booking($1,now()+interval '9 days','Probe reason')",
        [visit],
      ],
      ["select public.start_payment($1,'Card')", [visit]],
      ["select public.simulate_payment($1,'Paid')", [visit]],
      ["select public.finish_demo_payment($1,true)", [payment]],
      ["select public.refund_payment($1,'Probe reason')", [payment]],
      ["select public.submit_review($1,1,'Probe')", [completed]],
      ["select public.create_report($1,'2020-01-01','2020-12-31')", [ayesha]],
      [
        "select public.create_support($1,'Probe subject','Probe message body')",
        [visit],
      ],
      ["select * from public.emergency_contacts_for($1)", [visit]],
      ["select * from public.visit_checks_for($1)", [visit]],
      ["select public.raise_sos($1,0,0)", [completed]],
      ["select public.send_message($1,'Probe')", [visit]],
      [
        "select public.report_concern('Other','Probe description text',$1,null,null)",
        [visit],
      ],
      ["select * from public.offers_for($1)", [visit]],
      ["select public.start_visit($1,null,null,null)", [visit]],
      ["select public.require_reassignment($1,'Probe reason')", [visit]],
      ["select public.amend_record($1,'Probe','Probe reason')", [record]],
      ["select public.review_report($1)", [report]],
      [
        "select public.share_report($1,repeat('a',64),now()+interval '1 day')",
        [report],
      ],
      ["select public.set_account_active($1,false)", [ayesha]],
      ["select public.verify_provider($1,'Suspended','Probe reason')", [sara]],
      ["select * from public.registration_for($1)", [sara]],
      ["select * from public.payout_account_for($1)", [sara]],
      ["select * from public.payout_balances()", []],
    ];
    for (const [who, id] of Object.entries(attackers)) {
      for (const [sql, params] of attempts) {
        const outcome = await call(id, sql, params).then(
          () => "allowed",
          () => "refused",
        );
        expect({ who, sql, outcome }).toEqual({ who, sql, outcome: "refused" });
      }
    }
    // Nothing changed for the patient.
    const state = await db.query<{ status: string }>(
      "select status from public.bookings where id=$1",
      [visit],
    );
    expect(state.rows[0].status).toBe("Confirmed");
  });

  it("keeps an unrelated chat empty for strangers", async () => {
    for (const id of Object.values(attackers)) {
      const rows = await call(
        id,
        "select count(*)::int as n from public.chat_messages_for($1,null)",
        [visit],
      );
      expect(rows.rows[0].n).toBe(0);
    }
  });
});
