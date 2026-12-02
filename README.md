# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.1.0)

- Manifest-based extension loading.
- Regex extraction of `<status>` and per-character blocks.
- Dynamic label/value parsing.
- Conservative merge with previous character state.
- Chat-scoped persistence using SillyTavern's native `getLocalVariable` / `setLocalVariable` APIs.
- DOM card rendering with `textContent`; status values are never interpreted as HTML.
- Responsive starter CSS.
- AI output contract in [prompt-template.md](./prompt-template.md).

## Development install

Copy this repository folder into:

`SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD`

Reload the host and enable **Dynamic Status HUD** in the Extensions menu.

## AI output format

See [prompt-template.md](./prompt-template.md). Use one `<character id="stable-id">` block per character inside one `<status>` block.

## Current MVP limitations

- Runtime verification against the exact TauriTavern 2.5.1 build is still required.
- The current implementation keeps the latest merged state and appends it to the latest processed assistant message; per-message historical rendering and regeneration rollback are not implemented.
- Field deletion / explicit end-of-state semantics are not implemented.
- Settings UI, theme editor, user editing, export/import, and history browser are planned.
- Prompt insertion into an existing preset is manual for this MVP.
- Event timing and message DOM selectors must be verified in the target host.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: MVP implementation.
- Keep work on the development branch until it is installed and tested.
