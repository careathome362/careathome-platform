import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { getI18n } from "@/i18n/server";
import { connection } from "next/server";
import { db, configured } from "@/lib/database/server";
import { money } from "@/lib/utils";

/** The lowest live visit price per category, when the database is available. */
async function fromPrices() {
  if (!configured()) return {};
  // Prices can change, so with a database the page is built on each visit.
  await connection();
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

const times = ["9:00", "11:30", "4:30", "6:00", "7:30", "8:30"];

/** Public home, "Calm precision" redesign (docs/design/2026-12-17-calm-precision.md). */
export default async function Home() {
  const { t } = await getI18n();
  const prices = await fromPrices();
  return (
    <main className="calm-home">
      <section className="calm-hero">
        <div className="calm-hero-copy">
          <p className="calm-pill">
            <span>{t("home.badgeNew")}</span>
            {t("home.badgeText")}
          </p>
          <h1>
            {t("home.heroLine1")}
            <br />
            {t("home.heroLine2")}
            <br />
            <em>{t("home.heroEm")}</em>
          </h1>
          <p className="calm-lead">{t("home.heroText")}</p>
          <div className="calm-actions">
            <Link href="/services" className="calm-btn primary">
              {t("home.bookVisit")} <ArrowRight size={17} aria-hidden />
            </Link>
            <Link href="/providers" className="calm-btn secondary">
              {t("home.meetTeam")}
            </Link>
          </div>
          <div className="calm-trust">
            <span className="calm-faces" aria-hidden>
              <i>SA</i>
              <i>BK</i>
              <i>MR</i>
            </span>
            <p>
              <strong>{t("home.trustTitle")}</strong>
              <br />
              {t("home.trustText")}
            </p>
          </div>
        </div>

        <figure className="calm-shot">
          <div className="calm-shot-ground" aria-hidden />
          <div className="calm-phone" aria-hidden>
            <div className="calm-phone-screen">
              <span className="calm-notch" />
              <small>{t("home.shotDate")}</small>
              <b className="calm-phone-hello">{t("home.shotHello")}</b>
              <div className="calm-phone-live">
                <span>
                  {t("home.shotOnWay")} <span>4:30 PM</span>
                </span>
                <b>{t("home.shotArrives")}</b>
                <i>
                  <span />
                </i>
                <small>{t("home.shotPro")}</small>
              </div>
              <div className="calm-phone-pair">
                <div>
                  <small>{t("home.shotBp")}</small>
                  <b>128/82</b>
                </div>
                <div>
                  <small>{t("home.shotCourse")}</small>
                  <b>{t("home.shotCourseValue")}</b>
                </div>
              </div>
              <div className="calm-phone-chart">
                <span>
                  {t("home.shotFeel")} <em>{t("home.shotImproving")}</em>
                </span>
                <svg viewBox="0 0 240 56">
                  <path d="M0 48 C30 46 40 38 70 36 S120 28 150 20 S210 10 240 6" />
                </svg>
              </div>
            </div>
          </div>
          <div className="calm-float calm-float-cred" aria-hidden>
            <p>
              <span>
                <ShieldCheck size={17} />
              </span>
              {t("home.shotCredTitle")}
            </p>
            <dl>
              <dt>{t("home.shotLicence")}</dt>
              <dd>{t("home.shotValid")}</dd>
              <dt>{t("home.shotId")}</dt>
              <dd>{t("home.shotChecked")}</dd>
              <dt>{t("home.shotTraining")}</dt>
              <dd>{t("home.shotChecked")}</dd>
            </dl>
          </div>
          <div className="calm-float calm-float-note" aria-hidden>
            <small>{t("home.shotNoteWhen")}</small>
            <p>{t("home.shotNote")}</p>
            <b>{t("home.shotNoteBy")}</b>
          </div>
          <figcaption>{t("home.shotLabel")}</figcaption>
        </figure>
      </section>

      <section className="calm-section">
        <div className="calm-heading">
          <p className="calm-kicker">{t("home.whyEyebrow")}</p>
          <h2>{t("home.whyTitle")}</h2>
        </div>
        <div className="calm-bento">
          <article className="calm-tile dark wide">
            <div>
              <h3>{t("home.bookFastTitle")}</h3>
              <p>{t("home.bookFastText")}</p>
            </div>
            <div className="calm-times" aria-hidden>
              {times.map((x, i) => (
                <span
                  key={x}
                  className={i === 2 ? "on" : i === 5 ? "gone" : undefined}
                >
                  {x}
                </span>
              ))}
            </div>
          </article>
          <article className="calm-tile">
            <h3>{t("home.recoveryTitle")}</h3>
            <p>{t("home.recoveryText")}</p>
            <svg className="calm-area" viewBox="0 0 300 110" aria-hidden>
              <path
                className="fill"
                d="M0 95 C40 92 60 80 100 74 S170 52 210 40 S270 18 300 12 V110 H0z"
              />
              <path d="M0 95 C40 92 60 80 100 74 S170 52 210 40 S270 18 300 12" />
            </svg>
          </article>
          <article className="calm-tile">
            <h3>{t("home.sosTitle")}</h3>
            <p>{t("home.sosText")}</p>
            <div className="calm-sos" aria-hidden>
              <span>SOS</span>
              {t("home.sosNote")}
            </div>
          </article>
          <article className="calm-tile sand">
            <h3>{t("home.priceTitle")}</h3>
            <p>{t("home.priceText")}</p>
            <p className="calm-price">
              {prices.nurse ? (
                <>
                  {prices.nurse} <small>/ {t("home.perVisit")}</small>
                </>
              ) : (
                <small>{t("home.priceFallback")}</small>
              )}
            </p>
          </article>
          <article className="calm-tile">
            <h3>{t("home.privateTitle")}</h3>
            <p>{t("home.privateText")}</p>
            <div className="calm-chips">
              <span>{t("home.privateChip1")}</span>
              <span>{t("home.privateChip2")}</span>
            </div>
          </article>
        </div>
      </section>

      <section className="calm-services">
        <div>
          <Link href="/services?category=nurse" className="calm-service">
            <svg viewBox="0 0 560 300" className="calm-art sage" aria-hidden>
              <rect x="200" y="70" width="160" height="160" rx="40" />
              <path d="M280 115v70M245 150h70" />
              <circle cx="110" cy="230" r="44" />
              <circle cx="460" cy="80" r="30" />
            </svg>
            <p className="calm-kicker">{t("home.nursingLabel")}</p>
            <h3>{t("home.nursingTitle")}</h3>
            <p>{t("home.nursingText")}</p>
            {prices.nurse && (
              <p className="calm-from">
                {t("home.fromPrice", { price: prices.nurse })}
              </p>
            )}
            <span className="calm-more">
              {t("home.exploreNursing")} <ArrowRight size={16} aria-hidden />
            </span>
          </Link>
          <Link
            href="/services?category=physiotherapist"
            className="calm-service"
          >
            <svg viewBox="0 0 560 300" className="calm-art sand" aria-hidden>
              <path
                className="route"
                d="M140 230 C200 120 260 200 320 110 S440 90 460 60"
              />
              <circle className="start" cx="140" cy="230" r="14" />
              <circle className="end" cx="460" cy="60" r="22" />
              <path className="tick" d="M452 60l6 6 10-12" />
            </svg>
            <p className="calm-kicker sand">{t("home.physioLabel")}</p>
            <h3>{t("home.physioTitle")}</h3>
            <p>{t("home.physioText")}</p>
            {prices.physiotherapist && (
              <p className="calm-from">
                {t("home.fromPrice", { price: prices.physiotherapist })}
              </p>
            )}
            <span className="calm-more">
              {t("home.explorePhysio")} <ArrowRight size={16} aria-hidden />
            </span>
          </Link>
        </div>
      </section>

      <section className="calm-section" id="how-it-works">
        <div className="calm-heading">
          <p className="calm-kicker">{t("home.howEyebrow")}</p>
          <h2>{t("home.howTitle")}</h2>
        </div>
        <ol className="calm-steps">
          {(
            [
              [t("home.step1Title"), t("home.step1Text")],
              [t("home.step2Title"), t("home.step2Text")],
              [t("home.step3Title"), t("home.step3Text")],
            ] as const
          ).map(([title, text], i) => (
            <li key={title}>
              <span>{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Nurses and physiotherapists register here (SRS FR-002, FR-012 – FR-015). */}
      <section className="calm-section calm-join" id="join">
        <div className="calm-join-copy">
          <p className="calm-kicker">{t("join.eyebrow")}</p>
          <h2>
            {t("join.line1")} {t("join.line2")}
          </h2>
          <div className="calm-actions">
            <Link
              href="/auth?mode=register&as=nurse"
              className="calm-btn primary"
            >
              {t("join.nurse")} <ArrowRight size={17} aria-hidden />
            </Link>
            <Link
              href="/auth?mode=register&as=physiotherapist"
              className="calm-btn secondary"
            >
              {t("join.physio")}
            </Link>
          </div>
        </div>
        <ol className="calm-checklist">
          {(
            [
              [t("join.step1Title"), t("join.step1Text")],
              [t("join.step2Title"), t("join.step2Text")],
              [t("join.step3Title"), t("join.step3Text")],
              [t("join.step4Title"), t("join.step4Text")],
            ] as const
          ).map(([title, text]) => (
            <li key={title}>
              <Check size={18} aria-hidden />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="calm-section">
        <div className="calm-cta">
          <h2>{t("home.ctaTitle")}</h2>
          <p>{t("home.ctaText")}</p>
          <Link href="/services" className="calm-btn light">
            {t("home.bookVisit")}
          </Link>
        </div>
      </section>
    </main>
  );
}
