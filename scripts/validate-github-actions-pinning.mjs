import fs from "node:fs";
import path from "node:path";

const workflowDirectory = path.resolve(".github/workflows");
const failures = [];
const actionReference = /^\s*uses:\s*([^\s#]+)/gm;

for (const entry of fs.readdirSync(workflowDirectory, { withFileTypes: true })) {
  if (!entry.isFile() || !/\.(?:yml|yaml)$/i.test(entry.name)) continue;
  const file = path.join(workflowDirectory, entry.name);
  const source = fs.readFileSync(file, "utf8");
  for (const match of source.matchAll(actionReference)) {
    const reference = match[1];
    if (reference.startsWith("./")) continue;
    const version = reference.slice(reference.lastIndexOf("@") + 1);
    if (!/^[a-f0-9]{40}$/i.test(version)) {
      failures.push(\`\${path.relative(process.cwd(), file)} uses an action without an immutable 40-character commit SHA: \${reference}\`);
    }
  }
}

if (failures.length) {
  console.error("GitHub Actions supply-chain validation failed:");
  for (const failure of failures) console.error(\`- \${failure}\`);
  process.exit(1);
}

console.log("GitHub Actions supply-chain validation passed: all external actions are pinned to immutable commit SHAs.");
