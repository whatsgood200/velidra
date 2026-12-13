import { createApp } from "./app";
import { createExecutor } from "./executor";
import { KvTaskStore } from "./task-store";

interface Bindings {
  TASKS: KVNamespace;
  FORGE_APP_ID: string;
}

export default {
  fetch(req: Request, env: Bindings, ctx: ExecutionContext) {
    return createApp({ appId: env.FORGE_APP_ID, store: new KvTaskStore(env.TASKS), executor: createExecutor() }).fetch(req, env, ctx);
  },
};
