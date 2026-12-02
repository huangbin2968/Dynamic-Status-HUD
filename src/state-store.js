export function loadState(rawValue) {
    try {
        const parsed = typeof rawValue === "string" ? JSON.parse(rawValue) : rawValue;
        if (parsed && typeof parsed === "object") {
            return {
                characters: Array.isArray(parsed.characters) ? parsed.characters : [],
                updatedAt: parsed.updatedAt || null,
                lastMessageId: parsed.lastMessageId || null
            };
        }
    } catch (error) {
        console.warn("[Dynamic Status HUD] Saved state could not be parsed.", error);
    }
    return { characters: [], updatedAt: null, lastMessageId: null };
}
