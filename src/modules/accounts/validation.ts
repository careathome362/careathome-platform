import { z } from "zod";
import { normalizePhone } from "@/lib/phone";

const optionalText = z
  .string()
  .trim()
  .max(254)
  .optional()
  .transform((v) => (v ? v : undefined));

/** Sign-in: an email address or a mobile number, and the password. */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(3)
    .max(254)
    .refine(
      (value) =>
        z.email().safeParse(value).success || normalizePhone(value) !== null,
      "Enter your email or mobile number, and your password.",
    ),
  password: z.string().min(1).max(128),
});

/**
 * Sign-up: email, mobile number or both (at least one), and where the first code goes.
 * The number is kept in its one stored form, +923XXXXXXXXX.
 */
export const registrationSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: optionalText.pipe(z.email().max(254).optional()),
    phone: optionalText,
    via: z.enum(["email", "sms"]).default("email"),
    password: z.string().min(12, "Use at least 12 characters.").max(128),
    role: z.enum(["patient", "provider"]),
    profession: z.enum(["nurse", "physiotherapist"]).optional(),
  })
  .transform((v, ctx) => {
    const phone = v.phone ? normalizePhone(v.phone) : undefined;
    if (v.phone && !phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Enter a Pakistani mobile number, for example 0300 1234567.",
      });
      return z.NEVER;
    }
    return { ...v, email: v.email?.toLowerCase(), phone: phone ?? undefined };
  })
  .superRefine((v, ctx) => {
    if (v.role === "provider" && !v.profession)
      ctx.addIssue({
        code: "custom",
        path: ["profession"],
        message: "Select your profession.",
      });
    if (v.role === "provider" && !v.phone)
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message:
          "Enter your mobile number. Nurses and physiotherapists need one so patients' bookings can reach them.",
      });
    if (!v.email && !v.phone)
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Enter your email or your mobile number (at least one).",
      });
    if (v.via === "sms" && !v.phone)
      ctx.addIssue({
        code: "custom",
        path: ["via"],
        message: "Enter your mobile number to get the code by SMS.",
      });
    if (v.via === "email" && !v.email)
      ctx.addIssue({
        code: "custom",
        path: ["via"],
        message: "Enter your email to get the code by email.",
      });
  });
