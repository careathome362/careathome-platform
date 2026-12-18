/**
 * The service's brand and feature switches. The administrator edits them under Brand and features;
 * every page reads them on each request (getBrand on the server, BrandSync in the browser), so a
 * change shows everywhere at once. The values here are the defaults before anything is saved.
 */
export type FeatureKey =
  | "family"
  | "tracking"
  | "chat"
  | "openRequests"
  | "courses"
  | "supplies"
  | "wellbeing"
  | "reviews"
  | "signupPatients"
  | "signupProfessionals";

export const brandThemes = [
  "emerald",
  "ocean",
  "plum",
  "rose",
  "teal",
  "amber",
  "slate",
] as const;
export type BrandTheme = (typeof brandThemes)[number];

/** Each theme's main colour (light mode), for the picker and the installed-app colour. */
export const themeColours: Record<BrandTheme, string> = {
  emerald: "#0b5d4b",
  ocean: "#1d4f91",
  plum: "#5b3a8c",
  rose: "#9f2d4f",
  teal: "#0f6670",
  amber: "#8a4b0f",
  slate: "#334155",
};

export type Brand = {
  name: string;
  tagline: string;
  theme: BrandTheme;
  supportEmail: string | null;
  supportPhone: string | null;
  organisationName: string | null;
  organisationAddress: string | null;
  notice: string | null;
  version: number;
  hasLogo: boolean;
  features: Record<FeatureKey, boolean>;
};

/** The name written into the wording files; swapped for the saved name when it differs. */
export const defaultName = "CareAtHome";

export const defaultBrand: Brand = {
  name: defaultName,
  tagline: "Expert care. The comfort of home.",
  theme: "emerald",
  supportEmail: null,
  supportPhone: null,
  organisationName: null,
  organisationAddress: null,
  notice: null,
  version: 1,
  hasLogo: false,
  features: {
    family: true,
    tracking: true,
    chat: true,
    openRequests: true,
    courses: true,
    supplies: true,
    wellbeing: true,
    reviews: true,
    signupPatients: true,
    signupProfessionals: true,
  },
};

// One brand for the whole service, so one shared value is safe: every request sets the same thing.
let current: Brand = defaultBrand;

/** Keeps a saved brand only when its shape is right; anything odd falls back to the defaults. */
export function parseBrand(value: unknown): Brand {
  if (!value || typeof value !== "object") return defaultBrand;
  const v = value as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" && x.trim() ? x : null);
  const features = { ...defaultBrand.features };
  const saved = (v.features ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(features) as FeatureKey[])
    if (typeof saved[key] === "boolean") features[key] = saved[key] as boolean;
  return {
    name: str(v.name) ?? defaultBrand.name,
    tagline: typeof v.tagline === "string" ? v.tagline : defaultBrand.tagline,
    theme: brandThemes.includes(v.theme as BrandTheme)
      ? (v.theme as BrandTheme)
      : "emerald",
    supportEmail: str(v.supportEmail),
    supportPhone: str(v.supportPhone),
    organisationName: str(v.organisationName),
    organisationAddress: str(v.organisationAddress),
    notice: str(v.notice),
    version: typeof v.version === "number" ? v.version : 1,
    hasLogo: v.hasLogo === true,
    features,
  };
}

export function setBrand(next: Brand) {
  current = next;
}
export function currentBrand(): Brand {
  return current;
}
export function featureOn(key: FeatureKey): boolean {
  return current.features[key];
}

/** Puts the saved name in place of the default one in any piece of wording. */
export function branded(text: string): string {
  const name = current.name;
  return name === defaultName || !text.includes(defaultName)
    ? text
    : text.replaceAll(defaultName, name);
}

/** Where the logo is served; the version changes on every save, so browsers fetch the new one. */
export function logoUrl(size: 32 | 180 | 192 | 512 = 512, maskable = false) {
  return (
    "/api/brand/logo?size=" +
    size +
    (maskable ? "&maskable=1" : "") +
    "&v=" +
    current.version
  );
}

/** Fixed facts about the service, plus the current brand's name and tagline. */
export const brand = {
  get name() {
    return current.name;
  },
  get tagline() {
    return current.tagline;
  },
  country: "Pakistan",
  countryCode: "PK",
  currency: "PKR",
  timezone: "Asia/Karachi",
};

/** The plain message for a refusal because the administrator switched a feature off, or null. */
export function featureOffMessage(
  raw: string | undefined | null,
): string | null {
  if (!raw?.startsWith("Feature off")) return null;
  return raw.includes("signup")
    ? "New accounts of this kind are paused at the moment. Please try again later or contact support."
    : "This feature is switched off at the moment. Contact support if you need it.";
}
