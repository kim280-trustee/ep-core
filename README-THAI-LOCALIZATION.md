# E&P Learning Thai localization foundation — implementation batch 1

This overlay adds the shared language-selection foundation for E&P Learning.

## Included
- Persistent English/Thai selection using `localStorage` (`ep-learning-language`).
- Updates the document language (`<html lang="en|th">`).
- A shared language selector on student, teacher, school-admin, calendar, notifications, marketplace, and selected parent routes.
- English and Thai dictionary entries for student, teacher, and parent navigation.
- Student, teacher, parent, and shared Learning navigation labels wired to the translation hook.
- Parent Progress page synchronizes its existing server-saved language preference with the shared language state.

## Apply
Extract this ZIP into the repository root and allow it to overwrite the included files.
It contains only the changed source files and this README; it does not contain dependencies or replace the repository.

## Important coverage limitation
This is the localization foundation and navigation integration batch, NOT the completed translation of all 51 Learning page bodies.
The 51 page components still require conversion of their user-facing text, form labels/placeholders, validation messages, empty/loading/error states, tables, dialogs, and action feedback to translation keys.
Do not treat this batch as proof that every page is already translated.

## Validation performed
- TypeScript/TSX syntax transpilation check: zero syntax diagnostics.
- Translation key presence checked in both English and Thai locale files.
- Full `npm run build` was not run because the ZIP intentionally excludes `node_modules`; dependency installation and full repository build must be run on the local workstation after applying the overlay.
