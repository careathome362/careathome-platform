import { brand } from "@/lib/brand";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Account closed" };

export default function DeletionDone() {
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">Your privacy</p>
        <h1>Your account is closed</h1>
        <p role="status">
          You have been signed out everywhere. Our team will delete your
          personal details, normally within 30 days. Records the law requires us
          to keep stay under &ldquo;Deleted account&rdquo;.
        </p>
      </div>
      <p>
        <Link className="text-link" href="/">
          Back to {brand.name}
        </Link>
      </p>
    </main>
  );
}
