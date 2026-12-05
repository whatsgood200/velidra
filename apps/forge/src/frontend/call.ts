// Calls a resolver and unwraps its { data, error } shape.

import { invoke } from "@forge/bridge";

type Result<T> = { data: T; error: null } | { data: null; error: string };

export async function call<T>(fn: string, payload?: Record<string, unknown>): Promise<T> {
  // Resolver functions return the body directly; the metadata form is only used for remote invocations.
  const res = (await invoke(fn, payload)) as Result<T>;
  if (res.error !== null) throw new Error(res.error);
  return res.data;
}
