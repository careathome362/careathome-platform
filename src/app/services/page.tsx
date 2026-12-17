import Link from "next/link";
import { NursingArt, PhysioArt } from "@/components/brand-art";
import { ArrowUpRight, Clock3 } from "lucide-react";
import { db, configured } from "@/lib/database/server";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("services.title") };
}

export default async function Services({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const { t } = await getI18n();
  let services: {
    id: string;
    name: string;
    category: string;
    description: string;
    duration_minutes: number;
    price_minor: number;
    currency: string;
  }[] = [];
  let unavailable = !configured();
  if (configured()) {
    const client = await db();
    let query = client
      .from("services")
      .select("*")
      .eq("active", true)
      .order("name");
    if (category === "nurse" || category === "physiotherapist")
      query = query.eq("category", category);
    const { data, error } = await query;
    services = (data ?? []) as typeof services;
    unavailable = Boolean(error);
  }
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">{t("services.eyebrow")}</p>
        <h1>{t("services.heading")}</h1>
        <p>{t("services.intro")}</p>
      </div>
      <div className="filter-row" aria-label={t("services.categories")}>
        <Link aria-current={!category} href="/services">
          {t("services.all")}
        </Link>
        <Link
          aria-current={category === "nurse"}
          href="/services?category=nurse"
        >
          {t("common.nursing")}
        </Link>
        <Link
          aria-current={category === "physiotherapist"}
          href="/services?category=physiotherapist"
        >
          {t("common.physio")}
        </Link>
      </div>
      {unavailable ? (
        <div className="panel">
          <h2>{t("services.unavailableTitle")}</h2>
          <p className="muted">{t("services.unavailableText")}</p>
        </div>
      ) : services.length === 0 ? (
        <div className="panel empty">
          <h2>{t("services.emptyTitle")}</h2>
          <p>{t("services.emptyText")}</p>
        </div>
      ) : (
        <div className="service-list">
          {services.map((s) => (
            <article className="panel" key={s.id}>
              {s.category === "nurse" ? (
                <NursingArt className="service-art" />
              ) : (
                <PhysioArt className="service-art" />
              )}
              <p className="eyebrow">
                {s.category === "nurse"
                  ? t("common.nursing")
                  : t("common.physio")}
              </p>
              <h2>{s.name}</h2>
              <p>{s.description}</p>
              <div className="service-meta">
                <span className="flex items-center gap-2">
                  <Clock3 size={17} />
                  {t("common.minutes", { minutes: s.duration_minutes })}
                </span>
                <strong>{money(s.price_minor, s.currency)}</strong>
              </div>
              <Button asChild>
                <Link href={"/dashboard/new?service=" + s.id}>
                  {t("services.request")} <ArrowUpRight size={17} />
                </Link>
              </Button>
            </article>
          ))}
        </div>
      )}
      <p className="notice">{t("services.notice")}</p>
    </main>
  );
}
