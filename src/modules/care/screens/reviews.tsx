import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import {
  PageHeading,
  Panel,
  Empty,
  Badge,
  ActionForm,
} from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import type { SectionProps } from "./types";

export async function ReviewsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, dateTime } = await getI18n();
  const admin = profile.role === "admin";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const { data } = await client
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false });
  return (
    <>
      <PageHeading
        title={t("reviews.title")}
        description={
          admin
            ? "Moderate reviews with a recorded reason. Original feedback is retained."
            : t("reviews.introPatient")
        }
      />
      <div className="grid-2">
        {data?.length ? (
          data.map((r) => (
            <Panel key={r.id}>
              <div className="flex justify-between gap-4">
                <span
                  className="flex gap-1 text-amber-600"
                  role="img"
                  aria-label={t("reviews.stars", { rating: r.rating })}
                >
                  {Array.from({ length: r.rating }, (_, i) => (
                    <Star key={i} size={15} fill="currentColor" />
                  ))}
                </span>
                <Badge status={r.visible ? "Visible" : "Hidden"} />
              </div>
              <p className="text-sm mt-5 mb-4">
                {r.comment || t("reviews.noComment")}
              </p>
              <div className="review-meta mt-4">
                <small>{dateTime(r.created_at, tz)}</small>
                <Link
                  href={"/dashboard/bookings/" + r.booking_id}
                  className="text-link"
                >
                  {t("reviews.related")} <ArrowUpRight size={14} />
                </Link>
              </div>
              {admin && (
                <details className="mt-5">
                  <summary>Moderate this review</summary>
                  <ActionForm
                    op="moderate"
                    fields={{
                      p_review: r.id,
                      p_visible: r.visible ? "false" : "true",
                    }}
                    label={r.visible ? "Hide review" : "Restore review"}
                  >
                    <label>
                      Moderation reason
                      <input
                        name="p_reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                  </ActionForm>
                </details>
              )}
            </Panel>
          ))
        ) : (
          <Panel>
            <Empty
              kind="reviews"
              title={t("reviews.emptyTitle")}
              description={t("reviews.emptyText")}
              href="/dashboard/bookings"
              label={t("common.viewVisits")}
            />
          </Panel>
        )}
      </div>
    </>
  );
}
