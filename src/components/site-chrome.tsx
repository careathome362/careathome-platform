"use client";
import Link from "next/link";
import { liveMode } from "@/lib/app-mode";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { House, ArrowUpRight, Menu, X } from "lucide-react";
import { AppearanceControl } from "./appearance";
import { useI18n } from "@/i18n/client";
import { brand } from "@/lib/brand";
export function Brand() {
  return (
    <Link className="brand" href="/">
      <span className="brand-icon">
        <House size={18} strokeWidth={2.2} />
      </span>
      {brand.name}
      <span className="brand-dot">.</span>
    </Link>
  );
}
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const workspace = path.startsWith("/dashboard");
  const { t } = useI18n();
  // Phones: the links live in a menu sheet instead of wrapping onto two or three rows.
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(path);
  if (menuPath !== path) {
    setMenuPath(path);
    setMenuOpen(false);
  }
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menuOpen]);
  return (
    <>
      <a className="skip" href="#content">
        {t("chrome.skip")}
      </a>
      {!workspace && (
        <header className={"header" + (menuOpen ? " menu-open" : "")}>
          <Brand />
          <div className="public-appearance">
            <AppearanceControl />
          </div>
          <button
            type="button"
            className="icon-button menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="site-nav"
            aria-label={menuOpen ? t("chrome.closeMenu") : t("chrome.menu")}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          <nav id="site-nav" aria-label={t("chrome.mainNav")}>
            <Link href="/services">{t("chrome.services")}</Link>
            <Link href="/providers">{t("chrome.find")}</Link>
            <Link href="/auth?mode=register&as=nurse" className="nav-join">
              {t("chrome.join")}
            </Link>
            <Link href="/#how-it-works" className="desktop-link">
              {t("chrome.how")}
            </Link>
            <Link className="nav-signin" href="/dashboard">
              {t("chrome.space")} <ArrowUpRight size={15} />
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
            {" · "}
            <Link href="/delete-account">{t("chrome.deleteAccount")}</Link>
          </nav>
          <small>
            {!liveMode && (
              <>
                {t("chrome.demo")}
                <br />
              </>
            )}
            {t("chrome.notEmergency")}
          </small>
        </footer>
      )}
    </>
  );
}
