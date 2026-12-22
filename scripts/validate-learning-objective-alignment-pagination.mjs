import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const repository = await readFile("src/features/learning-content/repositories/learning-content.repository.ts", "utf8");
const method = repository.match(/async listAlignments[\\s\\S]*?\\n  },/)?.[0] ?? "";

assert.ok(method.length > 0, "The learning content repository must implement objective-alignment reads.");
assert.match(method, /const pageSize = 1000/, "Objective alignments must be read in bounded pages.");
assert.match(method, /for \\(let from = 0; ; from \\+= pageSize\\)/, "Objective alignment reads must continue through every page.");
assert.match(method, /\\.order\\("sequence_no"\\)[\\s\\S]*?\\.order\\("id"\\)[\\s\\S]*?\\.range\\(from, from \\+ pageSize - 1\\)/, "Pagination must use a stable sequence/id order and an explicit range.");
assert.match(method, /if \\(objectiveId\\) q = q\\.eq\\("objective_id", objectiveId\\)/, "The objective filter must be applied to every page.");
assert.match(method, /if \\(curriculumId\\) q = q\\.eq\\("curriculum_id", curriculumId\\)/, "The curriculum filter must be applied to every page.");
assert.match(method, /if \\(gradeLevelId\\) q = q\\.eq\\("grade_level_id", gradeLevelId\\)/, "The grade filter must be applied to every page.");
assert.match(method, /rows\\.push\\(\\.\\.\\.page\\)/, "Every returned page must be accumulated.");
assert.match(method, /if \\(page\\.length < pageSize\\) break/, "Pagination must stop only after the final short page.");
assert.match(method, /return rows\\.map\\(mapAlignment\\)/, "All accumulated rows must be mapped before returning.");

process.stdout.write("PASS: objective-alignment reads are deterministic, filtered and complete beyond the 1,000-row PostgREST page limit.\\n");
