# Changelog

All notable project changes are tracked here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Expanded the Tiptap template editor with text styling, highlight, sub/superscript, search/replace, word and character counts, safe image insertion, expanded table controls and keyboard shortcuts; existing HTML templates, placeholders, signature insertion, preview and PDF generation are retained.
- Upload individual templates or the full template library as portable JSON packages, with imported templates saved as new copies and template HTML sanitized.
- Export/import letterhead details, embedded logo and saved signature images; imports update letterhead details and merge signatures without removing existing ones.
- Generate and History can export all selected letters as one combined PDF while retaining separate PDFs in ZIP archives; archive filenames are made unique to prevent duplicate names from overwriting entries.
- Added GNU GPL-3.0-only licensing for project-owned application code, with Zentrix Consulting identified in `COPYRIGHT`; third-party asset licensing is called out separately.
- Added an on-demand paginated PDF preview in the template editor so page breaks can be inspected using the same PDF generator used for downloads.
- Added DOCX workflows: export a configured editor template to Word, or fill a macro-free `.docx` mail-merge template locally for each batch row and download the output ZIP. Tests cover split-run placeholders and generated DOCX structure. Word import now validates ZIP expansion, package type, macros and placeholder syntax immediately on selection, and exported DOCX templates are round-trip tested as merge inputs.
- Added a production-build browser smoke runner and made the browser workflows a required GitHub Actions check before Pages deployment.
- Shared Devanagari font files between browser previews and PDF generation instead of embedding duplicate font payloads; retained install-time offline caching and added an offline Hindi/Tiro PDF smoke test.
- Split route pages into on-demand JavaScript chunks while keeping all routes precached for immediate offline availability; reduced the production entry chunk from 4.67 MB to about 338 KB.
- Capped spreadsheet imports at 1,000 data rows and 100 columns during selected-sheet parsing; ZIP uploads are preflighted against declared and actual streamed expansion (64 MiB) and 2,000 entries before XLSX parsing.
- Attributed Unslop design guidance and a scoped audit in `docs/UNSLOP_AUDIT.md`.

### Fixed
- Generate's batch/template selection grid now uses an explicit mobile-first single-column track, preventing card content from expanding beyond the content area on narrow phones and tablets.

### Changed
- Group weekly Dependabot minor/patch npm updates together and GitHub Actions updates together; npm major upgrades remain separate for focused review.
- Replaced the unpatched npm-registry SheetJS `xlsx@0.18.5` with the official `xlsx@0.20.3` tarball, vendored and integrity-locked.
- Removed the unused direct `pdfjs-dist` dev dependency and overrode Workbox's `glob` to fixed `14.0.6`; the dependency refresh also removes the vulnerable `cross-spawn` chain. Full `npm audit` now reports zero findings.
- GitHub Actions and npm dependency updates are checked weekly by Dependabot; CI defaults token scopes to none, enforces full-SHA action pins and least-privilege/main-only job permissions, and runs `npm audit`, installs the locked npm tree with lifecycle scripts disabled, checkout no longer persists credentials, and only `main` can deploy (including manual dispatch).
- Removed the 250 MiB backup-import size cap as requested; very large backups can consume substantial browser memory and processing time.
- Added a Vite dev/preview middleware guard that rejects literal-IP and unlisted Host headers while preserving localhost and configured proxy hosts; disabled CORS on both local servers and added a cross-origin regression check.
- Full-workspace restore now validates record cell objects, template enums/ranges, row/status types, signature data and timestamps, PDF base64 headers and WhatsApp state before changing the database, and restores only the validated JSON snapshot captured at validation time. Rendered PNG/JPEG/WebP data URIs must also have strict base64 and matching raster signatures. Portable template and letterhead packages now require canonical UTC export timestamps. Backup row payloads are parsed and semantically checked once per import instead of being redundantly parsed again. The template editor's paper preview now follows A4/US Letter dimensions, configured print margins, and the PDF letterhead/footer layout more closely.
- PGlite's runtime module and database engine now load on first database use, after the initial React render; the runtime and WASM/data assets remain in the install-time offline precache.
- Vite dev and preview servers now bind to localhost by default and use an explicit host allowlist; remote workspace previews require an explicit bind override and only the configured proxy domains are accepted.
- LetterDock now fills the desktop viewport; iOS/iPadOS and Android select the mobile navigation shell from platform signals, with CSS breakpoints retained as the responsive fallback.
- Redesigned the desktop sidebar with a clearer navigation hierarchy, larger targets, and the app's purple active-state palette; mobile bottom navigation remains unchanged.
- Reworked the web-app README with local demo screenshots, navigation, user workflow, architecture, setup/deployment instructions, privacy limits and project-specific credits.
- Follow-up polish in requested low → medium → high order: clearer Dashboard stat links and empty state, reduced broad motion, calmer labels and larger mobile controls.
- Generate now uses a shorter document-led header with real PDF progress rather than a decorative ring and duplicate steps; contrast improved and mobile toasts clear bottom navigation.

