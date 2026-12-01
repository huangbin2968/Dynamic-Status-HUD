# Development Roadmap

## M0 — Foundation
- [x] Private repository and development branch
- [x] Extension manifest and module entry point
- [x] Versioned status payload parser
- [x] Persistent multi-character state store
- [x] Basic black-and-gold HUD renderer
- [x] Protocol and roadmap documentation
- [ ] Host-version smoke tests

## M1 — State engine (implementation in progress)
- [x] Stable character IDs and alias-aware matching
- [x] Partial updates preserve omitted values
- [x] Explicit character removals
- [x] Chat-scoped storage
- [x] Rebuild state from current chat messages after edits/swipes
- [x] User edit and remove controls
- [x] Full event history data model
- [x] JSON backup export and import
- [x] Preserve user overrides during message replay
- [x] Migrate original v1 local state
- [ ] Verify host event signatures and real chat switching
- [ ] History browser and manual character creation

## M2 — Interface
- [ ] Tab-drawer integration alongside inline/chat display
- [ ] Per-character expansion persistence
- [ ] Avatar discovery, upload, replacement, and lock
- [ ] Responsive themes and accessibility pass

## M3 — Settings and data safety
- [ ] Settings panel
- [ ] Full history browser
- [ ] Scheduled and versioned snapshots
- [ ] Import/export and restore validation

## M4 — Update system
- [ ] Stable / Beta / Alpha channels
- [ ] Update confirmation and pre-update snapshot
- [ ] Integrity checks and rollback
- [ ] Compatibility matrix

## M5 — Release
- [ ] Automated tests and host smoke tests
- [ ] Installation and user documentation
- [ ] First stable release package
