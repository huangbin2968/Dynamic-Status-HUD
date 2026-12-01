# Status Payload Protocol v1

The extension reads a JSON object inside a \`<status>\` block.

\`\`\`xml
<status>
{
  "v": 1,
  "theme": "black-gold",
  "characters": [
    {
      "id": "ilya-moonshadow",
      "name": "伊莉雅·月影",
      "aliases": ["伊莉雅", "月影"],
      "identity": "月神殿祭司助理",
      "thought": "希望今天也能与旅伴同行。",
      "appearance": "银白长发，深色礼裙，神情平静",
      "avatar": "https://example.invalid/ilya.png",
      "fields": [{ "label": "好感", "value": "52" }]
    }
  ],
  "removed": []
}
</status>
\`\`\`

## Character fields

- \`id\` is the stable identifier. Keep it unchanged when a character changes their name, disguise, or title.
- \`name\` is the currently displayed name. \`aliases\` helps the extension match a renamed character to an existing card.
- \`identity\`, \`thought\`, \`appearance\`, \`location\`, \`mood\`, and \`relationship\` are optional text fields.
- \`fields\` is an extensible list of string \`label\` / \`value\` pairs for story-specific status.
- \`avatar\` may be an HTTPS image URL. A user-uploaded avatar takes priority while its lock is enabled.

## Update semantics

- \`v\` must be \`1\`; \`characters\` must be an array.
- Omitted properties mean unchanged. Empty strings explicitly clear supported text fields.
- An empty \`characters\` array does not remove existing characters.
- Remove characters only by listing their stable IDs in \`removed\`.
- Text is rendered as text; HTML and scripts are never executed.
- Each chat has a separate local state namespace. Current chat messages are replayed after edits/swipes.
- User edits, manually created cards, and user-removed card choices are retained as local overrides.

## Legacy compatibility

The parser also recognizes the previous \`<div class="ihud-source">JSON</div>\` envelope.


## Identity continuity and aliases

Character identity is matched by stable ID, current name, and alias overlap. When an existing character is renamed or receives a new AI-generated ID, the store preserves the original stable ID and retains the previous name as an alias. This reduces duplicate cards when a character uses a disguise, pseudonym, title, or changes their displayed name. Alias matching should only be used for names that are unambiguous within the current chat; users can correct collisions by editing the character record.
