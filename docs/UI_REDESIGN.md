# UI adaptation — Relay reference → Lettera Bulk

Reference: user-supplied light customer dashboard screenshot. Adapt its visual grammar to the letter workflow; do not copy its customer dataset or unused controls.

## Direction

- **Canvas** `#dfe4ff`: soft periwinkle field framing a floating application window.
- **Shell** `#ffffff`: inset rounded 24px desktop workspace, slim border and diffuse lavender shadow.
- **Primary ink** `#222338`, **secondary ink** `#7b8093`, **hairline** `#ebedf5`.
- **Action purple** `#604bff` and **active tint** `#efedff`; success/missing states retain meaningful green/red.
- Type: crisp sans for app chrome; existing Noto/Tiro serif fonts stay in the document editor/PDF.

## Composition

```
[lavender background]
  ┌───────────────────────────────────────────────────────────┐
  │ logo / workspace │ section name     [search] [new batch] │
  │ MAIN             ├───────────────────────────────────────┤
  │  Dashboard       │ page heading + subheading             │
  │  Upload Excel    │ 4 white stat cards / page actions     │
  │ WORKSPACE        │ rounded cards, fine rules, clean rows │
  │  Templates       │                                       │
  │  Generate        │                                       │
  │  History         │                                       │
  │ SETTINGS         │                                       │
  └───────────────────────────────────────────────────────────┘
```

Mobile: shell fills screen, top brand/search actions, horizontally scrollable navigation; no hidden route. Reuse original app content and workflows. Design choices: no decorative charts or fake notifications; top search navigates to History results. Preserve visible keyboard focus and trilingual labels; reduced-motion disables transitions.
