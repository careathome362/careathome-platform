import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createAccount, freshDatabase } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await freshDatabase();
});
afterAll(async () => db.close());

const hash = "a".repeat(64);
const network = (n: number) => String(n).repeat(64).slice(0, 64);
const sms = async (phone: string, ip = hash, purpose = "login") =>
  (
    await db.query<{ status: string }>(
      "select private.issue_sms_challenge(gen_random_uuid(),null,$1,$2,$3,$3,$4) as status",
      [phone, purpose, hash, ip],
    )
  ).rows[0].status;
const earlier = (phone: string, count: number, ago = "2 minutes", ip = hash) =>
  db.query(
    `insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash,created_at,channel)
     select gen_random_uuid(),null,$1,'login',$2,$2,$4,now()-$3::interval,'sms' from generate_series(1,$5::int)`,
    [phone, hash, ago, ip, count],
  );
async function session(user: string) {
  const r = await db.query<{ id: string }>(
    `insert into public.identity_sessions(id,"expiresAt",token,"createdAt","updatedAt","userId","mfaVerified","emailOtpVerified","otpPolicyRequired")
     values(gen_random_uuid(),now()+interval '1 hour',gen_random_uuid()::text,now(),now(),$1,true,true,false) returning id`,
    [user],
  );
  return r.rows[0].id;
}
const fails = (p: Promise<unknown>) =>
  p.then(
    () => "",
    (e: Error) => e.message,
  );

describe("one mobile number, one account (migration 059)", () => {
  it("lets a number be typed by two people but verified by only one", async () => {
    const a = await createAccount(db, "patient", "Ayesha Khan");
    const b = await createAccount(db, "patient", "Sara Ahmed");
    await db.query("select private.set_pending_phone($1,'+923001112233')", [a]);
    await db.query("select private.set_pending_phone($1,'+923001112233')", [b]);
    await db.query("select private.verify_phone($1,'+923001112233')", [a]);
    expect(
      await fails(
        db.query("select private.verify_phone($1,'+923001112233')", [b]),
      ),
    ).toMatch(/already linked/);
    expect(
      await fails(
        db.query("select private.set_pending_phone($1,'+923001112233')", [b]),
      ),
    ).toMatch(/already linked/);
    const free = await db.query<{ ok: boolean }>(
      "select private.phone_available('+923001112233') as ok",
    );
    expect(free.rows[0].ok).toBe(false);
  });

  it("refuses two verified copies even if written directly", async () => {
    const a = await createAccount(db, "patient", "Direct One");
    const b = await createAccount(db, "patient", "Direct Two");
    await db.query(
      `update public.identity_users set "phoneNumber"='+923004445566',"phoneVerified"=true where id=$1`,
      [a],
    );
    expect(
      await fails(
        db.query(
          `update public.identity_users set "phoneNumber"='+923004445566',"phoneVerified"=true where id=$1`,
          [b],
        ),
      ),
    ).toMatch(/duplicate key|unique/i);
  });

  it("accepts only Pakistani mobile numbers", async () => {
    const a = await createAccount(db, "patient", "Format Check");
    for (const bad of ["03001234567", "+12025550123", "+92211234567"])
      expect(
        await fails(db.query("select private.verify_phone($1,$2)", [a, bad])),
      ).toMatch(/Pakistani mobile/);
  });

  it("treats emails in different letter case as the same account", async () => {
    await db.query(
      `insert into public.identity_users(name,email,"emailVerified","accountType") values('Case One','case@example.test',true,'patient')`,
    );
    expect(
      await fails(
        db.query(
          `insert into public.identity_users(name,email,"emailVerified","accountType") values('Case Two','CASE@example.test',true,'patient')`,
        ),
      ),
    ).toMatch(/duplicate key|unique/i);
  });

  it("keeps a changed number reserved for its old account for 30 days", async () => {
    const owner = await createAccount(db, "patient", "Changing Number");
    const other = await createAccount(db, "patient", "Someone Else");
    await db.query("select private.verify_phone($1,'+923007778899')", [owner]);
    await db.query("select private.verify_phone($1,'+923007778800')", [owner]);
    expect(
      await fails(
        db.query("select private.verify_phone($1,'+923007778899')", [other]),
      ),
    ).toMatch(/already linked/);
    // The owner may take the old number back.
    await db.query("select private.verify_phone($1,'+923007778899')", [owner]);
    await db.query(
      "update private.released_phones set released_at=now()-interval '31 days'",
    );
    await db.query("select private.verify_phone($1,'+923007778800')", [owner]);
    await db.query("select private.verify_phone($1,'+923007778800')", [owner]);
    const audit = await db.query(
      "select 1 from public.audit_log where actor=$1 and action='phone_verified'",
      [owner],
    );
    expect(audit.rows.length).toBeGreaterThan(0);
  });
});

