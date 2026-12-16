import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDatabase } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await freshDatabase();
});

/** A Karachi (UTC+5) wall-clock time on the next given ISO weekday, at least `minDays` ahead. */
function karachi(isoWeekday: number, hour: number, minDays = 3): Date {
  const d = new Date(Date.now() + minDays * 86400000);
  for (;;) {
    const local = new Date(d.getTime() + 5 * 3600000);
    const dow = local.getUTCDay() === 0 ? 7 : local.getUTCDay();
    if (dow === isoWeekday) {
      const day = local.toISOString().slice(0, 10);
      return new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+05:00`);
    }
    d.setTime(d.getTime() + 86400000);
  }
}
async function schedule(first: Date, weekdays: number[], visits: number) {
  const result = await db.query<{ dates: Date[] }>(
    "select public.course_schedule($1,$2::integer[],$3) as dates",
    [first.toISOString(), weekdays, visits],
  );
  return result.rows[0].dates.map((d) => new Date(d));
}
const karachiDay = (d: Date) => {
  const local = new Date(d.getTime() + 5 * 3600000);
  return local.getUTCDay() === 0 ? 7 : local.getUTCDay();
};
const karachiHour = (d: Date) =>
  new Date(d.getTime() + 5 * 3600000).getUTCHours();

describe("care course schedule", () => {
  it("weekly dates on chosen weekdays at the same local time", async () => {
    const first = karachi(1, 10);
    const dates = await schedule(first, [1, 4], 4);
    expect(dates).toHaveLength(4);
    expect(dates.map(karachiDay)).toEqual([1, 4, 1, 4]);
    expect(dates.map(karachiHour)).toEqual([10, 10, 10, 10]);
    expect(dates[0].getTime()).toBe(first.getTime());
    expect(dates[2].getTime() - dates[0].getTime()).toBe(7 * 86400000);
  });

  it("weekdays that wrap the week keep their order", async () => {
    const first = karachi(4, 9);
    const dates = await schedule(first, [4, 1], 4);
    expect(dates.map(karachiDay)).toEqual([4, 1, 4, 1]);
    expect(dates[1].getTime() - dates[0].getTime()).toBe(4 * 86400000);
  });

  it("refuses a first start on an unlisted weekday", async () => {
    await expect(schedule(karachi(2, 10), [1, 4], 4)).rejects.toThrow(
      "Start on one of the chosen weekdays",
    );
  });

  it("refuses 0 or 4 weekdays and out-of-range days", async () => {
    const first = karachi(1, 10);
    for (const days of [[], [1, 2, 3, 4], [1, 8]])
      await expect(schedule(first, days, 4)).rejects.toThrow(
        "Choose 1 to 3 weekdays",
      );
  });

  it("refuses 1 or 13 visits", async () => {
    const first = karachi(1, 10);
    for (const visits of [1, 13])
      await expect(schedule(first, [1], visits)).rejects.toThrow(
        "Choose 2 to 12 visits",
      );
  });

  it("refuses a schedule ending beyond 180 days", async () => {
    const first = karachi(1, 10, 170);
    await expect(schedule(first, [1], 4)).rejects.toThrow(
      "Choose a course within 180 days",
    );
  });
});
