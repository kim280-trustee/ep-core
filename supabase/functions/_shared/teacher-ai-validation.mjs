const STUDENT_IDENTIFIER_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/i,
  /(?:\\+?66|0)[\\s().-]?(?:[0-9][\\s().-]?){8,9}/,
  /\\b[0-9](?:[\\s-]?[0-9]){12}\\b/,
  /\\b(?:student|learner|school|national)\\s*(?:id|number|no\\.?|name)\\s*[:#-]?\\s*[A-Z0-9ก-๙._ -]{2,}\\b/i,
  /(?:รหัสนักเรียน|เลขประจำตัวนักเรียน|รหัสโรงเรียน|เลขประจำตัวประชาชน)\\s*[:：#-]?\\s*[A-Z0-9ก-๙ -]{2,}/i,
  /(?:ชื่อนักเรียน|ชื่อผู้เรียน|ชื่อ-นามสกุล)\\s*[:：-]?\\s*[ก-๙A-Z][ก-๙A-Z .'-]{1,}/i,
];

export function validateMarkingFeedback({ format, studentResponse, markingCriteria, maxMarks }) {
  if (format !== "marking_feedback") return null;
  if (typeof studentResponse !== "string" || !studentResponse.trim() ||
      !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 100) {
    return "Enter an anonymized learner response and a whole-number maximum mark from 1 to 100.";
  }
  const combinedText = `${studentResponse}\n${typeof markingCriteria === "string" ? markingCriteria : ""}`;
  if (STUDENT_IDENTIFIER_PATTERNS.some((pattern) => pattern.test(combinedText))) {
    return "Remove names, email addresses, phone numbers and student identifiers from the response and criteria before requesting AI marking feedback.";
  }
  return null;
}

export function extractTeacherAiOutput(provider, result) {
  if (provider === "cloudflare") {
    const content = result?.choices?.[0]?.message?.content;
    return typeof content === "string" ? content.trim() : "";
  }
  if (provider === "openai") {
    if (!Array.isArray(result?.output)) return "";
    return result.output
      .filter((item) => item?.type === "message" && Array.isArray(item.content))
      .flatMap((item) => item.content)
      .filter((item) => item?.type === "output_text" && typeof item.text === "string")
      .map((item) => item.text)
      .join("\n")
      .trim();
  }
  return "";
}
