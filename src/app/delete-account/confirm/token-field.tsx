"use client";
import { useEffect, useRef } from "react";

/** Reads the one-time token from the link's fragment (never sent to the server until confirmed). */
export function TokenField() {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const fromLink = window.location.hash.slice(1);
    // Effects can run twice in development: keep what the first run read.
    if (!fromLink || !field.current) return;
    field.current.value = fromLink;
    history.replaceState(null, "", window.location.pathname);
  }, []);
  return <input ref={field} type="hidden" name="token" defaultValue="" />;
}
