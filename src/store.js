const STORAGE_VERSION = 2;
const HISTORY_LIMIT = 2000;

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function emptyState(chatKey) {
    return { v: STORAGE_VERSION, chatKey, theme: "black-gold", characters: [], history: [], userOverrides: { edits: {}, removed: [] }, updatedAt: null };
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
    if (Array.isArray(input.fields)) character.fields = input.fields.filter(x => x && typeof x.label === "string" && typeof x.value === "string").map(x => ({ label: x.label, value: x.value }));
    if (Array.isArray(input.aliases)) character.aliases = input.aliases.filter(x => typeof x === "string");
    if (typeof input.avatar === "string" && /^https?:\/\//i.test(input.avatar)) character.avatar = input.avatar;
    return character;
}
function findExisting(characters, incoming) {
    return characters.find(item => item.id === incoming.id || item.name === incoming.name ||
        (Array.isArray(item.aliases) && item.aliases.includes(incoming.name)) ||
        (Array.isArray(incoming.aliases) && incoming.aliases.includes(item.name)));
}
function mergeCharacter(previous, incoming) {
    const merged = { ...previous, ...incoming };
    for (const key of ["identity", "thought", "appearance", "location", "mood", "relationship", "fields", "avatar", "aliases"]) {
        if (!(key in incoming) && key in previous) merged[key] = previous[key];
    }
    return merged;
}
export function createStatusStore(extensionId) {
    let chatKey = "unassigned";
    let state = emptyState(chatKey);
    const storageKey = () => extensionId + ":state:v" + STORAGE_VERSION + ":" + encodeURIComponent(chatKey);
    function persist() {
        try { localStorage.setItem(storageKey(), JSON.stringify(state)); }
        catch (error) { console.warn("[Dynamic Status HUD] state could not be saved", error); }
    }
    function record(type, details = {}) {
        state.history.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type, at: new Date().toISOString(), ...details });
        if (state.history.length > HISTORY_LIMIT) state.history.splice(0, state.history.length - HISTORY_LIMIT);
    }
    function applyOverrides() {
        const overrides = state.userOverrides || { edits: {}, removed: [] };
        state.characters = state.characters
            .filter(character => !overrides.removed.includes(character.id))
            .map(character => ({ ...character, ...(overrides.edits[character.id] || {}) }));
    }
    function applyInternal(payload, metadata = {}, shouldRecord = true) {
        if (!payload || payload.v !== 1 || !Array.isArray(payload.characters)) return false;
        for (const raw of payload.characters) {
            const incoming = normalizeCharacter(raw);
            if (!incoming || state.userOverrides?.removed?.includes(incoming.id)) continue;
            const previous = findExisting(state.characters, incoming);
            if (previous) state.characters[state.characters.indexOf(previous)] = mergeCharacter(previous, incoming);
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
        if (payload.theme === "black-gold") state.theme = payload.theme;
        state.updatedAt = new Date().toISOString();
        if (shouldRecord) record("status-update", { messageId: metadata.messageId ?? null, messageIndex: metadata.messageIndex ?? null });
        return true;
    }
    function loadChat(key) {
        chatKey = String(key || "unassigned");
        state = emptyState(chatKey);
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey()) || "null");
            if (saved?.v === STORAGE_VERSION && saved.chatKey === chatKey && Array.isArray(saved.characters)) {
                state = { ...emptyState(chatKey), ...saved, userOverrides: saved.userOverrides || { edits: {}, removed: [] } };
            } else {
                // One-time migration from the original global v1 store into the first opened chat.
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
            const userOverrides = clone(state.userOverrides || { edits: {}, removed: [] });
            const userHistory = state.history.filter(item => item.source === "user" || item.type === "backup-restored");
            state = { ...emptyState(chatKey), userOverrides };
            for (const entry of entries) applyInternal(entry.payload, entry.metadata, true);
            state.history.push(...userHistory);
            if (state.history.length > HISTORY_LIMIT) state.history.splice(0, state.history.length - HISTORY_LIMIT);
            applyOverrides();
            persist();
            return clone(state);
        },
        updateCharacter(id, patch, source = "user") {
            const target = state.characters.find(item => item.id === id);
            if (!target || !patch || typeof patch !== "object") return false;
            const allowed = ["name", "identity", "thought", "appearance", "location", "mood", "relationship"];
            const clean = {};
            for (const key of allowed) if (typeof patch[key] === "string") clean[key] = patch[key];
            Object.assign(target, clean);
            state.userOverrides.edits[id] = { ...(state.userOverrides.edits[id] || {}), ...clean };
            record("character-edited", { characterId: id, name: target.name, source });
            state.updatedAt = new Date().toISOString();
            persist();
            return true;
        },
        removeCharacter(id, source = "user") {
            const target = state.characters.find(item => item.id === id);
            if (!target) return false;
            state.characters = state.characters.filter(item => item !== target);
            if (!state.userOverrides.removed.includes(id)) state.userOverrides.removed.push(id);
            record("character-removed", { characterId: id, name: target.name, source });
            persist();
            return true;
        },
        exportBackup() {
            return { format: "dynamic-status-hud-backup", version: STORAGE_VERSION, exportedAt: new Date().toISOString(), state: clone(state) };
        },
        importBackup(backup) {
            if (!backup || backup.format !== "dynamic-status-hud-backup" || !backup.state ||
                !Array.isArray(backup.state.characters) || !Array.isArray(backup.state.history)) return false;
            state = { ...emptyState(chatKey), ...clone(backup.state), v: STORAGE_VERSION, chatKey,
                userOverrides: backup.state.userOverrides || { edits: {}, removed: [] } };
            record("backup-restored", { source: "user" });
            persist();
            return true;
        },
        clear() { state = emptyState(chatKey); persist(); }
    };
}