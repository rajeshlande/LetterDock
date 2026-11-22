# Lettera Bulk — Excel → PDF letters

A single-user, browser-only bulk letter generator. Upload an Excel workbook (or try the six-row demo), choose/edit a letter template, and generate **one selectable-text PDF per row**. Supports English, Marathi, and Hindi letter templates and interface. PGlite stores templates, batches, settings, generation history, and PDFs in browser IndexedDB; no server/database setup or cloud account is required.

## Run locally

```bash
npm install
npm run dev
```

Open the URL shown by Vite (usually `http://localhost:5173`). To verify a production build, run `npm run build` and `npm run preview`.

## Workflow

1. **Upload Excel**: Choose an `.xlsx` or `.xls` file; the first row contains column names. Review the mapped records, then save the batch. The demo and sample workbook are available on this page.
2. **Templates**: Select one of three predefined letters or create a new one. Edit the text and insert `{{Column Name}}` tokens from your spreadsheet; `{{today}}` and `{{company_name}}` are built-in. Set the WhatsApp phone-number column and message template (with Excel placeholders). Pick the letter language (EN/MR/HI), A4/Letter size, margins, letterhead, page numbers, and a filename pattern. Preview merged sample data.
3. **Generate**: Select the batch and a template, preview records, then generate individual PDFs. Download each PDF separately, use the ZIP download, or tap the WhatsApp icon on a generated record.
4. **History**: Search/filter, re-download, share via WhatsApp, print, or regenerate previous records. Change company letterhead, its Left / Center / Right alignment, logo, signatures, and app language in **Settings**.

PDFs embed Unicode Devanagari fonts and switch fonts per text run for mixed-script names, dates, and addresses. Generated PDFs have vector, selectable text. PDF text extraction tools may show Devanagari matras out of order despite correct visual shaping; inspect the PDF visually for typography.

**Storage:** Data remains in this browser's IndexedDB. Clearing browser site data or using a different browser/profile removes it. Export/download important PDFs before clearing data. The Settings reset action clears generated data and re-seeds the three default templates.

**Recommended batch size:** fewer than 100 records. Generation happens in the browser; large batches may take time and consume local storage.

## WhatsApp sharing (browser-only)

Edit a template's **WhatsApp message** and choose the Excel column holding recipient numbers. The editor previews the message for a sample row; `{{Column Name}}`, `{{today}}`, and `{{company_name}}` are merged as plain text per record. Generate PDFs, then tap the WhatsApp icon in Generate or History; review/edit the merged message and recipient before acting. Historical PDFs use their recorded template, not the currently selected generation template. Old templates default to `Phone` with an empty message until configured.

- **Share PDF + message** appears when the device's Web Share API supports PDF files. Choose WhatsApp and a recipient in the device share sheet. Some WhatsApp/device combinations discard the message/caption when sharing a file: **verify both PDF and text before sending**. The Excel number cannot preselect a recipient in the share sheet.
- **Download PDF + open WhatsApp chat** works as the fallback: the saved PDF downloads and an addressed WhatsApp chat opens with the merged message prefilled. **Attach the downloaded PDF manually** and press Send yourself. Nothing is automatically attached or sent. If the row has no phone number, select a chat yourself; invalid numbers must be corrected. Ten-digit numbers are treated as Indian (`91`); other numbers should include their country code (8–15 digits total).
- Opening a WhatsApp chat requires a network connection and WhatsApp; offline PDFs can still be generated/downloaded. Browser pop-up/download permissions and WhatsApp availability affect this flow. No WhatsApp Business API, server or automatic delivery is involved.

Run `node tests/whatsapp-db.mjs` for existing-database migration coverage; for the browser smoke test, run `VITE_BASE_PATH=/letter/ npm run build`, serve with `VITE_BASE_PATH=/letter/ npm run preview -- --host 0.0.0.0`, then `node tests/whatsapp-browser.mjs` (port 4173). The browser test mocks the OS share sheet and WhatsApp navigation; it validates the PDF payload and fallback URL but cannot verify WhatsApp's real device behavior.

