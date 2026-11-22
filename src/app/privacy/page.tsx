import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy notice" };

const sections: { h: string; body: React.ReactNode }[] = [
  {
    h: "This is a demonstration",
    body: "CareAtHome is a final-year project demonstration that uses synthetic (made-up) data. Do not enter real patient names, addresses, health information or identity documents.",
  },
  {
    h: "What we collect",
    body: (
      <ul className="list-disc pl-5">
        <li>
          Everyone: name, email address, role and sign-in security records.
        </li>
        <li>
          Patients: visit address and area, bookings, visit records and reviews.
        </li>
        <li>
          Professionals: profession, qualifications, experience, service areas,
          contact number, availability, CNIC number and photos, police
          character certificate, council registration number and licence or
          degree documents.
        </li>
      </ul>
    ),
  },
  {
    h: "Why we use it",
    body: "To arrange home visits, let professionals decide on requests, review professional credentials, keep visit records and provide support. We do not sell data or use it for advertising.",
  },
  {
    h: "Who can see it",
    body: "You see your own information. A professional sees a patient's address, full name and visit history only after accepting that visit. Credential documents, CNIC and registration numbers are visible only to the professional who provided them and to administrators, and every administrator view of registration details is recorded. Patients see only that a professional's ID, police certificate and licence were checked. Administrators see what they need for verification, support and disputes, and their actions are recorded.",
  },
  {
    h: "Location",
    body: "CareAtHome reads a phone's location only at these moments: when a professional starts or finishes a visit, when someone sends an SOS, and when a patient taps \u201cUse my current location\u201d. There is no tracking in between. Administrators and the professional see the start and finish positions; patients see only the times. A patient's saved home location can be removed at any time from their profile, and changing the usual address removes it automatically.",
  },
  {
    h: "How it is protected",
    body: "Connections use HTTPS. Passwords are stored as one-way hashes, new sign-ins are confirmed with an email code, and access rules are enforced inside the database. Credential files are stored privately and opened through short-lived links.",
  },
  {
    h: "Keeping and removing data",
    body: "You can close your account from Settings & security, which disables sign-in and signs out your devices. Visit, care and audit records are kept for the project's record-keeping rules; exact retention periods must be agreed before any real patient data is used.",
  },
  {
    h: "Questions",
    body: (
      <>
        Contact the care team through{" "}
        <Link className="text-link" href="/dashboard/support">
          Help &amp; support
        </Link>{" "}
        after signing in, or read the{" "}
        <Link className="text-link" href="/help">
          help page
        </Link>
        .
      </>
    ),
  },
];

export default function Privacy() {
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">PRIVACY NOTICE</p>
        <h1>Your information, handled with care.</h1>
        <p>What CareAtHome collects, why, and who can see it.</p>
      </div>
      <section className="surface stack">
        {sections.map(({ h, body }) => (
          <div key={h}>
            <h2>{h}</h2>
            <div className="muted mt-2">{body}</div>
          </div>
        ))}
      </section>
    </main>
  );
}
