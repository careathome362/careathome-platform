import { describe, expect, it, vi } from "vitest";
import { looksLikePhoneNumber } from "../../src/modules/chat/phone";
import { createDataClient } from "../../src/lib/database/data-client";

describe("phone number reminder", () => {
  it("spots Pakistani mobile numbers and long digit runs", () => {
    expect(looksLikePhoneNumber("Call me on 0301 2345678")).toBe(true);
    expect(looksLikePhoneNumber("+92 301-2345678")).toBe(true);
    expect(looksLikePhoneNumber("my number 923012345678")).toBe(true);
    expect(looksLikePhoneNumber("0300-1234-567")).toBe(true);
  });
  it("ignores times, dates and short numbers", () => {
    expect(looksLikePhoneNumber("See you at 10:30")).toBe(false);
    expect(looksLikePhoneNumber("Visit on 12/12/2026")).toBe(false);
    expect(looksLikePhoneNumber("House 42, Street 7")).toBe(false);
  });
});

describe("chat data access", () => {
  it("reads messages and chats as rows and allows sending", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [{ id: "m1" }] });
    const client = createDataClient(execute);
    expect(
      (await client.rpc("chat_messages_for", { p_thread: "t" })).data,
    ).toEqual([{ id: "m1" }]);
    expect((await client.rpc("chat_threads", {})).data).toEqual([{ id: "m1" }]);
    for (const name of ["send_message", "mark_chat_read"])
      expect((await client.rpc(name, {})).error).toBeNull();
  });
});
