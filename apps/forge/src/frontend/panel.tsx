// Evidence panel on a work item: the verdict, the exploit and control
// exchanges that prove it, duplicates, and a draft reply a person approves.

import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  CodeBlock,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  xcss,
} from "@forge/react";
import { call } from "./call";
import type { Exchange, RunView, TargetView } from "../lib/types";
import { CLASS_LABEL, VERDICT, statusAppearance } from "./verdict";

const card = xcss({ borderColor: "color.border", borderStyle: "solid", borderWidth: "border.width", borderRadius: "border.radius", padding: "space.150" });

function App() {
  const [run, setRun] = useState<RunView | null>(null);
  const [target, setTarget] = useState<TargetView | null>(null);
  const [busy, setBusy] = useState<"run" | "approve" | "reply" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [posted, setPosted] = useState(false);

  useEffect(() => {
    call<{ run: RunView; target: TargetView | null }>("getRun")
      .then((d) => {
        setRun(d.run);
        setTarget(d.target);
        setReply(d.run.draftReply ?? "");
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const reproduce = async (approved: boolean) => {
    setBusy(approved ? "approve" : "run");
    setError(null);
    setPosted(false);
    try {
      const r = await call<RunView>("reproduce", { approved });
      setRun(r);
      setReply(r.draftReply ?? "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const postReply = async () => {
    setBusy("reply");
    setError(null);
    try {
      await call("postReply", { text: reply });
      setPosted(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!run && !error) return <Spinner label="Loading Velidra" />;

  return (
    <Stack space="space.200">
      {error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {run && run.status === "not_run" && <NotRun busy={busy} hasTarget={!!target?.verified} onRun={() => reproduce(false)} />}
      {run && run.status === "done" && run.verdict && (
        <Stack space="space.200">
          <Stack space="space.075">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={VERDICT[run.verdict].appearance} isBold>
                {VERDICT[run.verdict].label}
              </Lozenge>
              {run.vulnClass && <Text>{CLASS_LABEL[run.vulnClass] ?? run.vulnClass}</Text>}
            </Inline>
            <Text>{run.summary}</Text>
          </Stack>

          {run.verdict === "awaiting_approval" && (
            <SectionMessage appearance="warning" title="This replay changes data">
              <Text>Velidra only sends requests that can change data after a person approves them. The request goes to the verified staging target with the test accounts.</Text>
              <Button appearance="warning" isDisabled={busy !== null} onClick={() => reproduce(true)}>
                {busy === "approve" ? "Replaying..." : "Approve and replay"}
              </Button>
            </SectionMessage>
          )}

          {run.duplicates.length > 0 && (
            <SectionMessage appearance="information" title="Same bug as an earlier report">
              {run.duplicates.map((d) => (
                <Text key={d.key}>
                  <Link href={`/browse/${d.key}`}>{d.key}</Link> {d.summary}
                </Text>
              ))}
            </SectionMessage>
          )}

          {run.exchanges.length > 0 && <Evidence exchanges={run.exchanges} />}

          {run.draftReply !== null && (
            <Stack space="space.100">
              <Heading size="xsmall">Draft reply to the reporter</Heading>
              <TextArea value={reply} onChange={(e) => setReply(e.target.value)} resize="vertical" />
              {posted ? (
                <SectionMessage appearance="success">
                  <Text>Reply posted as a comment on this work item.</Text>
                </SectionMessage>
              ) : (
                <ButtonGroup>
                  <Button appearance="primary" isDisabled={busy !== null || reply.trim() === ""} onClick={postReply}>
                    {busy === "reply" ? "Posting..." : "Post reply as comment"}
                  </Button>
                </ButtonGroup>
              )}
            </Stack>
          )}

          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Button isDisabled={busy !== null} onClick={() => reproduce(false)}>
              {busy === "run" ? "Reproducing..." : "Run again"}
            </Button>
            <Text size="small" color="color.text.subtlest">
              {footer(run)}
            </Text>
          </Inline>
        </Stack>
      )}
      {run?.mock && (
        <Text size="small" color="color.text.subtlest">
          Preview build: verdicts and evidence are recorded runs of the Velidra engine against the Ledgerly demo app. Live replay arrives when the service is connected.
        </Text>
      )}
    </Stack>
  );
}

function NotRun(props: { busy: string | null; hasTarget: boolean; onRun: () => void }) {
  return (
    <Stack space="space.150">
      <Text>Velidra has not checked this report yet. It replays the reported request against your verified staging target with two test accounts, and shows the exact requests and responses that prove the verdict.</Text>
      {!props.hasTarget && (
        <SectionMessage appearance="information" title="Set up a target first">
          <Text>Open Project settings, then Velidra, and use the Ledgerly demo app or verify your own staging target.</Text>
        </SectionMessage>
      )}
      <ButtonGroup>
        <Button appearance="primary" isDisabled={props.busy !== null} onClick={props.onRun}>
          {props.busy === "run" ? "Reproducing..." : "Reproduce now"}
        </Button>
      </ButtonGroup>
    </Stack>
  );
}

const TAB_ORDER: Exchange["label"][] = ["exploit", "control", "smoke-A", "smoke-B"];
const TAB_NAME: Record<Exchange["label"], string> = { exploit: "Exploit", control: "Control", "smoke-A": "Smoke test A", "smoke-B": "Smoke test B" };

function Evidence({ exchanges }: { exchanges: Exchange[] }) {
  const ordered = TAB_ORDER.map((l) => exchanges.find((e) => e.label === l)).filter((e): e is Exchange => !!e);
  return (
    <Stack space="space.100">
      <Heading size="xsmall">Evidence</Heading>
      <Tabs id="velidra-evidence">
        <TabList>
          {ordered.map((e) => (
            <Tab key={e.label}>{`${TAB_NAME[e.label]} ${e.response ? e.response.status : "error"}`}</Tab>
          ))}
        </TabList>
        {ordered.map((e) => (
          <TabPanel key={e.label}>
            <ExchangeView exchange={e} />
          </TabPanel>
        ))}
      </Tabs>
    </Stack>
  );
}

function ExchangeView({ exchange: e }: { exchange: Exchange }) {
  const url = new URL(e.request.url);
  const reqText = [`${e.request.method} ${url.pathname}${url.search} HTTP/1.1`, `Host: ${url.host}`, ...Object.entries(e.request.headers).map(([k, v]) => `${k}: ${v}`)]
    .concat(e.request.body ? ["", e.request.body] : [])
    .join("\n");
  const resText = e.response
    ? [`HTTP ${e.response.status}`, ...Object.entries(e.response.headers).filter(([k]) => ["content-type", "location"].includes(k)).map(([k, v]) => `${k}: ${v}`), "", pretty(e.response.body)]
        .join("\n")
        .slice(0, 2000)
    : (e.error ?? "No response");
  return (
    <Box xcss={card}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Strong>{ROLE_NOTE[e.label]}</Strong>
          <Lozenge appearance={statusAppearance(e.response?.status)}>{e.response ? `HTTP ${e.response.status}` : "failed"}</Lozenge>
        </Inline>
        <Text size="small">Request</Text>
        <CodeBlock language="text" text={reqText} />
        <Text size="small">Response{e.response?.truncated ? " (cut at the size cap)" : ""}</Text>
        <CodeBlock language="text" text={resText} />
      </Stack>
    </Box>
  );
}

const ROLE_NOTE: Record<Exchange["label"], string> = {
  exploit: "The reported request, sent as the test account",
  control: "Control: the same request where the bug should not show",
  "smoke-A": "Account A can sign in",
  "smoke-B": "Account B can sign in",
};

function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function footer(run: RunView): string {
  const when = run.ranAt ? new Date(run.ranAt).toLocaleString() : "";
  const how = run.planOrigin === "parser" ? "Plan read from the request in the report, no model used." : run.planOrigin === "model" ? "Plan extracted by the model and checked by replay." : "";
  return [when && `Checked ${when}.`, how].filter(Boolean).join(" ");
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