describe("SMS code limits (migration 059)", () => {
  it("waits 60 seconds between codes to one number", async () => {
    expect(await sms("+923111000001")).toBe("created");
    expect(await sms("+923111000001")).toBe("cooldown");
  });

  it("allows 3 SMS an hour and 5 a day to one number", async () => {
    await earlier("+923111000002", 3, "10 minutes");
    expect(await sms("+923111000002")).toBe("limited");
    await earlier("+923111000003", 5, "5 hours");
    expect(await sms("+923111000003")).toBe("limited");
    await earlier("+923111000004", 2, "10 minutes");
    expect(await sms("+923111000004")).toBe("created");
  });

  it("allows 10 SMS an hour from one network", async () => {
    const ip = network(7);
    for (let i = 0; i < 10; i++)
      await earlier("+92311100100" + i, 1, "5 minutes", ip);
    expect(await sms("+923111001099", ip)).toBe("limited");
    expect(await sms("+923111001099", network(8))).toBe("created");
  });

  it("stops at the daily budget and lets test numbers through", async () => {
    await db.query("update private.sms_settings set daily_cap=40");
    const used = await db.query<{ n: number }>(
      "select count(*)::int as n from private.email_challenges where channel='sms' and created_at>now()-interval '24 hours'",
    );
    for (let i = used.rows[0].n; i < 40; i++)
      await earlier(
        "+9231220000" + String(i).padStart(2, "0"),
        1,
        "3 hours",
        network(9),
      );
    expect(await sms("+923122009999", network(3))).toBe("capped");
    expect(await sms("+923000000001", network(3))).toBe("created");
    expect(await sms("+923000000001", network(3))).toBe("cooldown");
    await db.query("update private.sms_settings set daily_cap=300");
  });

  it("never sends SMS codes for administrator actions", async () => {
    for (const purpose of [
      "admin",
      "settings",
      "commission",
      "owner-account",
      "sms-sender",
    ])
      expect(await sms("+923111000099", network(4), purpose)).toBe("invalid");
  });

  it("refuses everything while SMS is paused or switched off", async () => {
    await db.query("update private.sms_settings set enabled=false");
    expect(await sms("+923111000111", network(5))).toBe("paused");
    await db.query("update private.sms_settings set enabled=true");
    expect(await sms("+923111000111", network(5))).toBe("created");
  });

  it("does not count SMS against the email budget", async () => {
    const r = await db.query<{ status: string }>(
      "select private.issue_email_challenge(gen_random_uuid(),null,'budget@example.com','login',$1,$1,$2) as status",
      [hash, network(6)],
    );
    expect(r.rows[0].status).toBe("created");
  });

  it("records which way the code came in the audit log", async () => {
    const user = await createAccount(db, "patient", "Audit Channel");
    const id = "11111111-2222-4333-8444-555555555555";
    await db.query(
      `insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash,channel,delivered_at)
       values($1,$2,'+923133333333','login',$3,$3,$3,'sms',now())`,
      [id, user, hash],
    );
    const ok = await db.query<{ valid: boolean }>(
      "select private.consume_email_challenge($1,'+923133333333','login',$2,$2) as valid",
      [id, hash],
    );
    expect(ok.rows[0].valid).toBe(true);
    const audit = await db.query(
      "select 1 from public.audit_log where actor=$1 and action='sms_otp_verified:login'",
      [user],
    );
    expect(audit.rows.length).toBe(1);
  });
});

