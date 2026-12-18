"use client";
import { brand } from "@/lib/brand";
import { BrandMark } from "@/components/brand-mark";

/** A calm, branded splash while a page loads (the same mark as the app icon). */
export default function Loading() {
  return (
    <main className="page-shell splash" aria-busy="true">
      <span className="splash-logo" aria-hidden>
        <BrandMark size={56} />
      </span>
      <p className="splash-name">{brand.name}</p>
      <p className="muted" role="status">
        Just a moment…
      </p>
    </main>
  );
}