## Redesigned Generate workspace

The Generate screen now follows three visible steps (batch, template, output), shows PDF completion, and generates **only unfinished rows** with its main button. Use the per-row Regenerate action—or the confirmed Regenerate every row action after changing templates—to deliberately replace existing PDFs. The record list has status filters and row/name search; PDF and WhatsApp actions remain available on mobile and desktop. Regenerating a PDF clears its old manual WhatsApp follow-up status.

## WhatsApp follow-up status

After opening a device share sheet or the download-and-chat fallback, the record shows **Share opened · unverified**. In the WhatsApp dialog you can mark it **I sent it** or **Not sent / failed**; these are **manual local notes, not delivery receipts**. The browser cannot know whether the message was actually sent, delivered, read, or whether WhatsApp attached the PDF. The status is included in backups and appears in Generate and History. Cancelled sharing does not mark it opened.

## Full local backup and restore

Use **Settings → Backup & restore → Download full backup** before reinstalling, moving devices, clearing site data or switching browsers. The JSON file contains all templates, Excel rows, batches, local settings, logo, signatures, PDF files, history and WhatsApp follow-up notes. It is **not encrypted**; store it privately. No data is uploaded to a server.

Choose that JSON file on the destination browser. It is format- and SHA-256-integrity-checked **before any changes**, and you choose either **Replace** (wipe the current workspace and import only the backup) or **Merge** (keep local-only items; imported IDs/settings win; imported records replace their old PDFs/status too). A confirmation and acknowledgement are required. The restore runs in one PGlite transaction and flushes to browser storage before reloading. Large backups can take time and need enough browser memory/storage; import files over 250 MB are refused. Keep a separate copy of your existing workspace before replacing or merging. The backup format is versioned (`lettera-workspace`, version 1); future incompatible versions are rejected rather than silently imported.

For smoke tests, build with `VITE_BASE_PATH=/letter/ npm run build`, serve with `VITE_BASE_PATH=/letter/ npm run preview -- --host 0.0.0.0`, and run `node tests/backup-browser.mjs` and `node tests/whatsapp-browser.mjs` (port 4173). Tests use a fresh browser profile and mock the OS share sheet; they cannot verify WhatsApp delivery.

## Signature images

In **Settings → Signatures**, give an image a name and upload a PNG or JPEG (under 700 KB). In a template, put the cursor where it belongs and click the image in **Insert signatures**. Repeat or add other signatures anywhere in the letter. Live previews and generated PDFs include the actual image. Uploaded signatures are stored in PGlite in this browser, shared across templates. Removing a signature leaves its template reference unresolved; PDF generation will stop with a missing-signature error until you replace/remove that reference.

**Letterhead alignment:** Settings → Letterhead alignment controls the logo, company name, address, and contact information in both previews and newly generated PDFs. Existing saved PDFs are not modified; regenerate them to apply a new alignment.

## Optional Devanagari fonts

In **Templates → Edit → PDF font**, choose **Noto Serif Devanagari** (existing default) or **Tiro Devanagari Marathi/Hindi** for Marathi or Hindi templates. Both Tiro families include regular and italic fonts. For bold Devanagari text, the PDF renderer uses Noto Serif Devanagari Bold because Tiro distributes no bold style. Latin text remains in Roboto for legibility. Fonts are packaged locally (no Google Fonts network dependency); their SIL Open Font License texts are under `licenses/fonts/`.

## GitHub Pages deployment

The repository is ready for a **project site** such as `https://<username>.github.io/letter/`:

