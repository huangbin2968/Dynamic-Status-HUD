# 📋 Dynamic Status HUD

A multi-character dynamic status HUD extension for SillyTavern / TauriTavern.

## MVP foundation (0.4.3)

- Multi-character status extraction, dynamic fields, conservative delta merging, and stable character IDs.
- Bounded parsing: oversized messages, excessive character blocks, fields, labels, values, and IDs are rejected or truncated safely.
- Fresh per-call regular expressions avoid shared global-regex cursor state across parses.
- Strict settings normalization for persisted preferences and imported backups, including enum, boolean, color, history-limit, and per-character override validation.
- Chat-scoped persistence and transcript reconstruction after message lifecycle events.
- Rendering work is limited to message nodes currently present in the DOM; unloaded history is handled when the host loads more messages.
- Refined responsive status cards with per-character status indicators, visual hierarchy, focus states, reduced-motion support, and compact mobile settings.
- Collapsible history and per-character settings sections reduce settings-page scrolling.
- Restored the 0.4.0 visual refinement layer and added fallback colors for browsers without `color-mix()`.
- Renderer guards tolerate incomplete historical change objects.
- Safe DOM card rendering, themes, layouts, per-character customization, status history, and JSON backup/restore.
- AI output contract: see [prompt-template.md](./prompt-template.md).

## Development install

Copy this repository folder into:

`SillyTavern/public/scripts/extensions/third-party/Dynamic-Status-HUD`

Reload the host and enable **Dynamic Status HUD** in the Extensions menu.

## Current limitations / verification

- Runtime verification against the exact TauriTavern 2.5.1 build is still required; no claim of in-app testing is made.
- Status payload hiding remains DOM-only and best-effort; host Markdown behavior may require an adapter.
- The timeline is reconstructed from the current chat transcript, not an independent audit log.
- Prompt insertion into an existing preset remains manual.
- Parser limits are deliberate safety bounds; exceptionally large status blocks may be ignored or truncated.

## Development

- `main`: stable line.
- `dev-mvp-foundation`: active implementation.
- Keep work on the development branch until it is installed and tested.
