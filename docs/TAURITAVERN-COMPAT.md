# TauriTavern compatibility notes

Last reviewed: 2026-12-01

## Verified upstream baseline

- TauriTavern 2.5.1 is the latest stable release found during this review (2026-11-30).
- TauriTavern 2.5.0 updated the SillyTavern baseline to 1.19.0 and documented the public `getContext().messageFormatter` integration point.
- TauriTavern has supported opt-in chat DOM virtualization since 2.2.0.
- The host documents `window.__TAURITAVERN__.api.chatSurface` as an experimental Project Contract, not yet a stable Public Contract. Its ownership decision must be respected; mount/remount lifecycle is not a business message event.

## Current extension strategy

1. Read canonical message content from `getContext().chat`, not from the currently mounted DOM.
2. Resolve a mounted message using its `mesid` slot. A virtualized chat may mount only a subset of the canonical chat array, so array position in `querySelectorAll('.mes')` is not a valid message index.
3. In ordinary/static message ownership mode, observe message root mount/remount and decorate only the affected mounted message roots.
4. If the host reports `chatSurface.isManagedOwnershipRequired() === true`, do not mutate message DOM. The drawer and state engine remain available; inline decoration is paused until a reviewed ChatSurface participant adapter is implemented.
5. Do not synthesize SillyTavern business events for mount/remount. Keep lifecycle observation separate from message receive/edit/delete/rebuild events.
6. Keep host APIs feature-detected and optional so upstream SillyTavern remains supported.

## Known limitations requiring real-instance verification

- The ChatSurface participant API is experimental and is intentionally not implemented by guessing its hook signatures.
- `messageFormatter` is documented by the host, but its exact hook registration signature must be validated against the shipped 2.5.1 runtime before using it for status injection.
- The exact event payloads for edit, swipe, delete and regenerate still require smoke testing in the user's installed host build.
- DOM virtualization and inline rendering need explicit validation with the user's setting enabled and disabled.

## Test matrix

| Host mode | Expected behavior |
|---|---|
| SillyTavern / static DOM | Drawer and inline status rendering |
| TauriTavern 2.5.1 / virtualization off | Drawer and inline rendering; remount observer as fallback |
| TauriTavern / managed ChatSurface ownership required | Drawer and state history work; inline rendering safely pauses |
| Chat switch / edit / swipe / delete | Rebuild from canonical chat array; verify event signatures on host |
