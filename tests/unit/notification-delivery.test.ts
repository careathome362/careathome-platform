import { describe, expect, it } from "vitest";
import { deliverQueuedEmails } from "../../src/modules/notifications/deliver";

type Row = {
  id: string;
  email: string;
  title: string;
  body: string;
  attempts: number;
  language: string;
  booking_id: string | null;
};

/** A pool that returns the given queue once and records every finish_email call. */
function fakePool(rows: Row[]) {
  const finished: [string, boolean][] = [];
  let claimed = false;
  const pool = {
    async query(sql: string, params: unknown[] = []) {
      if (sql.includes("claim_emails")) {
        const out = claimed ? [] : rows;
        claimed = true;
        return { rows: out };
      }
      if (sql.includes("finish_email"))
        finished.push([params[0] as string, params[1] as boolean]);
      return { rows: [] };
    },
  };
  return { pool, finished };
}
const row = (over: Partial<Row>): Row => ({
  id: "n1",
  email: "ayesha@example.com",
  title: "Visit confirmed",
  body: "Open your workspace for the latest information.",
  attempts: 1,
  language: "en",
  booking_id: null,
  ...over,
});

describe("delivering queued notification emails", () => {
  it("sends each queued email with a link to its visit and marks it delivered", async () => {
    const { pool, finished } = fakePool([
      row({ id: "a", booking_id: "b1", language: "ur" }),
      row({ id: "b", booking_id: null }),
    ]);
    const sent: { to: string; subject: string; url?: string; lang?: string }[] =
      [];
    const result = await deliverQueuedEmails(
      pool as never,
      async (mail) => void sent.push(mail),
      "https://app.example",
    );
    expect(result).toEqual({ sent: 2, failed: 0 });
    expect(sent[0]).toMatchObject({
      to: "ayesha@example.com",
      subject: "Visit confirmed",
      url: "https://app.example/dashboard/bookings/b1",
      lang: "ur",
    });
    expect(sent[1].url).toBe("https://app.example/dashboard/notifications");
    expect(finished).toEqual([
      ["a", true],
      ["b", true],
    ]);
  });

  it("records a failed send so it is retried later", async () => {
    const { pool, finished } = fakePool([row({ id: "a" })]);
    const result = await deliverQueuedEmails(
      pool as never,
      async () => {
        throw new Error("SMTP down");
      },
      "https://app.example",
    );
    expect(result).toEqual({ sent: 0, failed: 1 });
    expect(finished).toEqual([["a", false]]);
  });

  it("does nothing when the queue is empty", async () => {
    const { pool, finished } = fakePool([]);
    expect(
      await deliverQueuedEmails(
        pool as never,
        async () => undefined,
        "https://app.example",
      ),
    ).toEqual({ sent: 0, failed: 0 });
    expect(finished).toEqual([]);
  });
});
