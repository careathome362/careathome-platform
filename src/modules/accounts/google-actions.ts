"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { configured } from "@/lib/database/server";
import { authenticationHeaders, getAuth } from "@/lib/database/auth-server";
import { googleConfigured } from "@/lib/database/auth-options";
import { signupRoleCookie, signupRoleCookieName } from "./sign-in-rules";

const signUp = z.object({
  role: z.enum(["patient", "provider"]),
  profession: z.enum(["nurse", "physiotherapist"]).optional(),
  privacy_notice: z.literal("on", {
    message: "Agree to the privacy notice to create an account.",
  }),
});

function back(mode: "login" | "register", text: string): never {
  redirect("/auth?mode=" + mode + "&message=" + encodeURIComponent(text));
}

/**
 * Starts Google sign-in. Signing in never creates an account; creating one first fixes the chosen role in a
 * signed 10-minute cookie that the sign-in service reads when the account is created.
 */
export async function startGoogle(form: FormData) {
  const mode = form.get("mode") === "register" ? "register" : "login";
  if (!configured() || !googleConfigured())
    back(mode, "Google sign-in is not available yet. Use your email instead.");
  if (mode === "register") {
    const parsed = signUp.safeParse(Object.fromEntries(form));
    if (!parsed.success) back("register", parsed.error.issues[0].message);
    const { role, profession } = parsed.data;
    if (role === "provider" && !profession)
      back("register", "Choose nurse or physiotherapist.");
    (await cookies()).set(
      signupRoleCookieName,
      signupRoleCookie(
        role,
        role === "provider" ? profession! : null,
        process.env.BETTER_AUTH_SECRET!,
      ),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 600,
      },
    );
  }
  let url: string | undefined;
  try {
    const result = await getAuth().api.signInSocial({
      headers: await authenticationHeaders(),
      body: {
        provider: "google",
        callbackURL: "/dashboard",
        newUserCallbackURL: "/dashboard?welcome=1",
        errorCallbackURL:
          "/auth" + (mode === "register" ? "?mode=register" : ""),
        requestSignUp: mode === "register",
      },
    });
    url = result.url;
  } catch {
    url = undefined;
  }
  if (!url)
    back(mode, "Google sign-in didn't start. Try again or use your email.");
  redirect(url);
}
