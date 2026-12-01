# 📋 Dynamic Status HUD

A black-and-gold, multi-character dynamic status HUD extension for TauriTavern / SillyTavern.

> Current branch: \`dev\` · Development version: \`0.7.9\`  
> This is an development build. Host integration has not yet completed real-instance smoke testing.

## Host compatibility\n\n- Development baseline: TauriTavern 2.5.1 / SillyTavern 1.19.0.\n- Detects TauriTavern ChatSurface ownership and avoids mutating message DOM when the host requires managed projection.\n- Reattaches inline status decorations when ordinary chat message nodes are mounted or remounted.\n- See [TauriTavern compatibility notes](docs/TAURITAVERN-COMPAT.md).\n\n## Current capabilities

- Parse structured JSON status payloads from \`<status>...</status>\`.
- Maintain separate character state per chat.
- Merge partial updates without clearing omitted fields.
- Match characters by stable ID, current name, and aliases.
- Rebuild state from the active chat to follow message edits and swipes.
- Keep user edits, manual character cards, and removals as local overrides.
- Right-side tab drawer with a black-and-gold visual theme.
- Remember drawer visibility and each character card's expanded state.
- Upload, replace, lock, and clear character avatars.
- Select a current SillyTavern group member from the character editor, preview its avatar, or manually enter the member avatar filename; cards show binding health and offer recovery for missing or conflicting bindings.
- Use the host character avatar when the active roleplay character name matches.
- Browse per-chat event history in a dedicated dialog with character/type filters and text search.
- Configure inline rendering, automatic snapshot intervals, and three synchronized themes.
- Create up to 20 per-chat versioned snapshots and restore a selected snapshot.
- Import and export JSON backups with version, structure, and size validation.

## Repository layout

- \`index.js\` — host extension entry point and chat event integration
- \`manifest.json\` — extension metadata
- \`src/parser.js\` — safe status payload parser
- \`src/store.js\` — chat-scoped state, overrides, history, and backup data
- \`src/renderer.js\` — drawer and character-card UI
- \`style.css\` — responsive black-and-gold styling
- \`docs/STATUS-PROTOCOL.md\` — payload schema and update rules
- \`docs/ROADMAP.md\` — implementation roadmap
- \`tests/status.test.js\` — parser and state-engine tests

## Development

Requires Node.js 18 or later.

\`\`\`sh
npm test
\`\`\`

GitHub Actions runs the same test command on pushes and pull requests to \`main\` and \`dev\`.

## Status protocol

The AI should output a JSON payload in a \`<status>\` block. See [Status Payload Protocol](docs/STATUS-PROTOCOL.md).

## Roadmap

The next work items are inline rendering inside message bubbles, group-member avatar matching and real TauriTavern/SillyTavern compatibility testing.
