import { describe, it, expect, afterEach } from "vitest";
import { getSummaryAdapter } from "../../src/modules/reports/adapter";
afterEach(() => {
  delete process.env.CARE_SUMMARY_ADAPTER;
});
describe("summary configuration boundary", () => {
  it("uses only the local, non-network adapter by default", () => {
    expect(getSummaryAdapter()).toMatchObject({
      name: "local-template-v1",
      externalDataTransfer: false,
    });
  });
  it("rejects an unavailable external adapter instead of sending records", () => {
    process.env.CARE_SUMMARY_ADAPTER = "remote-ai";
    expect(() => getSummaryAdapter()).toThrow(
      "original care records are unchanged",
    );
  });
});
describe("the optional AI adapter", () => {
  it("is used only when switched on with a key", () => {
    expect(
      getSummaryAdapter({
        CARE_SUMMARY_ADAPTER: "claude",
        ANTHROPIC_API_KEY: "test",
      } as unknown as NodeJS.ProcessEnv),
    ).toMatchObject({
      name: "claude",
      externalDataTransfer: true,
    });
    expect(() =>
      getSummaryAdapter({
        CARE_SUMMARY_ADAPTER: "claude",
      } as unknown as NodeJS.ProcessEnv),
    ).toThrow("original care records are unchanged");
  });
});
