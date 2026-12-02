# Dynamic Status HUD — AI Output Contract (MVP)

At the end of each assistant reply, append one <status> block.
Do not wrap it in Markdown code fences.

Use one <character id="stable-character-id"> block per character.
Keep the ID stable across turns, including when a character uses an alias.

Example:

<status>
<character id="alice">
姓名：艾莉丝
|想法：期待接下来的对话
|当前形象：穿着浅色连衣裙，神情放松
|情绪：好奇
|当前动作：坐在椅子上
|旁观者短评：看起来她已经逐渐进入谈话节奏
</character>
</status>

Rules:
- Create fields dynamically according to the current story; there is no fixed field list.
- Preserve previous facts when the story gives no reason to change them.
- Update only facts supported by the current story.
- Add fields for meaningful new developments.
- Do not invent unknown details.
- Include each currently relevant character separately.
- Keep the status block concise and after the story text.
- Treat values as plain text, never as HTML or executable code.
