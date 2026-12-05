// Cloudflare Workers entry. Tenant state lives in KV (a few writes per demo,
// well inside the free plan's daily write limit).

import { createApp, type DemoStore } from "./app";

interface Bindings {
  DEMO_STATE: KVNamespace;
  VERIFY_TOKEN?: string;
}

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
    return (await this.kv.get(`void:${t}:${id}`)) === "1";
  }
  async setVoided(t: string, id: string) {
    await this.kv.put(`void:${t}:${id}`, "1", { expirationTtl: 60 * 60 * 24 });
  }
}

export default {
  fetch(req: Request, env: Bindings, ctx: ExecutionContext) {
    return createApp(new KvStore(env.DEMO_STATE), { verifyToken: env.VERIFY_TOKEN }).fetch(req, env, ctx);
  },
};
