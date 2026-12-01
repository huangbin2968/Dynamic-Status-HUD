# Development Roadmap

## M0 — Foundation
- [x] Private repository and development branch
- [x] Extension manifest and module entry point
- [x] Versioned status payload parser
- [x] Persistent multi-character state store
- [x] Basic black-and-gold HUD renderer
- [x] Protocol and roadmap documentation

## M1 — State engine
- [x] Stable character IDs and alias-aware matching
- [x] Partial updates preserve omitted values
- [x] Explicit character removals
- [x] Chat-scoped storage
- [x] Rebuild state from current chat messages after edits/swipes
- [x] User edit and remove controls
- [x] Event history data model and JSON backup import/export
- [x] Preserve user overrides during message replay
- [x] Migrate original v1 local state
- [ ] Verify host event signatures and real chat switching\n- [x] Detect TauriTavern ChatSurface managed ownership and avoid unsafe direct DOM writes\n- [x] Reattach inline decorations when non-managed message nodes are mounted/remounted
- [x] History browser and manual character creation

## M2 — Interface (in progress)
- [x] Right-side tab drawer alongside chat
- [x] Persist drawer open/closed preference
- [x] Remember each character's expanded/collapsed state per chat
- [x] Manual character creation
- [x] Avatar upload, replacement, and lock
- [x] Host avatar fallback for the active matching character
- [x] Inline status rendering inside originating chat message bubbles
- [ ] Group-member avatar discovery and mobile visual QA\n- [x] Register ChatSurface Participant v1 through the manifest activation hook and render committed message content through the managed lifecycle

## M3 — Settings and data safety
- [x] Settings panel for inline rendering and automatic snapshot intervals
- [x] Three selectable synchronized themes (black-gold, moon-blue, violet)
- [ ] Additional theme customization
- [x] Full history browser
- [x] Scheduled and versioned snapshots (20 per chat)
- [x] Manual snapshot creation and restore
- [x] Import/export and restore validation

## M4 — Update system
- [ ] Stable / Beta / Alpha channels
- [ ] Update confirmation and pre-update snapshot
- [ ] Integrity checks and rollback
- [ ] Compatibility matrix

## M5 — Release
- [ ] Automated tests and host smoke tests
- [ ] Installation and user documentation
- [ ] First stable release package
