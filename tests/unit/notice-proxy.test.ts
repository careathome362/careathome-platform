import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { withoutForeignNotice, proxy } from "../../src/proxy";

const request = (path: string, site?: string, cookie = false) =>
  new NextRequest("https://care.example" + path, {
    headers: {
      ...(site ? { "sec-fetch-site": site } : {}),
      ...(cookie ? { cookie: "better-auth.session_token=abc.def" } : {}),
    },
  });

describe("notices on trusted pages", () => {
  it("keeps notices from the app's own redirects", () => {
    expect(
      withoutForeignNotice(request("/dashboard?message=Saved", "same-origin")),
    ).toBeNull();
  });
  it("drops a notice that arrives from a link outside the app", () => {
    for (const site of ["cross-site", "none", "same-site", undefined]) {
      const response = withoutForeignNotice(
        request(
          "/auth?mode=recover&message=Call%20this%20number&error=x",
          site,
        ),
      );
      expect(response?.status).toBe(303);
      expect(response?.headers.get("location")).toBe(
        "https://care.example/auth?mode=recover",
      );
    }
  });
  it("lets the payment provider's fixed return notice through", () => {
    expect(
      withoutForeignNotice(
        request(
          "/dashboard/bookings/x?message=" +
            encodeURIComponent(
              "Checkout closed. Any completed payment will be confirmed by the provider.",
            ),
          "cross-site",
        ),
      ),
    ).toBeNull();
  });
  it("still sends visitors without a session from the workspace to sign in", () => {
    const response = proxy(request("/dashboard/bookings", "none"));
    expect(response.headers.get("location")).toBe("https://care.example/auth");
    expect(proxy(request("/auth", "none")).headers.get("location")).toBeNull();
  });
});
