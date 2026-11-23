# LetterDock

**Turn spreadsheet rows into individual, printable PDF letters—entirely in your browser.**

LetterDock is a local-first, installable web app for preparing English, Marathi and Hindi letters in batches. Import Excel data, design a reusable template, preview each record and export selectable-text PDFs. No account or server is needed to generate letters; the workspace is stored in the browser, so **back it up before clearing site data or changing devices**.

[How to use it](#usage) · [Run locally](#getting-started) · [Deploy to GitHub Pages](#configuration-and-deployment) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/rajeshlande/LetterDock/issues)

> **Public site:** [rajeshlande.github.io/LetterDock](https://rajeshlande.github.io/LetterDock/) is the intended deployment URL, **not a verified live demo**. To publish, push the current `main`, select **GitHub Actions** in repository Settings → Pages, and confirm the deployment workflow succeeds.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Usage](#usage)
- [Getting started](#getting-started)
- [Architecture and project structure](#architecture-and-project-structure)
- [Configuration and deployment](#configuration-and-deployment)
- [Privacy, security and limitations](#privacy-security-and-limitations)
- [Testing and contributing](#testing-and-contributing)
- [Roadmap and releases](#roadmap-and-releases)
- [License and acknowledgements](#license-and-acknowledgements)

## Overview

A typical batch starts with a spreadsheet whose first row contains column names (for example, `Name`, `Employee ID`, `Address`). LetterDock substitutes those columns into a letter template, then creates one PDF per data row. Use it to prepare employment, appointment or other repeatable letters while retaining manual control over review and sharing.

Screenshots below show **local demo data**, not a public deployment or real employee records.

| Desktop: batch, template and output | Mobile: the same workflow with bottom navigation |
| --- | --- |
| ![Generate workspace on a desktop browser with a demo batch and PDF actions](docs/images/generate-desktop.png) | ![Generate workspace on a phone-sized browser with a demo batch and bottom navigation](docs/images/generate-mobile.png) |

## Features

- **Import and personalise:** read `.xlsx`, `.xls` and `.csv` files; merge Excel `{{Column}}` values plus `{{today}}` and `{{company_name}}` into templates.
- **Write and preview:** use the rich-text editor, letterhead/logo, page layout, signature images, filename patterns and live per-record preview. Templates and interface labels support English, Marathi and Hindi.
- **Produce PDFs:** generate unfinished rows in a batch, regenerate deliberately after edits, and download individual PDFs or a ZIP. PDFs contain selectable Unicode text with embedded fonts; inspect important Devanagari PDFs visually before use.
- **Work across screens and offline:** install the PWA after its first successful online load; generate letters offline on that browser. Desktop has a collapsible light/dark sidebar; phones retain a six-destination bottom bar.
- **Track and move work:** search/filter records and use History; export a complete JSON workspace backup and restore with Replace or Merge.
- **Prepare WhatsApp sharing:** hand a generated PDF to a supported device share sheet, or download it and open an addressed chat with a prefilled message. The fallback requires **manually attaching** the PDF. Statuses are manually recorded notes, **not verified delivery receipts**.

## Usage

1. Go to **Upload Excel** and choose a spreadsheet, or load the six-record demo. Review the detected rows and save the batch.
2. In **Templates**, select or edit a letter. Insert column placeholders, choose a language/font and preview a sample row; add optional signatures or a letterhead.
3. In **Generate**, choose a batch and template, create the remaining PDFs, then inspect and download individual letters or the ZIP. Use **History** to review generated work.
4. To share, check the merged recipient and message. The share sheet may offer a PDF, but its recipient and message handling vary by device. The alternate path downloads the PDF and opens WhatsApp; **attach the file and press Send yourself**. Record a follow-up status manually.
5. From **Settings**, download a workspace backup before moving browsers/devices, reinstalling or clearing storage. On the destination, select the JSON and confirm **Replace** or **Merge**. Keep that file private.

**Practical size:** keep batches under about 100 records. PDF generation and restore run in browser memory; device RAM and storage limit larger jobs.

## Getting started

### Prerequisites

- Node.js **22** and npm (the versions used by CI).
- A modern browser with IndexedDB. For PWA installation and device sharing, use HTTPS or localhost.

```bash
git clone https://github.com/rajeshlande/LetterDock.git
cd LetterDock
npm ci
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). **No environment secrets, API key or backend** are needed. If the remote has not yet received the local documentation/UI commits, use the source bundle described under [Deployment](#configuration-and-deployment) instead of expecting those changes from `git clone`.

For a Pages-path production build:

```bash
VITE_BASE_PATH=/LetterDock/ npm run build
VITE_BASE_PATH=/LetterDock/ npm run preview
# Visit http://localhost:4173/LetterDock/#/
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and build the static PWA into `dist/` |
| `npm run preview` | Serve a production build locally |
| `npm run lint` | Run oxlint; some existing warnings remain |
| `npm run test:db` | Check database migration and persistence |
| `npm run verify` | Lint, database test and production build |

## Architecture and project structure

LetterDock is a static **React + TypeScript + Vite** app styled with **Tailwind CSS**. **PGlite** persists the workspace in IndexedDB. **TipTap** edits templates; spreadsheet parsing, **pdfmake** and **JSZip** handle import and export; **Workbox** caches PWA assets. No application server receives workbook rows or generated PDFs.

```text
src/pages/          User workflows: upload, templates, generate, history, settings
src/components/     Layout, editor and reusable interface
src/db/             PGlite schema, migrations and persistence
src/lib/            PDF generation, merging and backup/restore
src/locales/        English, Marathi and Hindi UI strings
public/             Icons and static PWA assets
tests/              Database and browser smoke tests
docs/               Design audit, release guide and attribution
.github/workflows/  Verification and GitHub Pages deployment
```

Data flow: **spreadsheet → local PGlite rows → template merge/preview → browser-generated PDFs → local history/download**. Settings can export the workspace to a portable JSON file. A backup is the way to migrate between browser origins or devices; installing the PWA is **not** sync.

## Configuration and deployment

`VITE_BASE_PATH` sets Vite's base URL. Use `/` for a root site (or the default dev server), and `/LetterDock/` for the intended GitHub Pages project site. Hash routes (`#/generate`, etc.) work on static hosting without a rewrite server. The workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds from `main`, verifies lint and the database test, sets the Pages base path, and publishes `dist/` on non-PR runs.

To publish the **latest local** commits when they are not yet on GitHub, the downloadable `LetterDock-source.zip` includes a full-history `LetterDock.bundle`. From the extracted ZIP's parent directory:

```bash
git clone LetterDock.bundle LetterDock
cd LetterDock
git remote set-url origin https://github.com/rajeshlande/LetterDock.git
git fetch origin
git log --oneline --left-right HEAD...origin/main   # inspect divergence before pushing
git push -u origin main                         # only if a fast-forward is possible
git push origin v0.7.0
```

If you already have an authenticated checkout with these commits, push its `main` instead. **Never force-push** over unrelated remote work; reconcile divergent branches first. In the GitHub repository, choose **Settings → Pages → Build and deployment → Source: GitHub Actions**. Check [Actions](https://github.com/rajeshlande/LetterDock/actions) for a successful **Verify and deploy LetterDock** run before treating the public URL as live. No Pages-specific secret is required.

## Privacy, security and limitations

- **Local storage is origin-specific.** Spreadsheet rows, templates, signatures and PDFs are stored in IndexedDB for the current browser origin. Clearing site data, changing profiles/origins or uninstalling may delete them. Export backups regularly; backups include private content and **are not encrypted**.
- **Backup integrity is not encryption or authentication.** Import verifies SHA-256 and rejects files larger than 250 MB. On Merge, imported IDs/settings win; local-only entries remain. Replace replaces the local workspace.
- **Offline is conditional.** Let the initial online load finish so the service worker caches application code, fonts, PGlite and PDF/Excel tools (around 28 MB). Offline letter generation then works; opening WhatsApp still needs connectivity.
- **WhatsApp is manual.** The app uses the browser Web Share API or `wa.me`, not the WhatsApp Business API. A successful handoff does not prove the intended recipient, attachment, delivery or read status. Ten-digit fallback numbers default to country code `91`; include an international code for other countries.
- **Data compatibility is intentional.** The IndexedDB directory remains `idb://lettera-bulk-db` to preserve existing data on the same origin. Backups use `letterdock-workspace` v1; valid older `lettera-workspace` v1 backups remain importable. Rebranding does not automatically move data to a new origin.
- **PDF quality:** Devanagari text may extract with matras in a different order than its visually correct presentation. Verify important output visually before sending or printing.

## Testing and contributing

Run `npm run verify` before a change. To run browser smoke tests, first start a Pages-path preview on port 4173 using the build/preview commands above, then run:

```bash
node tests/controls-browser.mjs
node tests/whatsapp-browser.mjs
node tests/backup-browser.mjs
# For another port: TEST_ORIGIN=http://127.0.0.1:4174 node tests/controls-browser.mjs
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for changes, test expectations and data-compatibility rules. File bugs or proposals in [GitHub Issues](https://github.com/rajeshlande/LetterDock/issues); **do not attach real spreadsheets, phone numbers, signatures, backups or PDFs**. Update all three locale files and the [changelog](CHANGELOG.md) for user-visible changes.

## Roadmap and releases

The current tagged release is **v0.7.0**. The Unslop UI follow-up and this README are subsequent local, unreleased changes until pushed and released. [CHANGELOG.md](CHANGELOG.md) records what changed; [docs/RELEASING.md](docs/RELEASING.md) describes versioning, checks, tags and bundles. Potential future improvements should be proposed in Issues rather than assumed to be scheduled; cross-device sync and verified WhatsApp delivery **do not exist** in this version.

## License and acknowledgements

**Application code has no declared project-wide license.** Public availability of the repository does not itself grant reuse rights. Third-party assets retain their own terms: bundled fonts have notices under [`licenses/fonts/`](licenses/fonts/); the WhatsApp logo's SVG Repo source and trademark caveat are in [icon credits](docs/ICON_CREDITS.md); interface icons come from [Lucide](https://lucide.dev/). The locally included [Unslop](docs/AGENT_SKILLS.md) guidance is attributed to Damir Sokolovsky under CC BY 4.0.

This README's structure was informed by [Giorgi Kobaidze's README guide](https://dev.to/georgekobaidze/15-essential-sections-every-readme-needs-give-your-project-what-it-deserves-fie) and [Best-README-Template](https://github.com/othneildrew/Best-README-Template), adapted to LetterDock's actual behaviour rather than copied as a generic template.
