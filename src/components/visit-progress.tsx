import { CheckCircle2, Circle, XCircle } from "lucide-react";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/messages/en";

const order = [
  "step.requested",
  "step.confirmed",
  "step.started",
  "step.completed",
] as const;

/** Where a visit is in its life: Requested → Confirmed → Started → Completed (or Cancelled). */
export function progressStep(status: string): number {
  if (status === "Confirmed") return 1;
  if (status === "In Progress") return 2;
  if (status === "Completed") return 3;
  if (status === "Cancelled") return -1;
  return 0;
}

export async function VisitProgress({
  status,
  role,
}: {
  status: string;
  role: string;
}) {
  const { t } = await getI18n(role);
  const step = progressStep(status);
  const items: {
    key: MessageKey;
    state: "done" | "now" | "todo" | "stopped";
  }[] =
    step < 0
      ? [
          { key: "step.requested", state: "done" },
          { key: "step.cancelled", state: "stopped" },
        ]
      : order.map((key, i) => ({
          key,
          state: i < step || step === 3 ? "done" : i === step ? "now" : "todo",
        }));
  return (
    <ol className="progress-line" aria-label={t("step.label")}>
      {items.map((x) => (
        <li
          key={x.key}
          className={x.state}
          aria-current={x.state === "now" ? "step" : undefined}
        >
          {x.state === "done" ? (
            <CheckCircle2 size={17} aria-hidden="true" />
          ) : x.state === "stopped" ? (
            <XCircle size={17} aria-hidden="true" />
          ) : (
            <Circle size={17} aria-hidden="true" />
          )}
          {t(x.key)}
        </li>
      ))}
    </ol>
  );
}
