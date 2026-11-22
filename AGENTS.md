# Agent guide — LetterDock

## Project boundaries

- Browser-only React + Vite + TypeScript app. PGlite persists to IndexedDB; no backend or hosted database.
- Excel is untrusted input; escape spreadsheet values inserted into HTML. Do not put user data in source control or deployment artifacts.
- Generate one vector PDF per record. Preserve mixed Latin/Devanagari font fallback and selectable text; test Marathi/Hindi PDFs visually.
- UI strings live in `src/locales/en.json`, `mr.json`, and `hi.json`. Update all three together.
- Templates are persisted in PGlite. When changing template fields, migrate existing IndexedDB data with `ADD COLUMN IF NOT EXISTS` and preserve old defaults.
- GitHub Pages uses `HashRouter` and `VITE_BASE_PATH`; don't hardcode asset paths to `/`.
- Run `npm run verify` after changes. Test with `VITE_BASE_PATH=/LetterDock/ npm run build` before changing deployment behavior.

## Project-local agent skills

See [docs/AGENT_SKILLS.md](docs/AGENT_SKILLS.md). Curated third-party skills are in `.agents/skills/<name>/SKILL.md` and are **developer guidance only**—not app features or runtime dependencies. Read a skill when relevant; do not execute its scripts automatically. Ask before a full security audit or pen test.
