# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.1.4)

- Regex status extraction, dynamic item parsing, and conservative multi-character state merging.
- Chat-scoped persistence and transcript-based reconstruction after message lifecycle events.
- Safe DOM card rendering and best-effort source payload hiding.
- Persistent settings: enable/disable, source visibility, header, compact mode, debug mode, and observer comments.
- Theme presets: gold, sakura, ocean, violet, emerald, plus custom accent color.
- Card layouts: vertical list, responsive grid, and horizontal scrolling.

## Development install

Copy this repository folder into:

`SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD`

Reload the host and enable **Dynamic Status HUD** in the Extensions menu.

## AI output format

See [prompt-template.md](./prompt-template.md). Use one `<character id="stable-id">` block per character inside one `<status>` block.

## Current limitations / verification

- Runtime verification against the exact TauriTavern 2.5.1 build is still required.
- Status payload hiding is DOM-only and best-effort; host Markdown behavior may require an adapter.
- Field deletion / explicit end-of-state semantics are not implemented; omitted fields continue to inherit.
- Per-character manual field ordering/visibility, theme import/export, and history browser remain planned.
- Prompt insertion into an existing preset is manual.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: active implementation.
- Keep work on the development branch until it is installed and tested.
