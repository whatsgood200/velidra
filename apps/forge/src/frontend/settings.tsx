// Project settings > Velidra: the staging target, its two test accounts, the
// demo app's fix switch, and the one-click sample reports for judges.

import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  Code,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Toggle,
  Label,
  xcss,
} from "@forge/react";
import { call } from "./call";
import { breakable } from "../lib/wrap";
import type { TargetView } from "../lib/types";

const section = xcss({ borderColor: "color.border", borderStyle: "solid", borderWidth: "border.width", borderRadius: "border.radius", padding: "space.200" });

function App() {
  const [loaded, setLoaded] = useState(false);
  const [target, setTarget] = useState<TargetView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ key: string; summary: string }[] | null>(null);

  useEffect(() => {
    Promise.all([call<TargetView | null>("getTarget"), call<{ key: string; summary: string }[] | null>("getSamples")])
      .then(([t, samples]) => {
        setTarget(t);
        setCreated(samples);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoaded(true));
  }, []);

  const act = async <T,>(name: string, fn: () => Promise<T>, then: (v: T) => void) => {
    setBusy(name);
    setError(null);
    try {
      then(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!loaded) return <Spinner label="Loading Velidra settings" />;

  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Text>Velidra replays incoming vulnerability reports against a staging target you own, with two test accounts, and writes the verdict and evidence to each work item. It only sends requests to a host you have verified.</Text>
      </Stack>

      {error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      <Box xcss={section}>
        <Stack space="space.150">
          <Heading size="small">1. Staging target</Heading>
          {!target ? (
            <Stack space="space.100">
              <Text>Start with the Ledgerly demo app: a small invoicing app we host, with real planted bugs, so you can see every verdict without touching your own systems.</Text>
              <ButtonGroup>
                <Button appearance="primary" isDisabled={busy !== null} onClick={() => act("demo", () => call<TargetView>("useDemoTarget"), setTarget)}>
                  Use the Ledgerly demo app
                </Button>
              </ButtonGroup>
              <Text size="small" color="color.text.subtlest">
                Connecting your own staging target (prove ownership with a token file, then add two test accounts) is not in this build yet. The demo app shows every verdict.
              </Text>
            </Stack>
          ) : (
            <Stack space="space.100">
              <Inline space="space.100" alignBlock="center">
                <Code>{target.baseUrl}</Code>
                <Lozenge appearance={target.verified ? "success" : "moved"}>{target.verified ? "Verified" : "Not verified"}</Lozenge>
              </Inline>
              {!target.verified && (
                <Stack space="space.100">
                  <Text>
                    Prove you own this host by serving the token at <Code>{`/.well-known/velidra-${target.verificationToken}.txt`}</Code>. The demo app already serves it.
                  </Text>
                  <ButtonGroup>
                    <Button appearance="primary" isDisabled={busy !== null} onClick={() => act("verify", () => call<TargetView>("verifyTarget"), setTarget)}>
                      {busy === "verify" ? "Checking..." : "Verify ownership"}
                    </Button>
                  </ButtonGroup>
                </Stack>
              )}
              <Text size="small" color="color.text.subtlest">
                Smoke test path: {target.smokePath}
              </Text>
            </Stack>
          )}
        </Stack>
      </Box>

      {target && (
        <Box xcss={section}>
          <Stack space="space.150">
            <Heading size="small">2. Test accounts</Heading>
            <Text>Velidra never uses the reporter's session. It signs in as account A to attack and account B as the victim, and uses each account's markers to tell whose data came back.</Text>
            <DynamicTable
              head={{ cells: [{ key: "role", content: "Role" }, { key: "account", content: "Account" }, { key: "auth", content: "Credential" }, { key: "markers", content: "Markers" }, { key: "values", content: "Known IDs" }] }}
              rows={target.accounts.map((a) => ({
                key: a.role,
                cells: [
                  { key: "role", content: a.role },
                  { key: "account", content: a.label },
                  { key: "auth", content: breakable(a.authHeader) },
                  { key: "markers", content: a.markers.join(", ") },
                  { key: "values", content: <Stack space="space.0">{Object.entries(a.values).map(([k, v]) => <Text key={k}>{`${k}=${v}`}</Text>)}</Stack> },
                ],
              }))}
            />
          </Stack>
        </Box>
      )}

      {target?.isDemo && (
        <Box xcss={section}>
          <Stack space="space.150">
            <Heading size="small">3. Demo: deploy the fix</Heading>
            <Text>Turn this on to deploy Ledgerly's fix for the invoice access bug, then run Velidra again on a reproduced report. It should now show "Did not reproduce", which verifies the fix.</Text>
            <Inline space="space.100" alignBlock="center">
              <Toggle
                id="velidra-fix"
                isChecked={target.fixDeployed}
                isDisabled={busy !== null}
                onChange={() => act("fix", () => call<TargetView>("setFixDeployed", { fixed: !target.fixDeployed }), setTarget)}
              />
              <Label labelFor="velidra-fix">{target.fixDeployed ? "Fix deployed" : "Fix not deployed (bug present)"}</Label>
            </Inline>
          </Stack>
        </Box>
      )}

      {target?.isDemo && (
        <Box xcss={section}>
          <Stack space="space.150">
            <Heading size="small">4. Sample reports</Heading>
            <Text>Creates 9 work items in this project: real and AI-written reports against Ledgerly, including a duplicate, an unsupported SSRF claim and a request that changes data. Open one and click "Reproduce now" in the Velidra panel.</Text>
            {created ? (
              <SectionMessage appearance="success" title={`${created.length} sample work items in this project`}>
                {created.map((c) => (
                  <Text key={c.key}>
                    <Link href={`/browse/${c.key}`}>{c.key}</Link> {c.summary}
                  </Text>
                ))}
              </SectionMessage>
            ) : (
              <ButtonGroup>
                <Button appearance="primary" isDisabled={busy !== null} onClick={() => act("samples", () => call<{ key: string; summary: string }[]>("loadSamples"), setCreated)}>
                  {busy === "samples" ? "Creating work items..." : "Load sample reports"}
                </Button>
              </ButtonGroup>
            )}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
