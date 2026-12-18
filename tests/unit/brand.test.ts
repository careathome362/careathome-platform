import { afterEach, describe, expect, it } from "vitest";
import {
  branded,
  defaultBrand,
  featureOffMessage,
  logoUrl,
  parseBrand,
  setBrand,
  brand,
} from "@/lib/brand";
import { i18n } from "@/i18n/dictionary";

afterEach(() => setBrand(defaultBrand));

describe("brand name", () => {
  it("replaces the default name in wording, database text and emails", () => {
    setBrand({ ...defaultBrand, name: "Sehat Ghar" });
    expect(branded("Open CareAtHome to see the details.")).toBe(
      "Open Sehat Ghar to see the details.",
    );
    expect(i18n.t("meta.title")).toContain("Sehat Ghar");
    expect(i18n.t("meta.title")).not.toContain("CareAtHome");
    expect(i18n.text("Choose the CareAtHome account you paid into.")).toBe(
      "Choose the Sehat Ghar account you paid into.",
    );
    expect(brand.name).toBe("Sehat Ghar");
  });
  it("leaves wording alone with the default name", () => {
    expect(branded("CareAtHome")).toBe("CareAtHome");
  });
});

describe("parseBrand", () => {
  it("falls back to safe defaults for anything odd", () => {
    expect(parseBrand(null)).toEqual(defaultBrand);
    const b = parseBrand({
      name: "  ",
      theme: "neon",
      features: { chat: false, family: "no" },
      version: 7,
      hasLogo: true,
    });
    expect(b.name).toBe("CareAtHome");
    expect(b.theme).toBe("emerald");
    expect(b.features.chat).toBe(false);
    expect(b.features.family).toBe(true);
    expect(logoUrl(192)).toContain("size=192");
    setBrand(b);
    expect(logoUrl(512, true)).toBe("/api/brand/logo?size=512&maskable=1&v=7");
  });
});

describe("featureOffMessage", () => {
  it("explains database refusals in plain words", () => {
    expect(featureOffMessage("Feature off: chat")).toMatch(/switched off/);
    expect(featureOffMessage("Feature off: signup_patients")).toMatch(/paused/);
    expect(featureOffMessage("Not permitted")).toBeNull();
  });
});
