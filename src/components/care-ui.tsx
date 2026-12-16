import Link from "next/link";
import {
  ArrowUpRight,
  Inbox,
  CalendarDays,
  MapPin,
  Clock3,
} from "lucide-react";
import { careAction } from "@/modules/care/actions";
import { StatusText, T, When } from "@/i18n/client";
import { SubmitButton } from "./submit-button";
import { EmailOtp } from "./email-otp";
import { PasswordField } from "./security-form";
import { money } from "@/lib/utils";
import { initials } from "@/lib/format";
import type { Booking, Service } from "@/modules/care/types";
import {
  bookingDisplayLabel,
  isOverdueRequest,
} from "@/modules/bookings/status";
export function Badge({ status, label }: { status: string; label?: string }) {
  const tone = [
    "Confirmed",
    "Verified",
    "Paid",
    "Completed",
    "Resolved",
    "Accepted",
  ].includes(status)
    ? "success"
    : [
          "Cancelled",
          "Rejected",
          "Suspended",
          "Failed",
          "Expired",
          "Needs a new copy",
        ].includes(status)
      ? "danger"
      : [
            "Pending",
            "Resubmission Required",
            "Requested",
            "Pending Assignment",
            "Reassignment Required",
            "Open",
            "Missing",
            "Waiting for review",
            "Expiring soon",
          ].includes(status)
        ? "amber"
        : "neutral";
  return (
    <span className={"status-badge " + tone}>
      <i />
      <StatusText status={label ?? status} />
    </span>
  );
}
export function Avatar({
  name,
  size = "normal",
}: {
  name: string;
  size?: "normal" | "large";
}) {
  return <span className={"avatar " + size}>{initials(name)}</span>;
}
export function Empty({
  title,
  description,
  href,
  label,
}: {
  title: string;
  description: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="empty-state">
      <span>
        <Inbox size={27} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {href && (
        <Link className="primary-link" href={href}>
          {label ?? <T k="common.getStarted" />}
          <ArrowUpRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="workspace-heading">
      <div>
        <p className="eyebrow">{eyebrow ?? "YOUR CARE WORKSPACE"}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Panel({
  id,
  title,
  description,
  children,
  className = "",
}: {
  id?: string;
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={"surface " + className}>
      {title && (
        <div className="panel-heading">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
export function ActionForm({
  op,
  fields = {},
  children,
  label,
  back,
  variant = "default",
}: {
  op: string;
  fields?: Record<string, string | number>;
  children?: React.ReactNode;
  label: string;
  back?: string;
  variant?: "default" | "outline" | "ghost";
}) {
  return (
    <form action={careAction} className="form-stack">
      <input type="hidden" name="op" value={op} />
      {back && <input type="hidden" name="return_to" value={back} />}{" "}
      {Object.entries(fields).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      {children}
      {(op === "settings" ||
        op === "account" ||
        op === "account-role" ||
        op === "request-policy") && (
        <>
          <PasswordField />
          <EmailOtp purpose={op} />
        </>
      )}
      <SubmitButton variant={variant}>{label}</SubmitButton>
    </form>
  );
}
/** Opens a short warning first, so a destructive action always takes a second, deliberate click. */
export function ConfirmAction({
  summary,
  warning,
  ...form
}: {
  summary: string;
  warning: string;
} & Parameters<typeof ActionForm>[0]) {
  return (
    <details className="confirm-action">
      <summary>{summary}</summary>
      <p className="muted text-xs mt-2">{warning}</p>
      <ActionForm {...form} />
    </details>
  );
}
export function BookingCard({
  booking,
  service,
  providerName,
  timezone,
}: {
  booking: Booking;
  service?: Service;
  providerName?: string;
  timezone?: string;
}) {
  return (
    <Link className="visit-card" href={"/dashboard/bookings/" + booking.id}>
      <div className="visit-icon">
        <CalendarDays size={23} />
      </div>
      <div className="visit-main">
        <div className="visit-title">
          <h3>{service?.name ?? <T k="card.visit" />}</h3>
          <Badge status={booking.status} label={bookingDisplayLabel(booking)} />
        </div>
        <p>
          {isOverdueRequest(booking) ? (
            <T k="card.noReply" />
          ) : booking.status === "Requested" && booking.provider_id ? (
            providerName ? (
              <T k="card.waiting" params={{ name: providerName }} />
            ) : (
              <T k="card.waitingDefault" />
            )
          ) : (
            (providerName ??
            (booking.provider_id ? (
              <T k="card.assigned" />
            ) : booking.status === "Cancelled" ? (
              <T k="card.cancelled" />
            ) : (
              <T k="card.finding" />
            )))
          )}
        </p>
        <div className="visit-meta">
          <span>
            <Clock3 size={14} />
            <When value={booking.starts_at} timeZone={timezone} />
          </span>
          <span>
            <MapPin size={14} />
            {booking.area}
          </span>
        </div>
      </div>
      <div className="visit-end">
        <strong>
          <bdi>{money(booking.price_minor, booking.currency)}</bdi>
        </strong>
        <span>
          <T k="card.view" /> <ArrowUpRight size={15} className="flip-rtl" />
        </span>
      </div>
    </Link>
  );
}
