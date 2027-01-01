import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("composite event validation enforces the PR boundary and exact version", async () => {
  const yaml = await readFile(new URL("./action.yml", import.meta.url), "utf8");
  const validation = yaml.match(/      run: \|\n((?:        .+\n)+)/)[1];
  const validate = (event, head = "", version = "0.6.0") => spawnSync("bash", ["-c", validation], {
    env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_REPOSITORY: "fs/demo", HEAD_REPO: head,
      MODE: "app-verify", STRICT: "true", COMMENT: "true", CLI_VERSION: version, FETCHSANDBOX_API_KEY: "fsk_fixture" },
  }).status;
  assert.equal(validate("pull_request", "fs/demo"), 0);
  assert.notEqual(validate("pull_request", "fork/demo"), 0);
  assert.notEqual(validate("pull_request"), 0);
  for (const event of ["push", "workflow_dispatch", "schedule"]) assert.equal(validate(event), 0);
  for (const event of ["pull_request_target", "issues", ""]) assert.notEqual(validate(event), 0);
  for (const version of ["latest", "0.6", "0.6.0-rc.1", "0.6.0 --registry example.com"]) {
    assert.notEqual(validate("push", "", version), 0);
  }
  assert.match(yaml, /cli-version:\n[^\n]+\n\s+default: '0\.6\.0'/);
  assert.match(yaml, /npx --yes "fetchsandbox@\$CLI_VERSION"/);
  assert.match(yaml, /if: github\.event_name == 'pull_request' && inputs\.comment-pr == 'true' && steps\.verify\.outputs\.receipt_url != ''/);
});
