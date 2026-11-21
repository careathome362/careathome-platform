import Link from "next/link";
import type { Metadata } from "next";
import { SafetyNotice } from "@/components/safety-notice";

export const metadata: Metadata = { title: "Help and questions" };

const questions: { q: string; a: React.ReactNode }[] = [
  {
    q: "How do I book a home visit?",
    a: (
      <>
        Create a patient account, then choose <strong>Book a home visit</strong>
        . Pick the care service, the date, time and area, and either choose a
        professional who is free at that time or let the care team choose.
      </>
    ),
  },
  {
    q: "When is my visit confirmed?",
    a: "Only when the professional accepts it. Until then the visit shows as Pending with a respond-by time, and you are notified as soon as they answer. Book at least 13 hours ahead so they have time to respond.",
  },
  {
    q: "What happens if the professional declines or doesn't reply?",
    a: "Your request goes back to the care team, who can offer it to another professional. You can also choose someone else yourself from the visit page. Nothing is confirmed until a professional accepts.",
  },
  {
    q: "How are professionals checked?",
    a: "Nurses and physiotherapists submit their qualifications and documents, and an administrator reviews them before they appear in search. Only professionals marked Verified can be found or booked. This is a review by the CareAtHome care team, not an official licence check by a government body.",
  },
  {
    q: "Can I cancel or change a visit?",
    a: "Yes, from the visit page, up to the cancellation cutoff shown when you book (24 hours before the visit by default). After that, contact the care team through Help & support.",
  },
  {
    q: "Who can see my address and care details?",
    a: (
      <>
        You, the professional who accepted your visit, and administrators who
        need them for support. Read the{" "}
        <Link className="text-link" href="/privacy">
          privacy notice
        </Link>{" "}
        for details.
      </>
    ),
  },
  {
    q: "Do I pay through the app?",
    a: "Not in this demonstration. Payments are simulated and no real money is collected.",
  },
];

export default function Help() {
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">HELP AND QUESTIONS</p>
        <h1>Answers, in plain words.</h1>
        <p>Common questions about booking, verification and your privacy.</p>
      </div>
      <SafetyNotice />
      <section
        className="surface stack mt-5"
        aria-label="Frequently asked questions"
      >
        {questions.map(({ q, a }) => (
          <details className="security-item" key={q}>
            <summary>
              <strong>{q}</strong>
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section className="surface mt-5">
        <h2>Contact the care team</h2>
        <p className="muted mt-4">
          Signed in? Open{" "}
          <Link className="text-link" href="/dashboard/support">
            Help &amp; support
          </Link>{" "}
          in your workspace to send a message about a visit or your account. The
          inbox is not monitored for emergencies.
        </p>
        <p className="muted mt-4">
          New to CareAtHome?{" "}
          <Link className="text-link" href="/auth?mode=register">
            Create an account
          </Link>{" "}
          to get started.
        </p>
      </section>
    </main>
  );
}
