# Host integration notes

## SillyTavern group member adapter

The extension reads the documented getContext() fields groupId, groups, and characters. For the active group it finds groups[].id === groupId, then reads that group's members array. SillyTavern group member entries are character avatar filenames. The adapter matches each filename against characters[].avatar to obtain a display name; the filename itself remains the stable binding key.

In a character editor, set 酒馆成员 ID to the exact member avatar filename, including its extension (for example, ilya.png). In group chats, the HUD resolves the character avatar only when that explicit binding exists in the active group. It deliberately does not guess by name, and a binding to a member outside the active group resolves to no avatar.

In solo chats, the adapter continues to use the active character's avatar when its name matches the status character. This adapter is read-only and does not modify group membership or character cards.

The adapter is covered by unit tests against the documented context shape. It still requires a smoke test in the target TauriTavern build before release.
