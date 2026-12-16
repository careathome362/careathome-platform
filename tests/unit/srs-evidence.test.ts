// Application-level evidence for SRS v1.1 requirements that had code but no recorded test.
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("playwright", () => ({ chromium: { launch: vi.fn() } }));
vi.mock("@sparticuz/chromium", () => ({
  default: { executablePath: vi.fn(), args: [] },
}));
import {
  registrationSchema,
  loginSchema,
} from "../../src/modules/accounts/validation";
import { definitions } from "../../src/modules/care/action-definitions";
import { reportHtml } from "../../src/lib/pdf";
import type { Report } from "../../src/modules/care/types";

const patient = {
  name: "Demo Patient",
  email: "patient@example.test",
  password: "SyntheticPass123!",
  role: "patient",
};

describe("FR-003: email and phone formats are validated before reaching the database", () => {
  it("rejects malformed email addresses on registration and sign-in", () => {
    for (const email of [
      "patient",
      "patient@",
      "@example.test",
      "a b@example.test",
    ]) {
      expect(registrationSchema.safeParse({ ...patient, email }).success).toBe(
        false,
      );
      expect(loginSchema.safeParse({ email, password: "x" }).success).toBe(
        false,
      );
    }
  });
  it("requires a name and a long enough password", () => {
    expect(
      registrationSchema.safeParse({ ...patient, name: " " }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...patient, password: "short" }).success,
    ).toBe(false);
  });
  it("checks the professional's phone number format", () => {
    const phone = (
      definitions.provider.schema as unknown as {
        shape: { p_phone: { safeParse(v: unknown): { success: boolean } } };
      }
    ).shape.p_phone;
    expect(phone.safeParse("+92 300 1234567").success).toBe(true);
    expect(phone.safeParse("0300-1234567").success).toBe(true);
    expect(phone.safeParse("call me").success).toBe(false);
    expect(phone.safeParse("12").success).toBe(false);
  });
});

const report = (adapter: string): Report => ({
  id: "r1",
  patient_id: "p1",
  creator: "p1",
  period_start: "2026-12-01",
  period_end: "2026-12-08",
  title: "Care journey report",
  summary: "Walking improved across two visits (Visit 1, Visit 2).",
  adapter,
  reviewed_at: "2026-12-09T00:00:00Z",
  created_at: "2026-12-09T00:00:00Z",
  source_records: [
    {
      id: "s1",
      booking_id: "b1",
      patient_id: "p1",
      provider_id: "n1",
      service_id: "v1",
      visit_at: "2026-12-05T05:00:00Z",
      observations: "Walked 20 metres with a frame <script>alert(1)</script>",
      patient_report: "Less pain at night.",
      notes: "",
      mobility_minutes: 15,
      author_name: "Nurse Sara",
      created_at: "2026-12-05T06:00:00Z",
      amendments: [],
    },
  ],
});

describe("FR-058 / FR-060 / FR-062 / NFR-017: the PDF report", () => {
  it("states the period and lists every source record with its author", () => {
    const html = reportHtml(report("local-template-v1"));
    expect(html).toContain("2026-12-01");
    expect(html).toContain("2026-12-08");
    expect(html).toContain("Nurse Sara");
    expect(html).toContain("Reviewed source records");
  });
  it("keeps provider observations apart from what the patient reported (FR-055)", () => {
    const html = reportHtml(report("local-template-v1"));
    expect(html).toContain("Provider observations");
    expect(html).toContain("Patient-reported experience");
  });
  it("labels an AI summary as machine-written, fallible and not a diagnosis", () => {
    const html = reportHtml(report("ai:claude"));
    expect(html).toContain("AI-written summary");
    expect(html).toContain("can contain mistakes");
    expect(html).toContain("Not a diagnosis, prescription or prediction");
    expect(html).toContain("Summary written by an AI service");
  });
  it("does not label a template summary as AI", () => {
    const html = reportHtml(report("local-template-v1"));
    expect(html).not.toContain("AI-written summary");
    expect(html).toContain("Generated locally");
  });
  it("escapes record text so notes cannot inject markup into the PDF", () => {
    const html = reportHtml(report("local-template-v1"));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
