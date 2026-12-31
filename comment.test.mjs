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
  const result = {passed:false,invariants:[{name:"retry",passed:false},{name:"fsk_keep-private",passed:true}],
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
  assert.doesNotMatch(stored[0].body,/fsk_keep-private|other\.invalid/);
  await writeFile(file, JSON.stringify({...result,passed:true,invariants:[{name:"retry",passed:true}]}));
  await comment({github,context,file});
  assert.equal(stored.length,1);
  assert.match(stored[0].body,/Result: Passed/);
  context.payload.pull_request.head.repo.full_name="fork/demo";
  await assert.rejects(comment({github,context,file}),/same-repository/);
});
