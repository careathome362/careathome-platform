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
        title="Care courses, step by step."
        description="Planned home visits on a weekly schedule, with progress everyone can follow."
        action={
          patient && (
            <Link className="primary-link" href="/dashboard/new">
              <Plus size={16} />
              Book a care course
            </Link>
          )
        }
      />
      {requested.length > 0 && (
        <Panel
          title="Course requests for you"
          description="One decision covers every visit in the course."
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
            Care courses could not be loaded. Please refresh.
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
            title="No care courses yet"
            description={
              patient
                ? "Book a care course to plan several visits with one professional."
                : "Care courses you are part of will appear here."
            }
            href={patient ? "/dashboard/new" : undefined}
            label="Book a care course"
          />
        )}
      </Panel>
    </>
  );
}
