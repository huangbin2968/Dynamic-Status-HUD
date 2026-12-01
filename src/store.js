const STORAGE_VERSION = 2;
const HISTORY_LIMIT = 2000;
const SNAPSHOT_LIMIT = 20;
const MAX_AVATAR_DATA_LENGTH = 2_000_000;
const MAX_BACKUP_LENGTH = 5_000_000;
const HISTORY_TYPES = new Set(["status-update", "status-reconciled", "character-created", "character-removed", "character-edited", "backup-restored", "legacy-state-migrated"]);
const CHARACTER_TEXT_KEYS = ["name", "identity", "thought", "appearance", "location", "mood", "relationship"];
const THEMES = new Set(["black-gold", "moon-blue", "violet"]);

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function emptyOverrides() { return { edits: {}, removed: [], added: {}, locks: {} }; }
function emptyState(chatKey) {
    return { v: STORAGE_VERSION, chatKey, theme: "black-gold", characters: [], history: [], userOverrides: emptyOverrides(), updatedAt: null };
}
function validAvatar(value) {
    return typeof value === "string" && value.length <= MAX_AVATAR_DATA_LENGTH &&
        (/^https?:\/\//i.test(value) || /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(value));
}
function normalizeCharacter(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return null;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) return null;
    const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : name.toLocaleLowerCase();
    const character = { id, name };
    for (const key of ["identity", "thought", "appearance", "location", "mood", "relationship"]) {
        if (typeof input[key] === "string") character[key] = input[key];
    }
    if (Array.isArray(input.fields)) character.fields = input.fields
        .filter(x => x && typeof x.label === "string" && typeof x.value === "string" && x.label.trim() && x.label.length <= 100 && x.value.length <= 4000)
        .slice(0, 100).map(x => ({ label: x.label.trim(), value: x.value }));
    if (Array.isArray(input.aliases)) character.aliases = input.aliases.filter(x => typeof x === "string");
    if (validAvatar(input.avatar)) character.avatar = input.avatar;
    if (typeof input.hostMemberId === "string" && input.hostMemberId.length <= 256) character.hostMemberId = input.hostMemberId.trim();
    if (typeof input.avatarLocked === "boolean") character.avatarLocked = input.avatarLocked;
    return character;
}
function findExisting(characters, incoming, blockedAliases = new Set()) {
    // Stable IDs and exact current names are authoritative.
    const byId = characters.find(item => item.id === incoming.id);
    if (byId) return byId;
    const byName = characters.find(item => item.name === incoming.name);
    if (byName) return byName;

    // Alias matches are weaker: only merge when exactly one character matches.
    // An ambiguous shared title/nickname must never silently merge two people.
    const incomingAliases = new Set([incoming.name, ...(incoming.aliases || [])].filter(Boolean));
    const matches = characters.filter(item => {
        const existingAliases = new Set([item.name, ...(item.aliases || [])].filter(Boolean));
        return [...incomingAliases].some(alias => !blockedAliases.has(alias) && existingAliases.has(alias));
    });
    return matches.length === 1 ? matches[0] : null;
}
function getCharacterDiffs(before, after) {
    const beforeById = new Map(before.map(item => [item.id, item]));
    const afterById = new Map(after.map(item => [item.id, item]));
    const changes = [];
    for (const [id, current] of afterById) {
        const previous = beforeById.get(id);
        if (!previous) {
            changes.push({ characterId: id, name: current.name, kind: "added", fields: [] });
            continue;
        }
        const changedFields = [];
        const fieldChanges = [];
        for (const key of [...CHARACTER_TEXT_KEYS, "fields", "avatar", "hostMemberId"]) {
            if (JSON.stringify(previous[key] ?? null) !== JSON.stringify(current[key] ?? null)) {
                changedFields.push(key);
                const beforeValue = previous[key] ?? null;
                const afterValue = current[key] ?? null;
                fieldChanges.push({
                    key,
                    before: typeof beforeValue === "string" ? beforeValue.slice(0, 2000) : beforeValue,
                    after: typeof afterValue === "string" ? afterValue.slice(0, 2000) : afterValue
                });
            }
        }
        if (changedFields.length) changes.push({ characterId: id, name: current.name, kind: "updated", fields: changedFields, fieldChanges });
    }
    for (const [id, previous] of beforeById) {
        if (!afterById.has(id)) changes.push({ characterId: id, name: previous.name, kind: "removed", fields: [] });
    }
    return changes;
}
function mergeCharacter(previous, incoming, lockedKeys = []) {
    const aliases = new Set([...(previous.aliases || []), ...(incoming.aliases || [])]);
    if (previous.name && previous.name !== incoming.name) aliases.add(previous.name);
    aliases.delete(incoming.name);
    const merged = { ...previous, ...incoming, id: previous.id, aliases: [...aliases] };
    for (const key of lockedKeys.filter(key => !key.startsWith("field:"))) { if (Object.prototype.hasOwnProperty.call(previous, key)) merged[key] = previous[key]; else delete merged[key]; }
    const lockedCustomFields = lockedKeys.filter(key => key.startsWith("field:")).map(key => key.slice(6));
    if (lockedCustomFields.length) {
        const incomingFields = Array.isArray(incoming.fields) ? incoming.fields : [];
        const previousFields = Array.isArray(previous.fields) ? previous.fields : [];
        const lockedSet = new Set(lockedCustomFields);
        const mergedFields = incomingFields.map(field => {
            if (!lockedSet.has(field.label)) return field;
            return previousFields.find(item => item.label === field.label) || field;
        });
        for (const oldField of previousFields) {
            if (lockedSet.has(oldField.label) && !mergedFields.some(item => item.label === oldField.label)) mergedFields.push(oldField);
        }
        if (mergedFields.length || previous.fields || incoming.fields) merged.fields = mergedFields;
    }
    for (const key of ["identity", "thought", "appearance", "location", "mood", "relationship", "fields", "avatar", "aliases", "avatarLocked"]) {
        if (!(key in incoming) && key in previous) merged[key] = previous[key];
    }
    if (previous.avatarLocked) {
        merged.avatar = previous.avatar;
        merged.avatarLocked = true;
    }
    return merged;
}
export function createStatusStore(extensionId) {
    let chatKey = "unassigned";
    let state = emptyState(chatKey);
    const storageKey = () => extensionId + ":state:v" + STORAGE_VERSION + ":" + encodeURIComponent(chatKey);
    const snapshotsKey = () => extensionId + ":snapshots:v1:" + encodeURIComponent(chatKey);
    function readSnapshots() {
        try {
            const value = JSON.parse(localStorage.getItem(snapshotsKey()) || "[]");
            return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && item.state && Array.isArray(item.state.characters)) : [];
        } catch { return []; }
    }
    function persist() {
        try { localStorage.setItem(storageKey(), JSON.stringify(state)); }
        catch (error) { console.warn("[Dynamic Status HUD] state could not be saved", error); }
    }
    function record(type, details = {}) {
        state.history.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type, at: new Date().toISOString(), ...details });
        if (state.history.length > HISTORY_LIMIT) state.history.splice(0, state.history.length - HISTORY_LIMIT);
    }
    function applyOverrides() {
        const overrides = state.userOverrides || emptyOverrides();
        for (const [id, raw] of Object.entries(overrides.added || {})) {
            if (!state.characters.some(item => item.id === id)) {
                const character = normalizeCharacter(raw);
                if (character) state.characters.push(character);
            }
        }
        state.characters = state.characters
            .filter(character => !overrides.removed.includes(character.id))
            .map(character => ({ ...character, ...(overrides.edits[character.id] || {}) }));
    }
    function applyInternal(payload, metadata = {}, shouldRecord = true) {
        if (!payload || payload.v !== 1 || !Array.isArray(payload.characters)) return false;
        const beforeCharacters = clone(state.characters);
        const incomingCharacters = payload.characters.map(normalizeCharacter).filter(Boolean);
        const aliasCounts = new Map();
        for (const character of incomingCharacters) {
            for (const alias of new Set([character.name, ...(character.aliases || [])])) {
                aliasCounts.set(alias, (aliasCounts.get(alias) || 0) + 1);
            }
        }
        const blockedAliases = new Set([...aliasCounts].filter(([, count]) => count > 1).map(([alias]) => alias));
        for (const incoming of incomingCharacters) {
            if (state.userOverrides?.removed?.includes(incoming.id)) continue;
            const previous = findExisting(state.characters, incoming, blockedAliases);
            if (previous) state.characters[state.characters.indexOf(previous)] = mergeCharacter(previous, incoming, Object.keys(state.userOverrides?.locks?.[previous.id] || {}).filter(key => state.userOverrides.locks[previous.id][key]));
            else {
                state.characters.push(incoming);
                if (shouldRecord) record("character-created", { characterId: incoming.id, name: incoming.name, source: "ai" });
            }
        }
        if (Array.isArray(payload.removed)) {
            for (const id of payload.removed.filter(x => typeof x === "string")) {
                const target = state.characters.find(item => item.id === id || item.name === id);
                if (!target) continue;
                state.characters = state.characters.filter(item => item !== target);
                if (shouldRecord) record("character-removed", { characterId: target.id, name: target.name, source: "ai" });
            }
        }
        applyOverrides();
        if (THEMES.has(payload.theme)) state.theme = payload.theme;
        state.updatedAt = new Date().toISOString();
        if (shouldRecord) {
            const messageId = typeof metadata.messageId === "string" && metadata.messageId ? metadata.messageId : null;
            if (messageId) {
                // Reprocessing the same host message replaces its prior event instead of duplicating it.
                state.history = state.history.filter(item => !(item.type === "status-update" && item.messageId === messageId));
            }
            record("status-update", { messageId, messageIndex: metadata.messageIndex ?? null, changes: getCharacterDiffs(beforeCharacters, state.characters) });
        }
        return true;
    }
    function loadChat(key) {
        chatKey = String(key || "unassigned");
        state = emptyState(chatKey);
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey()) || "null");
            if (saved?.v === STORAGE_VERSION && saved.chatKey === chatKey && Array.isArray(saved.characters)) {
                const oldOverrides = saved.userOverrides || {};
                state = { ...emptyState(chatKey), ...saved, userOverrides: {
                    edits: oldOverrides.edits || {},
                    removed: Array.isArray(oldOverrides.removed) ? oldOverrides.removed : [],
                    added: oldOverrides.added || {},
                    locks: oldOverrides.locks || {}
                }};
            } else {
                const legacyKey = extensionId + ":state:v1";
                const legacy = JSON.parse(localStorage.getItem(legacyKey) || "null");
                if (legacy?.v === 1 && Array.isArray(legacy.characters)) {
                    state.characters = legacy.characters.map(normalizeCharacter).filter(Boolean);
                    record("legacy-state-migrated", { source: "v1" });
                    localStorage.removeItem(legacyKey);
                    persist();
                }
            }
        } catch (error) { console.warn("[Dynamic Status HUD] saved chat state could not be read", error); }
    }
    return {
        getState() { return clone(state); },
        setChat(key) { if (String(key || "unassigned") !== chatKey) loadChat(key); },
        apply(payload, metadata) {
            const ok = applyInternal(payload, metadata, true);
            if (ok) persist();
            return ok;
        },
        rebuild(entries) {
            const previousCharacters = clone(state.characters);
            const userOverrides = clone(state.userOverrides || emptyOverrides());
            const userHistory = state.history.filter(item => item.source === "user" || item.type === "backup-restored");
            state = { ...emptyState(chatKey), userOverrides };
            for (const entry of entries) applyInternal(entry.payload, entry.metadata, true);
            state.history.push(...userHistory);
            applyOverrides();
            const reconciliationChanges = getCharacterDiffs(previousCharacters, state.characters);
            if (previousCharacters.length && reconciliationChanges.length) {
                record("status-reconciled", {
                    source: "system",
                    changes: reconciliationChanges,
                    messageCount: Array.isArray(entries) ? entries.length : 0
                });
            }
            if (state.history.length > HISTORY_LIMIT) state.history.splice(0, state.history.length - HISTORY_LIMIT);
            persist();
            return clone(state);
        },
        addCharacter(input, source = "user") {
            const character = normalizeCharacter(input);
            if (!character || state.characters.some(item => item.id === character.id)) return false;
            state.characters.push(character);
            state.userOverrides.added[character.id] = clone(character);
            record("character-created", { characterId: character.id, name: character.name, source });
            state.updatedAt = new Date().toISOString();
            persist();
            return true;
        },
        updateCharacter(id, patch, source = "user") {
            const target = state.characters.find(item => item.id === id);
            if (!target || !patch || typeof patch !== "object") return false;
            const allowed = [...CHARACTER_TEXT_KEYS, "fields"];
            const clean = {};
            for (const key of CHARACTER_TEXT_KEYS) if (typeof patch[key] === "string" && patch[key].length <= 12000 && (key !== "name" || patch[key].trim())) clean[key] = key === "name" ? patch[key].trim() : patch[key];
            if (Array.isArray(patch.fields) && patch.fields.length <= 100 && patch.fields.every(field => field && typeof field.label === "string" && typeof field.value === "string" && field.label.trim() && field.label.length <= 100 && field.value.length <= 4000)) {
                clean.fields = patch.fields.map(field => ({ label: field.label.trim(), value: field.value }));
            }
            if (typeof patch.avatar === "string" && (patch.avatar === "" || validAvatar(patch.avatar))) clean.avatar = patch.avatar;
            if (typeof patch.hostMemberId === "string" && patch.hostMemberId.length <= 256) clean.hostMemberId = patch.hostMemberId.trim();
            if (typeof patch.avatarLocked === "boolean") clean.avatarLocked = patch.avatarLocked;
            Object.assign(target, clean);
            state.userOverrides.edits[id] = { ...(state.userOverrides.edits[id] || {}), ...clean };
            if (state.userOverrides.added[id]) state.userOverrides.added[id] = { ...state.userOverrides.added[id], ...clean };
            record("character-edited", { characterId: id, name: target.name, source });
            state.updatedAt = new Date().toISOString();
            persist();
            return true;
        },
        setFieldLock(id, key, locked = true) {
            const target = state.characters.find(item => item.id === id);
            if (!target || !(["name", "identity", "thought", "appearance", "location", "mood", "relationship", "fields", "avatar", "hostMemberId"].includes(key) || (typeof key === "string" && key.startsWith("field:") && key.length > 6 && key.length <= 106))) return false;
            if (locked) {
                if (!state.userOverrides.locks[id]) state.userOverrides.locks[id] = {};
                state.userOverrides.locks[id][key] = true;
                if (key.startsWith("field:")) {
                    const field = (target.fields || []).find(item => item.label === key.slice(6));
                    if (field) state.userOverrides.edits[id] = { ...(state.userOverrides.edits[id] || {}), [key]: clone(field) };
                } else if (Object.prototype.hasOwnProperty.call(target, key)) state.userOverrides.edits[id] = { ...(state.userOverrides.edits[id] || {}), [key]: clone(target[key]) };
            } else {
                if (state.userOverrides.locks[id]) {
                    delete state.userOverrides.locks[id][key];
                    if (!Object.keys(state.userOverrides.locks[id]).length) delete state.userOverrides.locks[id];
                }
                if (state.userOverrides.edits[id]) {
                    delete state.userOverrides.edits[id][key];
                    if (!Object.keys(state.userOverrides.edits[id]).length) delete state.userOverrides.edits[id];
                }
            }
            record("character-edited", { characterId: id, name: target.name, source: "user", fieldLock: { key, locked: Boolean(locked) } });
            persist();
            return true;
        },
        setAllFieldLocks(id, locked = true) {
            const target = state.characters.find(item => item.id === id);
            if (!target) return false;
            const keys = ["name", "identity", "thought", "appearance", "location", "mood", "relationship", "fields", "avatar", "hostMemberId"];
            for (const key of keys) this.setFieldLock(id, key, locked);
            return true;
        },
        removeCharacter(id, source = "user") {
            const target = state.characters.find(item => item.id === id);
            if (!target) return false;
            state.characters = state.characters.filter(item => item.id !== id);
            if (!state.userOverrides.removed.includes(id)) state.userOverrides.removed.push(id);
            record("character-removed", { characterId: id, name: target.name, source });
            persist();
            return true;
        },
        getSnapshots() { return clone(readSnapshots()).reverse(); },
        createSnapshot(reason = "manual") {
            const snapshots = readSnapshots();
            const snapshotState = clone(state);
            const fingerprint = JSON.stringify(snapshotState);
            if (snapshots.length && snapshots[snapshots.length - 1].fingerprint === fingerprint) return false;
            snapshots.push({
                id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
                at: new Date().toISOString(),
                reason: typeof reason === "string" ? reason : "manual",
                fingerprint,
                state: snapshotState
            });
            if (snapshots.length > SNAPSHOT_LIMIT) snapshots.splice(0, snapshots.length - SNAPSHOT_LIMIT);
            try { localStorage.setItem(snapshotsKey(), JSON.stringify(snapshots)); return true; }
            catch (error) { console.warn("[Dynamic Status HUD] snapshot could not be saved", error); return false; }
        },
        createSnapshotIfDue(hours = 24) {
            const interval = Number(hours);
            if (!Number.isFinite(interval) || interval <= 0) return false;
            const snapshots = readSnapshots();
            const latest = snapshots[snapshots.length - 1];
            const lastTime = latest ? Date.parse(latest.at) : NaN;
            if (Number.isFinite(lastTime) && Date.now() - lastTime < interval * 60 * 60 * 1000) return false;
            return this.createSnapshot("automatic");
        },
        restoreSnapshot(id) {
            const snapshot = readSnapshots().find(item => item.id === id);
            if (!snapshot) return false;
            return this.importBackup({
                format: "dynamic-status-hud-backup",
                version: STORAGE_VERSION,
                exportedAt: snapshot.at,
                state: snapshot.state
            });
        },
        exportBackup() {
            return { format: "dynamic-status-hud-backup", version: STORAGE_VERSION, exportedAt: new Date().toISOString(), state: clone(state) };
        },
        importBackup(backup) {
            // Validate the complete document before mutating live state.
            if (!backup || typeof backup !== "object" || backup.format !== "dynamic-status-hud-backup" ||
                backup.version !== STORAGE_VERSION || !backup.state || typeof backup.state !== "object") return false;
            let serialized;
            try { serialized = JSON.stringify(backup); } catch { return false; }
            if (typeof serialized !== "string" || serialized.length > MAX_BACKUP_LENGTH) return false;
            const incoming = backup.state;
            if (incoming.v !== STORAGE_VERSION || !Array.isArray(incoming.characters) ||
                incoming.characters.length > 500 || !Array.isArray(incoming.history) ||
                incoming.history.length > HISTORY_LIMIT) return false;
            const characters = [];
            const ids = new Set();
            for (const raw of incoming.characters) {
                const character = normalizeCharacter(raw);
                if (!character || ids.has(character.id)) return false;
                if (character.name.length > 200 || CHARACTER_TEXT_KEYS.some(key => typeof character[key] === "string" && character[key].length > 12000)) return false;
                if (character.fields && (character.fields.length > 100 || character.fields.some(field => field.label.length > 100 || field.value.length > 4000))) return false;
                if (character.aliases && character.aliases.length > 100) return false;
                ids.add(character.id);
                characters.push(character);
            }
            const history = [];
            for (const item of incoming.history) {
                if (!item || typeof item !== "object" || typeof item.type !== "string" || !HISTORY_TYPES.has(item.type)) return false;
                const clean = { type: item.type };
                if (typeof item.id === "string") clean.id = item.id.slice(0, 100);
                if (typeof item.at === "string" && !Number.isNaN(Date.parse(item.at))) clean.at = item.at;
                if (typeof item.characterId === "string") clean.characterId = item.characterId.slice(0, 200);
                if (typeof item.name === "string") clean.name = item.name.slice(0, 200);
                if (typeof item.messageId === "string" || typeof item.messageId === "number") clean.messageId = String(item.messageId).slice(0, 200);
                if (Number.isInteger(item.messageIndex) && item.messageIndex >= 0) clean.messageIndex = item.messageIndex;
                if (typeof item.source === "string") clean.source = item.source.slice(0, 40);
                if (Array.isArray(item.changes)) clean.changes = item.changes.slice(0, 500).filter(change =>
                    change && typeof change.characterId === "string" &&
                    ["added", "updated", "removed"].includes(change.kind) &&
                    Array.isArray(change.fields)
                ).map(change => ({
                    characterId: change.characterId.slice(0, 200),
                    ...(typeof change.name === "string" ? { name: change.name.slice(0, 200) } : {}),
                    kind: change.kind,
                    fields: change.fields.filter(key => [...CHARACTER_TEXT_KEYS, "fields", "avatar", "hostMemberId"].includes(key)).slice(0, 20)
                }));
                history.push(clean);
            }
            const rawOverrides = incoming.userOverrides && typeof incoming.userOverrides === "object" ? incoming.userOverrides : {};
            const edits = {};
            if (rawOverrides.edits && typeof rawOverrides.edits === "object" && !Array.isArray(rawOverrides.edits)) {
                for (const [id, patch] of Object.entries(rawOverrides.edits)) {
                    if (!ids.has(id) || !patch || typeof patch !== "object" || Array.isArray(patch)) continue;
                    const clean = {};
                    for (const key of CHARACTER_TEXT_KEYS) if (typeof patch[key] === "string" && patch[key].length <= 12000) clean[key] = patch[key];
                    if (Array.isArray(patch.fields) && patch.fields.length <= 100 && patch.fields.every(field => field && typeof field.label === "string" && typeof field.value === "string" && field.label.trim() && field.label.length <= 100 && field.value.length <= 4000)) clean.fields = patch.fields.map(field => ({ label: field.label.trim(), value: field.value }));
                    if (typeof patch.avatar === "string" && (patch.avatar === "" || validAvatar(patch.avatar))) clean.avatar = patch.avatar;
                    if (typeof patch.avatarLocked === "boolean") clean.avatarLocked = patch.avatarLocked;
                    if (typeof patch.hostMemberId === "string" && patch.hostMemberId.length <= 256) clean.hostMemberId = patch.hostMemberId.trim();
                    edits[id] = clean;
                }
            }
            const locks = {};
            if (rawOverrides.locks && typeof rawOverrides.locks === "object" && !Array.isArray(rawOverrides.locks)) {
                for (const [id, values] of Object.entries(rawOverrides.locks)) {
                    if (!ids.has(id) || !values || typeof values !== "object" || Array.isArray(values)) continue;
                    const clean = {};
                    for (const [key, enabled] of Object.entries(values)) if (["name", "identity", "thought", "appearance", "location", "mood", "relationship", "fields", "avatar", "hostMemberId"].includes(key) && enabled === true) clean[key] = true;
                    if (Object.keys(clean).length) locks[id] = clean;
                }
            }
            const removed = Array.isArray(rawOverrides.removed) ? [...new Set(rawOverrides.removed.filter(id => typeof id === "string" && id.length <= 200))].slice(0, 500) : [];
            const added = {};
            if (rawOverrides.added && typeof rawOverrides.added === "object" && !Array.isArray(rawOverrides.added)) {
                for (const [id, raw] of Object.entries(rawOverrides.added)) {
                    const character = normalizeCharacter(raw);
                    if (character && character.id === id && !ids.has(id)) added[id] = character;
                }
            }
            const theme = THEMES.has(incoming.theme) ? incoming.theme : "black-gold";
            state = { ...emptyState(chatKey), v: STORAGE_VERSION, chatKey, theme, characters, history, userOverrides: { edits, removed, added, locks },
                updatedAt: typeof incoming.updatedAt === "string" && !Number.isNaN(Date.parse(incoming.updatedAt)) ? incoming.updatedAt : null };
            applyOverrides();
            record("backup-restored", { source: "user" });
            persist();
            return true;
        },
        clear() { state = emptyState(chatKey); persist(); }
    };
}