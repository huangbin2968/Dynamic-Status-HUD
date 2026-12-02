# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.1.7)

- Regex status extraction, dynamic item parsing, and conservative multi-character state merging.
- Chat-scoped persistence and transcript-based reconstruction after message lifecycle events.
- Safe DOM card rendering and best-effort source payload hiding.
- Persistent settings: enable/disable, source visibility, header, compact mode, debug mode, and observer comments.
- Theme presets: gold, sakura, ocean, violet, emerald, plus custom accent color.
- Card layouts: vertical list, responsive grid, and horizontal scrolling.
- Per-character controls: hide/show cards, display-name aliases, individual accent colors, field visibility, and manual field ordering.
- Field categories (identity, appearance, location, action, emotion, thought, relationship, other) are attached during parsing.
- Explicit field deletion via `删除字段：字段A、字段B` or `字段名：!delete`; stable character IDs support aliases and identity changes.
- Per-message change tracking: added, updated, and removed fields are summarized and highlighted.
- Character presence state: `角色状态：暂时离场` marks a character as away without deleting their card; `角色状态：在场` marks their return.

## Development install

Copy this repository folder into:

`SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD`

Reload the host and enable **Dynamic Status HUD** in the Extensions menu.

## AI output format

See [prompt-template.md](./prompt-template.md). Use one `<character id="stable-id">` block per character inside one `<status>` block. Keep IDs permanent across aliases and name changes.

## Current limitations / verification

- Runtime verification against the exact TauriTavern 2.5.1 build is still required.
- Status payload hiding is DOM-only and best-effort; host Markdown behavior may require an adapter.
- Explicit field deletion is supported; omitted fields continue to inherit. Character identity continuity depends on the AI keeping the same stable `id`.
- Change summaries are reconstructed from visible transcript messages and are not yet a long-term audit log.
- Theme import/export and history browser remain planned.
- Prompt insertion into an existing preset is manual.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: active implementation.
- Keep work on the development branch until it is installed and tested.
