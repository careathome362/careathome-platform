import type { MetadataRoute } from "next";
import { brand, logoUrl, themeColours } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";

export const dynamic = "force-dynamic";
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const saved = await getBrand();
  const icon192 = saved.hasLogo ? logoUrl(192) : "/icons/app-192.png";
  return {
    id: "/",
    name: saved.name + " — Home Care",
    short_name: brand.name.slice(0, 12),
    description: "Your home visits, care team and care records in one place.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#fafaf7",
    theme_color: themeColours[saved.theme],
    lang: "en",
    dir: "ltr",
    categories: ["health", "medical", "lifestyle"],
    prefer_related_applications: false,
    shortcuts: [
      {
        name: "My visits",
        short_name: "Visits",
        url: "/dashboard/bookings",
        icons: [{ src: icon192, sizes: "192x192" }],
      },
      {
        name: "Book a visit",
        short_name: "Book",
        url: "/dashboard/new",
        icons: [{ src: icon192, sizes: "192x192" }],
      },
      {
        name: "Notifications",
        short_name: "Alerts",
        url: "/dashboard/notifications",
        icons: [{ src: icon192, sizes: "192x192" }],
      },
    ],
    icons: [
      {
        src: icon192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: saved.hasLogo ? logoUrl(512) : "/icons/app-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: saved.hasLogo ? logoUrl(512, true) : "/icons/app-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
