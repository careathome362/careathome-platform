"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartPulse, ArrowUpRight } from "lucide-react";
import { AppearanceControl } from "./appearance";
import { LanguageSwitch } from "./language-switch";
import { useI18n } from "@/i18n/client";
import { brand } from "@/lib/brand";
export function Brand() {
  return (
    <Link className="brand" href="/" dir="ltr">
      <span className="brand-icon">
        <HeartPulse size={23} />
      </span>
      {brand.name}
      <span className="brand-dot">.</span>
    </Link>
  );
}
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const workspace = usePathname().startsWith("/dashboard");
  const { t } = useI18n();
  return (
    <>
      <a className="skip" href="#content">
        {t("chrome.skip")}
      </a>
      {!workspace && (
        <header className="header">
          <Brand />
          <div className="public-appearance">
            <LanguageSwitch />
            <AppearanceControl />
          </div>
          <nav aria-label={t("chrome.mainNav")}>
            <Link href="/services">{t("chrome.services")}</Link>
            <Link href="/providers">{t("chrome.find")}</Link>
            <Link href="/auth?mode=register&as=nurse" className="nav-join">
              {t("chrome.join")}
            </Link>
            <Link href="/#how-it-works" className="desktop-link">
              {t("chrome.how")}
            </Link>
            <Link className="nav-signin" href="/dashboard">
              {t("chrome.space")}{" "}
              <ArrowUpRight size={15} className="flip-rtl" />
            </Link>
          </nav>
        </header>
      )}
      <div
        id={workspace ? undefined : "content"}
        tabIndex={workspace ? undefined : -1}
      >
        {children}
      </div>
      {!workspace && (
        <footer>
          <Brand />
          <p>{t("chrome.tagline")}</p>
          <nav aria-label={t("chrome.footer")} className="text-xs">
            <Link href="/help">{t("chrome.help")}</Link>
            {" · "}
            <Link href="/auth?mode=register&as=nurse">{t("chrome.join")}</Link>
            {" · "}
            <Link href="/privacy">{t("chrome.privacy")}</Link>
          </nav>
          <small>
            {t("chrome.demo")}
            <br />
            {t("chrome.notEmergency")}
          </small>
        </footer>
      )}
    </>
  );
}
