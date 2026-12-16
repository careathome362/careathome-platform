import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "@fontsource/noto-nastaliq-urdu/arabic-400.css";
import "@fontsource/noto-nastaliq-urdu/arabic-700.css";
import "./globals.css";
import { SiteChrome } from "@/components/site-chrome";
import type { Viewport } from "next";
import { AppInstall } from "@/components/app-install";
import { appearanceScript } from "@/lib/appearance";
import { getI18n } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import { dictionaries } from "@/i18n/dictionary";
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
  const { lang, dir } = await getI18n();
  return (
    <html lang={lang} dir={dir} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
      </head>
      <body>
        <I18nProvider
          lang={lang}
          messages={dictionaries[lang]}
          english={lang === "en" ? undefined : dictionaries.en}
        >
          <SiteChrome>{children}</SiteChrome>
          <AppInstall />
        </I18nProvider>
      </body>
    </html>
  );
}
