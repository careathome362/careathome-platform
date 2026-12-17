import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { newNonce, pageCsp, storageOrigin } from "../../src/lib/security/csp";
import { proxy } from "../../src/proxy";

describe("page content security policy", () => {
  it("allows scripts only with this view's nonce, never inline or by attribute", () => {
    const csp = pageCsp("abc123", { storage: "" });
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("adds eval only in development", () => {
    expect(pageCsp("n", { dev: true, storage: "" })).toContain("'unsafe-eval'");
  });
  it("makes a new unguessable nonce each time", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(new Set(Array.from({ length: 50 }, newNonce)).size).toBe(50);
  });
  it("lets the browser upload only to an https bucket", () => {
    expect(storageOrigin("https://s3.example.com/bucket")).toBe(
      "https://s3.example.com",
    );
    expect(storageOrigin("http://s3.example.com")).toBe("");
    expect(storageOrigin(undefined)).toBe("");
  });
  it("sends a fresh nonce to the page and the browser on every view", () => {
    const view = () =>
      proxy(
        new NextRequest("https://care.example/services", {
          headers: { "sec-fetch-site": "none" },
        }),
      );
    const one = view().headers.get("content-security-policy") ?? "";
    const two = view().headers.get("content-security-policy") ?? "";
    expect(one).toMatch(/'nonce-[^']+'/);
    expect(one).not.toBe(two);
    expect(view().headers.get("x-middleware-request-x-nonce")).toBeTruthy();
  });
});
