import { describe, expect, it, vi } from "vitest";
import {
  distanceLabel,
  flagLabel,
  mapLink,
  readPosition,
} from "../../src/modules/safety/location";
import {
  emergencyNumbers,
  lateStartMinutes,
  sosWindowOpen,
} from "../../src/modules/safety/sos";
import { definitions } from "../../src/modules/care/action-definitions";
import { safeError } from "../../src/modules/care/action-errors";
import { bookingSchema } from "../../src/modules/bookings/validation";
import { courseSchema } from "../../src/modules/courses/validation";
import { createDataClient } from "../../src/lib/database/data-client";

const id = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
type Geo = Pick<Geolocation, "getCurrentPosition">;
const geo = (
  behave: (ok: PositionCallback, fail: PositionErrorCallback) => void,
): Geo => ({
  getCurrentPosition: (ok, fail) => behave(ok, fail ?? (() => {})),
});

describe("reading the phone's position", () => {
  it("returns the position and accuracy", async () => {
    const g = geo((ok) =>
      ok({
        coords: { latitude: 34.0151, longitude: 71.5249, accuracy: 18 },
      } as GeolocationPosition),
    );
    expect(await readPosition(1000, g)).toEqual({
      lat: 34.0151,
      lng: 71.5249,
      accuracy: 18,
    });
  });
  it("returns null when refused, unsupported or too slow", async () => {
    expect(
      await readPosition(
        1000,
        geo((_, fail) => fail({ code: 1 } as GeolocationPositionError)),
      ),
    ).toBeNull();
    expect(await readPosition(1000, undefined)).toBeNull();
    expect(
      await readPosition(
        20,
        geo(() => {}),
      ),
    ).toBeNull();
  });
});

describe("safety labels", () => {
  it("formats distances like the database does", () => {
    expect(distanceLabel(44)).toBe("40 m");
    expect(distanceLabel(995)).toBe("1.0 km");
    expect(distanceLabel(994)).toBe("990 m");
    expect(distanceLabel(1000)).toBe("1.0 km");
    expect(distanceLabel(2100)).toBe("2.1 km");
  });
  it("names flags and builds a map link", () => {
    expect(flagLabel("far")).toBe("Far from the address");
    expect(flagLabel("no_location")).toBe("Location not shared");
    expect(flagLabel(null)).toBeNull();
    expect(mapLink(34.0151, 71.5249)).toBe(
      "https://www.openstreetmap.org/?mlat=34.0151&mlon=71.5249#map=18/34.0151/71.5249",
    );
  });
  it("lists the nationwide emergency numbers", () => {
    expect(emergencyNumbers).toEqual([
      { label: "Rescue 1122", tel: "1122" },
      { label: "Police 15", tel: "15" },
    ]);
  });
});

describe("SOS window and late starts", () => {
  const now = Date.parse("2026-12-01T10:00:00Z");
  const at = (minutes: number) => new Date(now + minutes * 60000).toISOString();
  const visit = (status: string, start: number, end: number) => ({
    status,
    starts_at: at(start),
    ends_at: at(end),
  });
  it("is open from 1 hour before to 2 hours after the visit", () => {
    expect(sosWindowOpen(visit("Confirmed", 60, 120), now)).toBe(true);
    expect(sosWindowOpen(visit("Confirmed", 61, 121), now)).toBe(false);
    expect(sosWindowOpen(visit("Completed", -180, -120), now)).toBe(true);
    expect(sosWindowOpen(visit("Completed", -181, -121), now)).toBe(false);
    expect(sosWindowOpen(visit("In Progress", -10, 50), now)).toBe(true);
    expect(sosWindowOpen(visit("Requested", 10, 70), now)).toBe(false);
    expect(sosWindowOpen(visit("Cancelled", 10, 70), now)).toBe(false);
  });
  it("counts minutes past the start only for confirmed visits not yet started", () => {
    expect(lateStartMinutes(visit("Confirmed", -20, 40), now)).toBe(20);
    expect(lateStartMinutes(visit("Confirmed", 5, 65), now)).toBeNull();
    expect(lateStartMinutes(visit("In Progress", -20, 40), now)).toBeNull();
  });
});

