"use client";
import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { LifeBuoy, LogOut, UserRound } from "lucide-react";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/messages/en";
import { initials } from "@/lib/format";
import { logout } from "@/modules/accounts/actions";
import { AppearanceControl } from "./appearance";
import { LanguageSwitch } from "./language-switch";

/** The person's Google photo, or their initials when there is none (or it fails to load). */
export function AccountPhoto({
  name,
  image,
  size,
}: {
  name: string;
  image: string | null;
  size: number;
}) {
  const [failed, setFailed] = useState(false);
  return image && !failed ? (
    <Image
      className="account-photo"
      src={image}
      alt=""
      width={size}
      height={size}
      unoptimized
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span
      className="account-photo initials"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/** Google-style account menu: photo button at the top of every workspace screen. */
export function AccountMenu({
  name,
  email,
  role,
  image,
}: {
  name: string;
  email: string;
  role: "patient" | "provider" | "admin" | "doctor" | "owner";
  image: string | null;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    const trigger = button.current;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        setOpen(false);
        trigger?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (
        !panel.current?.contains(target) &&
        !trigger?.contains(target) &&
        !document.querySelector("dialog[open]")
      )
        setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  return (
    <div className="account-menu">
      <button
        ref={button}
        type="button"
        className="account-button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={t("account.menuFor", { name })}
        onClick={() => setOpen((v) => !v)}
      >
        <AccountPhoto name={name} image={image} size={40} />
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          className="account-panel"
          role="region"
          aria-label={t("account.menuFor", { name })}
        >
          <div className="account-head">
            <AccountPhoto name={name} image={image} size={64} />
            <strong>
              <bdi>{name}</bdi>
            </strong>
            <span>
              <bdi>{email}</bdi> · {t(("role:" + role) as MessageKey)}
            </span>
            <Link
              className="primary-link"
              href="/dashboard/settings"
              onClick={() => setOpen(false)}
            >
              {t("account.manage")}
            </Link>
          </div>
          <div className="account-items">
            {(role === "patient" || role === "provider") && (
              <Link href="/dashboard/profile" onClick={() => setOpen(false)}>
                <UserRound size={19} aria-hidden="true" /> {t("nav.profile")}
              </Link>
            )}
            {role !== "admin" && (
              <div className="account-row">
                <span>{t("account.language")}</span>
                <LanguageSwitch />
              </div>
            )}
            <div className="account-row">
              <span>{t("account.display")}</span>
              <AppearanceControl />
            </div>
            <Link href="/dashboard/support" onClick={() => setOpen(false)}>
              <LifeBuoy size={19} aria-hidden="true" /> {t("nav.support")}
            </Link>
          </div>
          <form action={logout} className="account-signout">
            <button type="submit">
              <LogOut size={19} aria-hidden="true" /> {t("shell.signOut")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
