import { describe, expect, it } from "vitest";
import { verificationNextStep } from "../../src/modules/care/verification";
import { definitions } from "../../src/modules/care/action-definitions";

describe("verification next steps shown to professionals (FR-013)", () => {
  it("tells a professional what to do for each status", () => {
    expect(verificationNextStep("Pending")).toBe(
      "Your application is with the care team for review. You'll be notified when a decision is recorded.",
    );
    expect(verificationNextStep("Resubmission Required")).toBe(
      "The care team needs more from you. Read the note below, then upload a new document or update and save your profile to send it back for review.",
    );
    expect(verificationNextStep("Verified")).toBe(
      "You're verified. Patients can find and request you once you add availability.",
    );
    expect(verificationNextStep("Rejected")).toBe(
      "Your application was not approved. Read the note below; you can update and save your profile to apply again.",
    );
    expect(verificationNextStep("Suspended")).toBe(
      "Your profile is suspended and hidden from patients. Contact the care team through Help & support.",
    );
  });
  it("falls back to a general message", () => {
    expect(verificationNextStep("Unknown")).toBe(
      "Contact the care team through Help & support.",
    );
  });
});

describe("verification decision action", () => {
  it("accepts the Resubmission Required decision with a note", () => {
    const valid = {
      p_provider: "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b",
      p_status: "Resubmission Required",
      p_reason: "Upload a current certificate",
    };
    expect(definitions.verify.schema.safeParse(valid).success).toBe(true);
    expect(
      definitions.verify.schema.safeParse({ ...valid, p_status: "Approved" })
        .success,
    ).toBe(false);
  });
});
