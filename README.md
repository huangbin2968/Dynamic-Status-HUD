# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.1.2)

- Manifest-based extension loading.
- Regex extraction of `<status>` and per-character blocks.
- Dynamic label/value parsing.
- Conservative merge with previous character state.
- Chat-scoped persistence using SillyTavern's native `setLocalVariable` API.
- DOM card rendering with `textContent`; status values are never interpreted as HTML.
- Transcript-based state reconstruction after message receive, update, edit, swipe, deletion, and chat switch.
- Per-message state snapshots in the bounded history log.
- Render-layer hiding for the `<status>...</status>` source payload; the original chat message is not modified.
- Responsive starter CSS.

## Development install

Copy this repository folder into:

`SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD`

Reload the host and enable **Dynamic Status HUD** in the Extensions menu.

## AI output format

See [prompt-template.md](./prompt-template.md). Use one `<character id="stable-id">` block per character inside one `<status>` block.

## Current limitations / verification

- Runtime verification against the exact TauriTavern 2.5.1 build is still required.
- The host transcript is treated as the source of truth; state is recomputed after lifecycle events. Exact event behavior should still be verified in the target fork.
- Status payload hiding is DOM-only and best-effort: it handles preserved `<status>` elements and rendered message blocks containing the opening/closing markers. Different Markdown sanitization or splitting behavior in the target host may require an adapter.
- Field deletion / explicit end-of-state semantics are not implemented; omitted fields continue to inherit.
- Settings UI, theme editor, user editing, export/import, and history browser are planned.
- Prompt insertion into an existing preset is manual for this MVP.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: active implementation.
- Keep work on the development branch until it is installed and tested.
