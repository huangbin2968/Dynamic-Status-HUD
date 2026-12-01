/** TauriTavern ChatSurface Participant v1 adapter. All callbacks are synchronous. */
export function createChatSurfaceParticipant({ getPayload, getSettings, render }) {
    if (typeof getPayload !== "function" || typeof getSettings !== "function" || typeof render !== "function") {
        throw new TypeError("ChatSurface participant requires getPayload, getSettings and render callbacks");
    }
    return {
        id: "dynamic-status-hud/message-ui",
        protocolVersion: 1,
        didCommitContent({ mesid, content }) {
            if (!content || typeof content.querySelectorAll !== "function") return;
            const settings = getSettings();
            if (!settings?.inlineEnabled) {
                content.querySelectorAll(":scope > .dsh-inline-status").forEach(node => node.remove());
                return;
            }
            const payload = getPayload(mesid);
            if (payload) render(content, payload, settings.theme);
            else content.querySelectorAll(":scope > .dsh-inline-status").forEach(node => node.remove());
        }
    };
}
