import { describe, expect, it } from "vitest";
import { toRunView, type ServiceRun } from "../src/lib/run-view";

const run: ServiceRun = {
  verdict: "reproduced",
  summary: "Reproduced: account A read account B's invoice.",
  vulnClass: "idor",
  planOrigin: "parser",
  fingerprint: "idor GET /t/{}/api/invoices/{}",
  exchanges: [{ label: "exploit", role: "A", request: { method: "GET", url: "https://h/x", headers: {}, body: null }, response: { status: 200, headers: {}, body: "tomas@harbourline.example", truncated: false }, error: null, ms: 40 }],
  ranAt: "2026-12-14T20:00:00.000Z",
  fixDeployed: false,
};

describe("toRunView", () => {
  it("no stored run is shown as not run", () => {
    expect(toRunView("SEC-1", null, [], null).status).toBe("not_run");
  });
  it("splits duplicates by issue number and names the earlier one in the reply", () => {
    const v = toRunView("SEC-3", run, [{ key: "SEC-1", summary: "first" }, { key: "SEC-3", summary: "me" }, { key: "SEC-9", summary: "later" }], null);
    expect(v.duplicates.earlier.map((d) => d.key)).toEqual(["SEC-1"]);
    expect(v.duplicates.later.map((d) => d.key)).toEqual(["SEC-9"]);
    expect(v.draftReply).toContain("SEC-1");
    expect(v.mock).toBe(false);
  });
  it("treats a run without account roles as not run", () => {
    const old = { ...run, exchanges: [{ ...run.exchanges[0]!, role: undefined as unknown as "A" }] };
    expect(toRunView("SEC-1", old, [], null).status).toBe("not_run");
  });
  it("states the demo fix only when requests were sent (approval pending or unsupported class sends nothing)", () => {
    expect(toRunView("SEC-1", run, [], null).fixDeployed).toBe(false);
    const nothingSent = { ...run, verdict: "awaiting_approval" as ServiceRun["verdict"], exchanges: [] };
    expect(toRunView("SEC-7", nothingSent, [], null).fixDeployed).toBeNull();
  });
});
