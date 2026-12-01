/** Optional TauriTavern feature detection and virtualized-message indexing. */
export function detectHostCapabilities(context = {}, hostWindow = globalThis) {
    const host = hostWindow?.__TAURITAVERN__;
    const chatSurface = host?.api?.chatSurface;
    let managedChatSurface = false;
    try {
        managedChatSurface = typeof chatSurface?.isManagedOwnershipRequired === "function" &&
            chatSurface.isManagedOwnershipRequired() === true;
    } catch {
        // If the host exposes the ownership contract but it cannot be queried yet, fail closed.
        managedChatSurface = Boolean(chatSurface);
    }
    return {
        isTauriTavern: Boolean(host),
        abiVersion: Number.isInteger(host?.abiVersion) ? host.abiVersion : null,
        hasMessageFormatter: Boolean(context?.messageFormatter),
        hasChatSurface: Boolean(chatSurface),
        managedChatSurface
    };
}

/** Resolve the canonical chat[] slot represented by a currently mounted .mes node. */
export function getMountedMessageIndex(node, chatLength = Infinity) {
    if (!node || typeof node.getAttribute !== "function") return null;
    const raw = node.getAttribute("mesid") ?? node.dataset?.mesid ?? node.getAttribute("data-mesid");
    if (raw === null || raw === undefined || !/^(0|[1-9]\d*)$/.test(String(raw))) return null;
    const index = Number(raw);
    if (!Number.isSafeInteger(index) || index < 0 || index >= chatLength) return null;
    return index;
}
