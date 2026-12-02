const THEMES = new Set(["gold", "sakura", "ocean", "violet", "emerald", "custom"]);
const LAYOUTS = new Set(["vertical", "grid", "horizontal"]);
const COLOR_RE = /^#[0-9a-f]{6}$/i;

function cleanStringList(value) {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter(item => typeof item === "string" && item.trim()).map(item => item.trim().slice(0, 80)))].slice(0, 200);
}

export function sanitizeSettings(input, defaults) {
    const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const result = { ...defaults };
    for (const key of ["enabled", "hideSource", "showHeader", "compact", "debug", "showComments"]) {
        if (typeof source[key] === "boolean") result[key] = source[key];
    }
    if (THEMES.has(source.theme)) result.theme = source.theme;
    if (LAYOUTS.has(source.layout)) result.layout = source.layout;
    if (typeof source.accentColor === "string" && COLOR_RE.test(source.accentColor)) result.accentColor = source.accentColor.toLowerCase();
    const limit = Number(source.historyLimit);
    if (Number.isFinite(limit)) result.historyLimit = Math.max(20, Math.min(500, Math.trunc(limit)));
    result.characterOverrides = {};
    const overrides = source.characterOverrides;
    if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
        for (const [rawId, rawValue] of Object.entries(overrides).slice(0, 200)) {
            const id = rawId.trim().slice(0, 80);
            if (!id || !rawValue || typeof rawValue !== "object" || Array.isArray(rawValue)) continue;
            result.characterOverrides[id] = {
                hidden: typeof rawValue.hidden === "boolean" ? rawValue.hidden : false,
                displayName: typeof rawValue.displayName === "string" ? rawValue.displayName.trim().slice(0, 80) : "",
                hiddenFields: cleanStringList(rawValue.hiddenFields),
                fieldOrder: cleanStringList(rawValue.fieldOrder),
                accentColor: typeof rawValue.accentColor === "string" && COLOR_RE.test(rawValue.accentColor) ? rawValue.accentColor.toLowerCase() : "",
            };
        }
    }
    return result;
}
