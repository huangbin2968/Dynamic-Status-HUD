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


/**
 * Return true when a MutationObserver record can change which canonical chat
 * message a mounted .mes node represents, or when a message's rendered
 * contents have changed. This deliberately treats message descendants as
 * relevant, but ignores unrelated changes elsewhere in the chat container.
 */
export function isRelevantChatMutation(record) {
    if (!record) return false;
    const isMessage = node => {
        if (!node || node.nodeType !== 1) return false;
        return Boolean(node.matches?.(".mes") || node.closest?.(".mes") || node.querySelector?.(".mes"));
    };
    if (record.type === "attributes") {
        return record.attributeName === "mesid" || record.attributeName === "data-mesid" ||
            Boolean(record.target?.matches?.(".mes"));
    }
    if (record.type === "childList") {
        if (record.target?.closest?.(".mes")) return true;
        return [...(record.addedNodes || []), ...(record.removedNodes || [])].some(isMessage);
    }
    return false;
}
