import { detectHostCapabilities, getMountedMessageIndex } from "../src/host-compat.js";
import test from "node:test";
import assert from "node:assert/strict";
import { parseStatusPayload } from "../src/parser.js";
import { createStatusStore } from "../src/store.js";

const sample = { v: 1, theme: "black-gold", characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "愿月光庇佑。", fields: [{ label: "好感", value: "52" }] }] };
function memoryStorage() {
    const data = new Map();
    globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
    return data;
}
test("parses a valid status block", () => assert.deepEqual(parseStatusPayload("<status>" + JSON.stringify(sample) + "</status>"), sample));
test("ignores invalid JSON and unsupported versions", () => {
    assert.equal(parseStatusPayload("<status>{oops}</status>"), null);
    assert.equal(parseStatusPayload('<status>{"v":2,"characters":[]}</status>'), null);
});
test("supports legacy ihud-source envelope", () => assert.deepEqual(parseStatusPayload('<div class="ihud-source">' + JSON.stringify(sample) + "</div>"), sample));
test("partial updates preserve omitted fields", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "新的想法" }] });
    const character = store.getState().characters[0];
    assert.equal(character.thought, "新的想法"); assert.equal(character.fields[0].value, "52");
});
test("chat data is isolated", () => {
    memoryStorage(); const store = createStatusStore("test"); store.setChat("chat-a"); store.apply(sample);
    store.setChat("chat-b"); assert.equal(store.getState().characters.length, 0);
    store.setChat("chat-a"); assert.equal(store.getState().characters[0].name, "伊莉雅·月影");
});
test("explicit removals remove a character while omission does not", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    store.apply({ v: 1, characters: [] }); assert.equal(store.getState().characters.length, 1);
    store.apply({ v: 1, characters: [], removed: ["ilya"] }); assert.equal(store.getState().characters.length, 0);
});
test("user edits and backup restore work", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    store.updateCharacter("ilya", { thought: "用户修改" }); const backup = store.exportBackup();
    store.clear(); assert.equal(store.importBackup(backup), true);
    assert.equal(store.getState().characters[0].thought, "用户修改");
    assert.ok(store.getState().history.some(item => item.type === "backup-restored"));
});
test("rebuild replays edited messages", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    store.rebuild([{ payload: { v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "重生成后的想法" }] }, metadata: { messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].thought, "重生成后的想法");
});
test("user edits survive a chat replay", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    store.updateCharacter("ilya", { thought: "用户锁定的想法" });
    store.rebuild([{ payload: { ...sample, characters: [{ ...sample.characters[0], thought: "AI 新想法" }] }, metadata: { messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].thought, "用户锁定的想法");
});
test("user-removed characters stay hidden after replay", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    store.removeCharacter("ilya");
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    assert.equal(store.getState().characters.length, 0);
});
test("manual characters survive message replay", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.addCharacter({ id: "manual-one", name: "旅伴" });
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    assert.ok(store.getState().characters.some(item => item.id === "manual-one"));
});
test("uploaded avatar persists and stays locked against AI updates", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply(sample);
    const avatar = "data:image/png;base64,aGVsbG8=";
    store.updateCharacter("ilya", { avatar, avatarLocked: true });
    store.rebuild([{ payload: { ...sample, characters: [{ ...sample.characters[0], avatar: "https://example.com/ai.png" }] }, metadata: { messageIndex: 0 } }]);
    const character = store.getState().characters.find(item => item.id === "ilya");
    assert.equal(character.avatar, avatar);
    assert.equal(character.avatarLocked, true);
});
test("unlocked avatar can be updated by status payload", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply(sample);
    store.updateCharacter("ilya", { avatarLocked: false });
    store.rebuild([{ payload: { ...sample, characters: [{ ...sample.characters[0], avatar: "https://example.com/new.png" }] }, metadata: { messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].avatar, "https://example.com/new.png");
});

test("parser selects the latest valid status block in a message", () => {
    const first = { v: 1, characters: [{ id: "a", name: "A" }] };
    const latest = { v: 1, characters: [{ id: "b", name: "B" }] };
    const text = "<status>" + JSON.stringify(first) + "</status> narrative <status>" + JSON.stringify(latest) + "</status>";
    assert.deepEqual(parseStatusPayload(text), latest);
});

test("creates scheduled per-chat snapshots and skips duplicates before interval", () => {
    memoryStorage(); const store = createStatusStore("test"); store.setChat("chat-snapshot");
    store.apply(sample);
    assert.equal(store.createSnapshotIfDue(24), true);
    assert.equal(store.getSnapshots().length, 1);
    assert.equal(store.createSnapshotIfDue(24), false);
    assert.equal(store.getSnapshots().length, 1);
});
test("manual snapshots can be restored without crossing chat boundaries", () => {
    memoryStorage(); const store = createStatusStore("test"); store.setChat("chat-one");
    store.apply(sample); assert.equal(store.createSnapshot("manual"), true);
    const snapshot = store.getSnapshots()[0];
    store.updateCharacter("ilya", { thought: "后来修改" });
    assert.equal(store.restoreSnapshot(snapshot.id), true);
    assert.equal(store.getState().characters[0].thought, "愿月光庇佑。");
    store.setChat("chat-two");
    assert.equal(store.getSnapshots().length, 0);
});
test("snapshot retention is capped at twenty versions", () => {
    memoryStorage(); const store = createStatusStore("test"); store.setChat("chat-limit");
    for (let index = 0; index < 25; index++) {
        store.apply({ v: 1, characters: [{ id: "char", name: "角色", thought: "版本 " + index }] });
        store.createSnapshot("manual");
    }
    assert.equal(store.getSnapshots().length, 20);
});

test("backup import rejects unsupported versions without mutating current state", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    const before = store.getState().characters[0].thought;
    const backup = store.exportBackup(); backup.version = 999;
    assert.equal(store.importBackup(backup), false);
    assert.equal(store.getState().characters[0].thought, before);
});
test("backup import rejects malformed and duplicate character records", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    const malformed = store.exportBackup(); malformed.state.characters[0].name = "";
    assert.equal(store.importBackup(malformed), false);
    const duplicate = store.exportBackup(); duplicate.state.characters.push({ ...duplicate.state.characters[0] });
    assert.equal(store.importBackup(duplicate), false);
    assert.equal(store.getState().characters.length, 1);
});
test("backup import rejects oversized documents and invalid history entries", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    const oversized = store.exportBackup(); oversized.padding = "x".repeat(5_000_001);
    assert.equal(store.importBackup(oversized), false);
    const invalidHistory = store.exportBackup(); invalidHistory.state.history.push({ type: "script-injection" });
    assert.equal(store.importBackup(invalidHistory), false);
});
test("backup import sanitizes overrides and restores valid data", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    const backup = store.exportBackup();
    backup.state.userOverrides.edits = { ilya: { thought: "已验证", unexpected: "<script>bad()</script>" }, unknown: { thought: "ignored" } };
    assert.equal(store.importBackup(backup), true);
    assert.equal(store.getState().characters[0].thought, "已验证");
    assert.equal(store.getState().characters[0].unexpected, undefined);
});

