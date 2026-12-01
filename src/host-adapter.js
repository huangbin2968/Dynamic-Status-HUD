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
