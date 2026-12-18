/**
 * "live" once CareAtHome serves real patients (set NEXT_PUBLIC_APP_MODE=live in Vercel and redeploy).
 * Until then the site labels itself a demonstration with synthetic data. Inlined at build time, so it
 * works in client components too.
 */
export const liveMode = process.env.NEXT_PUBLIC_APP_MODE === "live";
