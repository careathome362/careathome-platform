"use client";
import { useState } from "react";
import { Annoyed, Frown, Laugh, Meh, Smile } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { haptic } from "@/lib/haptics";
import { saveWellbeing } from "@/modules/progress/actions";
import { SubmitButton } from "./submit-button";

const faces = [Frown, Annoyed, Meh, Smile, Laugh];

/** Five faces as native radio buttons, an optional note and Save: today's check-in. */
export function FeelingPicker({
  today,
  note = "",
}: {
  today: number | null;
  note?: string;
}) {
  const { t } = useI18n();
  const [score, setScore] = useState<number | null>(today);
  return (
    <form action={saveWellbeing} className="feeling-form">
      <fieldset className="feeling-faces">
        <legend className="sr-only">{t("feel.title")}</legend>
        {faces.map((Face, i) => {
          const value = i + 1;
          return (
            <label key={value} className={"feeling-face tone-" + value}>
              <input
                type="radio"
                name="score"
                value={value}
                required
                checked={score === value}
                onChange={() => {
                  haptic();
                  setScore(value);
                }}
              />
              <Face size={30} aria-hidden />
              <span>{t(`feel.${value}` as "feel.1")}</span>
            </label>
          );
        })}
      </fieldset>
      <label className="feeling-note">
        {t("feel.note")}
        <textarea
          name="note"
          maxLength={280}
          rows={2}
          defaultValue={note}
          placeholder={t("feel.notePlaceholder")}
        />
      </label>
      <SubmitButton>{today ? t("feel.update") : t("feel.save")}</SubmitButton>
    </form>
  );
}
