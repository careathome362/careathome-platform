"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { idleLogout } from "@/modules/accounts/actions";

const KEY = "cah-last-active";
const WARN_MS = 2 * 60 * 1000;
const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];

/**
 * Automatic sign-out after inactivity (HIPAA 164.312(a)(2)(iii), ASVS 3.3). Activity in any tab of
 * the workspace counts, through localStorage. Two minutes before the end a warning offers to stay
 * signed in (WCAG 2.2.1 timing adjustable). Professionals and administrators: 15 minutes; patients,
 * who may read slowly or step away during a visit: 30 minutes.
 */
export function IdleGuard({ minutes }: { minutes: number }) {
  const limit = minutes * 60 * 1000;
  const [left, setLeft] = useState<number | null>(null);
  const signingOut = useRef(false);
  const stay = useRef<HTMLButtonElement>(null);

  const lastLocal = useRef(0);
  const touch = useCallback(() => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // Private mode without storage: this tab's own timer still works below.
    }
    lastLocal.current = Date.now();
  }, []);
  useEffect(() => {
    lastLocal.current = Date.now();
    touch();
    let lastWrite = 0;
    const onActivity = () => {
      // Writing on every event would be wasteful; once every five seconds is enough.
      if (Date.now() - lastWrite < 5000) return;
      lastWrite = Date.now();
      touch();
    };
    for (const name of ACTIVITY)
      window.addEventListener(name, onActivity, { passive: true });
    const tick = window.setInterval(() => {
      let last = lastLocal.current;
      try {
        last = Math.max(last, Number(localStorage.getItem(KEY) ?? 0));
      } catch {}
      const remaining = last + limit - Date.now();
      if (remaining <= 0 && !signingOut.current) {
        signingOut.current = true;
        void idleLogout();
      }
      setLeft(remaining <= WARN_MS ? Math.max(0, remaining) : null);
    }, 1000);
    return () => {
      window.clearInterval(tick);
      for (const name of ACTIVITY) window.removeEventListener(name, onActivity);
    };
  }, [limit, touch]);

  const warning = left !== null;
  useEffect(() => {
    if (warning) stay.current?.focus();
  }, [warning]);

  if (!warning) return null;
  const secs = Math.ceil(left / 1000);
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <div className="idle-backdrop">
      <div
        className="idle-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-title"
        aria-describedby="idle-text"
      >
        <h2 id="idle-title">Are you still there?</h2>
        <p id="idle-text">
          To keep your health information private, you will be signed out in{" "}
          <strong>{time}</strong>.
        </p>
        <div className="idle-actions">
          <button
            ref={stay}
            className="primary-link"
            onClick={() => {
              touch();
              setLeft(null);
            }}
          >
            Stay signed in
          </button>
          <button
            className="secondary-link"
            onClick={() => {
              signingOut.current = true;
              void idleLogout();
            }}
          >
            Sign out now
          </button>
        </div>
      </div>
    </div>
  );
}
