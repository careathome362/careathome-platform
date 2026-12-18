import type { MetadataRoute } from "next";
import { liveMode } from "@/lib/app-mode";

/** The public pages, for search engines, once the service is live. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.APP_ORIGIN;
  if (!liveMode || !origin) return [];
  return [
    "",
    "/services",
    "/providers",
    "/help",
    "/privacy",
    "/delete-account",
  ].map((path) => ({ url: origin + path, changeFrequency: "weekly" }));
}
