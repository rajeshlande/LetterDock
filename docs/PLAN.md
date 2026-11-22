# Bulk Letter Generator — Implementation Plan

## 1. Overview
A client-side web app for generating **one PDF per Excel row** in bulk. Predefined
letter text with `{{placeholder}}` values populated from each spreadsheet row.
Generic templates, individually editable in-app, individual PDFs per record,
<100 rows per batch, single user, fully in-browser (no backend server).
**Trilingual: English (en), Marathi (mr), Hindi (hi)** — one language per template,
and the app UI itself switchable between all three.

## 2. Recommended stack (and why)
| Layer | Choice | Why |
|---|---|---|
| Framework | **React 18 + Vite + TypeScript** | Fast dev, ideal for pure client-side PGlite app |
| UI | **Tailwind CSS + shadcn/ui** | Polished, accessible components out of the box |
| Routing | react-router-dom | Standard SPA routing |
| Database | **PGlite** (`@electric-sql/pglite`) persisted to **IndexedDB** | Real Postgres in the browser: JSONB, queries, migrations — satisfies the PGlite requirement |
| ORM | **drizzle-orm** (PGlite driver) | Type-safe schema + migrations, tiny overhead |
| Excel parsing | **SheetJS `xlsx`** | De-facto standard for .xlsx/.xls/.csv |
| Template editor | **TipTap** (rich text → HTML) with placeholder tokens | WYSIWYG editing of letter body; buttons insert `{{column_name}}` tokens |
| PDF rendering | **pdfmake** + **html-to-pdfmake** with embedded **Noto Serif/Sans Devanagari** (OFL) | Vector, selectable text in all 3 scripts; Devanagari requires bundled TTFs (default Roboto has no Devanagari glyphs) |
| UI i18n | **i18next + react-i18next** | Language switcher (EN / मराठी / हिन्दी), persisted in PGlite settings table; UI strings externalized to `en/mr/hi.json` |
| Downloads | Individual `<a download>` per record (+ optional **JSZip** "Download all") | Matches individual-PDFs requirement |
| Validation | zod | Validate row data against expected placeholders |
| State | zustand (light) | App/session state without Redux boilerplate |

> PDF approach note: template HTML from TipTap → `html-to-pdfmake` → `pdfmake`,
> embedding Noto Devanagari TTFs (e.g. Noto Serif Devanagari + Noto Sans Devanagari)
> alongside Roboto for Latin. **Risk:** Devanagari conjunct/ligature shaping via
> pdfkit/fontkit is the weak point — Milestone 5 includes an early shaping test
> (क + ष → क्ष, ज्ञ, त्र, vowel signs मात्रा, digits) before the rest of the pipeline
> is built. If shaping breaks, we switch PDF output to browser print-to-PDF
> (`window.print()` + `@page`, still vector) as the fallback — flagging now so
> expectations are set.
> Every template carries a `language` field (en / mr / hi) used to select the
> font set + letterhead variant; one language per template, multiple templates per language.

## 3. Data model (PGlite / Postgres)
```sql
templates      (id uuid pk, name text, is_default bool, language text default 'en',  -- 'en' | 'mr' | 'hi'
                page_size text default 'A4',
                margins jsonb, header_html text, footer_html text, body_html text,
                placeholders jsonb, created_at, updated_at)
batches        (id uuid pk, filename text, uploaded_at timestamptz,
                row_count int, sheet_name text, status text)
records        (id uuid pk, batch_id fk, row_number int,
                data jsonb,           -- raw Excel row: { "Name": "...", ... }
                status text,          -- pending | generated | failed
                error text, generated_at timestamptz)
generated_pdfs (id uuid pk, record_id fk, filename text,
                pdf_bytes bytea,      -- <100 small letters, fine for PGlite
                generated_at timestamptz)
```
Migrations via drizzle-kit; seeded with one default "Welcome Letter"-style generic template.

