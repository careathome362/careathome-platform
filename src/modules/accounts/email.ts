import "server-only";
import { i18n } from "../../i18n/dictionary";
import type { Pool } from "pg";
import { createCipheriv, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { brand, branded } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { isPhoneOnlyEmail } from "@/lib/phone";

export function accountEmailMode() {
  if (
    process.env.EMAIL_DELIVERY === "gmail" &&
    process.env.GMAIL_USER &&
    process.env.GMAIL_APP_PASSWORD
  )
    return "gmail";
  return process.env.EMAIL_DELIVERY === "resend" &&
    process.env.RESEND_API_KEY &&
    process.env.EMAIL_FROM
    ? "resend"
    : "development";
}
export function canDeliverAccountEmail(email: string) {
  // Accounts made with only a mobile number have a placeholder address that can never receive mail.
  if (isPhoneOnlyEmail(email)) return false;
  return (
    email.toLowerCase().endsWith(".test") ||
    accountEmailMode() !== "development"
  );
}
export async function sendAccountMail(
  pool: Pool,
  mail: {
    to: string;
    subject: string;
    text: string;
    url?: string;
  },
) {
  const { t } = i18n;
  // Emails carry the administrator's service name, like the pages do.
  await getBrand();
  mail = {
    ...mail,
    subject: branded(mail.subject),
    text: branded(mail.text),
  };
  if (isPhoneOnlyEmail(mail.to))
    throw new Error("This account has no email address");
  // Reserved synthetic recipients never leave the encrypted test inbox.
  if (mail.to.toLowerCase().endsWith(".test")) {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret || !/^[a-f0-9]{64,}$/i.test(secret))
      throw new Error("Email service unavailable");
    const nonce = randomBytes(12);
    const cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(secret.slice(0, 64), "hex"),
      nonce,
    );
    const body = Buffer.concat([
      cipher.update(
        JSON.stringify({
          subject: mail.subject,
          text: mail.text,
          url: mail.url,
        }),
        "utf8",
      ),
      cipher.final(),
    ]);
    await pool.query(
      "insert into private.development_email(recipient,payload_encrypted) values($1,$2)",
      [
        mail.to,
        Buffer.concat([nonce, cipher.getAuthTag(), body]).toString("base64"),
      ],
    );
    return;
  }
  if (accountEmailMode() === "development")
    throw new Error("Email delivery is not configured for real addresses");
  if (accountEmailMode() === "gmail") {
    const budget = await pool.query(
      "select private.reserve_gmail_delivery() as allowed",
    );
    if (!budget.rows[0]?.allowed)
      throw new Error("Email delivery failed. Try again later");
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, ""),
      },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const escape = (value: string) =>
      value.replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c]!,
      );
    try {
      await transport.sendMail({
        from: {
          name: brand.name + " Security",
          address: process.env.GMAIL_USER!,
        },
        to: mail.to,
        subject: mail.subject,
        text: `${mail.text}\n${mail.url ?? ""}\n\n${t("email.footer")}`,
        html: `<div style="background:#f3f7f5;padding:28px;font-family:Arial,sans-serif;color:#163d32"><div style="max-width:520px;margin:auto;background:white;padding:28px;border-radius:16px"><h2>${escape(brand.name)}</h2><h3>${escape(mail.subject)}</h3><p style="white-space:pre-line;line-height:1.9">${escape(mail.text)}</p>${mail.url ? `<p><a href="${escape(mail.url)}">${escape(t("email.continue"))}</a></p>` : ""}<hr><p>${escape(t("email.warning"))}</p></div></div>`,
      });
    } catch {
      throw new Error("Email delivery failed. Try again later");
    } finally {
      transport.close();
    }
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [mail.to],
      subject: mail.subject,
      text: `${mail.text}${mail.url ? `\n\n${mail.url}` : ""}\n\n${t("email.footer")}`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Email delivery failed. Try again later");
}