1. Create an **empty GitHub repository** named `letter` (any name works; the workflow detects it). Do not add a GitHub-generated README or .gitignore to the remote.
2. **From this workspace's project directory** (which already has a Git commit), add your remote and push:
   ```bash
   git remote add origin https://github.com/<username>/letter.git
   git push -u origin main
   ```
   **If you downloaded the source ZIP**, its `bulk-letter-generator/` folder contains files but no `.git`. To restore the included Git history, run these commands from the extracted ZIP's parent directory instead:
   ```bash
   git clone bulk-letter-generator.bundle letter
   cd letter
   git remote set-url origin https://github.com/<username>/letter.git
   git push -u origin main
   ```
   Replace `<username>` with your GitHub username; authenticate with GitHub when prompted. Nothing has been pushed or connected on your behalf.
3. In the repository's **Settings → Pages**, choose **Build and deployment → Source: GitHub Actions**. The workflow at `.github/workflows/deploy-pages.yml` deploys on pushes to `main` and can also be started manually from Actions.
4. Open the URL shown on the workflow's deployment. The site is static; templates, records, signature images, and generated PDFs stay in the visitor's browser via PGlite/IndexedDB. They do **not** sync between browsers or devices and are **not** committed to GitHub.

The Pages build determines its own Vite base path from the repository name, including the special `<username>.github.io` root-site case. To test a project path locally: `VITE_BASE_PATH=/letter/ npm run build` then `VITE_BASE_PATH=/letter/ npm run preview`, and open `/letter/#/`. Hash routing avoids server-side route rewrites.

## Version control and agent guidance

This project has a local Git repository and a [changelog](CHANGELOG.md). No remote is set until you add one. [AGENTS.md](AGENTS.md) contains project-specific coding guidance; [docs/AGENT_SKILLS.md](docs/AGENT_SKILLS.md) lists the curated third-party agent skills and their licenses. The skills are guidance files, **not** runtime app features.

## Interface

The workspace UI is adapted from a supplied light dashboard reference: a lavender canvas, rounded white shell, grouped sidebar, compact metric cards, clean record tables, and mobile navigation. The header search filters letter history; it does not search source Excel files that have not been imported. Design notes are in [docs/UI_REDESIGN.md](docs/UI_REDESIGN.md).

## Installable PWA and offline use

On an HTTPS deployment (including GitHub Pages) or localhost, install the app from the browser's install menu or **Settings → Install app** when supported. On iOS Safari use **Share → Add to Home Screen**. The service worker precaches ~28 MB of static assets on the first online visit: app code, PGlite WASM/data, fonts, Excel/PDF libraries, and icons. Wait for the initial load/installation to finish before going offline; bandwidth and storage quota are needed. Subsequent visits and previously imported batches work offline. We tested offline creation of an individual PDF under `/letter/`.

Offline storage remains **per browser/profile and origin**: an installed PWA does not add cloud synchronization, backups, or cross-device access. Clearing site data, using private browsing, or changing the GitHub Pages origin can erase locally stored templates, signatures, records and PDFs. Export valuable PDFs before clearing browser data. App updates re-cache static assets; existing IndexedDB data is retained.

### Mobile workflow

A bottom navigation bar exposes Dashboard, Upload, Templates, Generate, History and Settings. Generate/History show full-width record cards with accessible actions on phones; desktop keeps the tables. The template editor has separate **Edit** and **Preview** tabs on narrow screens; the document preview can be swiped sideways for the full page. The workspace UI is tested at 390px width with no page-level horizontal overflow.

## Button and desktop menu styling

The supplied control-kit reference informed a consistent solid blue primary action, soft blue secondary, blue outline, white raised, red danger, amber attention and green positive styles. Buttons retain visible focus and disabled states and phone-sized touch targets. The **desktop-only** sidebar follows the second reference with a light/charcoal switch and expanded/icon-only menu; those preferences are kept in PGlite settings and included in workspace backups. Mobile retains the existing six-destination bottom navigation rather than showing the desktop menu. The WhatsApp mark is the unmodified, locally hosted SVG from the user's requested SVG Repo page; see [icon credits](docs/ICON_CREDITS.md) for licensing/trademark notes. Other controls continue to use Lucide icons.
