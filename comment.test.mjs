import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { comment } from "./comment.mjs";

test("trusted PR gets one sticky comment and the next update edits it", async t => {
  const dir = await mkdtemp(join(tmpdir(), "fs-action-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir,"result.json");
  const result = {passed:false,invariants:[{name:"retry",passed:false,detail:"Expected 1, got 2",layer:"fs_grade"},{name:"fsk_keep-private",passed:true}],
    receipts:[{receipt_url:"https://fetchsandbox.com/runs/demo?flow=run_abc"},{receipt_url:"https://other.invalid"}]};
  await writeFile(file, JSON.stringify(result));
  const stored = [];
  const issues = { listComments: () => {},
    createComment: async ({body}) => stored.push({id: 1, body, user: {login:"github-actions[bot]"}}),
    updateComment: async ({comment_id,body}) => { assert.equal(comment_id, 1); stored[0].body=body; },
  };
  const github = { rest:{issues}, paginate:async () => stored };
  const context = { eventName:"pull_request", repo:{owner:"fs",repo:"demo"}, issue:{number:1},
    payload:{repository:{full_name:"fs/demo"},pull_request:{head:{repo:{full_name:"fs/demo"}}}} };
  await comment({github,context,file});
  assert.match(stored[0].body,/Result: Failed/);
  assert.match(stored[0].body, /\| Invariant \| Result \| Detail \|/);
  assert.ok(stored[0].body.includes("| retry | Failed | Expected 1, got 2 | fs_grade |"));
  assert.doesNotMatch(stored[0].body,/fsk_keep-private|other\.invalid/);
  await writeFile(file, JSON.stringify({...result,passed:true,invariants:[{name:"retry",passed:true}]}));
  await comment({github,context,file});
  assert.equal(stored.length,1);
  assert.match(stored[0].body,/Result: Passed/);
  context.payload.pull_request.head.repo.full_name="fork/demo";
  await assert.rejects(comment({github,context,file}),/same-repository/);
});

test("Detail column keeps diagnostics and redacts secrets before truncating", async t => {
  const { safeDetail } = await import("./comment.mjs");
  const detail = safeDetail("Expected 1, got 2 |\nBearer authorization fsk_test_secret sk_live_secret whsec_test postgres://db-user:db-pass@db/test");
  assert.equal(detail, "Expected 1, got 2  " + Array(5).fill("&#91;redacted&#93;").join(" "));
  assert.equal(safeDetail("x".repeat(116) + " fsk_must-not-leak"), "x".repeat(116) + " &#91;re");
  assert.equal(safeDetail("<img> @user"), "&#60;img&#62; &#64;user");
  assert.equal(safeDetail(undefined), "");
});

test("non-PR events never reach the comment API", async () => {
  for (const eventName of ["push", "workflow_dispatch", "schedule", "pull_request_target"]) {
    await assert.rejects(comment({ context: { eventName } }), /same-repository/);
  }
  await assert.rejects(comment({ context: { eventName: "pull_request", payload: {} } }), /same-repository/);
});
