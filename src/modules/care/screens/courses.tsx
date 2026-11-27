import { getI18n } from "@/i18n/server";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeading, Panel, Empty } from "@/components/care-ui";
import { CourseProgress } from "@/components/course-progress";
import { CourseRequestCard } from "@/components/course-request-card";
import { splitRequests } from "@/modules/courses/display";
import type { CourseOverview, ProviderRequest } from "../types";
import type { SectionProps } from "./types";

export async function CoursesSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t } = await getI18n(profile.role);
  const patient = profile.role === "patient";
  const [{ data: config }, list, open] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("course_overview", {}),
    profile.role === "provider"
      ? client.rpc("provider_requests", {})
      : Promise.resolve({ data: [] }),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const courses = (
    Array.isArray(list.data) ? list.data : []
  ) as CourseOverview[];
  const { courses: requested } = splitRequests(
    (Array.isArray(open.data) ? open.data : []) as ProviderRequest[],
  );
  return (
    <>
      <PageHeading
        title={t("courses.title")}
        description={t("courses.intro")}
        action={
          patient && (
            <Link className="primary-link" href="/dashboard/new">
              <Plus size={16} />
              {t("courses.book")}
            </Link>
          )
        }
      />
      {requested.length > 0 && (
        <Panel
          title={t("courses.requests")}
          description={t("courses.requestsText")}
        >
          <div className="request-list">
            {requested.map((group) => (
              <CourseRequestCard
                key={group.courseId}
                courseId={group.courseId}
                requests={group.requests}
                timezone={tz}
                back="/dashboard/courses"
              />
            ))}
          </div>
        </Panel>
      )}
      <Panel>
        {list.error ? (
          <p className="notice error">
            {t("courses.loadError")}
          </p>
        ) : courses.length ? (
          <div className="request-list">
            {courses.map((course) => (
              <Link
                key={course.id}
                href={"/dashboard/courses/" + course.id}
                className="security-item course-link"
              >
                <CourseProgress course={course} timezone={tz} />
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            title={t("courses.emptyTitle")}
            description={
              patient
                ? t("courses.emptyPatient")
                : t("courses.emptyPro")
            }
            href={patient ? "/dashboard/new" : undefined}
            label={t("courses.book")}
          />
        )}
      </Panel>
    </>
  );
}
