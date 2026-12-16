import { describe, expect, it, vi } from "vitest";
import {
  deliverQueuedPushes,
  type OutgoingPush,
} from "../../src/modules/notifications/deliver";

describe("push delivery (FR-076, FR-077)", () => {
  it("sends the title only, links to the visit, and records each outcome", async () => {
    const queued = [
      {
        id: "1",
        endpoint: "https://p/1",
        p256dh: "k",
        auth: "a",
        title: "Visit update: Confirmed",
        booking_id: "b1",
      },
      {
        id: "2",
        endpoint: "https://p/2",
        p256dh: "k",
        auth: "a",
        title: "New message",
        booking_id: null,
      },
      {
        id: "3",
        endpoint: "https://p/3",
        p256dh: "k",
        auth: "a",
        title: "Reminder",
        booking_id: null,
      },
    ];
    const query = vi.fn(async (sql: string) =>
      sql.includes("claim_pushes") ? { rows: queued } : { rows: [] },
    );
    const sent: OutgoingPush[] = [];
    const send = vi.fn(async (push: OutgoingPush) => {
      sent.push(push);
      if (push.endpoint.endsWith("/2")) return "gone" as const;
      if (push.endpoint.endsWith("/3")) throw new Error("network");
      return "sent" as const;
    });
    const totals = await deliverQueuedPushes({ query } as never, send);
    expect(totals).toEqual({ sent: 1, failed: 1, gone: 1 });
    expect(sent[0].payload).toEqual({
      title: "Visit update: Confirmed",
      body: "Open CareAtHome to see the details.",
      url: "/dashboard/bookings/b1",
    });
    expect(sent[1].payload.url).toBe("/dashboard/notifications");
    expect(query).toHaveBeenCalledWith("select public.finish_push($1,$2,$3)", [
      "1",
      true,
      false,
    ]);
    expect(query).toHaveBeenCalledWith("select public.finish_push($1,$2,$3)", [
      "2",
      false,
      true,
    ]);
    expect(query).toHaveBeenCalledWith("select public.finish_push($1,$2,$3)", [
      "3",
      false,
      false,
    ]);
  });
});
