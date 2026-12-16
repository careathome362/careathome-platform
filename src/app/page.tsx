import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  HeartHandshake,
  CalendarDays,
  Activity,
  HeartPulse,
  Check,
  Banknote,
  Languages,
  UserRoundCheck,
} from "lucide-react";
import { getI18n } from "@/i18n/server";
import { db, configured } from "@/lib/database/server";
import { money } from "@/lib/utils";

/** The lowest live visit price per category, when the database is available. */
async function fromPrices() {
  if (!configured()) return {};
  try {
    const client = await db();
    const { data } = await client
      .from("services")
      .select("category,price_minor,currency")
      .eq("active", true);
    const lowest: Record<string, string> = {};
    for (const s of (data ?? []) as {
      category: string;
      price_minor: number;
      currency: string;
    }[]) {
      const current = lowest[s.category + ":minor"];
      if (!current || s.price_minor < Number(current)) {
        lowest[s.category + ":minor"] = String(s.price_minor);
        lowest[s.category] = money(s.price_minor, s.currency);
      }
    }
    return lowest;
  } catch {
    return {};
  }
}

export default async function Home() {
  const { t } = await getI18n();
  const prices = await fromPrices();
  return (
    <main className="home">
      <section className="editorial-hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="live-dot" />
            {t("home.eyebrow")}
          </p>
          <h1>
            {t("home.heroLine1")}
            <br />
            {t("home.heroLine2")} <em>{t("home.heroEm")}</em>
          </h1>
          <p className="hero-description">{t("home.heroText")}</p>
          <div className="actions">
            <Link href="/services" className="primary-link">
              {t("home.findCare")}{" "}
              <ArrowUpRight size={18} className="flip-rtl" />
            </Link>
            <Link href="/providers" className="secondary-link">
              {t("home.meetTeam")} <ArrowRight size={17} className="flip-rtl" />
            </Link>
          </div>
          <ul className="hero-facts">
            <li>
              <ShieldCheck size={20} aria-hidden="true" />
              {t("home.factVerified")}
            </li>
            <li>
              <Banknote size={20} aria-hidden="true" />
              {prices.nurse
                ? t("home.factPriceFrom", { price: prices.nurse })
                : t("home.factPrices")}
            </li>
            <li>
              <UserRoundCheck size={20} aria-hidden="true" />
              {t("home.factGender")}
            </li>
            <li>
              <Languages size={20} aria-hidden="true" />
              {t("home.factLanguage")}
            </li>
          </ul>
        </div>
        <div className="hero-photo">
          <Image
            src="/images/care-hero.png"
            alt={t("home.heroAlt")}
            fill
            priority
            sizes="(max-width: 760px) 90vw, 47vw"
          />
          <span className="photo-tag">{t("home.photoTag")}</span>
          <div className="photo-note">
            <span>
              <HeartHandshake size={25} />
            </span>
            <div>
              <strong>{t("home.noteTitle")}</strong>
              <p>{t("home.noteText")}</p>
            </div>
          </div>
          <small className="photo-disclosure">{t("home.disclosure")}</small>
        </div>
      </section>
      <section className="trust-strip">
        <span>
          <ShieldCheck />
          {t("home.stripVerified")}
        </span>
        <span>
          <CalendarDays />
          {t("home.stripRoutine")}
        </span>
        <span>
          <Banknote />
          {t("home.stripPay")}
        </span>
      </section>
      <section className="home-services">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("home.servicesEyebrow")}</p>
            <h2>
              {t("home.servicesLine1")}
              <br />
              <span>{t("home.servicesLine2")}</span>
            </h2>
          </div>
          <p>{t("home.servicesText")}</p>
          <Link className="text-link" href="/services">
            {t("home.exploreAll")}{" "}
            <ArrowUpRight size={17} className="flip-rtl" />
          </Link>
        </div>
        <div className="service-editorial-grid">
          <Link
            className="editorial-service sage"
            href="/services?category=nurse"
          >
            <div className="service-card-top">
              <span className="service-icon">
                <HeartPulse size={27} />
              </span>
              <span>01</span>
            </div>
            <h3>
              {t("home.nursingLine1")}
              <br />
              {t("home.nursingLine2")}
            </h3>
            <p>{t("home.nursingText")}</p>
            {prices.nurse && (
              <p className="service-price">
                {t("home.fromPrice", { price: prices.nurse })}
              </p>
            )}
            <div className="editorial-card-bottom">
              <span>{t("home.exploreNursing")}</span>
              <ArrowUpRight size={23} className="flip-rtl" />
            </div>
          </Link>
          <Link
            className="editorial-service sand"
            href="/services?category=physiotherapist"
          >
            <div className="service-card-top">
              <span className="service-icon">
                <Activity size={27} />
              </span>
              <span>02</span>
            </div>
            <h3>
              {t("home.physioLine1")}
              <br />
              {t("home.physioLine2")}
            </h3>
            <p>{t("home.physioText")}</p>
            {prices.physiotherapist && (
              <p className="service-price">
                {t("home.fromPrice", { price: prices.physiotherapist })}
              </p>
            )}
            <div className="editorial-card-bottom">
              <span>{t("home.explorePhysio")}</span>
              <ArrowUpRight size={23} className="flip-rtl" />
            </div>
          </Link>
        </div>
      </section>
      <section className="how-section" id="how-it-works">
        <div>
          <p className="eyebrow">{t("home.howEyebrow")}</p>
          <h2>
            {t("home.howLine1")}
            <br />
            {t("home.howLine2")}
          </h2>
          <Link href="/auth?mode=register" className="text-link">
            {t("home.start")} <ArrowUpRight size={18} className="flip-rtl" />
          </Link>
        </div>
        <div className="journey-steps">
          {(
            [
              ["01", t("home.step1Title"), t("home.step1Text")],
              ["02", t("home.step2Title"), t("home.step2Text")],
              ["03", t("home.step3Title"), t("home.step3Text")],
            ] as const
          ).map(([n, title, text]) => (
            <div key={n}>
              <span>{n}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
              <Check size={18} />
            </div>
          ))}
        </div>
      </section>
      {/* Nurses and physiotherapists register here (SRS FR-002, FR-012 – FR-015). */}
      <section className="how-section join-section" id="join">
        <div>
          <p className="eyebrow">{t("join.eyebrow")}</p>
          <h2>
            {t("join.line1")}
            <br />
            {t("join.line2")}
          </h2>
          <div className="actions">
            <Link href="/auth?mode=register&as=nurse" className="primary-link">
              {t("join.nurse")} <ArrowUpRight size={18} className="flip-rtl" />
            </Link>
            <Link
              href="/auth?mode=register&as=physiotherapist"
              className="secondary-link"
            >
              {t("join.physio")} <ArrowRight size={17} className="flip-rtl" />
            </Link>
          </div>
        </div>
        <div className="journey-steps">
          {(
            [
              ["01", t("join.step1Title"), t("join.step1Text")],
              ["02", t("join.step2Title"), t("join.step2Text")],
              ["03", t("join.step3Title"), t("join.step3Text")],
              ["04", t("join.step4Title"), t("join.step4Text")],
            ] as const
          ).map(([n, title, text]) => (
            <div key={n}>
              <span>{n}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
              <Check size={18} />
            </div>
          ))}
        </div>
      </section>
      <section className="home-cta">
        <div>
          <p className="eyebrow">{t("home.ctaEyebrow")}</p>
          <h2>
            {t("home.ctaLine1")}
            <br />
            {t("home.ctaLine2")}
          </h2>
        </div>
        <Link href="/services" className="light-link">
          {t("home.ctaLink")} <ArrowUpRight size={19} className="flip-rtl" />
        </Link>
      </section>
    </main>
  );
}
