# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.2.2)

- Regex status extraction, dynamic item parsing, and conservative multi-character state merging.\n- Expanded AI output contract with stable character IDs, smart delta updates, fact-boundary rules, explicit field deletion, presence semantics, multi-character examples, and a pre-output checklist.
- Chat-scoped persistence and transcript-based reconstruction after message lifecycle events.
- Safe DOM card rendering and best-effort source payload hiding.
- Persistent settings: enable/disable, source visibility, header, compact mode, debug mode, and observer comments.
- Theme presets: gold, sakura, ocean, violet, emerald, plus custom accent color.
- Card layouts: vertical list, responsive grid, and horizontal scrolling.
- Per-character controls: hide/show cards, display-name aliases, individual accent colors, field visibility, and manual field ordering.
- Field categories (identity, appearance, location, action, emotion, thought, relationship, other) are attached during parsing.
- Explicit field deletion via `删除字段：字段A、字段B` or `字段名：!delete`; stable character IDs support aliases and identity changes.
- Per-message change tracking: added, updated, and removed fields are summarized and highlighted.
- Character presence states: `角色状态：暂时离场` keeps a character card as away; `角色状态：永久退场` marks a terminal exit; `角色状态：在场` or `角色状态：复活` restores active presence.
- Full status history browser with per-character filtering, keyword search, time-range filtering, field-level old/new values, filtered summaries, and per-character JSON history export. Transcript-derived history retention remains configurable (20–500 status entries).
- Expandable character-card details show the full field set (including fields hidden from the compact card), field categories, stable ID, and presence state.
- Export/import validated JSON settings backups, including per-character display overrides; backups intentionally exclude chat content and transcript-derived history is rebuilt from the active chat.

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
- The timeline is reconstructed from the current chat transcript; it is not an independent audit log and cannot survive deletion of the source messages.

- Prompt insertion into an existing preset remains manual; add the relevant content from `prompt-template.md` to your active system/roleplay prompt.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: active implementation.
- Keep work on the development branch until it is installed and tested.