## 4. App pages / flow
1. **Dashboard** — recent batches, template count, total letters generated; quick actions.
2. **Upload Excel** — drag & drop `.xlsx/.xls/.csv` → pick sheet → preview parsed rows in a table → column auto-detected → creates batch.
3. **Columns** — detected columns shown; choose which is used for PDF filename (e.g. `{{Name}}_letter.pdf`).
4. **Templates** — list; "New template"; editor page:
   - TipTap rich-text editor (bold, alignment, tables, images/logo via URL or upload→data URI)
   - Page setup (A4/Letter, margins, header/footer with logo + page number)
   - Placeholder palette = detected Excel columns + `{{today}}` (auto date) — click to insert
   - **Live preview** rendered with a sample row (first row of latest batch, or manual sample data)
   - "Save" / "Set as default"
5. **Generate** — pick batch + template → per-record list with status → "Generate all" with progress bar → each row shows preview / download / regenerate.
6. **Records / History** — filterable table of all generated letters (batch, template, date); bulk select → individual downloads or ZIP; reprint.
7. **Settings** — company letterhead (logo, address block), default filename pattern.

## 5. Internationalization
- **UI strings**: `locales/en.json`, `locales/mr.json`, `locales/hi.json`; language
  switcher in top bar; choice persisted in a `settings` table (key='ui_language') in PGlite.
- **Letter content**: each template stores `language`; the editor shows a script
  hint and the PDF pipeline picks the matching font family for that template.
  Input/Excel columns may contain Devanagari — TipTap editor fonts: 'Noto Serif Devanagari'
  with Latin fallback.
- Devanagari digits/dates: merge layer supports `{{today}}` formatted per locale
  (en: 22 November 2026 · hi: २२ नवंबर २०२६ · mr: २२ नोव्हेंबर २०२६).

## 6. Generation pipeline (per record)
1. Merge: `body_html` with `{{col}}` → row values (missing key ⇒ highlighted warning, configurable: leave blank / error).
2. Compose full HTML (letterhead header + body + footer).
3. `html-to-pdfmake` → pdfmake doc definition (page size, margins, header/footer with page numbers).
4. `pdfmake.createPdf().getBlob()` → store in `generated_pdfs` (bytea) + trigger download.
5. Update record status; failures logged with message, don't abort the batch.

## 7. Project structure
```
bulk-letter-generator/
  src/
    main.tsx, App.tsx, routes.tsx, i18n.ts
    locales/      (en.json, mr.json, hi.json)
    fonts/        (NotoSerifDevanagari-*.ttf, NotoSansDevanagari-*.ttf — bundled via Vite ?url)
    db/           (pglite client, drizzle schema, migrations, seed)
    lib/          (excel.ts, merge.ts, pdf.ts, fonts.ts, zip.ts)
    store/        (zustand)
    components/   (ui/ shadcn, Layout, FileDrop, LanguageSwitcher, PlaceholderChip, PdfPreview)
    pages/        (Dashboard, Upload, Templates, TemplateEditor, Generate, History, Settings)
  drizzle/        (migration files)
  index.html, vite.config.ts, tailwind.config.ts
```
Run: `npm install && npm run dev` → `http://localhost:5173`.

## 8. Build milestones
1. Scaffold Vite + React + TS + Tailwind + shadcn; routing; layout; **i18n with EN/MR/HI switcher**.
2. PGlite + drizzle schema (incl. `language` on templates + `settings` table), migrations, seed 3 default templates (one per language); verify persistence across reload.
3. Excel upload → parse (UTF-8 Devanagari safe) → preview → persist batch/records.
4. TipTap template editor (Devanagari-capable fonts) + placeholder merge + live preview per language.
5. **Devanagari shaping smoke-test first** (क्ष, ज्ञ, त्र, मात्रा signs, Marathi-specific ज/z forms) → then pdfmake pipeline → individual download + bytea storage in PGlite.
6. History/records page, regeneration, settings (letterhead per language), filename pattern.
7. Polish: error states, empty states, toasts, batch progress; optional JSZip "Download all".

## 9. What I need from you to build
- **The Excel file** (columns drive placeholders, filename pattern, and preview).
- **The predefined letter text** (even a draft — I'll wire it in as the default template).
- Optional: company logo/letterhead details, preferred PDF filename format.

## 10. Explicitly out of scope (for now)
Multi-user/auth, server deployment, >1000-row batches, email delivery of PDFs, e-signatures.
