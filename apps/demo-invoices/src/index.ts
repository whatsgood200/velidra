// Cloudflare Workers entry. Tenant state lives in KV (a few writes per demo,
// well inside the free plan's daily write limit).

import { createApp, type DemoStore } from "./app";

interface Bindings {
  DEMO_STATE: KVNamespace;
  VERIFY_TOKEN?: string;
  FIX_KEY_SECRET?: string;
}

// Voided invoices live in this isolate's memory only. The demo tokens are
// public (they appear in the sample reports), so storing voids in KV would let
// anyone spend the free plan's daily write limit and break the demo.
const voided = new Set<string>();

class KvStore implements DemoStore {
  constructor(private kv: KVNamespace) {}
  async isFixed(t: string) {
    return (await this.kv.get(`fixed:${t}`)) === "1";
  }
  async setFixed(t: string, f: boolean) {
    if (f) await this.kv.put(`fixed:${t}`, "1", { expirationTtl: 60 * 60 * 24 * 90 });
    else await this.kv.delete(`fixed:${t}`);
  }
  async isVoided(t: string, id: string) {
    return voided.has(`${t}:${id}`);
  }
  async setVoided(t: string, id: string) {
    if (voided.size > 10_000) voided.clear();
    voided.add(`${t}:${id}`);
  }
}

export default {
  fetch(req: Request, env: Bindings, ctx: ExecutionContext) {
    return createApp(new KvStore(env.DEMO_STATE), { verifyToken: env.VERIFY_TOKEN, fixKeySecret: env.FIX_KEY_SECRET }).fetch(req, env, ctx);
  },
};