describe("SMS senders and automatic pause (migration 059)", () => {
  it("pauses SMS after three failed codes in a row and reports it once", async () => {
    await db.query(
      "update private.sms_settings set paused_at=null,consecutive_failures=0,enabled=true",
    );
    const outcome = async (ok: boolean) =>
      (
        await db.query<{ paused: boolean }>(
          "select private.sms_record_outcome($1) as paused",
          [ok],
        )
      ).rows[0].paused;
    expect(await outcome(false)).toBe(false);
    expect(await outcome(true)).toBe(false);
    expect(await outcome(false)).toBe(false);
    expect(await outcome(false)).toBe(false);
    expect(await outcome(false)).toBe(true);
    expect(await outcome(false)).toBe(false);
    expect(await sms("+923111000222", network(1))).toBe("paused");
  });

  it("lets only an administrator manage senders, and switches roles cleanly", async () => {
    const admin = await createAccount(db, "admin", "Admin Person");
    await db.query(
      `update public.identity_users set "twoFactorEnabled"=true where id=$1`,
      [admin],
    );
    const adminSession = await session(admin);
    const patientSession = await session(
      await createAccount(db, "patient", "Not Admin"),
    );
    const key = "k".repeat(40);
    expect(
      await fails(
        db.query(
          "select private.sms_save_sender($1,null,'Phone 1','dev1',0::smallint,$2)",
          [patientSession, key],
        ),
      ),
    ).toMatch(/Not permitted/);
    const save = async (label: string) =>
      (
        await db.query<{ id: string }>(
          "select private.sms_save_sender($1,null,$2,'dev1',0::smallint,$3) as id",
          [adminSession, label, key],
        )
      ).rows[0].id;
    const one = await save("Phone 1 (Jazz)");
    const two = await save("Phone 2 (Zong)");
    const three = await save("Phone 3");
    const role = async (id: string, r: string) =>
      db.query("select private.sms_set_role($1,$2,$3)", [adminSession, id, r]);
    const roles = async () =>
      Object.fromEntries(
        (
          await db.query<{ label: string; role: string }>(
            "select label,role from private.sms_senders",
          )
        ).rows.map((r) => [r.label, r.role]),
      );
    await role(one, "active");
    await role(two, "backup");
    expect(await roles()).toMatchObject({
      "Phone 1 (Jazz)": "active",
      "Phone 2 (Zong)": "backup",
      "Phone 3": "off",
    });
    // Make the backup active: the two swap.
    await role(two, "active");
    expect(await roles()).toMatchObject({
      "Phone 1 (Jazz)": "backup",
      "Phone 2 (Zong)": "active",
    });
    // A new phone made active: the old active one becomes the backup.
    await role(three, "active");
    expect(await roles()).toMatchObject({
      "Phone 1 (Jazz)": "off",
      "Phone 2 (Zong)": "backup",
      "Phone 3": "active",
    });
    // Making a sender active also lifts an automatic pause.
    const paused = await db.query<{ paused_at: string | null }>(
      "select paused_at from private.sms_settings",
    );
    expect(paused.rows[0].paused_at).toBeNull();
    await db.query("select private.sms_save_settings($1,false,50)", [
      adminSession,
    ]);
    expect(await sms("+923111000333", network(2))).toBe("paused");
    await db.query("select private.sms_save_settings($1,true,300)", [
      adminSession,
    ]);
    await db.query("select private.sms_delete_sender($1,$2)", [
      adminSession,
      one,
    ]);
    const audit = await db.query<{ action: string }>(
      "select action from public.audit_log where actor=$1 and action like 'sms_%'",
      [admin],
    );
    expect(audit.rows.map((r) => r.action)).toContain("sms_sender_deleted");
  });

  it("keeps sender keys away from the app's database role", async () => {
    const r = await db.query<{ ok: boolean }>(
      "select has_table_privilege('authenticated','private.sms_senders','select') as ok",
    );
    expect(r.rows[0].ok).toBe(false);
  });
});

describe("professionals need a verified number to be approved (migration 059)", () => {
  it("blocks the first approval without one", async () => {
    const r = await db.query<{ src: string }>(
      "select prosrc as src from pg_proc where proname='verify_provider'",
    );
    expect(r.rows[0].src).toContain("must verify a mobile number");
    // Only while phone sign-in is on (migration 060).
    expect(r.rows[0].src).toContain("private.phone_signin_on()");
  });
});

describe("phone sign-in switch (migration 060)", () => {
  it("starts off and only an administrator can turn it on, with an audit entry", async () => {
    const on = async () =>
      (
        await db.query<{ on: boolean }>(
          "select private.phone_signin_on() as on",
        )
      ).rows[0].on;
    expect(await on()).toBe(false);
    const patient = await createAccount(db, "patient", "Switch Patient");
    expect(
      await fails(
        db.query("select private.sms_set_phone_signin($1,true)", [
          await session(patient),
        ]),
      ),
    ).not.toBe("");
    expect(await on()).toBe(false);
    const admin = await createAccount(db, "admin", "Switch Admin");
    await db.query(
      `update public.identity_users set "twoFactorEnabled"=true where id=$1`,
      [admin],
    );
    await db.query("select private.sms_set_phone_signin($1,true)", [
      await session(admin),
    ]);
    expect(await on()).toBe(true);
    const audit = await db.query<{ action: string }>(
      "select action from public.audit_log where actor=$1 and action like 'phone_signin%'",
      [admin],
    );
    expect(audit.rows.map((r) => r.action)).toEqual(["phone_signin_on"]);
    await db.query("update private.sms_settings set phone_signin=false");
  });
});
