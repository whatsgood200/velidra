import { createApp } from "./app";
import { Db } from "./db";
import { createExecutor } from "./executor";
import { D1TaskStore } from "./task-store";

interface Bindings {
  DB: D1Database;
  FORGE_APP_ID: string;
  FIX_KEY_SECRET: string;
}

export default {
  fetch(req: Request, env: Bindings, ctx: ExecutionContext) {
    const db = new Db(env.DB);
    const fetchImpl: typeof fetch = (input, init) => fetch(input, init);
    return createApp({
      appId: env.FORGE_APP_ID,
      store: new D1TaskStore(db),
      executor: createExecutor({ db, fetch: fetchImpl }),
      forge: { db, fetch: fetchImpl, fixSecret: env.FIX_KEY_SECRET },
    }).fetch(req, env, ctx);
  },
};
