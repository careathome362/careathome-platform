"use server";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { visitInstant } from "./validation";
import { genderPreferenceSchema, type GenderPreference } from "./gender";
import { scheduleMessages } from "@/modules/courses/schedule-messages";

export type AvailableProfessional = {
  id: string;
  public_name: string;
  experience_years: number;
  rating: number | null;
  review_count: number;
};

const input = z.object({
  service: z.uuid(),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  area: z.string().trim().min(2).max(100),
  gender: genderPreferenceSchema,
});

/** The dates of a weekly care course, worked out by the database so the preview matches the request. */
export async function coursePreview(values: {
  start: string;
  weekdays: number[];
  visits: number;
}): Promise<{ dates: string[]; error?: string }> {
  // Server actions accept any JSON from the browser, so check the shape before it reaches the database.
  const parsed = z
    .object({
      start: z.string().max(40),
      weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
      visits: z.number().int().min(1).max(50),
    })
    .safeParse(values);
  if (!parsed.success)
    return { dates: [], error: "Enter a valid date and time." };
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") return { dates: [] };
  const { data: settings } = await client
    .from("settings")
    .select("timezone")
    .single();
  const start = settings
    ? visitInstant(parsed.data.start, settings.timezone)
    : null;
  if (!start) return { dates: [], error: "Enter a valid date and time." };
  const { data, error } = await client.rpc("course_schedule", {
    p_first_start: start.toISOString(),
    p_weekdays: parsed.data.weekdays,
    p_visits: parsed.data.visits,
  });
  // Only the schedule rules are shown; any other database message stays private.
  if (error)
    return {
      dates: [],
      error: scheduleMessages.includes(error.message)
        ? error.message
        : "Check the course schedule.",
    };
  return { dates: Array.isArray(data) ? data.map(String) : [] };
}

/** Verified professionals free on every date of a course, matching the gender asked for. */
export async function courseProfessionals(values: {
  service: string;
  area: string;
  dates: string[];
  gender?: GenderPreference;
}): Promise<AvailableProfessional[]> {
  const parsed = z
    .object({
      service: z.uuid(),
      area: z.string().trim().min(2).max(100),
      dates: z.array(z.string()).min(2).max(12),
      gender: genderPreferenceSchema,
    })
    .safeParse(values);
  if (!parsed.success) return [];
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") return [];
  const { data, error } = await client.rpc("course_candidates", {
    p_service: parsed.data.service,
    p_area: parsed.data.area,
    p_starts: parsed.data.dates,
    p_gender: parsed.data.gender || null,
  });
  if (error || !Array.isArray(data)) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    public_name: String(row.public_name),
    experience_years: Number(row.experience_years),
    rating: row.rating === null ? null : Number(row.rating),
    review_count: Number(row.review_count),
  }));
}

/** Verified professionals free for this service, time and area, matching the gender asked for; an empty list on any problem. */
export async function availableProfessionals(values: {
  service: string;
  start: string;
  area: string;
  gender?: GenderPreference;
}): Promise<AvailableProfessional[]> {
  const parsed = input.safeParse(values);
  if (!parsed.success) return [];
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") return [];
  const { data: settings } = await client
    .from("settings")
    .select("timezone")
    .single();
  const start = settings
    ? visitInstant(parsed.data.start, settings.timezone)
    : null;
  if (!start) return [];
  const { data, error } = await client.rpc("discover_providers", {
    p_service: parsed.data.service,
    p_area: parsed.data.area,
    p_start: start.toISOString(),
    p_gender: parsed.data.gender || null,
  });
  if (error || !Array.isArray(data)) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    public_name: String(row.public_name),
    experience_years: Number(row.experience_years),
    rating: row.rating === null ? null : Number(row.rating),
    review_count: Number(row.review_count),
  }));
}

/** The next free start times of one professional for a service (migration 043), for the time picker; empty on any problem. */
export async function professionalOpenTimes(values: {
  provider: string;
  service: string;
}): Promise<string[]> {
  const parsed = z
    .object({ provider: z.uuid(), service: z.uuid() })
    .safeParse(values);
  if (!parsed.success) return [];
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") return [];
  const { data, error } = await client.rpc("provider_open_times", {
    p_provider: parsed.data.provider,
    p_service: parsed.data.service,
    p_days: 14,
  });
  if (error || !Array.isArray(data)) return [];
  return (data as Array<{ starts_at: unknown }>)
    .map((row) => new Date(String(row.starts_at)))
    .filter((d) => !Number.isNaN(d.getTime()))
    .map((d) => d.toISOString());
}
