import Link from "next/link";
import { PageHeading, Panel, Badge, Empty } from "@/components/care-ui";
import { dateTime } from "@/lib/format";
import {
  concernCategories,
  concernStatuses,
} from "@/modules/concerns/categories";
import type { ConcernReport } from "../types";
import type { SectionProps } from "./types";

/** Administrators' queue: open SOS alerts first, then other urgent safety concerns, then the newest. */
const open = (r: ConcernReport) =>
  r.status !== "Resolved" && r.status !== "Dismissed";
const rank = (r: ConcernReport) =>
  !open(r) ? 0 : r.sos ? 2 : r.urgent ? 1 : 0;

export async function ConcernsSection({ account, query }: SectionProps) {
  const { client } = account;
  const [{ data: config }, { data, error }] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.from("concern_reports").select("*"),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const reports = ((data ?? []) as ConcernReport[])
    .filter((r) => !query.status || r.status === query.status)
    .filter((r) => !query.category || r.category === query.category)
    .sort(
      (a, b) => rank(b) - rank(a) || b.created_at.localeCompare(a.created_at),
    );
  const link = (key: string, value: string) => {
    const params = new URLSearchParams();
    if (query.status) params.set("status", query.status);
    if (query.category) params.set("category", query.category);
    if (value) params.set(key, value);
    else params.delete(key);
    const text = params.toString();
    return "/dashboard/concerns" + (text ? "?" + text : "");
  };
  return (
    <>
      <PageHeading
        title="Concerns and SOS"
        description="Reports from patients and professionals. Urgent safety concerns stay at the top until they are closed."
      />
      <div className="filter-row">
        {["", ...concernStatuses].map((s) => (
          <Link
            key={s}
            aria-current={(query.status ?? "") === s}
            href={link("status", s)}
          >
            {s || "All statuses"}
          </Link>
        ))}
      </div>
      <div className="filter-row">
        {["", ...concernCategories].map((c) => (
          <Link
            key={c}
            aria-current={(query.category ?? "") === c}
            href={link("category", c)}
          >
            {c || "All categories"}
          </Link>
        ))}
      </div>
      <Panel>
        {error ? (
          <p className="notice error">
            Concerns could not be loaded. Please refresh.
          </p>
        ) : reports.length ? (
          <div className="request-list">
            {reports.map((r) => (
              <Link
                key={r.id}
                href={"/dashboard/concerns/" + r.id}
                className="security-item course-link"
              >
                <div className="security-row">
                  <h3>
                    {r.sos ? "SOS · " : r.urgent ? "Urgent · " : ""}
                    {r.category}
                  </h3>
                  <Badge status={r.status} />
                </div>
                <p dir="auto" className="concern-text">
                  {r.description.length > 180
                    ? r.description.slice(0, 180) + "…"
                    : r.description}
                </p>
                <small>
                  Reported {dateTime(r.created_at, tz)}
                  {r.thread_id
                    ? " · Chat"
                    : r.course_id
                      ? " · Care course"
                      : r.booking_id
                        ? " · Visit"
                        : ""}
                </small>
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            kind="safe"
            title="No concerns here"
            description="Reports matching this view will appear here."
          />
        )}
      </Panel>
    </>
  );
}
