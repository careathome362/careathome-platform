import { brand } from "@/lib/brand";
import Link from "next/link";
import type { Metadata } from "next";
import { requestDeletionLink } from "@/modules/accounts/deletion-actions";

export const metadata: Metadata = { title: "Delete your account" };

/** Public account deletion page (Google Play account deletion policy): works without the app. */
export default async function DeleteAccount({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const { message, error } = await searchParams;
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">Your privacy</p>
        <h1>Delete your {brand.name} account</h1>
        <p>
          You can delete your account here even if you no longer have the app.
          If you can still sign in, you can also do it from{" "}
          <Link className="text-link" href="/dashboard/settings">
            Settings &amp; security
          </Link>
          .
        </p>
      </div>
      <section className="surface stack">
        {message && (
          <p role="status" className="notice">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        <form action={requestDeletionLink} className="stack delete-form">
          <label>
            Email address of the account
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <button className="primary-link">Email me a deletion link</button>
        </form>
        <div>
          <h2>What happens</h2>
          <ol className="list-decimal ps-5 muted mt-2">
            <li>
              We email a link to the address. It works once, for 30 minutes.
            </li>
            <li>
              When you confirm, your account is closed straight away and you are
              signed out everywhere.
            </li>
            <li>
              Our team then deletes your personal details, normally within 30
              days, and records the decision.
            </li>
          </ol>
        </div>
        <div>
          <h2>What is deleted</h2>
          <p className="muted mt-2">
            Your name, email, sign-in methods, photo, phone numbers, home
            address and location, emergency contacts, wellbeing check-ins,
            notifications, identity and payout details, and uploaded documents.
          </p>
        </div>
        <div>
          <h2>What is kept, and why</h2>
          <p className="muted mt-2">
            Visit and care records, reports, payments and the security log are
            health and financial records that must be kept for a period set by
            law. They stay under &ldquo;Deleted account&rdquo; instead of your
            name. Visits that are not finished must be completed or cancelled
            first.
          </p>
        </div>
      </section>
    </main>
  );
}
