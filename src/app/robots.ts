import type { MetadataRoute } from "next";
import { liveMode } from "@/lib/app-mode";

/** Live: public pages may be listed, the workspace and API never. Demonstration: nothing is listed. */
export default function robots(): MetadataRoute.Robots {
  const origin = process.env.APP_ORIGIN ?? "";
  return liveMode
    ? {
        rules: {
          userAgent: "*",
          allow: "/",
          disallow: ["/dashboard", "/api", "/auth", "/share"],
        },
        ...(origin ? { sitemap: origin + "/sitemap.xml" } : {}),
      }
    : { rules: { userAgent: "*", disallow: "/" } };
}
