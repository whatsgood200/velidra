// Velidra triage: the project's reports in one queue, with the verdict each one
// got, so a security engineer starts the day from what is real.

import React, { useEffect, useState } from "react";
import ForgeReconciler, { DynamicTable, EmptyState, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text } from "@forge/react";
import { call } from "./call";
import type { QueueRow, VerdictKind } from "../lib/types";
import { CLASS_LABEL, VERDICT } from "./verdict";

const ORDER: VerdictKind[] = ["reproduced", "awaiting_approval", "needs_input", "inconclusive_environment", "not_auto_reproducible", "did_not_reproduce"];

function App() {
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [mock, setMock] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<{ rows: QueueRow[]; mock: boolean }>("getQueue")
      .then((d) => {
        setRows(d.rows);
        setMock(d.mock);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load the triage queue">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!rows) return <Spinner label="Loading the triage queue" />;
  if (rows.length === 0) {
    return (
      <EmptyState
        header="No reports checked yet"
        description="Assign a report to Velidra or open one and click Reproduce now. New here? Project settings > Velidra loads nine sample reports against a demo app."
      />
    );
  }

  const checked = rows.filter((r) => r.verdict);
  const count = (v: VerdictKind) => checked.filter((r) => r.verdict === v).length;
  const duplicates = checked.filter((r) => r.duplicateOf).length;
  const rank = (r: QueueRow) => (r.verdict ? ORDER.indexOf(r.verdict) : ORDER.length);

  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading size="medium">Velidra triage</Heading>
        <Text>{`${rows.length} reports, ${checked.length} checked by replay. Reproduced reports come first; reports that did not reproduce come last, with the evidence on each work item.`}</Text>
        <Inline space="space.100" shouldWrap>
          {ORDER.filter((v) => count(v) > 0).map((v) => (
            <Lozenge key={v} appearance={VERDICT[v].appearance}>{`${count(v)} ${VERDICT[v].label}`}</Lozenge>
          ))}
          {duplicates > 0 && <Lozenge appearance="moved">{`${duplicates} duplicate`}</Lozenge>}
          {rows.length > checked.length && <Lozenge>{`${rows.length - checked.length} not checked`}</Lozenge>}
        </Inline>
      </Stack>

      <DynamicTable
        head={{
          cells: [
            { key: "key", content: "Work item", isSortable: true },
            { key: "summary", content: "Report" },
            { key: "verdict", content: "Verdict", isSortable: true },
            { key: "class", content: "Class" },
            { key: "dup", content: "Duplicate of" },
            { key: "ran", content: "Checked", isSortable: true },
          ],
        }}
        rows={[...rows]
          .sort((a, b) => rank(a) - rank(b) || num(a.key) - num(b.key))
          .map((r) => ({
            key: r.key,
            cells: [
              { key: num(r.key), content: <Link href={`/browse/${r.key}`}>{r.key}</Link> },
              { key: "s", content: r.summary },
              { key: rank(r), content: r.verdict ? <Lozenge appearance={VERDICT[r.verdict].appearance}>{VERDICT[r.verdict].label}</Lozenge> : <Text color="color.text.subtlest">Not checked</Text> },
              { key: "c", content: r.vulnClass ? (CLASS_LABEL[r.vulnClass] ?? r.vulnClass) : "" },
              { key: "d", content: r.duplicateOf ? <Link href={`/browse/${r.duplicateOf}`}>{r.duplicateOf}</Link> : "" },
              { key: r.ranAt ?? "", content: r.ranAt ? new Date(r.ranAt).toLocaleString() : "" },
            ],
          }))}
      />

      {mock && (
        <Text size="small" color="color.text.subtlest">
          Preview build: verdicts are recorded runs of the Velidra engine against the Ledgerly demo app. Live replay arrives when the service is connected.
        </Text>
      )}
    </Stack>
  );
}

function num(key: string): number {
  return Number(key.slice(key.lastIndexOf("-") + 1));
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
