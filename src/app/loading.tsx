import { HeartPulse } from "lucide-react";

/** A calm, branded splash while a page loads (the same mark as the app icon). */
export default function Loading() {
  return (
    <main className="page-shell splash" aria-busy="true">
      <span className="splash-mark" aria-hidden>
        <HeartPulse size={34} />
      </span>
      <p className="splash-name">CareAtHome</p>
      <p className="muted" role="status">
        Just a moment…
      </p>
    </main>
  );
}
