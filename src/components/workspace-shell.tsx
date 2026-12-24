"use client";
import { liveMode } from "@/lib/app-mode";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PullToRefresh } from "./pull-to-refresh";
import { IdleGuard } from "./idle-guard";
import {
  LayoutDashboard,
  Search,
  TrendingUp,
  UsersRound,
  CalendarDays,
  FileHeart,
  Files,
  Wallet,
  Star,
  MessagesSquare,
  Bell,
  UserRound,
  Users,
  Stethoscope,
  Settings,
  ShieldCheck,
  X,
  LogOut,
  Repeat,
  MessageCircle,
  ShieldAlert,
  Banknote,
  HeartHandshake,
  Download,
  MoreHorizontal,
  BanknoteArrowUp,
  HandCoins,
  Activity,
  Plus,
  Palette,
  MessageSquareText,
} from "lucide-react";
import { Brand } from "./site-chrome";
import { featureOn, type FeatureKey } from "@/lib/brand";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/messages/en";
import { AppearanceControl } from "./appearance";
import { AccountMenu, AccountPhoto } from "./account-menu";
import { logout } from "@/modules/accounts/actions";
import type { Profile } from "@/modules/care/types";
const links: {
  path: string;
  label: MessageKey;
  icon: typeof LayoutDashboard;
  roles: Profile["role"][];
  /** Hidden when the administrator switches this feature off. */
  feature?: FeatureKey;
}[] = [
  {
    path: "",
    label: "nav.overview",
    icon: LayoutDashboard,
    roles: ["patient", "provider", "admin", "doctor", "owner"],
  },
  {
    path: "bookings",
    label: "nav.bookings",
    icon: CalendarDays,
    roles: ["patient", "provider", "admin"],
  },
  {
    path: "courses",
    label: "nav.courses",
    icon: Repeat,
    roles: ["patient", "provider", "admin"],
    feature: "courses",
  },
  {
    path: "messages",
    label: "nav.messages",
    icon: MessageCircle,
    roles: ["patient", "provider"],
    feature: "chat",
  },
  {
    path: "concerns",
    label: "nav.concerns",
    icon: ShieldAlert,
    roles: ["admin"],
  },
  {
    path: "requests",
    label: "nav.requests",
    icon: Activity,
    roles: ["admin"],
  },
  {
    path: "schedule",
    label: "nav.schedule",
    icon: CalendarDays,
    roles: ["provider"],
  },
  { path: "search", label: "nav.search", icon: Search, roles: ["admin"] },
  {
    path: "privacy",
    label: "nav.privacy",
    icon: ShieldCheck,
    roles: ["admin"],
  },
  {
    path: "progress",
    label: "nav.progress",
    icon: TrendingUp,
    roles: ["patient"],
  },
  {
    path: "family",
    label: "nav.family",
    icon: UsersRound,
    roles: ["patient", "provider"],
    feature: "family",
  },
  {
    path: "records",
    label: "nav.records",
    icon: FileHeart,
    roles: ["patient", "provider"],
  },
  {
    path: "reports",
    label: "nav.reports",
    icon: Files,
    roles: ["patient", "provider"],
  },
  {
    path: "providers",
    label: "nav.providers",
    icon: Stethoscope,
    roles: ["admin"],
  },
  { path: "users", label: "nav.users", icon: Users, roles: ["admin"] },
  {
    path: "services",
    label: "nav.services",
    icon: HeartHandshake,
    roles: ["admin"],
  },
  {
    path: "payments",
    label: "nav.payments",
    icon: Wallet,
    roles: ["patient", "admin"],
  },
  {
    path: "earnings",
    label: "nav.earnings",
    icon: Banknote,
    roles: ["provider"],
  },
  {
    path: "commission",
    label: "nav.commission",
    icon: HandCoins,
    roles: ["provider"],
  },
  {
    path: "collections",
    label: "nav.collections",
    icon: HandCoins,
    roles: ["admin"],
  },
  {
    path: "payouts",
    label: "nav.payouts",
    icon: BanknoteArrowUp,
    roles: ["admin"],
  },
  {
    path: "reviews",
    label: "nav.reviews",
    icon: Star,
    roles: ["patient", "provider", "admin"],
    feature: "reviews",
  },
  {
    path: "support",
    label: "nav.support",
    icon: MessagesSquare,
    roles: ["patient", "provider", "admin"],
  },
  {
    path: "notifications",
    label: "nav.notifications",
    icon: Bell,
    roles: ["patient", "provider", "admin", "doctor", "owner"],
  },
  {
    path: "profile",
    label: "nav.profile",
    icon: UserRound,
    roles: ["patient", "provider"],
  },
  {
    path: "brand",
    label: "nav.brand",
    icon: Palette,
    roles: ["admin"],
  },
  {
    path: "sms",
    label: "nav.sms",
    icon: MessageSquareText,
    roles: ["admin"],
  },
  {
    path: "settings",
    label: "nav.settings",
    icon: Settings,
    roles: ["patient", "provider", "admin", "doctor", "owner"],
  },
  { path: "shared", label: "nav.shared", icon: FileHeart, roles: ["doctor"] },
  {
    path: "business",
    label: "nav.business",
    icon: Activity,
    roles: ["owner", "admin"],
  },
  {
    path: "audit",
    label: "nav.audit",
    icon: ShieldCheck,
    roles: ["admin"],
  },
];
/** The first page's name follows the role: patients and administrators start at Home, professionals at Today. */
function labelFor(path: string, role: Profile["role"], fallback: string) {
  return path === ""
    ? role === "provider"
      ? "nav.today"
      : "nav.home"
    : fallback;
}
/** The few pages each role uses most stay at the top of the menu; the rest sit under "More". */
const primary: Record<Profile["role"], string[]> = {
  patient: ["", "bookings", "messages", "progress", "payments"],
  provider: ["", "bookings", "schedule", "messages", "earnings", "commission"],
  admin: [
    "",
    "bookings",
    "requests",
    "concerns",
    "providers",
    "payments",
    "collections",
  ],
  doctor: ["", "shared", "notifications", "settings"],
  owner: ["", "business", "notifications", "settings"],
};
/** Three role-specific tabs on phones; More opens the full menu. */
const tabs: Record<Profile["role"], string[]> = {
  patient: ["", "bookings", "messages"],
  provider: ["", "bookings", "earnings"],
  admin: ["", "bookings", "providers"],
  doctor: ["", "shared", "notifications"],
  owner: ["", "business", "notifications"],
};
export function WorkspaceShell({
  profile,
  unread,
  account,
  children,
}: {
  profile: Profile;
  unread: number;
  account: { email: string; image: string | null };
  children: React.ReactNode;
}) {
  const path = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const navigation = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // "/" focuses the administrator's search box unless the person is already typing.
  useEffect(() => {
    if (profile.role !== "admin") return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        target?.closest("input, textarea, select, [contenteditable]")
      )
        return;
      e.preventDefault();
      search.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [profile.role]);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const trigger = menuButton.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        navigation.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled])",
        ) ?? [],
      ).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    const media = matchMedia("(max-width: 760px)");
    const onResize = () => {
      if (!media.matches) setOpen(false);
    };
    media.addEventListener("change", onResize);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      media.removeEventListener("change", onResize);
      trigger?.focus();
    };
  }, [open]);
  const active = links.find(
    (l) => l.path && path.startsWith("/dashboard/" + l.path),
  );
  const isCurrent = (p: string) =>
    p ? path.startsWith("/dashboard/" + p) : path === "/dashboard";
  const title = t(
    labelFor(
      active?.path ?? (path === "/dashboard/new" ? "bookings" : ""),
      profile.role,
      active?.label ?? "nav.bookings",
    ) as MessageKey,
  );
  return (
    <div className="workspace">
      <button
        className={"sidebar-scrim " + (open ? "visible" : "")}
        aria-label={t("shell.closeNav")}
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
      <aside
        id="workspace-navigation"
        ref={navigation}
        className={"sidebar " + (open ? "is-open" : "")}
      >
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-button mobile-only"
            aria-label={t("shell.closeMenu")}
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <p className="sidebar-label">
          {profile.role === "admin"
            ? t("shell.operations")
            : profile.role === "provider"
              ? t("shell.proSpace")
              : t("shell.careSpace")}
        </p>
        {profile.role === "patient" && (
          <Link
            className="sidebar-cta"
            href="/dashboard/new"
            onClick={() => setOpen(false)}
          >
            <Plus size={18} aria-hidden /> {t("help.bookLabel")}
          </Link>
        )}
        <nav aria-label={t("shell.nav")}>
          {[true, false].map((top) => {
            const group = links.filter(
              (l) =>
                l.roles.includes(profile.role) &&
                (!l.feature || featureOn(l.feature)) &&
                primary[profile.role].includes(l.path) === top,
            );
            if (!group.length) return null;
            return (
              <div
                key={String(top)}
                className={top ? "nav-group" : "nav-group nav-more"}
              >
                {!top && <p className="sidebar-label">{t("shell.more")}</p>}
                {group.map((l) => (
                  <Link
                    key={l.path}
                    onClick={() => setOpen(false)}
                    aria-current={isCurrent(l.path) ? "page" : undefined}
                    href={"/dashboard" + (l.path ? "/" + l.path : "")}
                  >
                    <l.icon size={top ? 19 : 17} />
                    <span>
                      {t(labelFor(l.path, profile.role, l.label) as MessageKey)}
                    </span>
                    {l.path === "notifications" && unread > 0 && (
                      <b>{unread}</b>
                    )}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-extra">
          <button
            type="button"
            className="install-entry"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new Event("careathome:install"));
            }}
          >
            <Download size={19} /> {t("install.open")}
          </button>
        </div>
        <div className="sidebar-account">
          <AccountPhoto name={profile.name} image={account.image} size={38} />
          <div>
            <strong>{profile.name}</strong>
            <small>{t(("role:" + profile.role) as MessageKey)}</small>
          </div>
          <form action={logout}>
            <button className="icon-button" aria-label={t("shell.signOut")}>
              <LogOut size={17} />
            </button>
          </form>
        </div>
      </aside>
      <div className="workspace-body" inert={open}>
        <header className="workspace-topbar">
          <div>
            <span className="topbar-title">{title}</span>
          </div>
          <div>
            {profile.role === "admin" && (
              <form
                className="topbar-search"
                role="search"
                action="/dashboard/search"
              >
                <Search size={16} aria-hidden />
                <label htmlFor="admin-search" className="sr-only">
                  Search the service
                </label>
                <input
                  ref={search}
                  id="admin-search"
                  name="q"
                  type="search"
                  minLength={2}
                  maxLength={100}
                  placeholder="Search…"
                  autoComplete="off"
                />
                <kbd aria-hidden>/</kbd>
              </form>
            )}
            <AppearanceControl />
            <Link
              className="icon-button notification-button"
              href="/dashboard/notifications"
              aria-label={t("shell.unread", { count: unread })}
            >
              <Bell size={20} />
              {unread > 0 && <i />}
            </Link>
            <AccountMenu
              name={profile.name}
              email={account.email}
              role={profile.role}
              image={account.image}
            />
          </div>
        </header>
        <main id="content" tabIndex={-1} className="workspace-content">
          <PullToRefresh />
          <IdleGuard minutes={profile.role === "patient" ? 30 : 15} />
          {children}
        </main>
        <div className="workspace-footer">
          <span>{t("shell.footer")}</span>
          <span className="local-indicator">
            <i />
            {t(liveMode ? "shell.privateLive" : "shell.private")}
          </span>
        </div>
        <nav className="tabbar" aria-label={t("shell.tabs")}>
          {tabs[profile.role]
            .filter((p) => {
              const l = links.find((x) => x.path === p);
              return !l?.feature || featureOn(l.feature);
            })
            .map((p) => {
              const l = links.find((x) => x.path === p)!;
              return (
                <Link
                  key={p}
                  href={"/dashboard" + (p ? "/" + p : "")}
                  aria-current={isCurrent(p) ? "page" : undefined}
                >
                  <l.icon size={22} />
                  {t(
                    labelFor(
                      p,
                      profile.role,
                      p === "bookings"
                        ? "nav.visits"
                        : p === "providers"
                          ? "nav.pros"
                          : l.label,
                    ) as MessageKey,
                  )}
                </Link>
              );
            })}
          <button
            type="button"
            ref={menuButton}
            aria-controls="workspace-navigation"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <MoreHorizontal size={22} />
            {t("shell.more")}
            {unread > 0 && (
              <b aria-hidden="true">{unread > 9 ? "9+" : unread}</b>
            )}
          </button>
        </nav>
      </div>
    </div>
  );
}
