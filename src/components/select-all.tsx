"use client";
import { useState } from "react";

/** A "select all" checkbox for the checkboxes that belong to one form (by the form attribute). */
export function SelectAll({ form, label }: { form: string; label: string }) {
  const [checked, setChecked] = useState(false);
  return (
    <label className="check-label">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          setChecked(e.target.checked);
          document
            .querySelectorAll<HTMLInputElement>(
              `input[type=checkbox][form="${form}"]`,
            )
            .forEach((box) => {
              box.checked = e.target.checked;
            });
        }}
      />
      {label}
    </label>
  );
}
