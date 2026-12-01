const STORAGE_VERSION = 1;

function safeClone(value) {
    return JSON.parse(JSON.stringify(value));
}

function normalizeCharacter(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return null;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) return null;

    const id = typeof input.id === "string" && input.id.trim()
        ? input.id.trim()
        : name.toLocaleLowerCase();

    const character = { id, name };
    for (const key of ["identity", "thought", "appearance", "location", "mood", "relationship"]) {
        if (typeof input[key] === "string") character[key] = input[key];
    }
    if (Array.isArray(input.fields)) {
        character.fields = input.fields
            .filter(item => item && typeof item.label === "string" && typeof item.value === "string")
            .map(item => ({ label: item.label, value: item.value }));
    }
    if (typeof input.avatar === "string" && /^https?:\\/\\//i.test(input.avatar)) {
        character.avatar = input.avatar;
    }
    return character;
}

function mergeCharacter(previous, incoming) {
    const merged = { ...previous, ...incoming };
    // Missing properties mean "unchanged", not "reset".
    for (const key of ["identity", "thought", "appearance", "location", "mood", "relationship", "fields", "avatar"]) {
        if (!(key in incoming) && key in previous) merged[key] = previous[key];
    }
    return merged;
}

export function createStatusStore(extensionId) {
    const storageKey = `${extensionId}:state:v${STORAGE_VERSION}`;
    let state = { v: STORAGE_VERSION, theme: "black-gold", characters: [], updatedAt: null };

    try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
        if (saved?.v === STORAGE_VERSION && Array.isArray(saved.characters)) state = saved;
    } catch (error) {
        console.warn("[Dynamic Status HUD] saved state could not be read", error);
    }

    function persist() {
        try {
            localStorage.setItem(storageKey, JSON.stringify(state));
        } catch (error) {
            console.warn("[Dynamic Status HUD] state could not be saved", error);
        }
    }

    return {
        getState() {
            return safeClone(state);
        },
        apply(payload) {
            if (!payload || payload.v !== 1 || !Array.isArray(payload.characters)) return false;
            const byId = new Map(state.characters.map(character => [character.id, character]));
            for (const raw of payload.characters) {
                const incoming = normalizeCharacter(raw);
                if (!incoming) continue;
                const previous = byId.get(incoming.id);
                byId.set(incoming.id, previous ? mergeCharacter(previous, incoming) : incoming);
            }
            state = {
                ...state,
                theme: payload.theme === "black-gold" ? payload.theme : state.theme,
                characters: [...byId.values()],
                updatedAt: new Date().toISOString()
            };
            persist();
            return true;
        },
        replace(nextState) {
            if (!nextState || !Array.isArray(nextState.characters)) return false;
            state = safeClone({ ...nextState, v: STORAGE_VERSION });
            persist();
            return true;
        },
        clear() {
            state = { v: STORAGE_VERSION, theme: "black-gold", characters: [], updatedAt: null };
            persist();
        }
    };
}