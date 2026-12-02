import { getContext } from "../../../extensions.js";
import { eventSource, event_types } from "../../../../script.js";
import { getLocalVariable, setLocalVariable } from "../../../../variables.js";
import { parseStatusPayload, mergeCharacterStates } from "./src/status-parser.js";
import { renderStatusPanel } from "./src/renderer.js";
import { loadState } from "./src/state-store.js";

const EXTENSION_ID = "dynamic-status-hud";
const STATE_KEY = "dsh_state_v1";
const HISTORY_KEY = "dsh_history_v1";
let initialized = false;

function readChatState() {
    return loadState(getLocalVariable(STATE_KEY));
}

function getMessageElement(messageId) {
    return document.querySelector('.mes[mesid="' + CSS.escape(String(messageId)) + '"] .mes_text');
}

function renderForMessage(messageId, characters) {
    const target = getMessageElement(messageId);
    if (!target) return;
    target.querySelectorAll(":scope > .dsh-panel").forEach(element => element.remove());
    const panel = renderStatusPanel(characters);
    if (panel) target.append(panel);
}

function handleMessage(messageId) {
    const context = getContext();
    const message = context.chat && context.chat[messageId];
    if (!message || message.is_user || message.is_system || typeof message.mes !== "string") return;

    const parsed = parseStatusPayload(message.mes);
    if (!parsed.length) return;

    const state = readChatState();
    const merged = mergeCharacterStates(state.characters, parsed);
    state.characters = merged;
    state.updatedAt = new Date().toISOString();
    state.lastMessageId = String(messageId);
    setLocalVariable(STATE_KEY, JSON.stringify(state));

    let history = {};
    try { history = JSON.parse(getLocalVariable(HISTORY_KEY) || "{}"); } catch { history = {}; }
    if (!Array.isArray(history.entries)) history.entries = [];
    history.entries.push({ messageId: String(messageId), timestamp: state.updatedAt, characters: parsed });
    history.entries = history.entries.slice(-100);
    setLocalVariable(HISTORY_KEY, JSON.stringify(history));

    renderForMessage(messageId, merged);
}

function restoreLatestPanel() {
    const context = getContext();
    const state = readChatState();
    if (!state.characters.length || !Array.isArray(context.chat)) return;
    const lastAssistant = context.chat.map((message, index) => ({ message, index }))
        .reverse().find(item => item.message && !item.message.is_user && !item.message.is_system);
    if (lastAssistant) renderForMessage(lastAssistant.index, state.characters);
}

function init() {
    if (initialized) return;
    initialized = true;
    eventSource.on(event_types.MESSAGE_RECEIVED, handleMessage);
    eventSource.on(event_types.CHAT_CHANGED, () => window.setTimeout(restoreLatestPanel, 250));
    console.info("[" + EXTENSION_ID + "] loaded");
    window.setTimeout(restoreLatestPanel, 500);
}

init();
