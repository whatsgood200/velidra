// Labels and lozenge colours for verdicts, shared by the panel views.

import type { VerdictKind } from "../lib/types";

type Appearance = "success" | "removed" | "inprogress" | "moved" | "new" | "default";

export const VERDICT: Record<VerdictKind, { label: string; appearance: Appearance }> = {
  reproduced: { label: "Reproduced", appearance: "removed" },
  did_not_reproduce: { label: "Did not reproduce", appearance: "success" },
  inconclusive_environment: { label: "Inconclusive: environment", appearance: "moved" },
  not_auto_reproducible: { label: "Not auto-reproducible", appearance: "default" },
  needs_input: { label: "Needs input", appearance: "new" },
  awaiting_approval: { label: "Waiting for approval", appearance: "inprogress" },
};

export const CLASS_LABEL: Record<string, string> = {
  idor: "Broken access control (IDOR)",
  missing_auth: "Missing authentication",
  reflected_xss: "Reflected XSS",
  open_redirect: "Open redirect",
};

export function statusAppearance(status: number | undefined): Appearance {
  if (status === undefined) return "moved";
  if (status >= 200 && status < 300) return "success";
  if (status >= 300 && status < 400) return "inprogress";
  return "removed";
}
