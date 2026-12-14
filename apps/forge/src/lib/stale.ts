// Runs saved before exchanges recorded which account sent them cannot name the
// accounts in the panel ("account undefined"). Treat them as not run, so the
// next Run again stores a complete record.

export function isStaleRun(exchanges: { role?: unknown }[]): boolean {
  return exchanges.some((e) => typeof e.role !== "string" || e.role.length === 0);
}
