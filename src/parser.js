const STATUS_TAG = /<status(?:\\s[^>]*)?>([\\s\\S]*?)<\\/status>/gi;
const LEGACY_SOURCE = /<div\\b[^>]*class=(["'])[^"']*\\bihud-source\\b[^"']*\\1[^>]*>([\\s\\S]*?)<\\/div>/gi;

function decodeCandidate(raw) {
    const candidate = raw.trim();
    if (!candidate) return null;
    try {
        const value = JSON.parse(candidate);
        return isValidPayload(value) ? value : null;
    } catch {
        return null;
    }
}

function isValidPayload(value) {
    return Boolean(
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        value.v === 1 &&
        Array.isArray(value.characters)
    );
}

/**
 * Extract the last valid status payload from a message.
 * The parser intentionally accepts JSON only; it never evaluates markup or scripts.
 */
export function parseStatusPayload(messageText) {
    if (typeof messageText !== "string" || !messageText) return null;
    let match;
    let latest = null;

    STATUS_TAG.lastIndex = 0;
    while ((match = STATUS_TAG.exec(messageText)) !== null) {
        latest = decodeCandidate(match[1]) ?? latest;
    }

    if (latest) return latest;

    LEGACY_SOURCE.lastIndex = 0;
    while ((match = LEGACY_SOURCE.exec(messageText)) !== null) {
        const inner = match[2].replace(/^\\s*<pre[^>]*>/i, "").replace(/<\\/pre>\\s*$/i, "");
        latest = decodeCandidate(inner) ?? latest;
    }

    return latest;
}