import { describe, expect, it } from "vitest";
import { definitions } from "../../src/modules/care/action-definitions";
import { receiptLines } from "../../src/modules/payments/receipt";

const booking = "11111111-1111-4111-8111-111111111111";
const item = "22222222-2222-4222-8222-222222222222";

describe("supplies actions", () => {
  it("adding an item takes a quantity and a whole-rupee price", () => {
    const parse = (v: Record<string, unknown>) =>
      definitions["supply-add"].schema.safeParse({
        p_booking: booking,
        p_name: "Dressing kit",
        p_quantity: "2",
        p_unit_price: "300",
        p_guide: "",
        ...v,
      });
    expect(definitions["supply-add"].rpc).toBe("add_supply");
    expect(parse({}).data).toMatchObject({
      p_quantity: 2,
      p_unit_price: 30000,
      p_guide: null,
      p_in_person: false,
    });
    expect(parse({ p_in_person: "on" }).data).toMatchObject({
      p_in_person: true,
    });
    expect(parse({ p_unit_price: "" }).success).toBe(false);
    expect(parse({ p_quantity: "51" }).success).toBe(false);
  });
  it("maps the other supplies steps to their database functions", () => {
    expect(definitions["supply-remove"].rpc).toBe("remove_supply");
    expect(definitions["supply-agree"].rpc).toBe("agree_supply_in_person");
    expect(definitions["supplies-approve"].rpc).toBe("approve_supplies");
    expect(definitions["supply-question"].rpc).toBe("question_supply");
    expect(
      definitions["supply-question"].schema.safeParse({
        p_item: item,
        p_reason: "no",
      }).success,
    ).toBe(false);
    expect(
      definitions["supplies-preference"].schema.safeParse({
        p_booking: booking,
        p_note: "",
      }).data,
    ).toMatchObject({ p_own: false, p_note: null });
    expect(
      definitions["supply-guide"].schema.safeParse({
        p_id: "",
        p_name: "Face mask",
        p_min: "10",
        p_max: "40",
        p_active: "on",
      }).data,
    ).toMatchObject({ p_id: null, p_min: 1000, p_max: 4000, p_active: true });
  });
  it("a receipt lists supplies and says commission is on the visit only", () => {
    const lines = receiptLines({
      receipt: "R-1",
      paidAt: "today",
      service: "Wound care",
      professional: "Sara Ahmed",
      method: "JazzCash",
      environment: "offline",
      amount: "Rs 3,100",
      commissionPercent: 10,
      commission: "Rs 250",
      status: "Paid",
      refundedAt: null,
      supplies: {
        visit: "Rs 2,500",
        items: ["Dressing kit × 1: Rs 300"],
        total: "Rs 600",
      },
    });
    expect(lines).toContainEqual(["Supply", "Dressing kit × 1: Rs 300"]);
    expect(lines).toContainEqual(["Supplies total", "Rs 600 (no commission)"]);
    expect(Object.fromEntries(lines).Commission).toBe(
      "10% (Rs 250) of the visit price",
    );
  });
});
