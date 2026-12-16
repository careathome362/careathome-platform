import { describe, expect, it, vi } from "vitest";
import {
  checkedBadge,
  checklistSummary,
  councilFor,
  dateLabel,
  isoDate,
  dateRule,
  formatCnic,
  kindLabels,
  registerLinks,
  requiredKinds,
} from "../../src/modules/verification/checklist";
import {
  cronAuthorized,
  runDailyJob,
} from "../../src/modules/verification/daily-job";
import { definitions } from "../../src/modules/care/action-definitions";
import { safeError } from "../../src/modules/care/action-errors";
import { createDataClient } from "../../src/lib/database/data-client";

const id = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const secret = "synthetic-cron-secret-0001";

describe("the verification checklist", () => {
  it("lists the agreed items per profession", () => {
    expect(requiredKinds("nurse")).toEqual([
      "cnic_front",
      "cnic_back",
      "police_certificate",
      "pnmc_licence",
    ]);
    expect(requiredKinds("physiotherapist")).toEqual([
      "cnic_front",
      "cnic_back",
      "police_certificate",
      "degree",
      "ahpc_certificate",
    ]);
    expect(kindLabels.police_certificate).toBe("Police character certificate");
    expect(councilFor("nurse")).toBe("PNMC");
    expect(councilFor("physiotherapist")).toBe("AHPC");
  });
  it("asks for the right date per item", () => {
    expect(dateRule("pnmc_licence")).toBe("expiry");
    expect(dateRule("cnic_front")).toBe("expiry-or-lifetime");
    expect(dateRule("police_certificate")).toBe("issued");
    expect(dateRule("degree")).toBe("none");
    expect(dateRule("ahpc_certificate")).toBe("optional-expiry");
  });
  it("formats CNICs and refuses anything else", () => {
    expect(formatCnic("3520212345671")).toBe("35202-1234567-1");
    expect(formatCnic("35202-1234567-1")).toBe("35202-1234567-1");
    expect(formatCnic("35202 1234567 1")).toBe("35202-1234567-1");
    expect(formatCnic("123")).toBeNull();
    expect(formatCnic("35202-12345a7-1")).toBeNull();
  });
  it("links to PNMC only, until the AHPC register is confirmed, and words the patient badge", () => {
    expect(registerLinks).toEqual({
      PNMC: "https://online.pnmc.gov.pk/",
      AHPC: null,
    });
    expect(checkedBadge("nurse")).toBe(
      "ID, police certificate and PNMC licence checked",
    );
    expect(checkedBadge("physiotherapist")).toBe(
      "ID, police certificate, degree and AHPC registration checked",
    );
  });
});

describe("database dates", () => {
  it("read pg's local-midnight Dates and plain strings alike", () => {
    expect(isoDate(new Date(2026, 10, 22))).toBe("2026-11-22");
    expect(isoDate("2026-11-22")).toBe("2026-11-22");
    expect(isoDate(null)).toBeNull();
    expect(isoDate("soon")).toBeNull();
    expect(dateLabel(new Date(2027, 2, 12))).toBe("12 Mar 2027");
    expect(dateLabel(null)).toBeNull();
  });
});

describe("the administrators' card summary", () => {
  it("counts required items accepted and current, and copies waiting", () => {
    const docs = [
      { kind: "cnic_front", review_status: "Accepted", expires_on: null },
      {
        kind: "cnic_back",
        review_status: "Accepted",
        expires_on: new Date(2026, 0, 1),
      },
      {
        kind: "police_certificate",
        review_status: "Waiting",
        expires_on: "2027-06-01",
      },
      {
        kind: "pnmc_licence",
        review_status: "Accepted",
        expires_on: "2027-06-01",
      },
      { kind: "other", review_status: "Waiting", expires_on: null },
    ];
    expect(checklistSummary("nurse", docs, "2026-11-22")).toEqual({
      accepted: 2,
      required: 4,
      waiting: 2,
    });
    expect(checklistSummary("physiotherapist", [], "2026-11-22")).toEqual({
      accepted: 0,
      required: 5,
      waiting: 0,
    });
  });
});

