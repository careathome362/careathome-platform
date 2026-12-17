import Link from "next/link";
import { Star, ArrowUpRight, MapPin, ShieldCheck } from "lucide-react";
import { db } from "@/lib/database/server";
import { Avatar, Empty, Panel } from "@/components/care-ui";
import { money } from "@/lib/utils";
import type { Provider } from "@/modules/care/types";
import { z } from "zod";
import { visitInstant } from "@/modules/bookings/validation";
import { SafetyNotice } from "@/components/safety-notice";
import { getI18n } from "@/i18n/server";
import {
  checkedBadgeText,
  genderOptions,
  professionalText,
} from "@/i18n/labels";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("chrome.find") };
}

export default async function Providers({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await searchParams;
  const { t } = await getI18n();
  const client = await db();
  const { data: services, error: servicesError } = await client
    .from("services")
    .select("id,name")
    .eq("active", true);
  const { data: settings, error: settingsError } = await client
    .from("settings")
    .select("timezone,currency")
    .single();
  const filters = z
    .object({
      profession: z.enum(["", "nurse", "physiotherapist"]).default(""),
      service: z.union([z.literal(""), z.uuid()]).default(""),
      area: z.string().trim().max(100).default(""),
      specialisation: z.string().trim().max(200).default(""),
      price: z
        .string()
        .refine(
          (value) =>
            value === "" ||
            (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 1000000),
        )
        .default(""),
      rating: z.enum(["", "3", "4"]).default(""),
      experience: z.enum(["", "2", "5", "10"]).default(""),
      gender: z.enum(["", "Female", "Male"]).default(""),
      start: z.string().default(""),
    })
    .safeParse(p);
  const start = p.start
    ? visitInstant(p.start, settings?.timezone ?? "")
    : null;
  const invalid = !filters.success || (!!p.start && !start);
  const unavailable = servicesError || settingsError || !settings;
  const values = filters.success ? filters.data : null;
  const { data, error } =
    !invalid && !unavailable && values
      ? await client.rpc("discover_providers", {
          p_profession: values.profession,
          p_service: values.service || null,
          p_area: values.area,
          p_specialisation: values.specialisation,
          p_max_price: values.price
            ? Math.round(Number(values.price) * 100)
            : null,
          p_min_rating: values.rating ? Number(values.rating) : null,
          p_min_experience: values.experience
            ? Number(values.experience)
            : null,
          p_gender: values.gender || null,
          p_start: start?.toISOString() ?? null,
        })
      : { data: null, error: null };
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">{t("find.eyebrow")}</p>
        <h1>{t("find.heading")}</h1>
        <p>{t("find.intro")}</p>
      </div>
      <SafetyNotice compact />
      <Panel>
        <form className="search-form">
          <label>
            {t("find.serviceType")}
            <select name="service" defaultValue={p.service ?? ""}>
              <option value="">{t("find.allServices")}</option>
              {services?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("find.area")}
            <input
              name="area"
              defaultValue={p.area}
              placeholder={t("find.areaExample")}
              maxLength={100}
            />
          </label>
          <label>
            {t("gender.label")}
            <select name="gender" defaultValue={p.gender ?? ""}>
              {genderOptions(t).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <details
            className="more-filters"
            open={Boolean(
              p.profession ||
              p.specialisation ||
              p.start ||
              p.price ||
              p.rating ||
              p.experience,
            )}
          >
            <summary>{t("find.more")}</summary>
            <div className="more-filters-grid">
              <label>
                {t("find.profession")}
                <select name="profession" defaultValue={p.profession ?? ""}>
                  <option value="">{t("find.allPros")}</option>
                  <option value="nurse">{t("find.nursing")}</option>
                  <option value="physiotherapist">{t("common.physio")}</option>
                </select>
              </label>
              <label>
                {t("find.specialisation")}
                <input
                  name="specialisation"
                  defaultValue={p.specialisation}
                  placeholder={t("find.specialisationExample")}
                  maxLength={200}
                />
              </label>
              <label>
                {t("find.availableAt", { timezone: settings?.timezone })}
                <input
                  name="start"
                  type="datetime-local"
                  defaultValue={p.start}
                />
              </label>
              <label>
                {t("find.maxPrice", { currency: settings?.currency ?? "PKR" })}
                <input
                  name="price"
                  type="number"
                  min={0}
                  step="0.01"
                  max={1000000}
                  defaultValue={p.price}
                  placeholder={t("find.anyPrice")}
                />
              </label>
              <label>
                {t("find.minRating")}
                <select name="rating" defaultValue={p.rating ?? ""}>
                  <option value="">{t("find.anyRating")}</option>
                  <option value="4">{t("find.stars", { stars: 4 })}</option>
                  <option value="3">{t("find.stars", { stars: 3 })}</option>
                </select>
              </label>
              <label>
                {t("find.experience")}
                <select name="experience" defaultValue={p.experience ?? ""}>
                  <option value="">{t("find.anyExperience")}</option>
                  {[2, 5, 10].map((years) => (
                    <option key={years} value={years}>
                      {t("find.years", { years })}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
          <button className="primary-link">
            {t("find.submit")} <ArrowUpRight size={16} />
          </button>
          <Link className="text-link" href="/providers">
            {t("find.clear")}
          </Link>
        </form>
      </Panel>
      {invalid && (
        <p className="notice error" role="alert">
          {t("find.invalid")}
        </p>
      )}
      {!invalid && !error && !unavailable && (
        <p className="muted mt-6" role="status">
          {t(data?.length === 1 ? "find.countOne" : "find.countMany", {
            count: data?.length ?? 0,
          })}
        </p>
      )}
      {error || unavailable ? (
        <p className="notice error" role="alert">
          {t("find.unavailable")}
        </p>
      ) : (
        <div className="provider-grid">
          {((data as Provider[]) ?? []).map((p) => (
            <article className="surface provider-card" key={p.id}>
              <div className="provider-head">
                <Avatar name={p.public_name} userId={p.id} size="large" />
                <div>
                  <span className="status-badge success">
                    <ShieldCheck size={12} />
                    {t("find.verified")}
                  </span>
                  <h2>
                    <Link href={"/providers/" + p.id}>{p.public_name}</Link>
                  </h2>
                </div>
              </div>
              {p.documents_checked && (
                <p className="muted text-xs">
                  <ShieldCheck size={12} className="inline me-1" />
                  {checkedBadgeText(t, p.profession)}
                </p>
              )}
              <p>
                {professionalText(t, p.gender, p.profession)} ·{" "}
                {t("pro.experience", { years: p.experience_years })}
              </p>
              {p.services?.length ? (
                <p className="service-price">
                  {t("home.fromPrice", {
                    price: money(
                      Math.min(...p.services.map((x) => x.price_minor)),
                      p.services[0].currency,
                    ),
                  })}
                </p>
              ) : null}
              <div className="provider-details">
                <span className="flex items-center gap-1">
                  <MapPin size={13} />
                  {p.areas.join(" · ")}
                </span>
                <span className="flex items-center gap-1">
                  <Star size={13} />
                  {p.rating
                    ? t(
                        Number(p.review_count) === 1
                          ? "pro.ratingOne"
                          : "pro.ratingMany",
                        {
                          rating: Number(p.rating).toFixed(1),
                          count: Number(p.review_count),
                        },
                      )
                    : t("pro.noReviews")}
                </span>
              </div>
              <p>{p.bio || p.specialisation}</p>
              <details>
                <summary>{t("find.qualifications")}</summary>
                <p>{p.qualifications}</p>
                {p.services?.map((s) => (
                  <p key={s.id}>
                    {s.name} · <bdi>{money(s.price_minor, s.currency)}</bdi> ·{" "}
                    {t("find.min", { minutes: s.duration_minutes })}
                  </p>
                ))}
              </details>
              {p.demo && <small>{t("find.demo")}</small>}
              <div className="provider-actions">
                <Link className="secondary-link" href={"/providers/" + p.id}>
                  {t("find.viewProfile")}
                </Link>
                <Link
                  className="primary-link"
                  href={
                    "/dashboard/new?provider=" +
                    p.id +
                    "&service=" +
                    (p.services?.find(
                      (service) => service.id === values?.service,
                    )?.id ??
                      p.services?.[0]?.id ??
                      "")
                  }
                >
                  {t("find.request")} <ArrowUpRight size={16} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
      {!invalid && !unavailable && !error && !data?.length && (
        <Panel className="mt-6">
          <Empty
            kind="search"
            title={t("find.emptyTitle")}
            description={t("find.emptyText")}
            href="/providers"
            label={t("find.reset")}
          />
        </Panel>
      )}
    </main>
  );
}
