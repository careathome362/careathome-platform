import { describe, it, expect, vi } from "vitest";
import {
  normalizePhone,
  looksLikePhone,
  localPhone,
  maskPhone,
  isTestPhone,
  isPhoneOnlyEmail,
  phoneOnlyEmail,
  shownEmail,
} from "../../src/lib/phone";
import { smsCodeText } from "../../src/modules/sms/message";
import {
  sendWithTextbee,
  textbeeLastSeen,
} from "../../src/modules/sms/textbee";
import { sealSecret, openSecret } from "../../src/modules/sms/secret-box";
import { deviceLabel } from "../../src/lib/device-label";

const secret = "a".repeat(64);

describe("Pakistani mobile numbers", () => {
  it("keeps one stored form however the number is typed", () => {
    for (const typed of [
      "03001234567",
      "0300 1234567",
      "0300-123-4567",
      "+92 300 1234567",
      "923001234567",
      "00923001234567",
      "3001234567",
      "(0300) 1234567",
    ])
      expect(normalizePhone(typed)).toBe("+923001234567");
  });
  it("refuses landlines, foreign and short numbers", () => {
    for (const typed of [
      "04235761234",
      "+447700900123",
      "0300123456",
      "abc",
      "",
      "+92 300 1234567 8",
    ])
      expect(normalizePhone(typed)).toBeNull();
  });
  it("tells a number from an email in the sign-in box", () => {
    expect(looksLikePhone("0300 1234567")).toBe(true);
    expect(looksLikePhone("+923001234567")).toBe(true);
    expect(looksLikePhone("me@example.com")).toBe(false);
    expect(looksLikePhone("name")).toBe(false);
  });
  it("shows and masks numbers the local way", () => {
    expect(localPhone("+923001234567")).toBe("0300 1234567");
    expect(maskPhone("+923001234567")).toBe("0300 ••••567");
  });
  it("keeps test numbers to 0300 0000000–0300 0000999", () => {
    expect(isTestPhone("+923000000123")).toBe(true);
    expect(isTestPhone("+923000001000")).toBe(false);
    expect(isTestPhone("+923001234567")).toBe(false);
  });
});

describe("accounts with only a mobile number", () => {
  it("get a placeholder address that is never shown", () => {
    const email = phoneOnlyEmail("ab".repeat(12));
    expect(email).toMatch(/^ph-[a-f0-9]{24}@phone\.careathome\.invalid$/);
    expect(isPhoneOnlyEmail(email)).toBe(true);
    expect(isPhoneOnlyEmail(email.toUpperCase())).toBe(true);
    expect(shownEmail(email)).toBeNull();
    expect(shownEmail("me@example.com")).toBe("me@example.com");
    expect(() => phoneOnlyEmail("../x")).toThrow();
  });
});

describe("SMS code text", () => {
  it("names the service and action, warns against sharing, and adds the one-tap line on https", () => {
    const text = smsCodeText(
      "482913",
      "sign in",
      "CareAtHome",
      "https://careathome.app",
    );
    expect(text.startsWith("CareAtHome: 482913 is your code to sign in.")).toBe(
      true,
    );
    expect(text).toContain("Never share it");
    expect(text.split("\n").at(-1)).toBe("@careathome.app #482913");
  });
  it("leaves the one-tap line out on a local address and refuses bad codes", () => {
    expect(
      smsCodeText("123456", "sign in", "CareAtHome", "http://localhost:3000"),
    ).not.toContain("#123456");
    expect(() => smsCodeText("12345", "sign in")).toThrow();
  });
});

describe("textbee adapter", () => {
  it("posts the message to the chosen phone and SIM with the key in a header", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 201 }));
    await sendWithTextbee(
      { apiKey: "key-123456789", deviceId: "dev1", simSlot: 1 },
      "+923001234567",
      "hello",
      fetchImpl as unknown as typeof fetch,
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://api.textbee.dev/api/v1/gateway/devices/dev1/send-sms",
    );
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(
      "key-123456789",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      recipients: ["+923001234567"],
      message: "hello",
      simSlotIndex: 1,
    });
  });
  it("says plainly why a send failed, without echoing the reply", async () => {
    for (const [status, message] of [
      [401, "The SMS key was refused"],
      [429, "The SMS plan limit is used up"],
      [500, "The SMS service answered 500"],
    ] as const) {
      const fetchImpl = async () => new Response("secret detail", { status });
      await expect(
        sendWithTextbee(
          { apiKey: "k" },
          "+923001234567",
          "x",
          fetchImpl as typeof fetch,
        ),
      ).rejects.toThrow(message);
    }
  });
  it("reads when the phone was last online, or unknown", async () => {
    const seen = await textbeeLastSeen(
      { apiKey: "k", deviceId: "dev1" },
      (async () =>
        Response.json({
          data: { lastHeartbeat: "2026-12-24T10:00:00Z" },
        })) as typeof fetch,
    );
    expect(seen?.toISOString()).toBe("2026-12-24T10:00:00.000Z");
    expect(await textbeeLastSeen({ apiKey: "k" })).toBeNull();
    expect(
      await textbeeLastSeen({ apiKey: "k", deviceId: "d" }, (async () => {
        throw new Error("offline");
      }) as typeof fetch),
    ).toBeNull();
  });
});

describe("stored sender keys", () => {
  it("are encrypted, differ each time, and open only with the same secret", () => {
    const a = sealSecret("textbee-key-123", secret);
    const b = sealSecret("textbee-key-123", secret);
    expect(a).not.toBe(b);
    expect(a).not.toContain("textbee");
    expect(openSecret(a, secret)).toBe("textbee-key-123");
    expect(() => openSecret(a, "b".repeat(64))).toThrow();
  });
});

describe("sign-in alert device names", () => {
  it("name the device and browser", () => {
    expect(
      deviceLabel(
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
      ),
    ).toBe("Android phone · Chrome");
    expect(deviceLabel("")).toBe("This device");
  });
});
