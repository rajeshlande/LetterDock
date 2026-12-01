# Release and changelog maintenance

Use semantic versioning (`MAJOR.MINOR.PATCH`) while pre-1.0: patch for fixes, minor for backwards-compatible features/UI updates, and an explicit migration plan for breaking changes. The repository's `package.json` and `package-lock.json` versions must match.

1. During development, record meaningful user-visible changes in `CHANGELOG.md` under `## [Unreleased]` using **Added**, **Changed**, **Fixed**, **Security** or **Removed**. Do not rewrite historical entries.
2. Before release, verify PGlite migration and old `lettera-workspace` backup import, update all EN/MR/HI strings, and run `VITE_BASE_PATH=/LetterDock/ npm run verify`. Install Playwright Chromium with `npx playwright install chromium`, then run `npm run test:browser`; this builds/serves the production app at the Pages path and covers browser flows, spreadsheet limits, and offline PDF generation. Check a generated PDF visually after PDF/font changes.
3. Choose a version, update `package.json` and `package-lock.json`, move Unreleased notes to `## [x.y.z] - YYYY-MM-DD`, leave a fresh empty Unreleased section, commit (`chore(release): vX.Y.Z`), and create an annotated tag `git tag -a vX.Y.Z -m 'LetterDock X.Y.Z'`.
4. Refresh `LetterDock.bundle` (`git bundle create LetterDock.bundle --all`) and the source ZIP from tracked files. Verify using `git bundle verify` and `unzip -t`.
5. Push `main` and the tag to the configured `origin`; the GitHub Actions Pages workflow builds from `main`. Check the Actions logs and published URL. Never claim a deployment until the workflow succeeds.

The current release is `v0.7.0`. The old PGlite database name is deliberately retained for local data continuity; changes to its storage key require a separate migration and restoration plan.