test("status payload themes persist across rebuild and backup restore", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, theme: "moon-blue", characters: [{ id: "moon", name: "月影" }] });
    assert.equal(store.getState().theme, "moon-blue");
    const backup = store.exportBackup();
    store.clear();
    assert.equal(store.importBackup(backup), true);
    assert.equal(store.getState().theme, "moon-blue");
});
test("user can edit extensible custom fields and invalid fields are rejected", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    assert.equal(store.updateCharacter("ilya", { fields: [{ label: "契约", value: "已缔结" }] }), true);
    assert.deepEqual(store.getState().characters[0].fields, [{ label: "契约", value: "已缔结" }]);
    assert.equal(store.updateCharacter("ilya", { fields: [{ label: "", value: "bad" }] }), true);
    assert.deepEqual(store.getState().characters[0].fields, [{ label: "契约", value: "已缔结" }]);
});

test("renamed character keeps stable identity and matches alias-to-alias", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, characters: [{ id: "stable-1", name: "月影", aliases: ["伊莉雅"] }] });
    store.apply({ v: 1, characters: [{ id: "new-ai-id", name: "伊莉雅·月影", aliases: ["月影", "伊莉雅"] , thought: "身份更新" }] });
    assert.equal(store.getState().characters.length, 1);
    assert.equal(store.getState().characters[0].id, "stable-1");
    assert.equal(store.getState().characters[0].name, "伊莉雅·月影");
    assert.ok(store.getState().characters[0].aliases.includes("月影"));
});
test("alias intersection merges characters with different current names", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, characters: [{ id: "a", name: "旅人", aliases: ["银发少女"] }] });
    store.apply({ v: 1, characters: [{ id: "b", name: "月神使者", aliases: ["银发少女"] }] });
    assert.equal(store.getState().characters.length, 1);
    assert.equal(store.getState().characters[0].id, "a");
});

