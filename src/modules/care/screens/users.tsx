import { PageHeading, Panel, Badge, ActionForm } from "@/components/care-ui";
import type { SectionProps } from "./types";
import { normalizePhone, shownPhone } from "@/lib/phone";
import { AdministratorInvitations } from "@/components/account-security";

export async function UsersSection({ account, query }: SectionProps) {
  const { client } = account;

  const { data } = await client
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });
  // Every account's mobile number (migration 061), for calls about care and search by number.
  const { data: phoneRows } = await client.rpc("admin_account_phones", {});
  const phoneOf = new Map(
    (
      (Array.isArray(phoneRows) ? phoneRows : []) as {
        user_id: string;
        phone: string;
      }[]
    ).map((r) => [r.user_id, r.phone]),
  );
  const typed = query.q?.trim() ?? "";
  const asPhone = typed ? normalizePhone(typed) : null;
  const people = (data ?? []).filter((p) =>
    !typed
      ? true
      : asPhone
        ? phoneOf.get(p.id) === asPhone
        : p.name.toLowerCase().includes(typed.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        title="People and access"
        description="Manage account access without exposing private clinical records."
      />
      <form className="search-form mb-6">
        <label>
          Find a person
          <input
            name="q"
            defaultValue={query.q}
            placeholder="Name or mobile number"
          />
        </label>
        <button className="primary-link">Search accounts</button>
      </form>
      <div className="mb-6">
        <AdministratorInvitations />
      </div>
      <div className="mb-6">
        <Panel
          id="roles"
          title="Doctor and platform owner accounts"
          description="Optional SRS roles. The person first signs up as a patient; then you change the role here. Accounts with bookings, records or reports keep their role."
        >
          <ActionForm op="account-role" label="Change role">
            <div className="form-row">
              <label>
                Account
                <select name="p_user" required>
                  {(data ?? [])
                    .filter((p) =>
                      ["patient", "doctor", "owner"].includes(p.role),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.role} · {p.id.slice(0, 8)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                New role
                <select name="p_role" required defaultValue="doctor">
                  <option value="doctor">
                    Doctor (reads reports patients share)
                  </option>
                  <option value="owner">
                    Platform owner (business figures only)
                  </option>
                  <option value="patient">Patient</option>
                </select>
              </label>
            </div>
            <small>
              Saving needs your password and an emailed code for this exact
              change. Doctors see only reports a patient chose to share; owners
              see totals without names or care records.
            </small>
          </ActionForm>
        </Panel>
      </div>
      <Panel>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Mobile</th>
                <th>Status</th>
                <th>Account access</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td data-label={"Person"}>
                    {p.name}
                    <small>{p.id.slice(0, 8)}</small>
                  </td>
                  <td data-label={"Role"}>{p.role}</td>
                  <td data-label={"Mobile"}>
                    {phoneOf.get(p.id) ? (
                      <>
                        <a
                          className="text-link"
                          href={"tel:" + phoneOf.get(p.id)}
                        >
                          {shownPhone(phoneOf.get(p.id)!)}
                        </a>
                        <details>
                          <summary>Free this number</summary>
                          <small>
                            Use when someone typed another person&apos;s number.
                            They will be asked for their own number at their
                            next sign-in.
                          </small>
                          <ActionForm
                            op="free-mobile"
                            fields={{ p_user: p.id }}
                            label="Free number"
                            variant="outline"
                          />
                        </details>
                      </>
                    ) : (
                      <small>None yet</small>
                    )}
                  </td>
                  <td data-label={"Status"}>
                    <Badge status={p.active ? "Active" : "Inactive"} />
                  </td>
                  <td data-label={"Account access"}>
                    {p.role !== "admin" ? (
                      <ActionForm
                        op="account"
                        fields={{
                          p_user: p.id,
                          p_active: p.active ? "false" : "true",
                        }}
                        label={
                          p.active ? "Deactivate account" : "Restore access"
                        }
                        variant="outline"
                      />
                    ) : (
                      <small>Administrator access is protected</small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
