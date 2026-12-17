import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  CalendarCheck,
  Clock,
  GraduationCap,
  HeartHandshake,
  MapPin,
  MessageSquareQuote,
  ShieldCheck,
  Star,
} from "lucide-react";
import { z } from "zod";
import { db } from "@/lib/database/server";
import { Avatar, Empty } from "@/components/care-ui";
import { Chip, ChipLink, ChipRow } from "@/components/ui/chip";
import { Stars } from "@/components/ui/stars";
import { Fact } from "@/components/ui/tile";
import { SafetyNotice } from "@/components/safety-notice";
import { money } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import { checkedBadgeText, professionalText } from "@/i18n/labels";
import {
  groupByDay,
  localInputValue,
  specialtyList,
  starShares,
  type ProviderProfile,
  type PublicReview,
} from "@/modules/care/profile-format";

type Params = { params: Promise<{ id: string }> };

async function loadProfile(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const client = await db();
  const { data } = await client.rpc("provider_profile", { p_provider: id });
  const row = (Array.isArray(data) ? data[0] : null) as ProviderProfile | null;
  return row ? { client, profile: row } : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const loaded = await loadProfile(id);
  const { t } = await getI18n();
  return { title: loaded?.profile.public_name ?? t("chrome.find") };
}

/** A verified professional's public profile: who they are, what they offer, when they are free and what patients say. */
export default async function ProviderProfilePage({
  params,
  searchParams,
}: Params & { searchParams: Promise<{ service?: string }> }) {
  const { id } = await params;
  const loaded = await loadProfile(id);
  if (!loaded) notFound();
  const { client, profile: p } = loaded;
  const q = await searchParams;
  const { t } = await getI18n();
  const services = p.services ?? [];
  const service = services.find((s) => s.id === q.service) ?? services[0];
  const [settings, reviewRows, times] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("provider_reviews", { p_provider: p.id, p_limit: 6 }),
    service
      ? client.rpc("provider_open_times", {
          p_provider: p.id,
          p_service: service.id,
          p_days: 7,
        })
      : Promise.resolve({ data: [] as unknown[] }),
  ]);
  const timezone = settings.data?.timezone ?? "Asia/Karachi";
  const reviews = (
    Array.isArray(reviewRows.data) ? reviewRows.data : []
  ) as PublicReview[];
  const freeTimes = (Array.isArray(times.data) ? times.data : [])
    .map((r) => new Date((r as { starts_at: string | Date }).starts_at))
    .filter((d) => !Number.isNaN(d.getTime()))
    .map((d) => d.toISOString())
    .slice(0, 18);
  const days = groupByDay(freeTimes, timezone).slice(0, 4);
  const rating = p.rating === null ? null : Number(p.rating);
  const reviewCount = Number(p.review_count);
  const specialties = specialtyList(p.specialisation);
  const from = services.length
    ? Math.min(...services.map((s) => s.price_minor))
    : null;
  const currency = services[0]?.currency ?? "PKR";
  const bookHref = (serviceId?: string, start?: string) =>
    "/dashboard/new?provider=" +
    p.id +
    (serviceId ? "&service=" + serviceId : "") +
    (start ? "&start=" + encodeURIComponent(start) : "");
  const dayLabel = (day: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(new Date(day + "T12:00:00Z"));
  const timeLabel = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  // Dates may arrive as "YYYY-MM-DD" strings or as Date objects at UTC midnight.
  const monthLabel = (date: string | Date) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      month: "short",
      year: "numeric",
    }).format(
      new Date(
        (typeof date === "string" ? date : date.toISOString()).slice(0, 10) +
          "T12:00:00Z",
      ),
    );
  const ratingText =
    rating !== null
      ? t(reviewCount === 1 ? "pro.ratingOne" : "pro.ratingMany", {
          rating: rating.toFixed(1),
          count: reviewCount,
        })
      : t("pro.noReviews");

  return (
    <main className="page-shell pro-page">
      <Link href="/providers" className="text-link pro-back">
        <ArrowLeft size={16} aria-hidden />
        {t("pub.back")}
      </Link>

      <section className="pro-hero surface" aria-labelledby="pro-name">
        <Avatar name={p.public_name} userId={p.id} size="xl" />
        <div className="pro-hero-main">
          <div className="pro-badges">
            <span className="status-badge success">
              <BadgeCheck size={13} aria-hidden />
              {t("find.verified")}
            </span>
            {p.documents_checked && (
              <Chip tone="brand" icon={<ShieldCheck size={13} aria-hidden />}>
                {checkedBadgeText(t, p.profession)}
              </Chip>
            )}
          </div>
          <h1 id="pro-name">{p.public_name}</h1>
          <p className="pro-role">
            {professionalText(t, p.gender ?? "", p.profession)}
          </p>
          <div className="pro-rating">
            {rating !== null && (
              <Stars
                value={rating}
                label={t("pub.outOf", { rating: rating.toFixed(1) })}
              />
            )}
            <span>{ratingText}</span>
          </div>
          {p.areas?.length > 0 && (
            <ChipRow label={t("pub.areas")}>
              {p.areas.map((area) => (
                <Chip key={area} icon={<MapPin size={13} aria-hidden />}>
                  {area}
                </Chip>
              ))}
            </ChipRow>
          )}
        </div>
      </section>

      <div className="fact-row">
        <Fact
          icon={<GraduationCap size={18} />}
          value={p.experience_years}
          label={t("pub.factYears")}
        />
        <Fact
          icon={<CalendarCheck size={18} />}
          value={Number(p.completed_visits)}
          label={t("pub.factVisits")}
        />
        <Fact
          icon={<Star size={18} />}
          value={reviewCount}
          label={t("pub.factReviews")}
        />
        {p.member_since && (
          <Fact
            icon={<HeartHandshake size={18} />}
            value={monthLabel(p.member_since)}
            label={t("pub.factSince")}
          />
        )}
      </div>

      <div className="pro-layout">
        <div className="pro-main">
          <section className="surface pro-section" aria-labelledby="pro-about">
            <h2 id="pro-about">{t("pub.about")}</h2>
            <p className="pro-bio">{p.bio || t("pub.noBio")}</p>
            {specialties.length > 0 && (
              <>
                <h3>{t("pub.specialties")}</h3>
                <ChipRow>
                  {specialties.map((s) => (
                    <Chip key={s} tone="brand">
                      {s}
                    </Chip>
                  ))}
                </ChipRow>
              </>
            )}
            {p.qualifications && (
              <>
                <h3>{t("pub.qualifications")}</h3>
                <p>{p.qualifications}</p>
              </>
            )}
            {p.demo && <small className="muted">{t("find.demo")}</small>}
          </section>

          <section
            className="surface pro-section"
            aria-labelledby="pro-services"
          >
            <h2 id="pro-services">{t("pub.services")}</h2>
            <ul className="pro-services">
              {services.map((s) => (
                <li key={s.id}>
                  <div>
                    <strong>{s.name}</strong>
                    {s.description && <p>{s.description}</p>}
                    <Chip icon={<Clock size={13} aria-hidden />}>
                      {t("common.minutes", { minutes: s.duration_minutes })}
                    </Chip>
                  </div>
                  <div className="pro-service-buy">
                    <bdi className="pro-price">
                      {money(s.price_minor, s.currency)}
                    </bdi>
                    <Link
                      className="pro-book-link"
                      href={bookHref(s.id)}
                      aria-label={t("pub.bookService", {
                        service: s.name,
                      })}
                    >
                      {t("pub.book")}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {service && (
            <section
              className="surface pro-section"
              aria-labelledby="pro-times"
              id="times"
            >
              <h2 id="pro-times">{t("pub.freeTimes")}</h2>
              <p className="muted">
                {t("pub.freeTimesFor", { service: service.name, timezone })}
              </p>
              {days.length ? (
                <div className="time-days">
                  {days.map((d) => (
                    <div key={d.day} className="time-day">
                      <h3>{dayLabel(d.day)}</h3>
                      <ChipRow>
                        {d.times.slice(0, 6).map((iso) => (
                          <ChipLink
                            key={iso}
                            href={bookHref(
                              service.id,
                              localInputValue(iso, timezone),
                            )}
                            label={t("pub.bookAt", {
                              time: dayLabel(d.day) + " " + timeLabel(iso),
                            })}
                          >
                            {timeLabel(iso)}
                          </ChipLink>
                        ))}
                      </ChipRow>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">{t("pub.noFreeTimes")}</p>
              )}
            </section>
          )}

          <section
            className="surface pro-section"
            aria-labelledby="pro-reviews"
          >
            <h2 id="pro-reviews">{t("pub.reviews")}</h2>
            {reviewCount > 0 && rating !== null ? (
              <>
                <div className="review-summary">
                  <div className="review-score">
                    <strong>{rating.toFixed(1)}</strong>
                    <Stars
                      value={rating}
                      label={t("pub.outOf", { rating: rating.toFixed(1) })}
                    />
                    <span>{ratingText}</span>
                  </div>
                  <ul className="review-bars">
                    {starShares(p.stars).map((row) => (
                      <li
                        key={row.stars}
                        aria-label={t("pub.starRow", {
                          stars: row.stars,
                          count: row.count,
                        })}
                      >
                        <span aria-hidden>{row.stars}</span>
                        <i aria-hidden>
                          <b style={{ width: row.percent + "%" }} />
                        </i>
                        <span aria-hidden>{row.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <ul className="review-list">
                  {reviews.map((r) => (
                    <li key={r.id} className="review-card">
                      <Stars
                        value={r.rating}
                        size={14}
                        label={t("pub.outOf", { rating: r.rating })}
                      />
                      {r.comment ? (
                        <p>
                          <MessageSquareQuote
                            size={16}
                            aria-hidden
                            className="review-quote"
                          />
                          {r.comment}
                        </p>
                      ) : (
                        <p className="muted">{t("reviews.noComment")}</p>
                      )}
                      <small>
                        {t("pub.reviewBy", {
                          date: monthLabel(r.reviewed_on),
                        })}
                      </small>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Empty
                kind="reviews"
                title={t("pro.noReviews")}
                description={t("pub.noReviewsText")}
              />
            )}
          </section>
        </div>

        <aside className="pro-aside">
          <div className="surface book-card">
            {from !== null && (
              <p className="book-price">
                <span>{t("pub.from")}</span>
                <bdi>{money(from, currency)}</bdi>
                <span>{t("pub.perVisit")}</span>
              </p>
            )}
            <Link className="primary-link" href={bookHref(service?.id)}>
              {t("find.request")} <ArrowUpRight size={16} aria-hidden />
            </Link>
            <p className="muted text-sm">{t("pub.payLater")}</p>
          </div>
          <SafetyNotice compact />
        </aside>
      </div>

      <div className="book-bar">
        {from !== null && (
          <p>
            <span>{t("pub.from")}</span> <bdi>{money(from, currency)}</bdi>
          </p>
        )}
        <Link className="primary-link" href={bookHref(service?.id)}>
          {t("pub.book")} <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
    </main>
  );
}
