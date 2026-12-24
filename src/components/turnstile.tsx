"use client";
import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (element: HTMLElement, options: { sitekey: string }) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Cloudflare's "are you a person" box. Shown only when the server asks for it before an SMS.
 * It adds a hidden cf-turnstile-response field to the surrounding form.
 */
export function Turnstile({
  siteKey,
  label,
}: {
  siteKey: string;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let widget: string | undefined;
    const draw = () => {
      if (box.current && window.turnstile && !widget)
        widget = window.turnstile.render(box.current, { sitekey: siteKey });
    };
    if (window.turnstile) draw();
    else {
      const src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      let script = document.querySelector<HTMLScriptElement>(
        `script[src="${src}"]`,
      );
      if (!script) {
        script = document.createElement("script");
        script.src = src;
        script.async = true;
        document.head.append(script);
      }
      script.addEventListener("load", draw);
    }
    return () => {
      if (widget) window.turnstile?.remove(widget);
    };
  }, [siteKey]);
  return (
    <div className="turnstile-box" role="group" aria-label={label}>
      <div ref={box} />
    </div>
  );
}
