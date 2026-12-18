import Link from "next/link";
import { Palette, ToggleRight, Image as ImageIcon, Info } from "lucide-react";
import { PageHeading, Panel, ActionForm } from "@/components/care-ui";
import { BrandMark } from "@/components/brand-mark";
import { getBrand } from "@/lib/brand-server";
import { themeColours, brandThemes, type FeatureKey } from "@/lib/brand";
import { saveBrandLogo } from "@/modules/brand/logo-actions";
import type { SectionProps } from "./types";

const themeNames: Record<(typeof brandThemes)[number], string> = {
  emerald: "Emerald",
  ocean: "Ocean",
  plum: "Plum",
  rose: "Rose",
  teal: "Teal",
  amber: "Amber",
  slate: "Slate",
};

/** Each switch: form field, saved key, name and what turning it off does. */
const switches: [string, FeatureKey, string, string][] = [
  [
    "p_open_requests",
    "openRequests",
    "Open requests",
    "Patients post a visit and nearby professionals send offers. Off: patients choose a professional directly.",
  ],
  [
    "p_courses",
    "courses",
    "Repeat visits (courses)",
    "Patients book a series of visits in one go.",
  ],
  [
    "p_chat",
    "chat",
    "Messages",
    "Patients and professionals chat about a visit.",
  ],
  [
    "p_tracking",
    "tracking",
    "Live visit tracking",
    "Patients see their professional on the way.",
  ],
  [
    "p_family",
    "family",
    "Family access",
    "Patients invite relatives to follow their visits and care notes.",
  ],
  [
    "p_supplies",
    "supplies",
    "Supplies used in visits",
    "Professionals add items used (dressings, diapers) for patients to approve.",
  ],
  [
    "p_wellbeing",
    "wellbeing",
    "Daily wellbeing check-in",
    "Patients note how they feel each day on their progress page.",
  ],
  [
    "p_reviews",
    "reviews",
    "Reviews",
    "Patients rate visits. Off: no new reviews; existing ones stay visible.",
  ],
  [
    "p_signup_patients",
    "signupPatients",
    "New patient sign-ups",
    "Off: nobody can create a new patient account.",
  ],
  [
    "p_signup_professionals",
    "signupProfessionals",
    "New professional sign-ups",
    "Off: the Join link is hidden and new professional accounts are refused.",
  ],
];

/** Administrators: the service's name, logo, colour, contact details, site notice and features. */
export async function BrandSection(_props: SectionProps) {
  const saved = await getBrand();
  return (
    <>
      <PageHeading
        eyebrow="Settings"
        title="Brand and features"
        description="Name the service, set its logo and colour, and choose which features people can use. Changes show on every page as soon as you save."
      />
      <div className="grid-2">
        <Panel id="brand" title="Name and look">
          <div className="brand-preview mb-5" aria-label="Current brand">
            <BrandMark size={44} />
            <span>
              <strong>{saved.name}</strong>
              <br />
              <small className="muted">{saved.tagline}</small>
            </span>
          </div>
          <ActionForm op="brand" label="Save brand">
            <label>
              Service name
              <input
                name="p_name"
                defaultValue={saved.name}
                minLength={2}
                maxLength={40}
                required
              />
            </label>
            <label>
              Tagline
              <input
                name="p_tagline"
                defaultValue={saved.tagline}
                maxLength={80}
              />
            </label>
            <fieldset className="theme-picker">
              <legend className="mb-2">
                <Palette size={16} aria-hidden="true" /> Brand colour
              </legend>
              {brandThemes.map((theme) => (
                <label key={theme}>
                  <input
                    type="radio"
                    name="p_theme"
                    value={theme}
                    defaultChecked={saved.theme === theme}
                  />
                  <span
                    className="theme-swatch"
                    style={{ background: themeColours[theme] }}
                    aria-hidden="true"
                  />
                  {themeNames[theme]}
                </label>
              ))}
            </fieldset>
            <div className="form-row">
              <label>
                Support email
                <input
                  name="p_support_email"
                  type="email"
                  defaultValue={saved.supportEmail ?? ""}
                  maxLength={120}
                />
              </label>
              <label>
                Support phone
                <input
                  name="p_support_phone"
                  type="tel"
                  defaultValue={saved.supportPhone ?? ""}
                  maxLength={20}
                />
              </label>
            </div>
            <label>
              Organisation name
              <input
                name="p_organisation_name"
                defaultValue={saved.organisationName ?? ""}
                maxLength={100}
              />
            </label>
            <label>
              Organisation address
              <input
                name="p_organisation_address"
                defaultValue={saved.organisationAddress ?? ""}
                maxLength={200}
              />
            </label>
            <label>
              Site notice
              <input
                name="p_notice"
                defaultValue={saved.notice ?? ""}
                maxLength={200}
                placeholder="For example: Eid holidays, visits resume on Monday."
              />
            </label>
            <small>
              The name replaces the old one in page text, emails, receipts and
              the installed app. Contact details and the organisation show in
              the site footer; leave the notice empty to hide it.
            </small>
          </ActionForm>
        </Panel>
        <div className="grid gap-6">
          <Panel id="logo" title="Logo">
            <div className="brand-preview mb-5">
              <BrandMark size={64} />
              <span className="muted">
                {saved.hasLogo
                  ? "Your uploaded logo is in use."
                  : "The built-in house-and-cross mark is in use."}
              </span>
            </div>
            <form action={saveBrandLogo} className="form-stack">
              <label>
                <span>
                  <ImageIcon size={16} aria-hidden="true" /> Upload a logo
                </span>
                <input
                  name="logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  required
                />
              </label>
              <small>
                A square logo works best (PNG with a clear background, at least
                512 × 512). Up to 2 MB. It becomes the app icon too.
              </small>
              <button type="submit" className="primary-link">
                Upload logo
              </button>
            </form>
            {saved.hasLogo && (
              <div className="mt-4">
                <ActionForm
                  op="brand-logo-clear"
                  label="Use the built-in mark"
                  variant="outline"
                  back="/dashboard/brand#logo"
                />
              </div>
            )}
          </Panel>
          <Panel title="Rules and money">
            <p className="muted flex gap-2">
              <Info size={16} aria-hidden="true" className="mt-1 flex-none" />
              <span>
                Booking rules, cancellation policy and security are on{" "}
                <Link
                  className="text-link"
                  href="/dashboard/settings#settings-care"
                >
                  Settings
                </Link>
                ; commission on{" "}
                <Link
                  className="text-link"
                  href="/dashboard/payouts#commission"
                >
                  Payouts
                </Link>
                ; payment accounts and the supplies price guide on{" "}
                <Link className="text-link" href="/dashboard/collections">
                  Collections
                </Link>
                ; services and prices on{" "}
                <Link className="text-link" href="/dashboard/services">
                  Services
                </Link>
                .
              </span>
            </p>
          </Panel>
        </div>
      </div>
      <Panel
        id="features"
        title="Features"
        description="Turn a feature off to hide it everywhere and stop anything new being added. Records already made stay safe, and visits under way finish normally."
      >
        <ActionForm
          op="brand-features"
          label="Save features"
          back="/dashboard/brand#features"
        >
          <div className="feature-list">
            {switches.map(([field, key, name, help]) => (
              <label key={field} className="feature-row">
                <input
                  type="checkbox"
                  name={field}
                  defaultChecked={saved.features[key]}
                />
                <span>
                  <strong>
                    <ToggleRight size={15} aria-hidden="true" /> {name}
                  </strong>
                  <small>{help}</small>
                </span>
              </label>
            ))}
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
