# LetterDock UI review with Unslop

**Date:** 2026-11-22  
**Scope:** local production-style `/LetterDock/` preview, 1440×900 Dashboard and Generate; 390×844 Generate; source review for shared controls and desktop/mobile navigation. Used demo data; no real employee data. No UI code was modified in this review.

**Method and credit:** reviewed `.agents/skills/unslop/SKILL.md` and `references/signs.md` / `tokens.md` from [Unslop](https://github.com/heydamir/unslop) by **Damir Sokolovsky ([@heydamir](https://x.com/heydamir))**, CC BY 4.0. The skill is design guidance; its executable scripts were **not** run. Browser screenshots were taken with Playwright against the local production build. This is an audit, not a design implementation or accessibility certification.

## Verdict

**Light-to-moderate UI slop.** The app has a coherent shell, recognizable navigation, real task data, useful actions, multilingual support, and no page-level horizontal overflow at 390px. The main remaining issues are concentrated in Generate's decorative, duplicated header and in shared text contrast/touch targets. The established user-selected blue button kit and desktop-only sidebar should be retained, not replaced wholesale.

## Findings, highest impact first

| Priority | Location / evidence | Why it matters | Focused recommendation |
| --- | --- | --- | --- |
| High | **Generate, phone:** a large dark hero contains `LETTER STUDIO / 03`, an abstract ring, a sparkle glyph, completion, and three step pills. Immediately below, the same three steps reappear as separate source/design/output cards (`src/pages/Generate.tsx`). | The actual record and Generate action are pushed down on a 390px screen; repeated instructions compete with the task. This matches Unslop's decorative hero, duplicated UI, tracked-label and sparkle signs. | Keep the functional three-step selectors but compress the phone header to a plain title + real progress (`0 / 6 PDFs`); keep one visual hierarchy, not a second row of step chips. On desktop, remove the empty ring and let the batch/template/output panels convey the workflow. |
| High | **Shared chrome and Dashboard:** muted `#979bad` “View details” on white measured **2.76:1**, `#a1a4b1` meta **2.48:1**, `#85899a` intro **3.48:1**, and blue `#3479ed` text on white **4.11:1** (`src/pages/Dashboard.tsx`, `src/index.css`). | Several small labels/links fall below the usual WCAG 4.5:1 normal-text contrast target. This is especially problematic for document metadata and navigation clues. | Raise text and link contrast while preserving the blue brand; restrict light tints to decorative surfaces and disabled states. Verify final values on every surface. These are measured source colors, not a full-site contrast audit. |
| High | **Mobile:** toast stack uses `fixed bottom-5 z-50` while bottom nav uses `z-40` (`src/components/Layout.tsx`). In the demo screenshot, “Batch saved” covered nav items. | Transient feedback obscures the next navigation step. | Offset toasts above the mobile bottom bar and safe area, or put them in a nonblocking top region; keep modal/toast layering deliberate. |
| Medium | **Generate record filters and header search:** status chips render ~30px high, and the search-submit icon's rendered clickable box measured ~17px wide on a 390px viewport. | Smaller than a comfortable mobile touch target, despite row actions being ~62px high. | Increase interactive hit areas to roughly 40–44px without making visible chips excessively large; keep keyboard focus visible. |
| Medium | **Generate and Dashboard:** uppercase letter-spaced micro-labels (`LETTER STUDIO / 03`, `STEP 01 · SOURCE`, nav `MAIN`/`WORKSPACE`) and simultaneous blue/purple/green/amber accents (`src/pages/Generate.tsx`, `src/components/Layout.tsx`, `src/pages/Dashboard.tsx`). | Multiple accents and tracked headings make the workflow feel like a dashboard template rather than a letter-making tool. The status colors themselves are meaningful and should remain. | Use sentence-case labels and one primary blue; reserve green/amber/red for semantic states. Keep the document itself—the letter or an actual record—the distinctive moment. |
| Low | **Dashboard:** repeated “View details” under four stats, with an empty recent-content panel at first use (`src/pages/Dashboard.tsx`). | Generic link copy and a large blank area reduce clarity in the zero-data state. | Give links specific names or make the full stat card's purpose explicit; offer a concise Excel-to-letter example when no records exist. Do not invent metrics. |
| Low | **Motion:** `.btn` uses `transition-all`, and desktop sidebar transitions its `width` (`src/index.css`, `src/components/Layout.tsx`). | Potentially repaints layout on low-end devices; the skill favors named color/opacity/transform transitions. | Limit button transitions to color/border/shadow and use a non-jarring sidebar state change; respect reduced motion. |

## Direction to approve before changing the UI

- **Product:** LetterDock converts Excel rows into individual, reviewable letters for people managing document batches locally.
- **Character:** calm, exact, document-minded.
- **World:** paper, ink, tables and a well-organized desk—not a generic SaaS analytics dashboard.
- **Moments:** one real letter/PDF preview and a readable per-batch progress summary; no invented charts or stock imagery.
- **Signature:** a restrained paper-edge/docked-document detail around actual letter records, used sparingly. Keep the chosen blue button system, desktop light/dark sidebar and mobile bottom navigation.

## What was checked / not checked

- **Checked:** local Pages-base build at `/LetterDock/`; Dashboard and Generate desktop, Generate phone; demo batch; source-level control styles and nav layering; 390px page overflow = **0**; browser `pageerror` count = **0** during the review. No project files were modified for UI changes.
- **Not checked:** all routes in all three languages, a full WCAG audit, real-device WhatsApp behavior, cloud Pages availability, PDF typography, screen readers, or remote user data. The audit recommendations above are proposals pending direction approval.

## Implementation follow-up (approved low → medium → high)

After this audit, the user approved **focused fixes in priority order**, without changing the product or adding an invented hero visual. Implemented in local commits:

- **Low** (`0b7b540`): specific Dashboard stat links and an empty-state action; reduced broad transitions and hover movement.
- **Medium** (`b29235e`): larger Generate filter/search touch targets, calmer step labels, neutral selector surfaces, sentence-case navigation/form labels.
- **High** (`7c206e4`, `10e7086`): compact document-led Generate header (real PDF progress, no ring or repeated step chips), improved shared action/text contrast, and mobile toasts positioned above bottom navigation. Updated the generation glyph to a document icon.

**Post-change checks:** `/LetterDock/` build and full browser smoke tests (Generate/WhatsApp/backup) passed. At 390px, page overflow remained 0 and the Generate header measured about 234px rather than the previous ~314px; mobile toast bottom measured 764px while nav top was 780.5px in a 390×844 check. Contrast of the primary blue button improved from about 4.11:1 to about 5.35:1 against white. A full WCAG audit and real-device usability study remain outside this pass.
