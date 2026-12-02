const STATUS_BLOCK_RE = /<status(?:\s[^>]*)?>([\s\S]*?)<\/status>/gi;
const CHARACTER_BLOCK_RE = /<character(?:\s+([^>]*))?>([\s\S]*?)<\/character>/gi;
const FIELD_RE = /^\s*[|｜]?\s*([^：:\n|｜]+?)\s*[：:]\s*(.*?)\s*$/;

function decodeAttribute(attributes, name) {
    const source = attributes || "";
    const match = source.match(new RegExp("(?:^|\\s)" + name + "=[\"']([^\"']*)[\"']", "i"));
    return match ? match[1].trim() : "";
}

function parseFields(source) {
    const fields = [];
    for (const line of source.split(/\r?\n/)) {
        const match = line.match(FIELD_RE);
        if (match && match[1].trim() && match[2].trim()) {
            fields.push({ label: match[1].trim(), value: match[2].trim() });
        }
    }
    return fields;
}

function toCharacter(fields, idHint) {
    const nameField = fields.find(item => item.label === "姓名" || item.label.toLowerCase() === "name");
    const name = nameField ? nameField.value : "未命名角色";
    return {
        id: idHint || ("name:" + name.toLocaleLowerCase()),
        name,
        items: fields.filter(item => item.label !== "姓名"),
        comment: ""
    };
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
            const fields = parseFields(characterMatch[2]);
            const character = toCharacter(fields, decodeAttribute(characterMatch[1], "id"));
            const comment = fields.find(item => item.label === "旁观者短评" || item.label === "短评");
            character.comment = comment ? comment.value : "";
            character.items = character.items.filter(item => item.label !== "旁观者短评" && item.label !== "短评");
            if (character.name !== "未命名角色") results.push(character);
        }
        if (!foundCharacterBlocks) {
            const fields = parseFields(body);
            const character = toCharacter(fields, "");
            const comment = fields.find(item => item.label === "旁观者短评" || item.label === "短评");
            character.comment = comment ? comment.value : "";
            character.items = character.items.filter(item => item.label !== "旁观者短评" && item.label !== "短评");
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
            map.set(next.id, { ...next, items: [...next.items] });
            continue;
        }
        const itemMap = new Map((old.items || []).map(item => [item.label, item]));
        for (const item of next.items || []) itemMap.set(item.label, item);
        map.set(next.id, {
            ...old,
            ...next,
            items: [...itemMap.values()],
            comment: next.comment || old.comment || ""
        });
    }
    return [...map.values()];
}
