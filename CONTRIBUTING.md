# Contributing to LetterDock

1. Open an issue describing the bug or proposal before a large change. Do not include real employee spreadsheets, phone numbers, signature images or generated PDFs.
2. Branch from `main`, make focused commits (for example `fix(pdf): preserve Devanagari text`), and include a test for behavior changes.
3. Update English, Marathi and Hindi labels together. Keep existing PGlite data compatible: use idempotent migrations; never rename the IndexedDB directory without an explicit migration. Keep old backup format readers.
4. Run `npm ci`, `VITE_BASE_PATH=/LetterDock/ npm run verify`, install Chromium with `npx playwright install chromium`, then run `npm run test:browser`. Review a mobile viewport, a desktop viewport, and a generated PDF when the change touches those flows.
5. Document user-visible changes under `## [Unreleased]` in `CHANGELOG.md`. Version changes/tags follow [the release guide](docs/RELEASING.md).

The Vite dev and preview servers bind to `localhost` by default and validate request hosts, including rejecting literal IP-address Host values. For an intentional remote workspace preview, bind explicitly with `npm run dev -- --host 0.0.0.0` or `npm run preview -- --host 0.0.0.0`; `.e2b.app` hosts are allowlisted, and other trusted proxy hosts can be added with comma-separated `ADDITIONAL_ALLOWED_HOSTS`. Binding to `0.0.0.0` exposes the server on all network interfaces, so use it only in a controlled workspace/network. Connect through `localhost` locally or the configured proxy hostname remotely; do not use `allowedHosts: true`.

The application runs locally. A successful browser share action is **not** proof of WhatsApp delivery; avoid claims of automatic sending. Never commit secrets or personal browser data. Third-party fonts/icons retain their original licenses. The application code is licensed under GNU GPL version 3 only (GPL-3.0-only); see [LICENSE](LICENSE) and [COPYRIGHT](COPYRIGHT).
