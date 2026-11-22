# LetterDock

**Local-first Excel-to-PDF letter workspace.** Import a spreadsheet, customise an English, Marathi or Hindi template, and create a separate selectable-text PDF for every row. The installable PWA works offline after its first successful load; records stay in the browser through PGlite/IndexedDB. [Live deployment target](https://rajeshlande.github.io/LetterDock/) · [Changelog](CHANGELOG.md).

> **Deployment status:** This source tree includes a GitHub Actions Pages workflow. The public site appears only after `main` is pushed to [rajeshlande/LetterDock](https://github.com/rajeshlande/LetterDock), Pages is set to **GitHub Actions**, and the workflow succeeds. This README does not imply that a push/deployment has happened.

## Features

- Individual A4/Letter vector PDFs with selectable Unicode text; embedded Noto fonts and optional per-template Tiro Devanagari fonts.
- `.xlsx`, `.xls` and `.csv` imports; reusable EN/MR/HI letter templates with Excel `{{Column}}` placeholders, `{{today}}` and `{{company_name}}`.
- Rich-text editor, letterhead/logo, multiple placed signature images, live per-row preview and filename patterns.
- Batch generation, row search/status filters, download/ZIP/print/history, and a phone-friendly six-destination navigation.
- WhatsApp sharing via the device share sheet when supported; otherwise download the PDF and open a chat with a prefilled message. **The fallback requires manual PDF attachment.** Its local “sent” status is a user note, **not** a delivery receipt.
- Full local JSON backup/restore (templates, settings, rows, signatures, PDFs, statuses) with integrity checking and Replace/Merge options. Keep the backup private: it is not encrypted.

## Requirements and quick start

Node.js **22** and npm are used in GitHub Actions. A modern browser with IndexedDB is required; HTTPS or localhost is needed for PWA installation and device sharing. WhatsApp chat opening needs an internet connection and WhatsApp.

```bash
npm ci
npm run dev
```

Open the address Vite prints (normally `http://localhost:5173`). For a production-style test using this repository's exact GitHub Pages path:

```bash
VITE_BASE_PATH=/LetterDock/ npm run build
VITE_BASE_PATH=/LetterDock/ npm run preview -- --host 0.0.0.0
# Open http://localhost:4173/LetterDock/#/
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start local development server |
| `npm run build` | Type-check and build the static PWA |
| `npm run preview` | Serve the built site |
| `npm run lint` | Run oxlint (some pre-existing warnings remain) |
| `npm run test:db` | Verify old-template database migration |
| `npm run verify` | Lint, database test and production build |

Browser smoke tests need an already running Pages-style preview on port 4173: `node tests/controls-browser.mjs`, `node tests/whatsapp-browser.mjs`, and `node tests/backup-browser.mjs`. For a different preview port, set `TEST_ORIGIN=http://127.0.0.1:4174`.

## Typical workflow

1. **Upload Excel** with column headers on the first row, or load the six-record demo. Review before saving.
2. **Edit a template** and insert column placeholders. Choose language, font, page layout, filename pattern and a WhatsApp message/phone column. Place optional signatures where needed.
3. **Generate** unfinished rows, or deliberately regenerate an individual/all existing PDFs after changing templates. Download each PDF or the ZIP.
4. **Share** a generated record: review the merged message and recipient. A device share sheet may carry the PDF and message, but cannot preselect the Excel recipient and may discard the text. Alternatively, download the PDF and open the addressed WhatsApp chat; attach the PDF yourself. Nothing is sent automatically. Mark a local follow-up status manually.
5. **Back up** from Settings before moving browsers/devices, reinstalling or clearing site data. On the destination, choose the JSON and confirm **Replace** or **Merge**. Imported IDs/settings win in a merge; existing local-only entries are retained. The file format is versioned and SHA-256 checked, but the checksum is **not** an authenticity or encryption mechanism. Files over 250 MB are refused by the importer.

**Recommended batch size:** under 100 records. PDF generation and backup/restore happen in browser memory; large batches/files need adequate device RAM and storage. PDF text extraction may list Devanagari matras out of visual order despite correctly shaped selectable text—visually inspect important PDFs.

## Privacy, persistence and compatibility

LetterDock is static and has **no backend**. PGlite stores personal spreadsheet data, templates, assets and PDFs in IndexedDB **on this browser origin**. Clearing site data, switching browsers/profiles/origins or uninstalling may remove it; export backups regularly. Installing the PWA does not provide sync. The first online visit precaches app code, PDF/Excel tools, PGlite and fonts (~28 MB); wait for completion before going offline. Offline generation works, but WhatsApp does not.

The IndexedDB directory identifier remains `idb://lettera-bulk-db` **intentionally** so existing users of the previous branding retain their data on the same origin. New backups use `letterdock-workspace` v1, and Restore still accepts valid `lettera-workspace` v1 exports from older versions. Rebranding does not move data between distinct browser origins; use Settings backup/restore for migration.

WhatsApp sharing uses the browser Web Share API or `wa.me`, not the Business API. A resolved share-sheet request only means the OS accepted the handoff. The app cannot verify delivery, reading, attachment retention or the chosen recipient. Ten-digit fallback numbers default to country code `91`; otherwise include an international country code. Verify the chat and attachment before pressing Send.

## GitHub Pages deployment — `rajeshlande/LetterDock`

The workflow in [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) checks out `main`, runs lint and the database test, builds with `VITE_BASE_PATH=/LetterDock/`, and deploys `dist`. Hash routing keeps routes working on static Pages. PRs run verification but do not deploy.

**Recommended: push from the Git bundle in the source ZIP** (it contains the full local history and release tag):

```bash
# From the extracted ZIP's parent folder, where LetterDock.bundle is located:
git clone LetterDock.bundle LetterDock
cd LetterDock
git remote set-url origin https://github.com/rajeshlande/LetterDock.git
git push -u origin main
git push origin v0.7.0
```

If working in the original project checkout instead, use `git remote add origin https://github.com/rajeshlande/LetterDock.git` (or `git remote set-url origin ...` if it exists), then the two `git push` commands above. Authenticate with your GitHub account when Git asks. Do **not** force-push over unrelated remote history; if the repository is no longer empty, fetch and reconcile first.

In the repository's **Settings → Pages**, choose **Build and deployment → Source: GitHub Actions**. Confirm the **Deploy to GitHub Pages** workflow finishes successfully at `https://github.com/rajeshlande/LetterDock/actions`; then open **https://rajeshlande.github.io/LetterDock/**. GitHub Actions cannot publish until the repo has the workflow on `main` and Pages is configured. No secrets are needed for Pages itself.

## Development and releases

- Architecture: React + TypeScript + Vite + Tailwind; PGlite/IndexedDB persistence; TipTap editor; pdfmake PDFs; Workbox PWA. All UI labels should be updated together in `src/locales/{en,mr,hi}.json`.
- Source map: `src/pages/` workflows, `src/db/` schema/migrations, `src/lib/` merging/PDF/backup, `src/components/` UI. Tests are under `tests/`.
- [Contributing](CONTRIBUTING.md) describes verification and compatibility requirements. [Release guide](docs/RELEASING.md) defines semantic versioning, changelog entries, tags and bundle updates. [AGENTS.md](AGENTS.md) contains project-specific agent guidance. The [Unslop UI audit](docs/UNSLOP_AUDIT.md) documents a scoped design review, the approved direction and the focused fixes applied afterward.
- Fonts and their OFL notices are under `licenses/fonts/`. The WhatsApp logo's source and trademark notes are in [icon credits](docs/ICON_CREDITS.md); other UI icons use Lucide.
- **Code license:** no project-wide license is declared. Do not assume rights beyond those granted separately for bundled third-party assets.
