import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CareAtHome — Home Care",
    short_name: brand.name,
    description: "Your home visits, care team and care records in one place.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#fafaf7",
    theme_color: "#0b5d4b",
    lang: "en",
    dir: "ltr",
    categories: ["health", "medical", "lifestyle"],
    prefer_related_applications: false,
    shortcuts: [
      {
        name: "My visits",
        short_name: "Visits",
        url: "/dashboard/bookings",
        icons: [{ src: "/icons/app-192.png", sizes: "192x192" }],
      },
      {
        name: "Book a visit",
        short_name: "Book",
        url: "/dashboard/new",
        icons: [{ src: "/icons/app-192.png", sizes: "192x192" }],
      },
      {
        name: "Notifications",
        short_name: "Alerts",
        url: "/dashboard/notifications",
        icons: [{ src: "/icons/app-192.png", sizes: "192x192" }],
      },
    ],
    icons: [
      {
        src: "/icons/app-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/app-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/app-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
