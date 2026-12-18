"use client";
import { currentBrand, logoUrl } from "@/lib/brand";

/** The built-in mark: a soft house with a care cross cut through it. */
export function DefaultMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M29.4 9.9a4 4 0 0 1 5.2 0L54.6 27a4 4 0 0 1 1.4 3V51a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V30a4 4 0 0 1 1.4-3ZM29 30v6h-6v6h6v6h6v-6h6v-6h-6v-6Z"
      />
    </svg>
  );
}

/** The service's mark: the administrator's uploaded logo, or the built-in one in a brand tile. */
export function BrandMark({ size = 30 }: { size?: number }) {
  const { hasLogo, name } = currentBrand();
  if (hasLogo)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="brand-logo"
        src={logoUrl(size > 64 ? 512 : 192)}
        width={size}
        height={size}
        alt=""
        aria-hidden="true"
        data-name={name}
      />
    );
  return (
    <span
      className="brand-icon"
      style={size !== 30 ? { width: size, height: size } : undefined}
    >
      <DefaultMark size={Math.round(size * 0.66)} />
    </span>
  );
}
