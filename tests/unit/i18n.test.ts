import { describe, expect, it } from "vitest";
import {
  chooseLanguage,
  direction,
  intlLocale,
} from "../../src/i18n/languages";
import { fill, placeholders, urduDateWords } from "../../src/i18n/translate";
import { i18nFor } from "../../src/i18n/dictionary";
import { en, type MessageKey } from "../../src/i18n/messages/en";
import { ur } from "../../src/i18n/messages/ur";

describe("choosing the language", () => {
  it("administrators always get English", () => {
    expect(
      chooseLanguage({ role: "admin", cookie: "ur", acceptLanguage: "ur-PK" }),
    ).toBe("en");
  });
  it("the device's saved choice comes first, then a browser that lists Urdu first", () => {
    expect(chooseLanguage({ cookie: "ur" })).toBe("ur");
    expect(chooseLanguage({ cookie: "en", acceptLanguage: "ur-PK" })).toBe(
      "en",
    );
    expect(
      chooseLanguage({
        cookie: "fr",
        acceptLanguage: "ur-PK,ur;q=0.9,en;q=0.8",
      }),
    ).toBe("ur");
    expect(chooseLanguage({ acceptLanguage: "en-US,ur;q=0.5" })).toBe("en");
    expect(chooseLanguage({ acceptLanguage: "ur;q=0.2, en;q=0.9" })).toBe("en");
    expect(chooseLanguage({})).toBe("en");
  });
  it("Urdu reads right to left with Pakistani formats", () => {
    expect(direction("ur")).toBe("rtl");
    expect(direction("en")).toBe("ltr");
    expect(intlLocale("ur")).toBe("ur-PK");
  });
});

describe("the dictionaries", () => {
  it("fill placeholders and leave unknown ones as written", () => {
    expect(
      fill("Hello {name}, {count} visits", { name: "Ayesha", count: 3 }),
    ).toBe("Hello Ayesha, 3 visits");
    expect(fill("Hello {name}", {})).toBe("Hello {name}");
    expect(placeholders("{b} and {a} and {b}")).toEqual(["a", "b"]);
  });
  it("every English line has a non-empty Urdu line with the same placeholders", () => {
    for (const key of Object.keys(en) as MessageKey[]) {
      expect(ur[key], key).toBeTruthy();
      expect(placeholders(ur[key]), key).toEqual(placeholders(en[key]));
    }
    expect(Object.keys(ur).sort()).toEqual(Object.keys(en).sort());
  });
});

describe("database-written English shown in Urdu", () => {
  const urdu = i18nFor("ur");
  it("translates notification titles with their names, statuses, documents and dates", () => {
    expect(urdu.text("Visit update: Confirmed")).toBe("وزٹ اپڈیٹ: کنفرم");
    expect(urdu.text("Request sent to Sara Ahmed")).toBe(
      "درخواست Sara Ahmed کو بھیج دی گئی",
    );
    expect(urdu.text("Request sent to your professional")).toBe(
      "درخواست آپ کے پیشہ ور کو بھیج دی گئی",
    );
    expect(
      urdu.text("New visit request: respond by Sun 22 Nov, 10:00 AM"),
    ).toBe("وزٹ کی نئی درخواست: اتوار 22 نومبر، 10:00 AM تک جواب دیں");
    expect(
      urdu.text(
        "Please upload a new copy of your CNIC (front): The photo is blurry",
      ),
    ).toBe(
      "براہِ کرم اپنے شناختی کارڈ (سامنے کا رخ) کی نئی کاپی اپلوڈ کریں: The photo is blurry",
    );
    expect(
      urdu.text(
        "Your police certificate expires on 12 Dec 2026. Upload a new one to keep receiving new visits.",
      ),
    ).toBe(
      "آپ کے پولیس سرٹیفکیٹ کی میعاد 12 دسمبر 2026 کو ختم ہو رہی ہے۔ نئے وزٹ ملتے رہنے کے لیے نئی کاپی اپلوڈ کریں۔",
    );
    expect(
      urdu.text(
        "No reply yet: your care team is finding a professional for your care course",
      ),
    ).toBe(en["db.courseNoReply"] && ur["db.courseNoReply"]);
    expect(urdu.text("Application update: Resubmission Required")).toBe(
      "آپ کی درخواست پر اپڈیٹ: دوبارہ جمع کروائیں",
    );
  });
  it("translates every notification patients and professionals receive", () => {
    const titles = [
      "Upcoming home visit",
      "Your visit assignment changed",
      "Your visit is confirmed",
      "Visit confirmed",
      "Sara Ahmed couldn't take this visit",
      "No reply yet: your care team is finding a professional",
      "A visit request expired without a reply",
      "New care course request: 4 visits, respond by Mon 7 Dec, 11:00 AM",
      "Care course request received: your care team will find a professional",
      "Care course request sent to Sara Ahmed",
      "Your care course is confirmed",
      "Care course confirmed",
      "Your professional couldn't take this care course",
      "A care course request expired without a reply",
      "Care course cancelled",
      "Your care course needs a new professional",
      "New message from Ayesha Khan",
      "We received your report",
      "Update on your report: In review",
      "SOS alert sent to the care team",
      "Your PNMC licence has expired. Upload a new one to receive new visits again.",
      "New verification checklist: upload your CNIC, police certificate and licence documents to keep receiving new visits",
      "Open your workspace for the latest visit information.",
      "Open the chat to reply.",
      "Professional unavailable",
      "This CNIC is already registered to another professional",
      // Open requests, offers and cancellations (migrations 032-033).
      "New request near you: Home nursing visit, Mon 7 Dec, 11:00 AM",
      "Urgent request near you: Home nursing visit, Sat 28 Nov, 04:00 PM",
      "Open your workspace to accept the price or offer your own.",
      "New offer: Rs 4,000 from Sara Ahmed",
      "The patient chose another offer",
      "The patient cancelled this request",
      "Your professional cancelled. Your request is open for offers again",
      "Your professional cancelled. Your care team is finding someone",
      "Late cancellation fee for your visit: Rs 700",
      "Refund for your cancelled visit: Rs 2,800",
      "New requests are paused until 05 Dec after late cancellations",
      "New requests are open to you again",
      "This request is no longer open",
      "This professional is no longer free. Choose another offer",
      "Price outside the allowed range",
      "Visit too soon for offers",
      "This visit has already started",
    ];
    for (const title of titles) expect(urdu.text(title), title).not.toBe(title);
  });
  it("leaves unknown text and English pages unchanged", () => {
    expect(urdu.text("Something the database says that we have not seen")).toBe(
      "Something the database says that we have not seen",
    );
    expect(i18nFor("en").text("Visit update: Confirmed")).toBe(
      "Visit update: Confirmed",
    );
    expect(urdu.text(null)).toBe("");
  });
  it("names statuses, dates and day words in Urdu", () => {
    expect(urdu.status("Confirmed")).toBe("کنفرم");
    expect(urdu.status("Something else")).toBe("Something else");
    expect(i18nFor("en").status("Pending Assignment")).toBe(
      "Finding a professional",
    );
    expect(urduDateWords("Sun 22 Nov, 10:00 AM")).toBe(
      "اتوار 22 نومبر، 10:00 AM",
    );
    expect(urdu.dateTime("2026-11-22T05:00:00Z")).toContain("نومبر");
    expect(i18nFor("en").shortDate("2026-11-22T05:00:00Z")).toBe("22 Nov");
  });
});
