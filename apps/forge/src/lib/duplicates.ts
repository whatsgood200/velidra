// Splits reports that share a fingerprint into earlier and later ones, by the
// work item number Jira assigned when each report arrived (not by which was
// checked first). Only an earlier report makes this one a duplicate.

export interface Ref {
  key: string;
  summary: string;
}

function issueNumber(key: string): number {
  const n = Number(key.slice(key.lastIndexOf("-") + 1));
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

export function splitDuplicates(selfKey: string, sameFingerprint: Ref[]): { earlier: Ref[]; later: Ref[] } {
  const self = issueNumber(selfKey);
  const others = sameFingerprint.filter((r) => r.key !== selfKey).sort((a, b) => issueNumber(a.key) - issueNumber(b.key));
  return { earlier: others.filter((r) => issueNumber(r.key) < self), later: others.filter((r) => issueNumber(r.key) > self) };
}
