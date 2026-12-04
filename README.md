# 📋 Dynamic Status HUD

A modular, multi-character dynamic status HUD extension for TauriTavern / SillyTavern.

> Project status: 0.1.0-alpha — first installable front-end prototype. Android real-device verification is still pending.

## Current alpha features

- Expandable floating status panel with a black-and-gold fantasy theme.
- Multi-character cards: identity, thought, appearance, emotion, action, location, relationship, and custom fields.
- Mobile responsive layout with Android safe-area padding.
- Enable/disable and collapse preferences.
- State is read from the latest valid DSB_STATE marker in chat message HTML. Because state travels with assistant messages, chat rollback can restore the earlier state.
- UI preferences only are stored in localStorage; story state is not stored globally.

## Compatibility

- Target: TauriTavern front-end extension runtime and SillyTavern-compatible manifest.
- No Node.js backend, filesystem permissions, private Tauri APIs, or external dependencies.
- TauriTavern officially supports front-end extensions and its manifest-based extension loading mechanism.
- This alpha has not yet been tested on the owner's exact Android build.

## Install via Git URL

1. Open TauriTavern extension management.
2. Choose Git URL installation.
3. Paste this repository URL: https://github.com/huangbin2968/Dynamic-Status-HUD
4. Install and enable the extension.
5. Import `Dynamic-Status-Bar-Worldbook.json` from the repository as a World Info / Lorebook file.
6. Bind that worldbook to each character card you want to use it with. The entry is configured as constant (always active), so it does not depend on keywords.
7. If your client does not support importing this World Info JSON, copy the rules from PROMPT_TEMPLATE.md into the card prompt or Author's Note instead.
8. Ask the model to emit a DSB_STATE HTML comment at the end of each reply.

## State marker format

The model should output a valid JSON payload in an HTML comment:

<!-- DSB_STATE: {"updated_at":"Night 3","characters":[{"name":"Aerin","identity":"Innkeeper","thought":"Worried about the storm","appearance":"Blue apron","emotion":"Concerned","action":"Wiping the counter","location":"Inn hall","relationship":"Cautious toward the traveler","commentary":"She keeps glancing at the window.","extra":[{"label":"Inventory","value":"Brass key","icon":"🗝️"}]}]} -->

The characters field must be an array. Fields other than characters are optional. The renderer escapes all displayed values as text and does not execute embedded markup.

## Known limitations

- This is an alpha prototype, not a stable release.
- Parsing depends on the model emitting valid JSON comments and the host preserving the marker in rendered message HTML.
- The current parser reads rendered chat DOM. If TauriTavern changes message sanitization or rendering, the parser may need adaptation.
- If no valid marker is present, the panel shows an empty state.
- Real-device Android verification and chat rollback regression tests are still required.

## Project roadmap

- [x] Initial front-end runtime and manifest
- [x] Responsive fantasy status panel
- [x] Multi-character state rendering
- [x] Chat-history-based state recovery model
- [ ] Verify marker preservation in TauriTavern Android WebView
- [ ] Add robust parser fallback for sanitized message content
- [ ] Add manual state editor and history view
- [ ] Add automated tests for rollback, group chat, and swipe regeneration

## Files

- manifest.json — extension manifest
- index.js — parser and UI runtime
- style.css — responsive panel styles
- PROMPT_TEMPLATE.md — model output rules
- Dynamic-Status-Bar-Worldbook.json — reusable constant worldbook for multiple character cards
- LICENSE — MIT

## License

MIT
