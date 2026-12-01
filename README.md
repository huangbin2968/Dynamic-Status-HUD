# 📋 Dynamic Status HUD

A modular, multi-character dynamic status HUD extension for TauriTavern / SillyTavern.

> Project status: early development (M0 — foundation)

## Goals

- Render a persistent, expandable status panel for multiple fictional characters.
- Parse structured `<status>` payloads from assistant messages without treating arbitrary HTML as trusted input.
- Preserve character state between turns and apply conservative, story-aware updates.
- Provide a black-and-gold fantasy interface with responsive layouts.
- Support both AI-authored state updates and user editing.
- Keep full history, per-character expansion preferences, and recoverable backups.
- Ship Stable, Beta, and Alpha channels with backup-before-update and rollback safeguards.

## Compatibility target

- TauriTavern 2.4.x
- SillyTavern 1.19.1 baseline

Compatibility will be verified against real host builds before a stable release.

## Development

- `main`: stable integration line
- `dev`: active development
- Release channels: Stable / Beta / Alpha

## Installation

The extension is not ready for installation yet. Installation instructions will be added after the first runnable milestone.

## Safety and data handling

- Character profiles are fictional role-play data.
- Adult-oriented features must require clearly adult fictional characters; ambiguous or underage characters are never sexualized.
- Parsed content is treated as untrusted text. The renderer must escape text and avoid executing embedded scripts or event handlers.
- Backups and history remain under the user's control.

## License

License decision pending. Until a license is added, all rights are reserved by the repository owner.
