# Contributing to LetterDock

1. Open an issue describing the bug or proposal before a large change. Do not include real employee spreadsheets, phone numbers, signature images or generated PDFs.
2. Branch from `main`, make focused commits (for example `fix(pdf): preserve Devanagari text`), and include a test for behavior changes.
3. Update English, Marathi and Hindi labels together. Keep existing PGlite data compatible: use idempotent migrations; never rename the IndexedDB directory without an explicit migration. Keep old backup format readers.
4. Run `npm ci`, `VITE_BASE_PATH=/LetterDock/ npm run verify`, install Chromium with `npx playwright install chromium`, then run `npm run test:browser`. Review a mobile viewport, a desktop viewport, and a generated PDF when the change touches those flows.
5. Document user-visible changes under `## [Unreleased]` in `CHANGELOG.md`. Version changes/tags follow [the release guide](docs/RELEASING.md).

The application runs locally. A successful browser share action is **not** proof of WhatsApp delivery; avoid claims of automatic sending. Never commit secrets or personal browser data. Third-party fonts/icons retain their original licenses. The application code is licensed under GNU GPL version 3 only (GPL-3.0-only); see [LICENSE](LICENSE) and [COPYRIGHT](COPYRIGHT).
