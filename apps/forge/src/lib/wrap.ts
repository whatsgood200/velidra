// UI Kit Text has no word-break control, so a long path such as
// /t/s6c6c4d5e8ceba5a/api/invoices/1042 forces a narrow column (the work item's
// right column) wider than the screen. A zero-width space after each separator
// lets the browser break there without changing what is shown.
const ZWSP = "​";

export function breakable(text: string): string {
  return text.replace(/([/?&=])(?=\S)/g, `$1${ZWSP}`);
}
