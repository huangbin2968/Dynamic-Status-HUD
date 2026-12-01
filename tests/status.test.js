import test from "node:test";
import assert from "node:assert/strict";
import { parseStatusPayload } from "../src/parser.js";
import { createStatusStore } from "../src/store.js";

const sample = {
    v: 1,
    theme: "black-gold",
    characters: [{
        id: "ilya",
        name: "伊莉雅·月影",
        thought: "愿月光庇佑。",
        fields: [{ label: "好感", value: "52" }]
    }]
};

test("parses a valid status block", () => {
    const message = "正文内容\n<status>" + JSON.stringify(sample) + "</status>";
    assert.deepEqual(parseStatusPayload(message), sample);
});

test("ignores invalid JSON and unsupported protocol versions", () => {
    assert.equal(parseStatusPayload("<status>{oops}</status>"), null);
    assert.equal(parseStatusPayload('<status>{"v":2,"characters":[]}</status>'), null);
});

test("supports the legacy ihud-source envelope", () => {
    const message = '<div class="ihud-source">' + JSON.stringify(sample) + "</div>";
    assert.deepEqual(parseStatusPayload(message), sample);
});

test("preserves omitted fields during partial updates", () => {
    const data = new Map();
    globalThis.localStorage = {
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value)
    };
    const store = createStatusStore("dsh-test");
    store.apply(sample);
    store.apply({ v: 1, characters: [{ id: "ilya", name: "伊莉雅·月影", thought: "新的想法" }] });
    const character = store.getState().characters[0];
    assert.equal(character.thought, "新的想法");
    assert.equal(character.fields[0].value, "52");
});