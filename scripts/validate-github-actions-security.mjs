import fs from "node:fs";
import path from "node:path";

const workflowDirectory = path.join(process.cwd(), ".github", "workflows");
const workflowFiles = fs.readdirSync(workflowDirectory)
  .filter((file) => file.endsWith(".yml") || file.endsWith(".yaml"))
  .sort();

const failures = [];
const requireMatch = (condition, message) => {
  if (!condition) failures.push(message);
};

requireMatch(workflowFiles.length > 0, "No GitHub Actions workflow files were found.");

for (const file of workflowFiles) {
  const fullPath = path.join(workflowDirectory, file);
  const source = fs.readFileSync(fullPath, "utf8");
  const lines = source.split(/\r?\n/);
  const label = ".github/workflows/" + file;

  requireMatch(/^permissions:\s*$/m.test(source), label + ": define explicit workflow-level permissions.");
  requireMatch(!/^permissions:\s*write-all\s*$/m.test(source), label + ": write-all permissions are prohibited.");
  requireMatch(!/^  permissions:\s*write-all\s*$/m.test(source), label + ": job-level write-all permissions are prohibited.");

  const permissionLines = lines.filter((line) => /^\s{2,}[a-z-]+:\s*write\s*$/.test(line));
  for (const permissionLine of permissionLines) {
    const permission = permissionLine.trim().split(":")[0];
    requireMatch(permission === "security-events", label + ': unexpected write permission "' + permission + '".');
  }

  const jobsIndex = lines.findIndex((line) => /^jobs:\s*$/.test(line));
  requireMatch(jobsIndex >= 0, label + ": define at least one job.");
  if (jobsIndex < 0) continue;

  const jobStarts = [];
  for (let index = jobsIndex + 1; index < lines.length; index += 1) {
    if (/^  [A-Za-z0-9_-]+:\s*$/.test(lines[index])) jobStarts.push(index);
  }

  requireMatch(jobStarts.length > 0, label + ": no jobs were detected.");
  for (let index = 0; index < jobStarts.length; index += 1) {
    const start = jobStarts[index];
    const end = jobStarts[index + 1] ?? lines.length;
    const jobName = lines[start].trim().replace(/:$/, "");
    const jobBlock = lines.slice(start, end).join("\n");
    requireMatch(
      /^\s{4}timeout-minutes:\s*\d+\s*$/m.test(jobBlock),
      label + ': job "' + jobName + '" must set timeout-minutes.'
    );
  }

  const checkoutSteps = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s{8}uses:\s*actions\/checkout@/.test(lines[index])) {
      let end = index + 1;
      while (end < lines.length && !/^\s{6}-\s/.test(lines[end])) end += 1;
      checkoutSteps.push(lines.slice(index, end).join("\n"));
    }
  }
  for (let index = 0; index < checkoutSteps.length; index += 1) {
    requireMatch(
      /^\s{10}persist-credentials:\s*false\s*$/m.test(checkoutSteps[index]),
      label + ": checkout step " + (index + 1) + " must set persist-credentials: false."
    );
  }
}

if (failures.length > 0) {
  console.error("GitHub Actions workflow security policy failed:");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}

console.log("GitHub Actions workflow security policy passed (" + workflowFiles.length + " workflows).");
