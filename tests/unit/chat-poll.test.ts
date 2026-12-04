import { describe, expect, it } from "vitest";
import { chatPollDelay, unseen } from "../../src/modules/chat/poll";

describe("which fetched messages are really new", () => {
  it("drops messages already on screen (the last one comes back again because times are rounded)", () => {
    const known = new Set(["a", "b"]);
    expect(unseen([{ id: "b" }], known)).toEqual([]);
    expect(unseen([{ id: "b" }, { id: "c" }], known)).toEqual([{ id: "c" }]);
    expect(unseen([], known)).toEqual([]);
  });
});

describe("how often an open chat checks for new messages", () => {
  it("checks every 5 seconds during a conversation", () => {
    for (const quiet of [0, 1, 5]) expect(chatPollDelay(quiet)).toBe(5000);
  });
  it("slows down step by step while the chat is quiet, never past 30 seconds", () => {
    expect(chatPollDelay(6)).toBe(10000);
    expect(chatPollDelay(11)).toBe(10000);
    expect(chatPollDelay(12)).toBe(20000);
    expect(chatPollDelay(23)).toBe(20000);
    expect(chatPollDelay(24)).toBe(30000);
    expect(chatPollDelay(10000)).toBe(30000);
  });
  it("treats odd counts as a fresh conversation", () => {
    expect(chatPollDelay(-1)).toBe(5000);
    expect(chatPollDelay(Number.NaN)).toBe(5000);
  });
  it("makes an idle chat left open for 10 minutes check far less often", () => {
    let elapsed = 0;
    let checks = 0;
    while (elapsed + chatPollDelay(checks) <= 600000) {
      elapsed += chatPollDelay(checks);
      checks++;
    }
    // Every 5 seconds would be 120 checks.
    expect(checks).toBeLessThanOrEqual(35);
  });
});
