import { liveMode } from "@/lib/app-mode";
import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "@fontsource-variable/inter-tight";
import "./globals.css";
import { SiteChrome } from "@/components/site-chrome";
import type { Viewport } from "next";
import { AppInstall } from "@/components/app-install";
import { appearanceScript } from "@/lib/appearance";
import { getI18n } from "@/i18n/server";
import { headers } from "next/headers";
import { getBrand } from "@/lib/brand-server";
import { BrandSync } from "@/components/brand-sync";
import { themeColours, logoUrl } from "@/lib/brand";
export async function generateViewport(): Promise<Viewport> {
  const saved = await getBrand();
  return { themeColor: themeColours[saved.theme] };
}
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  const saved = await getBrand();
  const icons = saved.hasLogo
    ? { icon: logoUrl(192), apple: logoUrl(180) }
    : metadata.icons;
  return {
    ...metadata,
    applicationName: saved.name,
    appleWebApp: {
      capable: true,
      title: saved.name,
      statusBarStyle: "default",
    },
    icons,
    title: { default: t("meta.title"), template: "%s · " + saved.name },
    description: t(liveMode ? "meta.descriptionLive" : "meta.description"),
  };
}
const metadata: Metadata = {
  applicationName: "CareAtHome",
  appleWebApp: {
    capable: true,
    title: "CareAtHome",
    statusBarStyle: "default",
  },
  icons: { icon: "/icons/app-192.png", apple: "/icons/apple-touch-icon.png" },
  title: {
    default: "CareAtHome | Expert care in the comfort of home",
    template: "%s · CareAtHome",
  },
  description: liveMode
    ? "Book verified nurses and physiotherapists for care at home, and keep your care journey in one place."
    : "Thoughtful home nursing and physiotherapy, with your care journey in one place. Demonstration.",
  // Search engines may list the public pages once the service is live; the workspace stays private.
  robots: liveMode
    ? { index: true, follow: true }
    : { index: false, follow: false },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The proxy's per-request nonce lets this one inline script run under the page policy.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const saved = await getBrand();
  return (
    <html
      lang="en"
      data-theme="light"
      data-brand={saved.theme}
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: appearanceScript }}
        />
      </head>
      <body>
        <BrandSync brand={saved}>
          <SiteChrome>{children}</SiteChrome>
          <AppInstall />
        </BrandSync>
      </body>
    </html>
  );
}
