# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.1.3)

- Manifest-based extension loading.
- Regex extraction of `<status>` and per-character blocks.
- Dynamic label/value parsing and conservative state merge.
- Chat-scoped persistence using SillyTavern's native `setLocalVariable` API.
- DOM card rendering with `textContent`; status values are never interpreted as HTML.
- Transcript-based state reconstruction after message lifecycle events.
- Per-message state snapshots in the bounded history log.
- Best-effort DOM-only hiding of the source status payload.
- Persistent extension settings panel: master enable, source visibility, header, compact layout, and debug mode.

## Development install

Copy this repository folder into:

`SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD`

Reload the host and enable **Dynamic Status HUD** in the Extensions menu.

## AI output format

See [prompt-template.md](./prompt-template.md). Use one `<character id="stable-id">` block per character inside one `<status>` block.

## Current limitations / verification

- Runtime verification against the exact TauriTavern 2.5.1 build is still required.
- The host transcript is treated as the source of truth; exact event behavior should be verified in the target fork.
- Status payload hiding is DOM-only and best-effort; different Markdown sanitization or splitting behavior may require an adapter.
- Field deletion / explicit end-of-state semantics are not implemented; omitted fields continue to inherit.
- Theme editor, user editing, export/import, and history browser remain planned.
- Prompt insertion into an existing preset is manual for this MVP.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: active implementation.
- Keep work on the development branch until it is installed and tested.