## [0.7.0] - 2026-11-22

### Changed
- Rebranded the UI, PWA metadata, package and documentation as LetterDock; preserved the existing IndexedDB directory to avoid losing local data.
- New backup exports use the LetterDock identifier, while older v1 backups remain importable.
- Prepared the exact `rajeshlande/LetterDock` GitHub Pages path and a verification-gated deployment workflow.

### Added
- Standardized README, contributing/release guides and documented Git-bundle push workflow.

## [0.6.0] - 2026-11-22

### Changed
- Applied a reference-inspired button system on desktop and mobile: solid, soft, outlined, raised and semantic danger/positive actions with clear focus, hover and disabled states.
- Refreshed the desktop-only sidebar with light/dark styling and an expandable icon-only mode; preserved mobile bottom navigation. Preferences persist in PGlite and are included in full-workspace backups.
- Replaced the custom WhatsApp mark with the exact locally hosted SVG Repo logo requested by the user, with source/trademark notes in `docs/ICON_CREDITS.md`.

### Verified
- `/letter/` build, desktop sidebar behaviour, 390px mobile navigation and button actions, the locally hosted icon, PDF sharing, migration and full backup/restore browser tests.

## [0.5.0] - 2026-11-22

### Changed
- Redesigned Generate with a three-step workflow, completion summary, clearer batch/template selectors, unfinished-only bulk generation, and searchable/status-filtered records.
- Regenerating a PDF clears its previous manually reported WhatsApp status.

### Added
- Manual WhatsApp follow-up status (opened, marked sent, not sent/failed) in Generate and History. This is not verified delivery.
- Settings full-workspace JSON backup with integrity validation, replace/merge restore choices, confirmations and transactional PGlite import; includes PDFs, assets and message notes.
- Browser tests covering backup export, merge/replace, generated PDFs, status, checksum failure and mobile Generate/WhatsApp workflows.

## [0.4.0] - 2026-11-22

### Added
- Per-template WhatsApp message with Excel placeholders and phone column, live per-row preview, and EN/MR/HI sharing UI.
- WhatsApp actions beside generated PDFs in Generate and History. Device file sharing offers the PDF and message when supported; a fallback downloads the PDF and opens an addressed chat with prefilled text for manual attachment.
- Migration and browser smoke tests for old templates, PDF share payload, mobile controls, and fallback URL.

### Note
- Recipient selection and message retention in WhatsApp's file share sheet vary by device. The fallback never attaches or sends a PDF automatically.

## [0.3.0] - 2026-11-22

### Added
- Installable PWA with app icon, manifest, automatic service-worker updates, and offline caching of the UI, PGlite runtime, fonts, Excel and PDF libraries.
- Install guidance and supported-browser install button in Settings.

### Changed
- Mobile navigation is now a thumb-reachable bottom bar with all six destinations.
- Generate and History use actionable record cards on phones instead of clipping table actions off-screen.
- Template editor offers Edit/Preview tabs on narrow screens and a horizontally inspectable letter preview.

### Verified
- GitHub Pages-style `/letter/` build works offline after service-worker installation, including template browsing and PDF generation from a demo batch.

## [0.2.0] - 2026-11-22

### Changed
- Redesigned the workspace around the supplied light dashboard reference: lavender canvas, rounded white shell, slim grouped sidebar, violet action accents, compact metric cards, refined tables, and responsive navigation.
- Reworked the Generate page so record actions fit in a full-width table instead of clipping in a narrow column.

### Added
- Functional header search that opens filtered letter history; trilingual labels and reduced-motion styling.

## [0.1.0] - 2026-11-22

### Added
- Browser-only React/Vite bulk letter generator with PGlite/IndexedDB, Excel upload, editable templates, per-row vector PDFs, download ZIP, and history.
- English, Marathi, and Hindi UI and letter templates with mixed-script embedded PDF fonts.
- Reusable uploaded signature images, letterhead settings, and Left/Center/Right letterhead alignment.
- Optional Tiro Devanagari Marathi and Hindi font choices for templates, with Noto Serif Devanagari remaining the default.
- Curated project-local agent skills and `AGENTS.md` developer guide.
- GitHub Pages deployment workflow with automatic repository-specific base path.
