# Status Payload Protocol v1

The extension reads a JSON object inside a `<status>` block. The block may appear at the end of an assistant message.

## Example

<status>
{
  "v": 1,
  "theme": "black-gold",
  "characters": [
    {
      "id": "ilya-moonshadow",
      "name": "伊莉雅·月影",
      "identity": "月神殿祭司助理",
      "thought": "希望今天也能与旅伴同行。",
      "appearance": "银白长发，深色礼裙，神情平静",
      "fields": [
        { "label": "好感", "value": "52" },
        { "label": "契约", "value": "已缔结" }
      ]
    }
  ]
}
</status>

## Rules

- `v` must be `1`.
- `characters` is an array. Every character must have a non-empty `name`.
- Use a stable `id` whenever possible. If omitted, the name is used as the identifier.
- Supported standard fields: `identity`, `thought`, `appearance`, `location`, `mood`, `relationship`.
- `fields` is extensible and accepts objects with string `label` and `value`.
- Omitted fields mean unchanged. To intentionally clear a field, send an empty string.
- The renderer treats all values as text; HTML and scripts are never executed.
- Only the latest valid payload in a message is applied.

## Legacy compatibility

The parser also recognizes the former `<div class="ihud-source">JSON</div>` envelope as a migration bridge.
