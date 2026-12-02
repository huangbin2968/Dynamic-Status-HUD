import { getContext } from "../../../extensions.js";
import { eventSource, event_types } from "../../../../script.js";
import { getLocalVariable, setLocalVariable } from "../../../../variables.js";
import { parseStatusPayload, mergeCharacterStates } from "./src/status-parser.js";
import { renderStatusPanel } from "./src/renderer.js";
import { loadState } from "./src/state-store.js";

const EXTENSION_ID = "dynamic-status-hud";
const STATE_KEY = "dsh_state_v1";
const HISTORY_KEY = "dsh_history_v1";
const RENDER_RETRY_DELAYS = [0, 100, 300, 800];
let initialized = false;

function readChatState() {
    return loadState(getLocalVariable(STATE_KEY));
}

function getMessageElement(messageId) {
    const id = String(messageId);
    if (!/^\d+$/.test(id)) return null;
    return document.querySelector('.mes[mesid="' + id + '"] .mes_text');
}

function renderForMessage(messageId, characters) {
    const target = getMessageElement(messageId);
    if (!target) return false;

    target.querySelectorAll(":scope > .dsh-panel").forEach(element => element.remove());
    const panel = renderStatusPanel(characters);
    if (panel) target.append(panel);
    return Boolean(panel);
}

function scheduleRender(messageId, characters) {
    for (const delay of RENDER_RETRY_DELAYS) {
        window.setTimeout(() => renderForMessage(messageId, characters), delay);
    }
}

function saveHistory(messageId, parsed, timestamp) {
    let history = {};
    try {
        history = JSON.parse(getLocalVariable(HISTORY_KEY) || "{}");
    } catch (error) {
        console.warn("[" + EXTENSION_ID + "] Resetting invalid history data.", error);
    }

    if (!Array.isArray(history.entries)) history.entries = [];
    history.entries.push({
        messageId: String(messageId),
        timestamp,
        characters: parsed,
    });
    history.entries = history.entries.slice(-100);
    setLocalVariable(HISTORY_KEY, JSON.stringify(history));
}

function handleMessage(messageId) {
    const context = getContext();
    const message = context.chat && context.chat[messageId];

    if (!message || message.is_user || message.is_system || typeof message.mes !== "string") return;

    const parsed = parseStatusPayload(message.mes);
    if (!parsed.length) return;

    const state = readChatState();
    const merged = mergeCharacterStates(state.characters, parsed);
    const timestamp = new Date().toISOString();

    state.characters = merged;
    state.updatedAt = timestamp;
    state.lastMessageId = String(messageId);

    // SillyTavern local variables are chat-scoped and persist in chat metadata.
    setLocalVariable(STATE_KEY, JSON.stringify(state));
    saveHistory(messageId, parsed, timestamp);
    scheduleRender(messageId, merged);
}

function restoreLatestPanel() {
    const context = getContext();
    const state = readChatState();
    if (!state.characters.length || !Array.isArray(context.chat)) return;

    const lastAssistant = context.chat
        .map((message, index) => ({ message, index }))
        .reverse()
        .find(item => item.message && !item.message.is_user && !item.message.is_system);

    if (lastAssistant) scheduleRender(lastAssistant.index, state.characters);
}

function init() {
    if (initialized) return;
    initialized = true;

    if (!event_types.MESSAGE_RECEIVED || !event_types.CHAT_CHANGED) {
        console.error("[" + EXTENSION_ID + "] Required SillyTavern events are unavailable.");
        return;
    }

    eventSource.on(event_types.MESSAGE_RECEIVED, handleMessage);
    eventSource.on(event_types.CHAT_CHANGED, () => window.setTimeout(restoreLatestPanel, 250));

    console.info("[" + EXTENSION_ID + "] loaded");
    window.setTimeout(restoreLatestPanel, 500);
}

init();
