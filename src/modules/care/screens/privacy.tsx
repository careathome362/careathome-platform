import { ShieldCheck } from "lucide-react";
import { PageHeading, Panel, Empty, Badge } from "@/components/care-ui";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/submit-button";
import { dateTime } from "@/lib/format";
import { completeErasure, refuseErasure } from "@/modules/admin/actions";
import type { SectionProps } from "./types";

type Request = {
  id: string;
  user_id: string;
  name: string;
  role: string;
  requested_at: string;
  status: "Pending" | "Completed" | "Refused";
  decided_at: string | null;
  note: string | null;
};

/** Deletion requests made when people close their accounts. Admin screens stay English. */
export async function PrivacySection({ account }: SectionProps) {
  const { client } = account;
  const [{ data: settings }, result] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("admin_erasure_requests"),
  ]);
  const tz = settings?.timezone ?? "Asia/Karachi";
  const requests = (Array.isArray(result.data) ? result.data : []) as Request[];
  const pending = requests.filter((r) => r.status === "Pending");
  return (
    <>
      <PageHeading
        title="Privacy requests"
        description="People who closed their account and asked for their personal details to be deleted. Carry each one out, or refuse it with a reason (for example an open payment dispute)."
      />
      <Panel
        title={`Waiting for a decision (${pending.length})`}
        className="privacy-requests"
      >
        <p className="hint">
          Deleting removes name, email, sign-in methods, photo, contact numbers,
          home address and location, emergency contacts, wellbeing check-ins,
          notifications, identity and payout details, and uploaded documents.
          Visits, care records, reports, payments, support history, chats and
          the audit log are kept as the law requires, under &ldquo;Deleted
          account&rdquo;. This cannot be undone.
        </p>
        {result.error ? (
          <p className="notice error" role="alert">
            Requests could not be loaded. Please try again.
          </p>
        ) : pending.length === 0 ? (
          <Empty
            kind="safe"
            title="Nothing waiting"
            description="New requests appear here when someone closes their account and asks for deletion."
          />
        ) : (
          <ul className="privacy-list">
            {pending.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.name}</strong>
                  <small>
                    {r.role} · asked {dateTime(r.requested_at, tz)}
                  </small>
                </div>
                <div className="privacy-actions">
                  <Sheet
                    trigger="Delete personal details"
                    label={"Delete personal details of " + r.name}
                    triggerClassName="primary-link"
                  >
                    <p className="muted">
                      This deletes {r.name}&rsquo;s personal details and
                      documents now. It cannot be undone.
                    </p>
                    <form action={completeErasure}>
                      <input type="hidden" name="id" value={r.id} />
                      <SubmitButton>Delete now</SubmitButton>
                    </form>
                  </Sheet>
                  <Sheet
                    trigger="Refuse"
                    label={"Refuse the request of " + r.name}
                  >
                    <form action={refuseErasure} className="stack">
                      <input type="hidden" name="id" value={r.id} />
                      <label>
                        Reason (kept with the request)
                        <textarea
                          name="note"
                          minLength={5}
                          maxLength={500}
                          required
                        />
                      </label>
                      <SubmitButton variant="outline">
                        Refuse request
                      </SubmitButton>
                    </form>
                  </Sheet>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {requests.length > pending.length && (
        <Panel title="Decided" className="mt-6">
          <ul className="privacy-list">
            {requests
              .filter((r) => r.status !== "Pending")
              .map((r) => (
                <li key={r.id}>
                  <div>
                    <strong>{r.name}</strong>
                    <small>
                      {r.role} · asked {dateTime(r.requested_at, tz)}
                      {r.decided_at &&
                        " · decided " + dateTime(r.decided_at, tz)}
                      {r.note && " · " + r.note}
                    </small>
                  </div>
                  <Badge
                    status={r.status === "Completed" ? "Completed" : "Rejected"}
                    label={r.status === "Completed" ? "Deleted" : "Refused"}
                  />
                </li>
              ))}
          </ul>
        </Panel>
      )}
      <p className="hint mt-4">
        <ShieldCheck size={14} aria-hidden /> Every decision is written to the
        audit log.
      </p>
    </>
  );
}