test("ambiguous shared alias does not merge two existing characters", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, characters: [
        { id: "a", name: "角色甲", aliases: ["殿下"] },
        { id: "b", name: "角色乙", aliases: ["殿下"] }
    ] });
    store.apply({ v: 1, characters: [{ id: "c", name: "神秘来客", aliases: ["殿下"] }] });
    const characters = store.getState().characters;
    assert.equal(characters.length, 3);
    assert.deepEqual(characters.map(item => item.id), ["a", "b", "c"]);
});
test("stable ID takes precedence over a conflicting alias match", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, characters: [
        { id: "stable-a", name: "角色甲", aliases: ["同一个称号"] },
        { id: "stable-b", name: "角色乙", aliases: ["另一个称号"] }
    ] });
    store.apply({ v: 1, characters: [{ id: "stable-b", name: "角色乙新名", aliases: ["同一个称号"] }] });
    const characters = store.getState().characters;
    assert.equal(characters.length, 2);
    assert.equal(characters.find(item => item.id === "stable-b").name, "角色乙新名");
});


test("user can rename a character without changing its stable ID", () => {
 memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
 assert.equal(store.updateCharacter("ilya", { name: "伊莉雅·月影", identity: "月神殿祭司助理" }), true);
 assert.equal(store.getState().characters[0].id, "ilya");
 assert.equal(store.getState().characters[0].name, "伊莉雅·月影");
 store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
 assert.equal(store.getState().characters[0].name, "伊莉雅·月影");
});
test("custom fields survive backup export and import", () => {
 memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
 store.updateCharacter("ilya", { fields: [{ label: "契约", value: "月之誓约" }] });
 const backup = store.exportBackup(); store.clear();
 assert.equal(store.importBackup(backup), true);
 assert.deepEqual(store.getState().characters[0].fields, [{ label: "契约", value: "月之誓约" }]);
});


test("host member binding survives replay, backup and restore", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    assert.equal(store.updateCharacter("ilya", { hostMemberId: "group-member-42" }), true);
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].hostMemberId, "group-member-42");
    const backup = store.exportBackup(); store.clear();
    assert.equal(store.importBackup(backup), true);
    assert.equal(store.getState().characters[0].hostMemberId, "group-member-42");
});
test("host member binding rejects oversized identifiers", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    store.updateCharacter("ilya", { hostMemberId: "x".repeat(257) });
    assert.equal(store.getState().characters[0].hostMemberId, undefined);
});


