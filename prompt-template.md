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

You may also clear one field by setting its value to !delete:

关系：!delete

Do not delete a field merely because it was not mentioned in the current reply. Only explicitly delete facts that have ended or become invalid.
