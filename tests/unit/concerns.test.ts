import { describe, expect, it, vi } from "vitest";
import { definitions } from "../../src/modules/care/action-definitions";
import { safeError } from "../../src/modules/care/action-errors";
import {
  concernCategories,
  concernStatuses,
} from "../../src/modules/concerns/categories";
import { createDataClient } from "../../src/lib/database/data-client";

const id = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";

describe("concern categories", () => {
  it("lists the agreed categories and statuses", () => {
    expect(concernCategories).toEqual([
      "Safety concern",
      "Professional conduct",
      "Service quality",
      "Payment",
      "Privacy",
      "Inappropriate message",
      "Other",
    ]);
    expect(concernStatuses).toEqual([
      "Open",
      "In review",
      "Resolved",
      "Dismissed",
    ]);
  });
});

describe("concern actions", () => {
  it("reports need a category and a 10 to 2,000 character description", () => {
    expect(definitions.report_concern.rpc).toBe("report_concern");
    const valid = {
      p_category: "Safety concern",
      p_description: "The professional seemed unwell.",
      p_booking: id,
      p_course: "",
      p_thread: "",
    };
    const parsed = definitions.report_concern.schema.safeParse(valid);
    expect(parsed.success).toBe(true);
    expect(
      definitions.report_concern.schema.safeParse({
        ...valid,
        p_category: "Complaint",
      }).success,
    ).toBe(false);
    expect(
      definitions.report_concern.schema.safeParse({
        ...valid,
        p_description: "short",
      }).success,
    ).toBe(false);
  });
  it("administrators update status and add notes", () => {
    expect(definitions.update_concern.rpc).toBe("update_concern");
    expect(
      definitions.update_concern.schema.safeParse({
        p_report: id,
        p_status: "In review",
        p_outcome: "",
      }).success,
    ).toBe(true);
    expect(
      definitions.update_concern.schema.safeParse({
        p_report: id,
        p_status: "Open",
        p_outcome: "",
      }).success,
    ).toBe(false);
    expect(definitions.concern_note.rpc).toBe("add_concern_note");
    expect(
      definitions.concern_note.schema.safeParse({
        p_report: id,
        p_body: "Called the patient.",
      }).success,
    ).toBe(true);
    expect(definitions.update_concern.tab).toBe("concerns");
  });
  it("shows concern messages unchanged", () => {
    for (const message of [
      "Choose a category and describe the concern in 10 to 2,000 characters",
      "You can report at most 5 concerns a day",
      "You can only report visits, courses or chats you are part of",
      "Invalid status change",
      "An outcome note is required",
    ])
      expect(safeError(message)).toBe(message);
  });
  it("reads reports, notes and reported chats", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [{ body: "hi" }] });
    const client = createDataClient(execute);
    expect(() => client.from("concern_reports")).not.toThrow();
    expect(() => client.from("concern_notes")).not.toThrow();
    expect((await client.rpc("reported_chat", { p_report: id })).data).toEqual([
      { body: "hi" },
    ]);
    for (const name of ["report_concern", "update_concern", "add_concern_note"])
      expect((await client.rpc(name, {})).error).toBeNull();
  });
});
