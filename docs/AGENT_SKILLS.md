# Curated agent skills

This project includes selected, relevant skills as local **agent instruction files**, not code shipped to the website. Their inclusion does not run an audit, install an external service, or connect accounts. Review upstream content before using executable scripts. All bundled files remain attributed to their original authors and carry their original license or upstream license copy where provided.

| Installed skill | Original source | Relevant task |
| --- | --- | --- |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Visual design for the React interface; original `LICENSE.txt` (Apache-2.0). The Skillselion listing points to this same upstream skill. |
| `security-audit` | [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill/tree/main/skills/security-audit) | Focused security guidance for Excel/template/HTML/PDF input paths and Pages deployment; full audit only on explicit request; MIT. The Skillselion listing points to this upstream skill. |
| `karpathy-guidelines` | [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills/tree/main/skills/karpathy-guidelines) | Small, verifiable code changes; the skill file declares MIT (upstream repo has no root license file). |
| `emil-design-eng` | [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/emil-design-eng) | Interaction and visual polish; MIT. |
| `code-review-excellence` | [wshobson/agents](https://github.com/wshobson/agents/tree/main/plugins/developer-essentials/skills/code-review-excellence) | Code-review checklist for changes; MIT. |
| `web-design-reviewer` | [github/awesome-copilot](https://github.com/github/awesome-copilot/tree/main/skills/web-design-reviewer) | Browser-based visual and responsive QA; MIT; includes referenced checklists. |
| `unslop` | [heydamir/unslop](https://github.com/heydamir/unslop/tree/main/skills/unslop) | UI audit and product-specific design direction; CC BY 4.0. Guidance and text references only; no executable scripts installed or run. Credit: Damir Sokolovsky ([@heydamir](https://x.com/heydamir)). |
| `caveman` | [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman/tree/main/skills/caveman) | Optional concise response style, only when explicitly invoked; Apache-2.0. No proxy or CLI installed. |

Other supplied sources: [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) is designed for knowledge-work tools/connectors not used here, so it is linked rather than copied. [agentsmd/agents.md](https://github.com/agentsmd/agents.md) defines the open format used by this project's own [AGENTS.md](../AGENTS.md); its site/repository is not vendored. The two Skillselion pages are discovery listings, not additional skill sources.

**Use:** open the appropriate `.agents/skills/<name>/SKILL.md` for a task. If your agent tool requires a tool-specific skills directory, point it at `.agents/skills/` or install the desired skill from the upstream repository with that tool. Only the curated local files above are checked into this project.
