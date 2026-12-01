import test from "node:test";
import assert from "node:assert/strict";
import { parseStatusPayload } from "../src/parser.js";
import { createStatusStore } from "../src/store.js";

const sample = {
    v: 1,
    theme: "black-gold",
    characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "愿月光庇佑。", fields: [{ label: "好感", value: "52" }] }]
};

function memoryStorage() {
    const data = new Map();
    globalThis.localStorage = {
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value),
        removeItem: key => data.delete(key)
    };
    return data;
}

test("parses a valid status block", () => {
    assert.deepEqual(parseStatusPayload("<status>" + JSON.stringify(sample) + "</status>"), sample);
});

test("ignores invalid JSON and unsupported versions", () => {
    assert.equal(parseStatusPayload("<status>{oops}</status>"), null);
    assert.equal(parseStatusPayload('<status>{"v":2,"characters":[]}</status>'), null);
});

test("supports the legacy ihud-source envelope", () => {
    assert.deepEqual(parseStatusPayload('<div class="ihud-source">' + JSON.stringify(sample) + "</div>"), sample);
});

test("partial updates preserve omitted fields", () => {
    memoryStorage();
    const store = createStatusStore("test");
    store.apply(sample);
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "新的想法" }] });
    const character = store.getState().characters[0];
    assert.equal(character.thought, "新的想法");
    assert.equal(character.fields[0].value, "52");
});

test("chat data is isolated", () => {
    memoryStorage();
    const store = createStatusStore("test");
    store.setChat("chat-a");
    store.apply(sample);
    store.setChat("chat-b");
    assert.equal(store.getState().characters.length, 0);
    store.setChat("chat-a");
    assert.equal(store.getState().characters[0].name, "伊莉雅·月影");
});

test("explicit removals remove a character while partial omission does not", () => {
    memoryStorage();
    const store = createStatusStore("test");
    store.apply(sample);
    store.apply({ v: 1, characters: [] });
    assert.equal(store.getState().characters.length, 1);
    store.apply({ v: 1, characters: [], removed: ["ilya"] });
    assert.equal(store.getState().characters.length, 0);
});

test("user edits and backup restore work", () => {
    memoryStorage();
    const store = createStatusStore("test");
    store.apply(sample);
    store.updateCharacter("ilya", { thought: "用户修改" });
    const backup = store.exportBackup();
    store.clear();
    assert.equal(store.importBackup(backup), true);
    assert.equal(store.getState().characters[0].thought, "用户修改");
    assert.ok(store.getState().history.some(item => item.type === "backup-restored"));
});

test("rebuild replays current chat messages, supporting edits and swipes", () => {
    memoryStorage();
    const store = createStatusStore("test");
    store.rebuild([{ payload: sample, metadata: { messageIndex: 0 } }]);
    store.rebuild([{ payload: { v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "重生成后的想法" }] }, metadata: { messageIndex: 0 } }]);
    assert.equal(store.getState().characters[0].thought, "重生成后的想法");
});