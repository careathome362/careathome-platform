import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
import { SiteChrome } from "@/components/site-chrome";
import type { Viewport } from "next";
import { AppInstall } from "@/components/app-install";
import { appearanceScript } from "@/lib/appearance";
import { getI18n } from "@/i18n/server";
import { headers } from "next/headers";
export const viewport: Viewport = { themeColor: "#195c50" };
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    ...metadata,
    title: { default: t("meta.title"), template: "%s · CareAtHome" },
    description: t("meta.description"),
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
    default: "CareAtHome | A little closer to feeling better",
    template: "%s · CareAtHome",
  },
  description:
    "Thoughtful home nursing and physiotherapy, with your care journey in one place. Demonstration.",
  robots: { index: false, follow: false },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The proxy's per-request nonce lets this one inline script run under the page policy.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: appearanceScript }}
        />
      </head>
      <body>
        <SiteChrome>{children}</SiteChrome>
        <AppInstall />
      </body>
    </html>
  );
}