import { getActiveGroupMembers, resolveBoundGroupAvatar } from '../src/host-adapter.js';
test('group adapter resolves the active group member by avatar filename', () => {
 const context = { groupId: 'g1', groups: [{ id: 'g1', members: ['ilya.png', 'other.webp'] }], characters: [{ avatar: 'ilya.png', name: '伊莉雅' }] };
 assert.deepEqual(getActiveGroupMembers(context), [{ id: 'ilya.png', avatar: 'ilya.png', name: '伊莉雅', avatarUrl: '/characters/ilya.png' }, { id: 'other.webp', avatar: 'other.webp', name: 'other.webp', avatarUrl: '/characters/other.webp' }]);
});
test('group avatar requires an explicit binding in the active group', () => {
 const context = { groupId: 'g', groups: [{ id: 'g', members: ['ilya.png'] }], characters: [] };
 assert.equal(resolveBoundGroupAvatar({ name: '伊莉雅' }, context), null);
 assert.equal(resolveBoundGroupAvatar({ hostMemberId: 'ilya.png' }, context), '/characters/ilya.png');
 assert.equal(resolveBoundGroupAvatar({ hostMemberId: 'missing.png' }, context), null);
});
test('group adapter never resolves members from another group', () => {
 const context = { groupId: 'active', groups: [{ id: 'active', members: ['a.png'] }, { id: 'other', members: ['b.png'] }] };
 assert.deepEqual(getActiveGroupMembers(context).map(item => item.id), ['a.png']);
});


test("group adapter safely returns no choices outside group chats", async () => {
 const { getActiveGroupMembers } = await import("../src/host-adapter.js");
 assert.deepEqual(getActiveGroupMembers({ characterId: 0, characters: [{ name: "Solo", avatar: "solo.png" }] }), []);
});
test("group adapter ignores malformed member entries and encodes avatar URL", async () => {
 const { getActiveGroupMembers } = await import("../src/host-adapter.js");
 const members = getActiveGroupMembers({ groupId: "g", groups: [{ id: "g", members: ["space name.png", null, 42, ""] }], characters: [] });
 assert.equal(members.length, 1);
 assert.equal(members[0].avatarUrl, "/characters/space%20name.png");
});


import { getGroupBindingStatus } from "../src/host-adapter.js";
test("group binding health reports unbound, bound, missing and duplicate states", () => {
    const context = { groupId: "g", groups: [{ id: "g", members: ["ilya.png"] }], characters: [{ avatar: "ilya.png", name: "伊莉雅" }] };
    const character = { id: "a", name: "伊莉雅" };
    assert.equal(getGroupBindingStatus(character, [character], context).state, "unbound");
    assert.equal(getGroupBindingStatus({ ...character, hostMemberId: "ilya.png" }, [character], context).state, "bound");
    assert.equal(getGroupBindingStatus({ ...character, hostMemberId: "gone.png" }, [character], context).state, "missing");
    const duplicate = { id: "b", hostMemberId: "ilya.png" };
    assert.equal(getGroupBindingStatus({ ...character, hostMemberId: "ilya.png" }, [character, duplicate], context).state, "conflict");
    assert.equal(getGroupBindingStatus(character, [character], {}), null);
});


test("user-owned group member binding survives backup import and AI replay", () => {
    memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
    store.updateCharacter("ilya", { hostMemberId: "group-member-42" });
    const backup = store.exportBackup(); store.clear();
    assert.equal(store.importBackup(backup), true);
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", hostMemberId: "ai-overwrite.png" }] });
    assert.equal(store.getState().characters[0].hostMemberId, "group-member-42");
});

test("field locks preserve selected values while unlocked fields continue updating", () => {
 memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
 const original = store.getState().characters[0];
 store.setFieldLock("ilya", "appearance", true);
 store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", appearance: "AI新形象", thought: "新的想法" }] });
 const updated = store.getState().characters[0];
 assert.equal(updated.appearance, original.appearance);
 assert.equal(updated.thought, "新的想法");
 store.setFieldLock("ilya", "appearance", false);
 store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", appearance: "解锁后的新形象" }] });
 assert.equal(store.getState().characters[0].appearance, "解锁后的新形象");
});
test("field locks survive backup export and import", () => {
 memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
 store.setFieldLock("ilya", "thought", true);
 const backup = store.exportBackup(); store.clear();
 assert.equal(store.importBackup(backup), true);
 store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "AI覆盖尝试" }] });
 assert.equal(store.getState().characters[0].thought, sample.characters[0].thought);
});
test("renaming a character through user edit preserves stable ID and replay override", () => {
 memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
 assert.equal(store.updateCharacter("ilya", { name: "月神使者" }), true);
 store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
 assert.equal(store.getState().characters[0].id, "ilya");
 assert.equal(store.getState().characters[0].name, "月神使者");
});

