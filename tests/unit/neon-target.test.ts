import { describe, expect, it } from "vitest";
// prettier-ignore
// @ts-expect-error Operational script is intentionally executable JavaScript.
import { assertApprovedTarget, readTarget } from "../../scripts/neon-approved-target.mjs";

const target = {
  database: "careathome",
  approvedHosts: [
    "ep-approved.c-4.ap-southeast-1.aws.neon.tech",
    "ep-branch.c-4.ap-southeast-1.aws.neon.tech",
  ],
};
const url = (host: string, path = "/careathome") =>
  new URL(`postgresql://owner:synthetic@${host}${path}`);

describe("approved CareAtHome database targets", () => {
  it("accepts every listed host with the CareAtHome database", () => {
    for (const host of target.approvedHosts)
      expect(() => assertApprovedTarget(url(host), target)).not.toThrow();
  });
  it("refuses an unlisted host", () => {
    expect(() =>
      assertApprovedTarget(url("ep-other.neon.tech"), target),
    ).toThrow("Refusing to use an unapproved CareAtHome database target.");
  });
  it("refuses a different database on an approved host", () => {
    expect(() =>
      assertApprovedTarget(url(target.approvedHosts[0], "/neondb"), target),
    ).toThrow("Refusing to use an unapproved CareAtHome database target.");
  });
  it("approves the client-account (careathome362) database host only", () => {
    expect(readTarget().approvedHosts).toEqual([
      "ep-damp-dew-bi1ll1oi.c-5.ap-southeast-1.aws.neon.tech",
    ]);
  });
});
