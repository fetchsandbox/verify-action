import { readFile } from "node:fs/promises";

const layers = new Set(["app", "sql", "webhook", "fs_grade"]);
const marker = "<!-- fetchsandbox-receipt -->";
const safeName = name => {
  const text = String(name).slice(0, 100);
  return /fsk_|sk_|whsec_|Bearer\s|postgres(?:ql)?:\/\//i.test(text) ? "Redacted invariant" : text.replace(/[^\w .-]/g, " ");
};

export function safeDetail(detail) {
  if (typeof detail !== "string") return "";
  return detail.replace(/\x1b\[[0-?]*[ -/]*[@-~]|[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g, "")
    .replace(/Bearer\s+\S+|postgres(?:ql)?:\/\/\S+|(?:fsk_|sk_(?:live|test)_|whsec_|gh[pousr]_|github_pat_)[A-Za-z0-9_-]+/gi, "[redacted]")
    .replace(/[|\r\n]+/g, " ")
    .trim().slice(0, 120)
    .replace(/[&<>@\[\]!`\\]/g, char => `&#${char.charCodeAt(0)};`);
}

export function receiptLinks(result) {
  return [...new Set((Array.isArray(result.receipts) ? result.receipts : []).map(r => r?.receipt_url)
    .filter(url => typeof url === "string" && /^https:\/\/fetchsandbox\.com\/runs\/[\w-]+\?flow=run_[\w-]+$/.test(url)))];
}

export async function comment({ github, context, file }) {
  if (context.eventName !== "pull_request" || !context.payload.repository?.full_name ||
      context.payload.pull_request?.head?.repo?.full_name !== context.payload.repository?.full_name) {
    throw new Error("PR commenting requires a same-repository pull_request");
  }
  const result = JSON.parse(await readFile(file, "utf8"));
  const links = receiptLinks(result);
  if (!links.length) throw new Error("No signed-out receipt URL was returned");
  const body = [marker, "### FetchSandbox CI verification", "",
    `Result: ${result.setupFailure ? "Incomplete" : result.passed === true ? "Passed" : "Failed"}`, "",
    "| Invariant | Result | Detail | Layer |", "| --- | --- | --- | --- |",
    ...(Array.isArray(result.invariants) ? result.invariants.slice(0, 100) : []).map(
      item => `| ${safeName(item.name)} | ${item.passed === true ? "Passed" : "Failed"} | ${safeDetail(item.detail)} | ${layers.has(item.layer) ? item.layer : ""} |`),
    "", ...links.map(url => `- [Signed-out proof receipt](${url})`)].join("\n");
  const params = { ...context.repo, issue_number: context.issue.number };
  const existing = await github.paginate(github.rest.issues.listComments, params);
  const own = existing.find(row => row.user?.login === "github-actions[bot]" && row.body?.startsWith(marker));
  if (own) await github.rest.issues.updateComment({ ...context.repo, comment_id: own.id, body });
  else await github.rest.issues.createComment({ ...params, body });
}
