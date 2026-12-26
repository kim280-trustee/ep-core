const STUDENT_IDENTIFIER_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+?66|0)[ -]?(?:[0-9][ -]?){8,9}/,
  /\b[0-9](?:[ -]?[0-9]){12}\b/,
  /\b(?:student|school|national)\s*(?:id|number|no\.?)\s*[:#-]?\s*[A-Z0-9-]{3,}\b/i,
];

export function validateMarkingFeedback({ format, studentResponse, markingCriteria, maxMarks }) {
  if (format !== "marking_feedback") return null;
  if (!studentResponse || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 100) {
    return "Choose a supported material type, language and difficulty.";
  }
  if (STUDENT_IDENTIFIER_PATTERNS.some((pattern) => pattern.test(`${studentResponse}\n${markingCriteria ?? ""}`))) {
    return "Remove names, email addresses, phone numbers and student identifiers from the response before requesting AI marking feedback.";
  }
  return null;
}
export function extractTeacherAiOutput(provider, result) {
  if (provider === "cloudflare") {
    return typeof result?.choices?.[0]?.message?.content === "string"
      ? result.choices[0].message.content.trim()
      : "";
  }
  if (provider === "openai") {
    return Array.isArray(result?.output)
      ? result.output
          .filter((item) => item?.type === "message")
          .flatMap((item) => item.content ?? [])
          .filter((item) => item?.type === "output_text")
          .map((item) => typeof item.text === "string" ? item.text : "")
          .join("\n")
          .trim()
      : "";
  }
  return "";
}
