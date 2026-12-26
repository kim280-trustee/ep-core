const STUDENT_IDENTIFIER_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/i,
  /(?:\\+?66|0)[ -]?(?:[0-9][ -]?){8,9}/,
  /\\b[0-9](?:[ -]?[0-9]){12}\\b/,
  /\\b(?:student|school|national)\\s*(?:id|number|no\\.?)\\s*[:#-]?\\s*[A-Z0-9-]{3,}\\b/i,
];

export function validateMarkingFeedback({ format, studentResponse, markingCriteria, maxMarks }) {
  if (format !== "marking_feedback") return null;
  if (!studentResponse || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 100) {
    return "Choose a supported material type, language and difficulty.";
  }
  if (STUDENT_IDENTIFIER_PATTERNS.some((pattern) => pattern.test(`${studentResponse}\\n${markingCriteria ?? ""}`))) {
    return "Remove names, email addresses, phone numbers and student identifiers from the response before requesting AI marking feedback.";
  }
  return null;
}