describe("the daily job", () => {
  it("checks the secret in constant time", () => {
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(cronAuthorized(null, secret)).toBe(false);
  });
  it("refuses without a configured secret or with the wrong one, and reports failures", async () => {
    const run = vi.fn().mockResolvedValue(3);
    expect(await runDailyJob(`Bearer ${secret}`, undefined, run)).toEqual({
      status: 503,
      body: { error: "Daily job not configured" },
    });
    expect(await runDailyJob("Bearer short", "short", run)).toEqual({
      status: 503,
      body: { error: "Daily job not configured" },
    });
    expect(await runDailyJob("Bearer wrong", secret, run)).toEqual({
      status: 401,
      body: { error: "Not permitted" },
    });
    expect(run).not.toHaveBeenCalled();
    expect(await runDailyJob(`Bearer ${secret}`, secret, run)).toEqual({
      status: 200,
      body: { reminders: 3 },
    });
    const failing = vi.fn().mockRejectedValue(new Error("database down"));
    expect(await runDailyJob(`Bearer ${secret}`, secret, failing)).toEqual({
      status: 500,
      body: { error: "Daily job failed" },
    });
  });
  it("reports every count when the job does several things", async () => {
    const run = vi.fn().mockResolvedValue({
      reminders: 1,
      visitReminders: 4,
      tidied: 0,
      sent: 6,
    });
    expect(await runDailyJob(`Bearer ${secret}`, secret, run)).toEqual({
      status: 200,
      body: { reminders: 1, visitReminders: 4, tidied: 0, sent: 6 },
    });
  });
});

describe("verification actions", () => {
  it("map to their database functions with the fields they need", () => {
    expect(definitions.registration.rpc).toBe("save_registration");
    expect(definitions.registration.tab).toBe("profile");
    expect(
      definitions.registration.schema.parse({
        p_cnic: "35202-1234567-1",
        p_number: "PNMC-1",
      }),
    ).toEqual({
      p_cnic: "35202-1234567-1",
      p_number: "PNMC-1",
    });
    expect(definitions.review_document.rpc).toBe("review_document");
    expect(
      definitions.review_document.schema.parse({
        p_credential: id,
        p_accept: "false",
        p_note: "Blurry photo",
      }),
    ).toEqual({
      p_credential: id,
      p_accept: false,
      p_note: "Blurry photo",
    });
    expect(
      definitions.review_document.schema.parse({
        p_credential: id,
        p_accept: "true",
      }),
    ).toMatchObject({ p_accept: true });
    expect(
      definitions.check_registration.schema.parse({
        p_provider: id,
        p_item: "cnic",
        p_checked: "true",
      }),
    ).toEqual({
      p_provider: id,
      p_item: "cnic",
      p_checked: true,
    });
    expect(
      definitions.check_registration.schema.safeParse({
        p_provider: id,
        p_item: "photo",
        p_checked: "true",
      }).success,
    ).toBe(false);
    for (const op of ["review_document", "check_registration"])
      expect(definitions[op].tab).toBe("providers");
  });
  it("shows the verification messages unchanged", () => {
    for (const message of [
      "Choose the document type",
      "Enter the expiry date printed on the document",
      "A police certificate must be issued within the last 12 months",
      "Enter a 13-digit CNIC number",
      "Enter your council registration number",
      "A note is required when asking for a new copy",
      "Complete profile, service, accepted documents and registration checks required",
      "This CNIC is already registered to another professional",
    ])
      expect(safeError(message)).toBe(message);
  });
  it("reads the checklist and registration as rows", async () => {
    const execute = vi
      .fn()
      .mockResolvedValue({ rows: [{ kind: "cnic_front" }] });
    const client = createDataClient(execute);
    for (const name of [
      "verification_checklist",
      "my_registration",
      "registration_for",
    ])
      expect((await client.rpc(name, {})).data).toEqual([
        { kind: "cnic_front" },
      ]);
    for (const name of [
      "register_document",
      "review_document",
      "save_registration",
      "check_registration",
    ])
      expect((await client.rpc(name, {})).error).toBeNull();
    expect(() => client.from("provider_registration")).toThrow();
  });
});
