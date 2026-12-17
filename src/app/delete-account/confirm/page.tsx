import type { Metadata } from "next";
import { confirmDeletion } from "@/modules/accounts/deletion-actions";
import { TokenField } from "./token-field";

export const metadata: Metadata = {
  title: "Confirm account deletion",
  referrer: "no-referrer",
};

export default function ConfirmDeletion() {
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">Your privacy</p>
        <h1>Delete your account?</h1>
        <p>
          Your account will be closed now and you will be signed out everywhere.
          Our team then deletes your personal details. This cannot be undone.
        </p>
      </div>
      <section className="surface stack">
        <form action={confirmDeletion} className="stack delete-form">
          <TokenField />
          <label className="check-label">
            <input type="checkbox" name="understand" required />I understand
            that this cannot be undone.
          </label>
          <button className="primary-link">Delete my account</button>
        </form>
      </section>
    </main>
  );
}