test("bulk field locking and unlocking applies to every supported field", () => {
 memoryStorage(); const store = createStatusStore("test"); store.apply(sample);
 assert.equal(store.setAllFieldLocks("ilya", true), true);
 const locks = store.getState().userOverrides.locks.ilya;
 for (const key of ["name","identity","thought","appearance","location","mood","relationship","fields","avatar","hostMemberId"]) assert.equal(locks[key], true);
 store.apply({ v: 1, characters: [{ id: "ilya", name: "AI改名", thought: "AI新想法", appearance: "AI新形象" }] });
 assert.equal(store.getState().characters[0].name, sample.characters[0].name);
 assert.equal(store.getState().characters[0].thought, sample.characters[0].thought);
 assert.equal(store.setAllFieldLocks("ilya", false), true);
 store.apply({ v: 1, characters: [{ id: "ilya", name: "解锁后的名字", thought: "解锁后的想法" }] });
 assert.equal(store.getState().characters[0].name, "解锁后的名字");
});
test("bulk lock operation safely rejects unknown characters", () => {
 memoryStorage(); const store = createStatusStore("test");
 assert.equal(store.setAllFieldLocks("missing", true), false);
});


test("rebuild removes status introduced only by a deleted message", () => {
    memoryStorage(); const store = createStatusStore("test");
    const first = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "初始想法" }] };
    const second = { v: 1, characters: [
        { id: "ilya", name: "伊莉雅", thought: "后来想法" },
        { id: "lilith", name: "莉莉丝", thought: "新登场" }
    ] };
    store.rebuild([
        { payload: first, metadata: { messageId: "m1", messageIndex: 0 } },
        { payload: second, metadata: { messageId: "m2", messageIndex: 1 } }
    ]);
    assert.equal(store.getState().characters.length, 2);
    store.rebuild([{ payload: first, metadata: { messageId: "m1", messageIndex: 0 } }]);
    const state = store.getState();
    assert.equal(state.characters.length, 1);
    assert.equal(state.characters[0].id, "ilya");
    assert.equal(state.characters[0].thought, "初始想法");
    assert.equal(state.history.some(item => item.messageId === "m2"), false);
});

test("rebuild uses regenerated message payload instead of stale prior state", () => {
    memoryStorage(); const store = createStatusStore("test");
    const original = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "旧回复" }] };
    const regenerated = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "重新生成的新回复" }] };
    store.rebuild([{ payload: original, metadata: { messageId: "m1", messageIndex: 0 } }]);
    store.rebuild([{ payload: regenerated, metadata: { messageId: "m1", messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].thought, "重新生成的新回复");
    assert.equal(store.getState().history.filter(item => item.messageId === "m1").length, 1);
});

test("rebuild preserves user edits and field locks while removing deleted AI events", () => {
    memoryStorage(); const store = createStatusStore("test");
    const first = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "AI想法" }] };
    const later = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "后续AI想法" }] };
    store.rebuild([{ payload: first, metadata: { messageId: "m1", messageIndex: 0 } }]);
    store.updateCharacter("ilya", { thought: "用户指定想法" });
    store.setFieldLock("ilya", "thought", true);
    store.rebuild([
        { payload: first, metadata: { messageId: "m1", messageIndex: 0 } },
        { payload: later, metadata: { messageId: "m2", messageIndex: 1 } }
    ]);
    assert.equal(store.getState().characters[0].thought, "用户指定想法");
    store.rebuild([{ payload: first, metadata: { messageId: "m1", messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].thought, "用户指定想法");
    assert.equal(store.getState().history.some(item => item.messageId === "m2"), false);
});


