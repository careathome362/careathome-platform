"use server";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { visitInstant } from "./validation";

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
});

/** Verified professionals free for this service, time and area; an empty list on any problem. */
export async function availableProfessionals(values: {
  service: string;
  start: string;
  area: string;
}): Promise<AvailableProfessional[]> {
  const parsed = input.safeParse(values);
  if (!parsed.success) return [];
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") return [];
  const { data: settings } = await client
    .from("settings")
    .select("timezone")
    .single();
  const start = settings ? visitInstant(parsed.data.start, settings.timezone) : null;
  if (!start) return [];
  const { data, error } = await client.rpc("discover_providers", {
    p_service: parsed.data.service,
    p_area: parsed.data.area,
    p_start: start.toISOString(),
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
