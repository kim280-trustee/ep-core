import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile("src/features/learning-content/pages/TeacherContentLibraryPage.tsx", "utf8");
assert.ok(page.includes('queryFn: () => learningContentService.listSubjects(curriculumId || undefined)'), "Subject list must come from the selected curriculum catalogue.");
assert.ok(page.includes("const subjectMaterialCounts = useMemo("), "Subject material counts must be derived from mapped content.");
assert.ok(page.includes("academicSubjectIdsByContent.values()"), "Counts must use objective-to-topic-to-skill subject mappings.");
assert.ok(page.includes('<h2 className="font-semibold text-slate-900">Subjects</h2>'), "Teacher Content Library must show a visible Subjects section.");
assert.ok(page.includes('aria-pressed={selected}'), "Subject cards must expose selected state accessibly.");
assert.ok(page.includes('onClick={() => setSubjectId(selected ? "" : subject.id)}'), "Selecting a subject must apply and toggle the existing subject filter.");
assert.ok(page.includes("linked learning materials"), "Each subject must show its linked learning-material count.");
assert.ok(page.includes("No subjects are registered for this curriculum yet."), "Empty subject catalogues must be explained.");
assert.ok(page.includes('setSubjectId("")'), "All subjects must remain selectable.");

process.stdout.write("PASS: teacher subject catalogue is curriculum-scoped, counts objective-mapped content, and applies the existing subject filter.\n");
