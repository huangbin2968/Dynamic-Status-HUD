# TauriTavern compatibility notes

Last reviewed: 2026-12-01

## User-confirmed target environment

- Application: TauriTavern 2.5.1
- Compatibility baseline: SillyTavern 1.19.1
- Git channel: stable
- User-reported host revision: main (9e19cdfae304)
- Author: Darkatse

This is the primary real-instance smoke-test target for the extension. The host version and baseline above were confirmed from the user's installed application information; they are not inferred from the extension repository.

## Upstream integration considerations

- TauriTavern 2.5.0 updated its SillyTavern compatibility baseline and documented the public `getContext().messageFormatter` integration point.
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

- The ChatSurface Participant v1 contract is implemented through the manifest activation hook; it still requires a real-instance smoke test on TauriTavern 2.5.1.
- `messageFormatter` is documented by the host, but its exact hook registration signature must be validated against the shipped 2.5.1 runtime before using it for status injection.
- The exact event payloads for edit, swipe, delete and regenerate still require smoke testing in the user's installed host build.
- DOM virtualization and inline rendering need explicit validation with the user's setting enabled and disabled.
- The extension subscribes to standard message receive/send/chat-change events plus optional update/edit events. Their availability and payload timing still require smoke testing.

## Required smoke-test matrix

| Test | Expected result |
|---|---|
| Install/load extension on TauriTavern 2.5.1 stable | No import errors or uncaught initialization errors |
| Open a normal one-to-one chat | Drawer loads and chat-scoped state is correct |
| Open a group chat | Member binding resolves only against current group members |
| Switch between two chats | State and history remain isolated |
| Receive a message containing a valid status block | Correct message and character state update once |
| Edit a message containing a status block | Rebuilt state reflects edited content |
| Swipe/regenerate a message | Old swipe state is not retained; new content is reflected |
| Delete a message containing a status block | State is rebuilt without the deleted update |
| Enable chat virtualization and scroll | Inline status decorations attach to the correct mounted message |
| Disable virtualization | Inline rendering remains correct |
| Host reports managed ChatSurface ownership | Drawer/state engine remain available; unsafe inline DOM mutation is paused |
| Reload the application | Settings, snapshots, and character overrides persist |

## Release gate

Do not label the extension TauriTavern 2.5.1 compatible until the required smoke tests above have been performed on the user's installed stable build. Automated Node tests alone do not verify host integration.