test("status history records added, changed and removed character fields per message", () => {
    memoryStorage(); const store = createStatusStore("test");
    const first = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "初始想法" }] };
    const second = { v: 1, characters: [
        { id: "ilya", name: "伊莉雅", thought: "更新后的想法", mood: "开心" },
        { id: "lilith", name: "莉莉丝" }
    ] };
    store.rebuild([
        { payload: first, metadata: { messageId: "m1", messageIndex: 0 } },
        { payload: second, metadata: { messageId: "m2", messageIndex: 1 } }
    ]);
    const event = store.getState().history.find(item => item.type === "status-update" && item.messageId === "m2");
    assert.ok(event);
    assert.ok(event.changes.some(change => change.characterId === "ilya" && change.kind === "updated" && change.fields.includes("thought") && change.fields.includes("mood")));
    assert.ok(event.changes.some(change => change.characterId === "lilith" && change.kind === "added"));
});

test("status history records character removal after message deletion replay", () => {
    memoryStorage(); const store = createStatusStore("test");
    const first = { v: 1, characters: [{ id: "ilya", name: "伊莉雅" }] };
    const second = { v: 1, characters: [{ id: "ilya", name: "伊莉雅" }, { id: "lilith", name: "莉莉丝" }] };
    store.rebuild([
        { payload: first, metadata: { messageId: "m1", messageIndex: 0 } },
        { payload: second, metadata: { messageId: "m2", messageIndex: 1 } }
    ]);
    store.rebuild([{ payload: first, metadata: { messageId: "m1", messageIndex: 0 } }]);
    const events = store.getState().history.filter(item => item.type === "status-reconciled");
    assert.ok(events.some(item => item.changes.some(change => change.characterId === "lilith" && change.kind === "removed")));
});

test("status change details survive backup export and import", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.rebuild([{ payload: { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "想法" }] }, metadata: { messageId: "m1", messageIndex: 0 } }]);
    const backup = store.exportBackup(); store.clear();
    assert.equal(store.importBackup(backup), true);
    const event = store.getState().history.find(item => item.type === "status-update");
    assert.ok(event);
    assert.ok(Array.isArray(event.changes));
    assert.equal(event.changes[0].kind, "added");
});

test("rebuild does not add duplicate reconciliation records when state is unchanged", () => {
    memoryStorage(); const store = createStatusStore("test");
    const payload = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "保持不变" }] };
    const entries = [{ payload, metadata: { messageId: "m1", messageIndex: 0 } }];
    store.rebuild(entries);
    const count = store.getState().history.filter(item => item.type === "status-reconciled").length;
    store.rebuild(entries);
    assert.equal(store.getState().history.filter(item => item.type === "status-reconciled").length, count);
});

test("custom fields can be locked individually without freezing other fields", () => {
    memoryStorage(); const store = createStatusStore("test");
    const initial = { v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "原想法", fields: [
        { label: "好感度", value: "50" }, { label: "体力", value: "80" }
    ] }] };
    store.apply(initial);
    assert.equal(store.setFieldLock("ilya", "field:好感度", true), true);
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "新想法", fields: [
        { label: "好感度", value: "99" }, { label: "体力", value: "40" }
    ] }] });
    const character = store.getState().characters[0];
    assert.equal(character.fields.find(field => field.label === "好感度").value, "50");
    assert.equal(character.fields.find(field => field.label === "体力").value, "40");
    assert.equal(character.thought, "新想法");
});

test("status history stores before and after values for changed fields", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "雨中等待" }] }, { messageId: "m1", messageIndex: 0 });
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "露出笑容" }] }, { messageId: "m2", messageIndex: 1 });
    const event = store.getState().history.find(item => item.type === "status-update" && item.messageId === "m2");
    const diff = event.changes[0].fieldChanges.find(item => item.key === "thought");
    assert.equal(diff.before, "雨中等待");
    assert.equal(diff.after, "露出笑容");
});

test("processing the same message ID twice replaces its history event", () => {
    memoryStorage(); const store = createStatusStore("test");
    const metadata = { messageId: "host-message-42", messageIndex: 4 };
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "第一次处理" }] }, metadata);
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "宿主重复触发后的内容" }] }, metadata);
    const events = store.getState().history.filter(item => item.type === "status-update" && item.messageId === "host-message-42");
    assert.equal(events.length, 1);
    assert.equal(store.getState().characters[0].thought, "宿主重复触发后的内容");
    assert.equal(events[0].changes[0].fieldChanges.find(item => item.key === "thought").after, "宿主重复触发后的内容");
});

