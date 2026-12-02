# Dynamic Status HUD — AI Output Contract (MVP)

At the end of each assistant reply, append one <status> block. Do not wrap it in Markdown code fences.

Use one <character id="stable-character-id"> block per character. The id is the permanent identity key: keep it unchanged when the character changes name, uses an alias, disguises themselves, or is addressed by another person. Put the currently used name in the 姓名 field.

Example:

<status>
<character id="alice-main">
姓名：艾莉丝
身份：旅行者（当前使用的身份）
化名：银月
|想法：期待接下来的对话
|当前形象：穿着浅色连衣裙，神情放松
|情绪：好奇
|当前位置：旅馆二楼
|当前动作：坐在椅子上
|关系：与玩家保持友好
|旁观者短评：看起来她已经逐渐进入谈话节奏
</character>
</status>

## Update rules

- Create fields dynamically according to the current story; there is no fixed field list.
- Preserve previous facts when the story gives no reason to change them.
- Update only facts supported by the current story; do not invent unknown details.
- Add fields for meaningful new developments.
- Keep the character id stable even if 姓名 changes.
- Treat 姓名 as the current display name; 身份、化名、别名 and 伪装身份 are ordinary identity-related fields.
- Include each currently relevant character separately.
- Keep the status block concise and after the story text.
- Treat values as plain text, never as HTML or executable code.

## Explicit field deletion

When a previously stored fact is no longer valid and should not be inherited, use 删除字段. List exact field labels separated by 、. The control line is not displayed as a normal status field.

Example:

<status>
<character id="alice-main">
姓名：艾莉丝
删除字段：临时伪装、当前任务、旧位置
|当前形象：换上了旅行斗篷
</character>
</status>

A single field can also be cleared by setting its value to `!delete`.

## Character presence

- If a character leaves the current scene but remains part of the story, set `角色状态：暂时离场`.
- When they return, set `角色状态：在场` or `角色状态：回归`.
- Do not delete the character or their persistent facts merely because they are absent from the current scene.
- Use field deletion only for facts that have actually become invalid.

## Permanent departure

- Use `角色状态：永久退场` only when the character has permanently left the story, died, or otherwise reached a terminal exit.
- A permanent exit keeps the character card and past facts visible as an archived/ended character; it does not erase their history.
- If the story explicitly brings the character back (for example, resurrection), use `角色状态：复活` to restore active presence.
- Do not use permanent departure for ordinary scene changes or temporary absences.
