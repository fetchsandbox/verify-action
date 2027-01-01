import { readFileSync } from "node:fs";
import { receiptLinks } from "./comment.mjs";

const [file, exit, mode] = process.argv.slice(2);
let status = ["0", "1", "2"].includes(exit) ? exit : "2";
let result;
try {
  result = JSON.parse(readFileSync(file, "utf8"));
} catch {
  status = "2";
  result = { passed: false, receipts: [] };
}
const [url] = receiptLinks(result);
const localAgentGate = mode === "agent-gate" && result.localAgentGate === true &&
  Array.isArray(result.receipts) && result.receipts.length === 0;
if (status === "0" && !url && !localAgentGate) status = "2";
console.log(`result_file=${file}\npassed=${result.passed === true && (Boolean(url) || localAgentGate)}\nreceipt_url=${url ?? ""}\nexit_code=${status}`);