test("messages without stable IDs retain independent history events", () => {
    memoryStorage(); const store = createStatusStore("test");
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "第一条" }] }, { messageIndex: 0 });
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅", thought: "第二条" }] }, { messageIndex: 1 });
    assert.equal(store.getState().history.filter(item => item.type === "status-update").length, 2);
});

test("mounted chat message index uses the host mesid slot, not array position", () => {
    const node = { getAttribute: name => name === "mesid" ? "17" : null, dataset: {} };
    assert.equal(getMountedMessageIndex(node, 30), 17);
    assert.equal(getMountedMessageIndex(node, 10), null);
});

test("mounted chat message index accepts dataset fallback and rejects malformed values", () => {
    assert.equal(getMountedMessageIndex({ getAttribute: () => null, dataset: { mesid: "3" } }, 4), 3);
    assert.equal(getMountedMessageIndex({ getAttribute: () => null, dataset: { mesid: "3x" } }, 4), null);
    assert.equal(getMountedMessageIndex({ getAttribute: () => null, dataset: {} }, 4), null);
});

test("host capability detection safely reports optional TauriTavern ChatSurface ownership", () => {
    assert.equal(detectHostCapabilities({}, {}).managedChatSurface, false);
    const host = { __TAURITAVERN__: { abiVersion: 2, api: { chatSurface: { isManagedOwnershipRequired: () => true } } } };
    const caps = detectHostCapabilities({}, host);
    assert.equal(caps.isTauriTavern, true);
    assert.equal(caps.abiVersion, 2);
    assert.equal(caps.managedChatSurface, true);
});

test("host capability detection tolerates missing or throwing experimental APIs", () => {
    const host = { __TAURITAVERN__: { api: { chatSurface: { isManagedOwnershipRequired: () => { throw new Error("not ready"); } } } } };
    assert.equal(detectHostCapabilities({}, host).managedChatSurface, true);
});


import { isRelevantChatMutation } from "../src/host-compat.js";
test("virtualized chat observer detects message content and mesid changes", () => {
    const message = { nodeType: 1, matches: selector => selector === ".mes", closest: () => null, querySelector: () => null };
    const child = { nodeType: 1, matches: () => false, closest: selector => selector === ".mes" ? message : null, querySelector: () => null };
    assert.equal(isRelevantChatMutation({ type: "attributes", attributeName: "mesid", target: message }), true);
    assert.equal(isRelevantChatMutation({ type: "childList", target: child, addedNodes: [], removedNodes: [] }), true);
    assert.equal(isRelevantChatMutation({ type: "childList", target: { closest: () => null }, addedNodes: [message], removedNodes: [] }), true);
    assert.equal(isRelevantChatMutation({ type: "childList", target: { closest: () => null }, addedNodes: [], removedNodes: [] }), false);
});

import { createChatSurfaceParticipant } from "../src/chat-surface.js";
test("ChatSurface participant decorates committed message content using canonical mesid", () => {
    const calls = [];
    const participant = createChatSurfaceParticipant({
        getPayload: mesid => ({ v: 1, characters: [{ name: "角色" }], mesid }),
        getSettings: () => ({ inlineEnabled: true, theme: "moon-blue" }),
        render: (...args) => calls.push(args)
    });
    const content = { querySelectorAll: () => [] };
    participant.didCommitContent({ mesid: 12, content });
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], content);
    assert.equal(calls[0][1].mesid, 12);
    assert.equal(calls[0][2], "moon-blue");
});
test("ChatSurface participant removes stale inline status when disabled or payload absent", () => {
    let enabled = false;
    let removed = 0;
    const content = { querySelectorAll: () => [{ remove: () => removed++ }] };
    const participant = createChatSurfaceParticipant({
        getPayload: () => null,
        getSettings: () => ({ inlineEnabled: enabled }),
        render: () => assert.fail("render must not run without enabled payload")
    });
    participant.didCommitContent({ mesid: 0, content });
    assert.equal(removed, 1);
    enabled = true;
    participant.didCommitContent({ mesid: 0, content });
    assert.equal(removed, 2);
});
