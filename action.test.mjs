import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("composite event validation enforces the PR boundary and exact version", async () => {
  const yaml = await readFile(new URL("./action.yml", import.meta.url), "utf8");
  const validation = yaml.match(/      run: \|\n((?:        .+\n)+)/)[1];
  const validate = (event, head = "", version = "0.6.1", mode = "app-verify", key = "fsk_fixture") => spawnSync("bash", ["-c", validation], {
    env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_REPOSITORY: "fs/demo", HEAD_REPO: head,
      MODE: mode, STRICT: "true", COMMENT: "true", CLI_VERSION: version, FETCHSANDBOX_API_KEY: key },
  }).status;
  assert.equal(validate("pull_request", "fs/demo"), 0);
  assert.notEqual(validate("pull_request", "fork/demo"), 0);
  assert.equal(validate("pull_request", "fs/demo", "0.6.1", "agent-gate", ""), 0);
  assert.notEqual(validate("pull_request", "fs/demo", "0.6.1", "app-verify", ""), 0);
  assert.notEqual(validate("pull_request"), 0);
  for (const event of ["push", "workflow_dispatch", "schedule"]) assert.equal(validate(event), 0);
  for (const event of ["pull_request_target", "issues", ""]) assert.notEqual(validate(event), 0);
  for (const version of ["latest", "0.6", "0.6.0-rc.1", "0.6.0 --registry example.com"]) {
    assert.notEqual(validate("push", "", version), 0);
  }
  assert.match(yaml, /cli-version:\n[^\n]+\n\s+default: '0\.6\.1'/);
  assert.match(yaml, /npx --yes "fetchsandbox@\$CLI_VERSION"/);
  assert.match(yaml, /if: github\.event_name == 'pull_request' && inputs\.comment-pr == 'true' && steps\.verify\.outputs\.receipt_url != ''/);
});

test("providerless agent-gate succeeds without a receipt; application runs require one", async t => {
  const dir = await mkdtemp(join(tmpdir(), "fs-action-result-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "result.json");
  await writeFile(file, JSON.stringify({ passed: true, localAgentGate: true, receipts: [] }));
  const script = fileURLToPath(new URL("./read-result.mjs", import.meta.url));
  const output = mode => spawnSync(process.execPath, [script, file, "0", mode], { encoding: "utf8" }).stdout;
  assert.match(output("agent-gate"), /passed=true\nreceipt_url=\nexit_code=0/);
  assert.match(output("app-verify"), /passed=false\nreceipt_url=\nexit_code=2/);
});
