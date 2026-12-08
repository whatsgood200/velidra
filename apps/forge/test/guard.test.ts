import { describe, expect, it } from "vitest";
import { PANEL, SETTINGS, assertModule } from "../src/lib/guard";

describe("assertModule", () => {
  it("lets the settings page call settings actions", () => {
    expect(() => assertModule({ moduleKey: SETTINGS }, [SETTINGS])).not.toThrow();
  });
  it("refuses a settings action called from the work item panel (attack: non-admin loads samples)", () => {
    expect(() => assertModule({ moduleKey: PANEL }, [SETTINGS])).toThrow(/not available/);
  });
  it("refuses a missing or odd context", () => {
    expect(() => assertModule({}, [PANEL])).toThrow();
    expect(() => assertModule(null, [PANEL])).toThrow();
    expect(() => assertModule({ moduleKey: 7 }, [PANEL])).toThrow();
  });
});
