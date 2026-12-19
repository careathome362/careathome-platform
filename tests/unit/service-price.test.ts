import { describe, expect, it } from "vitest";
import { definitions } from "@/modules/care/action-definitions";

describe("service form price", () => {
  const base = {
    p_id: "",
    p_name: "Home nursing visit",
    p_category: "nurse",
    p_description: "Nursing support at home.",
    p_duration: "60",
    p_currency: "PKR",
    p_active: "on",
  };
  it("is typed in whole rupees and stored in paisa", () => {
    const parsed = definitions.service.schema.safeParse({
      ...base,
      p_price: "3500",
    });
    expect(parsed.success && (parsed.data as { p_price: number }).p_price).toBe(
      350000,
    );
  });
  it("refuses decimals and absurd prices", () => {
    for (const p_price of ["35.5", "1000001", "-1"])
      expect(
        definitions.service.schema.safeParse({ ...base, p_price }).success,
      ).toBe(false);
  });
});
