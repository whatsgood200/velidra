import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PANEL, PANEL_MODULES, QUEUE, SETTINGS, assertModule } from "../src/lib/guard";

describe("assertModule", () => {
  it("lets the settings page call settings actions", () => {
    expect(() => assertModule({ moduleKey: SETTINGS }, [SETTINGS])).not.toThrow();
  });
  it("refuses a settings action called from the work item panel (attack: non-admin loads samples)", () => {
    expect(() => assertModule({ moduleKey: PANEL }, [SETTINGS])).toThrow(/not available/);
  });
  it("refuses the queue resolver from the panel, and settings actions from the queue page", () => {
    expect(() => assertModule({ moduleKey: PANEL }, [QUEUE])).toThrow();
    expect(() => assertModule({ moduleKey: QUEUE }, [SETTINGS])).toThrow();
  });
  it("refuses a missing or odd context", () => {
    expect(() => assertModule({}, [PANEL])).toThrow();
    expect(() => assertModule(null, [PANEL])).toThrow();
    expect(() => assertModule({ moduleKey: 7 }, [PANEL])).toThrow();
  });
  it("lets both work item modules (the added panel and the right-column context) call panel actions, and nothing else", () => {
    for (const key of PANEL_MODULES) expect(() => assertModule({ moduleKey: key }, PANEL_MODULES)).not.toThrow();
    for (const key of PANEL_MODULES) expect(() => assertModule({ moduleKey: key }, [SETTINGS])).toThrow();
    expect(() => assertModule({ moduleKey: SETTINGS }, PANEL_MODULES)).toThrow();
  });
  it("every work item module key in the manifest is a panel module", () => {
    const manifest = readFileSync(new URL("../manifest.yml", import.meta.url), "utf8");
    const keys = [...manifest.matchAll(/jira:issue(?:Panel|Context):\s*\n\s*- key: (\S+)/g)].map((m) => m[1]);
    expect(keys.sort()).toEqual([...PANEL_MODULES].sort());
  });
});
