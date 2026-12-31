import { readFileSync } from "node:fs";
import { receiptLinks } from "./comment.mjs";

const [file, exit] = process.argv.slice(2);
let status = ["0", "1", "2"].includes(exit) ? exit : "2";
let result;
try {
  result = JSON.parse(readFileSync(file, "utf8"));
} catch {
  status = "2";
  result = { passed: false, receipts: [] };
}
const [url] = receiptLinks(result);
if (status === "0" && !url) status = "2";
console.log(`result_file=${file}\npassed=${result.passed === true && Boolean(url)}\nreceipt_url=${url ?? ""}\nexit_code=${status}`);
