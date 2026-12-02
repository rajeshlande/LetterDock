# LetterDock

**Turn spreadsheet rows into individual, printable PDF letters—entirely in your browser.**

LetterDock is a local-first, installable web app for preparing English, Marathi and Hindi letters in batches. Import Excel data, design a reusable template, preview each record and export selectable-text PDFs. No account or server is needed to generate letters; the workspace is stored in the browser, so **back it up before clearing site data or changing devices**.

[How to use it](#usage) · [Run locally](#getting-started) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/rajeshlande/LetterDock/issues)

## Contents

- [Overview](#overview)
- [Features](#features)
- [Usage](#usage)
- [Getting started](#getting-started)
- [Architecture and project structure](#architecture-and-project-structure)
- [Privacy, security and limitations](#privacy-security-and-limitations)
- [Contributing](#contributing)
- [License and acknowledgements](#license-and-acknowledgements)

## Overview

A typical batch starts with a spreadsheet whose first row contains column names (for example, `Name`, `Employee ID`, `Address`). LetterDock substitutes those columns into a letter template, then creates one PDF per data row. Use it to prepare employment, appointment or other repeatable letters while retaining manual control over review and sharing.

Screenshots below show **local demo data**, not real employee records.

| Desktop: batch, template and output | Mobile: the same workflow with bottom navigation |
| --- | --- |
| ![Generate workspace on a desktop browser with a demo batch and PDF actions](docs/images/generate-desktop.png) | ![Generate workspace on a phone-sized browser with a demo batch and bottom navigation](docs/images/generate-mobile.png) |

## Features

- **Import and personalise:** read `.xlsx`, `.xls` and `.csv` files; merge Excel `{{Column}}` values plus `{{today}}` and `{{company_name}}` into templates.
- **Write and preview:** use the rich-text editor, letterhead/logo, page layout, signature images, filename patterns and live per-record preview. Templates and interface labels support English, Marathi and Hindi.
- **Produce PDFs:** generate unfinished rows in a batch, regenerate deliberately after edits, and download individual PDFs, one combined PDF, or a ZIP containing the separate PDFs. PDFs contain selectable Unicode text with embedded fonts; inspect important Devanagari PDFs visually before use.
- **Use Word templates:** export the current editor template as `.docx`, or upload a macro-free Word template using `{{Column name}}`, `{{today}}` and `{{company_name}}` to create one populated document per row in a ZIP. This is processed locally; input templates are limited to 20 MiB, expanded DOCX content to 64 MiB, and a generated batch to 128 MiB.
- **Work across screens and offline:** install the PWA after its first successful online load; generate letters offline on that browser. Desktop has a collapsible light/dark sidebar; phones retain bottom navigation.
- **Track and move work:** search/filter records and use History; export a complete JSON workspace backup and restore with Replace or Merge.
- **Prepare WhatsApp sharing:** hand a generated PDF to a supported device share sheet, or download it and open an addressed chat with a prefilled message. The fallback requires **manually attaching** the PDF. Statuses are manually recorded notes, **not verified delivery receipts**.

## Usage

1. Go to **Upload Excel** and choose a spreadsheet, or load the six-record demo. Review the detected rows and save the batch.
2. In **Templates**, select or edit a letter. Insert column placeholders, choose a language/font and preview a sample row; add optional signatures or a letterhead.
3. In **Generate**, choose a batch and template, create the remaining PDFs, then download individual letters, combine all generated letters into one PDF, or download a ZIP of separate PDFs. To create Word output, upload a `.docx` merge template and generate a ZIP of populated Word files for the batch. **History** offers the same combined-PDF and separate-PDF ZIP exports for the currently filtered records.
4. To share, check the merged recipient and message. The share sheet may offer a PDF, but its recipient and message handling vary by device. The alternate path downloads the PDF and opens WhatsApp; **attach the file and press Send yourself**. Record a follow-up status manually.
5. From **Settings**, download a workspace backup before moving browsers/devices, reinstalling or clearing storage. On the destination, select the JSON and confirm **Replace** or **Merge**. Keep that file private.

**Practical size:** keep batches under about 100 records. PDF generation and restore run in browser memory; device RAM and storage limit larger jobs.

## Getting started

### Prerequisites

- Node.js **22** and npm.
- A modern browser with IndexedDB. For PWA installation and device sharing, use HTTPS or localhost.

```bash
git clone https://github.com/rajeshlande/LetterDock.git
cd LetterDock
npm ci
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). **No environment secrets, API key or backend** are needed.

To build locally, run `npm run build`; to view the built app, run `npm run preview` and open the URL Vite prints.

## Architecture and project structure

LetterDock is a static **React + TypeScript + Vite** app styled with **Tailwind CSS**. **PGlite** persists the workspace in IndexedDB. **TipTap** edits templates; spreadsheet parsing, **pdfmake**, **pdf-lib**, **docx**, **Docxtemplater**, **PizZip** and **JSZip** handle local document creation and export; **Workbox** caches PWA assets. No application server receives workbook rows or generated PDFs.

```text
src/pages/          User workflows: upload, templates, generate, history, settings
src/components/     Layout, editor and reusable interface
src/db/             PGlite schema, migrations and persistence
src/lib/            PDF generation, merging and backup/restore
src/locales/        English, Marathi and Hindi UI strings
public/             Icons and static PWA assets
docs/               Design audit, release guide and attribution
```

Data flow: **spreadsheet → local PGlite rows → template merge/preview → browser-generated PDFs or DOCX files → local history/download**. DOCX merge templates are processed in memory and are not stored in the workspace. Settings can export the workspace to a portable JSON file. A backup is the way to migrate between browser origins or devices; installing the PWA is **not** sync.

## Privacy, security and limitations

- **Local storage is origin-specific.** Spreadsheet rows, templates, signatures and PDFs are stored in IndexedDB for the current browser origin. Clearing site data, changing profiles/origins or uninstalling may delete them. Export backups regularly; backups include private content and **are not encrypted**.
- **Backup integrity is not encryption or authentication.** Import verifies SHA-256, but has no backup-file size cap; very large files can consume substantial browser memory and processing time. On Merge, imported IDs/settings win; local-only entries remain. Replace replaces the local workspace.
- **Offline is conditional.** Let the initial online load finish so the service worker caches application code, fonts, PGlite and PDF/Excel tools (about 23 MiB in the current build). Offline letter generation then works; opening WhatsApp still needs connectivity.
- **WhatsApp is manual.** The app uses the browser Web Share API or `wa.me`, not the WhatsApp Business API. A successful handoff does not prove the intended recipient, attachment, delivery or read status. Ten-digit fallback numbers default to country code `91`; include an international code for other countries.
- **Data compatibility is intentional.** The IndexedDB directory remains `idb://lettera-bulk-db` to preserve existing data on the same origin. Backups use `letterdock-workspace` v1; valid older `lettera-workspace` v1 backups remain importable. Rebranding does not automatically move data to a new origin.
- **PDF quality:** A reported Hindi issue—preview looks correct but generated PDFs are garbled—remains unreproduced because the affected PDF/template has not been provided. Synthetic Noto/Tiro samples looked legible, but do not verify the reported case. Visually inspect important output before sending or printing.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for change and compatibility guidelines. File bugs or proposals in [GitHub Issues](https://github.com/rajeshlande/LetterDock/issues); **do not attach real spreadsheets, phone numbers, signatures, backups or PDFs**. Update all three locale files and the [changelog](CHANGELOG.md) for user-visible changes.

## License and acknowledgements

LetterDock's project-owned application source is licensed under **GNU GPL v3 only (GPL-3.0-only)**. See the full [LICENSE](LICENSE) and the [copyright notice](COPYRIGHT), which identifies [Zentrix Consulting](https://www.zentrixco.com/) as the copyright holder. Third-party software and assets retain their own terms: bundled fonts have notices under [`licenses/fonts/`](licenses/fonts/); the WhatsApp logo's SVG Repo source and trademark caveat are in [icon credits](docs/ICON_CREDITS.md); interface icons come from [Lucide](https://lucide.dev/). The locally included [Unslop](docs/AGENT_SKILLS.md) guidance is attributed to Damir Sokolovsky under CC BY 4.0.

This README's structure was informed by [Giorgi Kobaidze's README guide](https://dev.to/georgekobaidze/15-essential-sections-every-readme-needs-give-your-project-what-it-deserves-fie) and [Best-README-Template](https://github.com/othneildrew/Best-README-Template), adapted to LetterDock's actual behaviour rather than copied as a generic template.
