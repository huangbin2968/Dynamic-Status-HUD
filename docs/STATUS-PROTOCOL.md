# Status Payload Protocol v1

The extension reads JSON inside a \`<status>\` block.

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
      "fields": [{ "label": "好感", "value": "52" }]
    }
  ],
  "removed": []
}
</status>
\`\`\`

## Update semantics

- \`v\` must be \`1\`; \`characters\` must be an array.
- Use stable \`id\` values. Names and \`aliases\` can change without creating duplicate cards.
- Omitted properties mean unchanged. Empty strings explicitly clear supported text fields.
- An empty \`characters\` array does not remove existing characters.
- Remove characters only by listing their stable IDs in \`removed\`.
- \`fields\` is extensible and accepts string \`label\` and \`value\` pairs.
- Text is rendered as text; HTML and scripts are never executed.
- Each chat has a separate local state namespace. The current chat is replayed from its messages so edits and swipes can be reflected.

## Legacy compatibility

The parser also recognizes the previous \`<div class="ihud-source">JSON</div>\` envelope.
