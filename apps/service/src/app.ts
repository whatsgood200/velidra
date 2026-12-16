// HTTP surface of the Velidra agent service. Only Forge (with a valid FIT) can
// reach the A2A endpoint; /healthz is the one open route.

import { PRIVACY, TERMS } from "./legal";
import { Hono, type MiddlewareHandler } from "hono";
import { forgeApi, type ForgeApiDeps } from "./forge-api";
import type { AgentCard } from "@a2a-js/sdk";
import {
  DefaultRequestHandler,
  JsonRpcTransportHandler,
  ServerCallContext,
  validateVersion,
  type AgentExecutor,
  type TaskStore,
  type User,
} from "@a2a-js/sdk/server";
import type { JWTVerifyGetKey } from "jose";
import { FitError, verifyForgeRequest, type ForgeInvocation } from "./fit";

const MAX_BODY = 256 * 1024;

export const agentCard: AgentCard = {
  name: "Velidra",
  description: "Replays a vulnerability report's request against your verified staging target and computes a verdict from the responses.",
  supportedInterfaces: [{ protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "", url: "https://velidra-service.velidra.workers.dev/a2a/json-rpc" }],
  provider: undefined,
  version: "1.0.0",
  capabilities: { extensions: [], streaming: true },
  securitySchemes: {},
  securityRequirements: [],
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/markdown"],
  skills: [],
  signatures: [],
};

class ForgeUser implements User {
  constructor(readonly invocation: ForgeInvocation) {}
  get isAuthenticated() {
    return true;
  }
  get userName() {
    return String(this.invocation.fit.sub ?? "");
  }
}

function sse(id: unknown, stream: AsyncGenerator<unknown>): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(ctrl) {
      try {
        for await (const ev of stream) ctrl.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
      } catch (e) {
        ctrl.enqueue(enc.encode(`event: error\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: JsonRpcTransportHandler.mapToJSONRPCError(e) })}\n\n`));
      } finally {
        ctrl.close();
      }
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "x-accel-buffering": "no" } });
}

type Vars = { Variables: { invocation: ForgeInvocation; rawBody: string } };

export function createApp(deps: { appId: string; store: TaskStore; executor: AgentExecutor; forge?: ForgeApiDeps; jwks?: JWTVerifyGetKey }) {
  const handler = new DefaultRequestHandler(agentCard, deps.store, deps.executor);
  const transport = new JsonRpcTransportHandler(handler);
  const app = new Hono<Vars>();

  // Forge-only routes: a valid Forge Invocation Token first, then a size cap.
  const forgeOnly: MiddlewareHandler<Vars> = async (c, next) => {
    try {
      c.set("invocation", await verifyForgeRequest(c.req.raw.headers, deps.appId, deps.jwks));
    } catch (e) {
      console.log(JSON.stringify({ event: "auth_rejected", path: c.req.path, reason: e instanceof FitError ? e.message : "error" }));
      return c.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "unauthorized" } }, 401);
    }
    if (Number(c.req.header("content-length") ?? 0) > MAX_BODY) return c.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "request too large" } }, 413);
    const raw = await c.req.text();
    if (raw.length > MAX_BODY) return c.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "request too large" } }, 413);
    c.set("rawBody", raw);
    await next();
  };

  app.get("/healthz", (c) => c.body(null, 204));
  app.get("/privacy", (c) => c.html(PRIVACY));
  app.get("/terms", (c) => c.html(TERMS));

  if (deps.forge) {
    app.use("/forge/*", forgeOnly);
    app.route("/forge", forgeApi(deps.forge) as unknown as Hono<Vars>);
  }

  app.post("/a2a/json-rpc", forgeOnly, async (c) => {
    const invocation = c.get("invocation");
    const text = c.get("rawBody");
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      return c.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    const user = new ForgeUser(invocation);
    const context = new ServerCallContext({ user, tenant: invocation.cloudId, requestedVersion: c.req.header("a2a-version") || undefined, requestedExtensions: [] });
    try {
      validateVersion(context.requestedVersion, agentCard, "JSONRPC");
      console.log(JSON.stringify({ event: "rpc", method: body.method, tenant: invocation.cloudId }));
      const out = await transport.handle(body, context);
      if (out && typeof (out as AsyncGenerator)[Symbol.asyncIterator] === "function") return sse(body.id, out as AsyncGenerator<unknown>);
      return c.json(out as object);
    } catch (e) {
      return c.json({ jsonrpc: "2.0", id: body.id ?? null, error: JsonRpcTransportHandler.mapToJSONRPCError(e) });
    }
  });

  app.notFound((c) => c.body(null, 404));
  return app;
}
