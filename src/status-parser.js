const STATUS_BLOCK_RE = /<status(?:\s[^>]*)?>([\s\S]*?)<\/status>/gi;
const CHARACTER_BLOCK_RE = /<character(?:\s+([^>]*))?>([\s\S]*?)<\/character>/gi;
const FIELD_RE = /^\s*[|｜]?\s*([^：:\n|｜]+?)\s*[：:]\s*(.*?)\s*$/;
const DELETE_FIELD_LABELS = new Set(["删除字段", "移除字段", "清除字段"]);
const CATEGORY_RULES = [
    ["identity", /姓名|name|身份|化名|别名|伪装/],
    ["appearance", /形象|外观|服装|穿着|发型|眼睛|外貌/],
    ["location", /位置|地点|所在|场景/],
    ["action", /动作|行为|姿势|正在/],
    ["emotion", /情绪|心情|态度|感受/],
    ["thought", /想法|内心|思考|念头/],
    ["relationship", /关系|好感|亲密|羁绊/],
];
function decodeAttribute(attributes, name) {
    const match = (attributes || "").match(new RegExp("(?:^|\\s)" + name + "=[\"']([^\"']*)[\"']", "i"));
    return match ? match[1].trim() : "";
}
function categorizeField(label) {
    const rule = CATEGORY_RULES.find(([, pattern]) => pattern.test(label));
    return rule ? rule[0] : "other";
}
function parseFields(source) {
    const fields = [];
    for (const line of source.split(/\r?\n/)) {
        const match = line.match(FIELD_RE);
        if (match && match[1].trim()) fields.push({ label: match[1].trim(), value: match[2].trim() });
    }
    return fields;
}
function splitControlFields(fields) {
    const removeFields = [];
    const visibleFields = [];
    for (const field of fields) {
        if (DELETE_FIELD_LABELS.has(field.label)) {
            removeFields.push(...field.value.split(/[、,，;；]/).map(value => value.trim()).filter(Boolean));
        } else if (field.value === "!delete" || field.value === "[删除]") {
            removeFields.push(field.label);
        } else {
            visibleFields.push({ ...field, category: categorizeField(field.label) });
        }
    }
    return { visibleFields, removeFields: [...new Set(removeFields)] };
}
function parsePresence(value) {
    const normalized = String(value || "").trim().toLowerCase();
    if (/永久退场|死亡|永久离开|彻底离场|exited|dead/.test(normalized)) return "exited";
    if (/暂时离场|暂时退场|暂离|离开场景|不在场|away|absent/.test(normalized)) return "away";
    if (/复活|重新登场|回归|返回|在场|登场|active|present/.test(normalized)) return "active";
    return "";
}
function toCharacter(fields, idHint) {
    const nameField = fields.find(item => item.label === "姓名" || item.label.toLowerCase() === "name");
    const name = nameField ? nameField.value : "未命名角色";
    const presenceField = fields.find(item => ["角色状态", "出场状态", "在场状态"].includes(item.label));
    const controls = splitControlFields(fields);
    return {
        id: idHint || ("name:" + name.toLocaleLowerCase()),
        name,
        presence: presenceField ? parsePresence(presenceField.value) : "",
        items: controls.visibleFields.filter(item => item.label !== "姓名" && !["角色状态", "出场状态", "在场状态"].includes(item.label)),
        removeFields: controls.removeFields,
        comment: ""
    };
}
function attachComment(character) {
    const comment = character.items.find(item => item.label === "旁观者短评" || item.label === "短评");
    character.comment = comment ? comment.value : "";
    character.items = character.items.filter(item => item.label !== "旁观者短评" && item.label !== "短评");
    return character;
}
export function parseStatusPayload(message) {
    if (typeof message !== "string") return [];
    const results = [];
    let statusMatch;
    while ((statusMatch = STATUS_BLOCK_RE.exec(message)) !== null) {
        const body = statusMatch[1];
        CHARACTER_BLOCK_RE.lastIndex = 0;
        let characterMatch;
        let foundCharacterBlocks = false;
        while ((characterMatch = CHARACTER_BLOCK_RE.exec(body)) !== null) {
            foundCharacterBlocks = true;
            const character = attachComment(toCharacter(parseFields(characterMatch[2]), decodeAttribute(characterMatch[1], "id")));
            if (character.name !== "未命名角色") results.push(character);
        }
        if (!foundCharacterBlocks) {
            const character = attachComment(toCharacter(parseFields(body), ""));
            if (character.name !== "未命名角色") results.push(character);
        }
    }
    STATUS_BLOCK_RE.lastIndex = 0;
    return results;
}
export function mergeCharacterStates(previous, incoming) {
    const map = new Map((previous || []).map(character => [character.id, character]));
    for (const next of incoming || []) {
        const old = map.get(next.id);
        if (!old) {
            const itemMap = new Map((next.items || []).map(item => [item.label, item]));
            for (const label of next.removeFields || []) itemMap.delete(label);
            map.set(next.id, { ...next, presence: next.presence || "active", items: [...itemMap.values()], removeFields: [] });
            continue;
        }
        const itemMap = new Map((old.items || []).map(item => [item.label, item]));
        for (const label of next.removeFields || []) itemMap.delete(label);
        for (const item of next.items || []) itemMap.set(item.label, item);
        map.set(next.id, {
            ...old, ...next, presence: next.presence || old.presence || "active",
            items: [...itemMap.values()], removeFields: [],
            comment: next.comment || old.comment || ""
        });
    }
    return [...map.values()];
}
