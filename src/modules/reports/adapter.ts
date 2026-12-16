/**
 * Which summary writer is allowed. The local template never sends data anywhere. "claude" (an outside AI
 * service, see ai-summary.ts) is used only when the client has switched it on with an API key; otherwise
 * report creation is refused rather than silently sending records or silently ignoring the setting.
 */
export type SummaryAdapterName = "local-template-v1" | "claude";
export interface SummaryAdapter {
  name: SummaryAdapterName;
  externalDataTransfer: boolean;
}
export const localTemplateAdapter: SummaryAdapter = {
  name: "local-template-v1",
  externalDataTransfer: false,
};
export const claudeAdapter: SummaryAdapter = {
  name: "claude",
  externalDataTransfer: true,
};
export function getSummaryAdapter(
  env: NodeJS.ProcessEnv = process.env,
): SummaryAdapter {
  const configured = env.CARE_SUMMARY_ADAPTER ?? "local-template-v1";
  if (configured === "local-template-v1") return localTemplateAdapter;
  if (configured === "claude" && env.ANTHROPIC_API_KEY) return claudeAdapter;
  throw new Error(
    "The configured summary adapter is unavailable. Your original care records are unchanged.",
  );
}