describe("safety actions", () => {
  it("start and finish accept a position, and never fail over a bad one", () => {
    const start = definitions.start.schema;
    expect(
      start.parse({
        p_booking: id,
        p_lat: "34.0151",
        p_lng: "71.5249",
        p_accuracy: "20",
      }),
    ).toEqual({
      p_booking: id,
      p_lat: 34.0151,
      p_lng: 71.5249,
      p_accuracy: 20,
    });
    expect(
      start.parse({ p_booking: id, p_lat: "", p_lng: "", p_accuracy: "" }),
    ).toEqual({
      p_booking: id,
      p_lat: null,
      p_lng: null,
      p_accuracy: null,
    });
    expect(
      start.parse({
        p_booking: id,
        p_lat: "95",
        p_lng: "abc",
        p_accuracy: "-3",
      }),
    ).toEqual({
      p_booking: id,
      p_lat: null,
      p_lng: null,
      p_accuracy: null,
    });
    expect(start.parse({ p_booking: id })).toMatchObject({
      p_lat: null,
      p_lng: null,
    });
    const complete = definitions.complete.schema.parse({
      p_booking: id,
      p_observations: "Synthetic observation",
      p_patient_report: "",
      p_notes: "",
      p_mobility: "",
      p_lat: "34.0151",
      p_lng: "71.5249",
      p_accuracy: "",
    });
    expect(complete).toMatchObject({
      p_lat: 34.0151,
      p_lng: 71.5249,
      p_accuracy: null,
    });
  });
  it("emergency contacts save to the profile and leave detailed checks to the database", () => {
    expect(definitions.emergency_contact.rpc).toBe("save_emergency_contact");
    expect(definitions.emergency_contact.tab).toBe("profile");
    expect(
      definitions.emergency_contact.schema.parse({
        p_position: "1",
        p_name: "Omar Khan",
        p_relationship: "Son",
        p_phone: "+92 300 0000001",
      }),
    ).toEqual({
      p_position: 1,
      p_name: "Omar Khan",
      p_relationship: "Son",
      p_phone: "+92 300 0000001",
      p_delete: false,
    });
    expect(
      definitions.emergency_contact.schema.safeParse({
        p_position: "3",
        p_name: "",
        p_relationship: "",
        p_phone: "",
      }).success,
    ).toBe(false);
  });
  it("booking and course requests take an optional visit position", () => {
    const base = {
      service: id,
      start: "2027-01-04T10:00",
      address: "12 Garden Lane",
      area: "Peshawar",
      requestKey: id,
    };
    expect(
      bookingSchema.parse({ ...base, lat: "34.0151", lng: "71.5249" }),
    ).toMatchObject({ lat: 34.0151, lng: 71.5249 });
    expect(bookingSchema.parse(base)).toMatchObject({ lat: null, lng: null });
    expect(
      courseSchema.parse({
        ...base,
        weekdays: ["1"],
        visits: "4",
        lat: "",
        lng: "",
      }),
    ).toMatchObject({ lat: null, lng: null });
  });
  it("shows the safety messages unchanged", () => {
    for (const message of [
      "Location must be a valid position",
      "SOS is available from 1 hour before to 2 hours after the visit",
      "Add up to 2 emergency contacts",
      "Check the emergency contact details",
    ])
      expect(safeError(message)).toBe(message);
  });
  it("reads checks and contacts as rows", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [{ kind: "start" }] });
    const client = createDataClient(execute);
    expect(
      (await client.rpc("visit_checks_for", { p_booking: id })).data,
    ).toEqual([{ kind: "start" }]);
    expect(
      (await client.rpc("emergency_contacts_for", { p_booking: id })).data,
    ).toEqual([{ kind: "start" }]);
    expect((await client.rpc("my_emergency_contacts", {})).data).toEqual([
      { kind: "start" },
    ]);
    for (const name of [
      "save_home_location",
      "clear_home_location",
      "save_emergency_contact",
      "raise_sos",
    ])
      expect((await client.rpc(name, {})).error).toBeNull();
  });
});
