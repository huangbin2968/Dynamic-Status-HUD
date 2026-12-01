/** Read-only adapter for documented SillyTavern context. */
export function getActiveGroupMembers(context) {
 const groupId = context?.groupId ?? context?.group_id;
 if (groupId === undefined || groupId === null || groupId === '') return [];
 const groups = Array.isArray(context?.groups) ? context.groups : [];
 const group = groups.find(item => String(item?.id) === String(groupId));
 if (!group || !Array.isArray(group.members)) return [];
 const characters = Array.isArray(context?.characters) ? context.characters : [];
 return group.members.filter(member => typeof member === 'string' && member.length > 0).map(avatar => {
  const character = characters.find(item => item?.avatar === avatar);
  return { id: avatar, avatar, name: typeof character?.name === 'string' ? character.name : avatar, avatarUrl: '/characters/' + encodeURIComponent(avatar) };
 });
}
export function resolveBoundGroupAvatar(character, context) {
 if (!character || typeof character.hostMemberId !== 'string' || !character.hostMemberId.trim()) return null;
 const member = getActiveGroupMembers(context).find(item => item.id === character.hostMemberId.trim());
 return member?.avatarUrl || null;
}

/** Report the health of a saved group-member binding without mutating it. */
export function getGroupBindingStatus(character, characters, context) {
    const groupId = context?.groupId ?? context?.group_id;
    if (groupId === undefined || groupId === null || groupId === "") return null;
    if (!character?.hostMemberId) return { state: "unbound", label: "未绑定群聊成员" };
    const duplicates = (Array.isArray(characters) ? characters : [])
        .filter(item => item.id !== character.id && item.hostMemberId === character.hostMemberId);
    if (duplicates.length) return { state: "conflict", label: "成员绑定冲突" };
    const member = getActiveGroupMembers(context).find(item => item.id === character.hostMemberId);
    if (!member) return { state: "missing", label: "绑定成员已不在当前群聊" };
    return { state: "bound", label: "已绑定：" + member.name, member };
}
