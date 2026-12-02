# 📋 Dynamic Status HUD

A modular, multi-character dynamic status HUD extension for TauriTavern / SillyTavern.

## MVP foundation (0.1.0)

- SillyTavern extension manifest and entry point.
- Regex extraction of <status> and per-character blocks.
- Dynamic label/value parsing (no fixed field catalogue).
- Conservative merge of incoming fields with prior character state.
- Chat-scoped persistence through SillyTavern native local variables.
- DOM-based card rendering with textContent; untrusted values are not interpreted as HTML.
- Responsive starter CSS.
- AI output contract in prompt-template.md.

## Compatibility

Targets SillyTavern 1.19.1 baseline and TauriTavern 2.4.x. Runtime verification is still required against actual host builds.

## Development install

Copy this repository folder into:
SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD

Reload the host and enable Dynamic Status HUD in the Extensions menu.

## AI output format

See prompt-template.md. The MVP parser accepts <status> with one or more <character id="..."> blocks and line-based fields.

## Current MVP limitations

- The renderer appends a panel to the latest assistant message; per-message snapshots and regeneration rollback are not implemented yet.
- Field deletion / explicit end-of-state semantics are not implemented yet.
- Settings UI, theme editor, user editing, export/import, and full history browser are planned follow-ups.
- Prompt insertion into an existing preset is currently manual using prompt-template.md.
- Event timing and message DOM selectors must be verified against the exact SillyTavern/TauriTavern build before stable release.

## Development

- main: stable integration line.
- dev-mvp-foundation: first MVP implementation.
- Keep experimental work on development branches until tested.
