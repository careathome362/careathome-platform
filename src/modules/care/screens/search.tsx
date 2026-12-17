import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  LifeBuoy,
  ShieldAlert,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { PageHeading, Panel, Empty } from "@/components/care-ui";
import { dateTime } from "@/lib/format";
import type { SectionProps } from "./types";

type Hit = {
  kind: "professional" | "person" | "visit" | "support" | "concern";
  id: string;
  title: string;
  detail: string;
  at: string | null;
};

const groups: {
  kind: Hit["kind"];
  title: string;
  icon: typeof UserRound;
  href: (id: string) => string;
}[] = [
  {
    kind: "professional",
    title: "Professionals",
    icon: Stethoscope,
    href: (id) => "/dashboard/providers/" + id,
  },
  {
    kind: "person",
    title: "People",
    icon: UserRound,
    href: () => "/dashboard/users",
  },
  {
    kind: "visit",
    title: "Visits",
    icon: CalendarDays,
    href: (id) => "/dashboard/bookings/" + id,
  },
  {
    kind: "support",
    title: "Support",
    icon: LifeBuoy,
    href: () => "/dashboard/support",
  },
  {
    kind: "concern",
    title: "Concerns",
    icon: ShieldAlert,
    href: (id) => "/dashboard/concerns/" + id,
  },
];

/** One search across professionals, people, visits, support and concerns, for administrators. Admin screens stay English. */
export async function SearchSection({ account, query }: SectionProps) {
  const { client } = account;
  const q = (query.q ?? "").trim().slice(0, 100);
  const [{ data: settings }, result] = await Promise.all([
    client.from("settings").select("timezone").single(),
    q.length >= 2
      ? client.rpc("admin_search", { p_q: q })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const tz = settings?.timezone ?? "Asia/Karachi";
  const hits = (Array.isArray(result.data) ? result.data : []) as Hit[];
  return (
    <>
      <PageHeading
        title="Search"
        description="Find a professional, person, visit, support conversation or concern. Press / anywhere to search."
      />
      <form
        className="admin-search-page"
        role="search"
        action="/dashboard/search"
      >
        <label htmlFor="admin-search-page" className="sr-only">
          Search the service
        </label>
        <input
          id="admin-search-page"
          name="q"
          type="search"
          defaultValue={q}
          minLength={2}
          maxLength={100}
          placeholder="Name, email, area, subject or visit number"
          autoComplete="off"
        />
        <button className="primary-link">Search</button>
      </form>
      {result.error ? (
        <p className="notice error" role="alert">
          Search is not available right now. Please try again.
        </p>
      ) : q.length < 2 ? (
        <p className="muted mt-4">Type at least two letters.</p>
      ) : hits.length === 0 ? (
        <Panel className="mt-6">
          <Empty
            kind="search"
            title="Nothing found"
            description={`No matches for “${q}”. Try part of a name, an email or an area.`}
          />
        </Panel>
      ) : (
        <>
          <p className="muted mt-4" role="status">
            {hits.length === 1 ? "1 result" : `${hits.length} results`} for “{q}
            ”
          </p>
          <div className="search-groups">
            {groups.map((g) => {
              const items = hits.filter((h) => h.kind === g.kind);
              if (!items.length) return null;
              return (
                <Panel key={g.kind} title={`${g.title} (${items.length})`}>
                  <ul className="search-results">
                    {items.map((h) => (
                      <li key={h.kind + h.id}>
                        <Link href={g.href(h.id)}>
                          <span className="search-icon" aria-hidden>
                            <g.icon size={16} />
                          </span>
                          <span>
                            <strong>{h.title}</strong>
                            <small>
                              {h.detail}
                              {h.at ? " · " + dateTime(h.at, tz) : ""}
                            </small>
                          </span>
                          <ArrowUpRight size={14} aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Panel>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
