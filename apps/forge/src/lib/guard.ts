// Each resolver may only be called from the module that is meant to call it.
// The Forge platform sets context.moduleKey, so the UI cannot fake it. Without
// this, anyone who can open a work item could call settings actions (load
// samples, change the target) from the panel's frontend.

export const PANEL = "velidra-evidence-panel";
export const SETTINGS = "velidra-project-settings";
export const QUEUE = "velidra-triage-queue";

export function assertModule(context: unknown, allowed: readonly string[]): void {
  const key = (context as { moduleKey?: unknown } | null)?.moduleKey;
  if (typeof key !== "string" || !allowed.includes(key)) {
    throw new Error("This action is not available here.");
  }
}
