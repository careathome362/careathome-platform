"use client";
import { useRef, useState } from "react";
import { careAction } from "@/modules/care/actions";
import { readPosition } from "@/modules/safety/location";
import { SubmitButton } from "./submit-button";
import { useI18n } from "@/i18n/client";

/**
 * Like ActionForm, but reads the phone's position first (up to 10 seconds) and adds it to the form.
 * The form is always sent, with or without a position: safety checks flag, they never block.
 */
export function LocatedActionForm({
  op,
  fields = {},
  children,
  label,
  back,
  note,
}: {
  op: string;
  fields?: Record<string, string | number>;
  children?: React.ReactNode;
  label: string;
  back?: string;
  note?: string;
}) {
  const { t } = useI18n();
  const located = useRef(false);
  const busy = useRef(false);
  const lat = useRef<HTMLInputElement>(null);
  const lng = useRef<HTMLInputElement>(null);
  const accuracy = useRef<HTMLInputElement>(null);
  const [checking, setChecking] = useState(false);
  return (
    <form
      action={careAction}
      className="form-stack"
      aria-busy={checking}
      onSubmit={(event) => {
        if (located.current) return;
        event.preventDefault();
        if (busy.current) return;
        busy.current = true;
        setChecking(true);
        const form = event.currentTarget;
        readPosition().then((position) => {
          if (lat.current)
            lat.current.value = position ? String(position.lat) : "";
          if (lng.current)
            lng.current.value = position ? String(position.lng) : "";
          if (accuracy.current)
            accuracy.current.value =
              position?.accuracy != null ? String(position.accuracy) : "";
          setChecking(false);
          busy.current = false;
          located.current = true;
          form.requestSubmit();
          located.current = false;
        });
      }}
    >
      <input type="hidden" name="op" value={op} />
      {back && <input type="hidden" name="return_to" value={back} />}
      {Object.entries(fields).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <input ref={lat} type="hidden" name="p_lat" defaultValue="" />
      <input ref={lng} type="hidden" name="p_lng" defaultValue="" />
      <input ref={accuracy} type="hidden" name="p_accuracy" defaultValue="" />
      {children}
      {checking ? (
        <p role="status" className="muted text-xs">
          {t("loc.checking")}
        </p>
      ) : (
        note && <small className="muted">{note}</small>
      )}
      <SubmitButton>{label}</SubmitButton>
    </form>
  );
}
