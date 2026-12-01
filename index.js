import { eventSource, event_types } from "../../../../scripts/events.js";
import { getContext } from "../../../../scripts/extensions.js";
import { parseStatusPayload } from "./src/parser.js";
import { createStatusStore } from "./src/store.js";
import { mountHud, renderHud } from "./src/renderer.js";

const EXTENSION_ID = "dynamic-status-hud";
const store = createStatusStore(EXTENSION_ID);
let root = null;
let lastMessageKey = null;

function getMessageText(message) {
    if (!message) return "";
    if (typeof message.mes === "string") return message.mes;
    if (typeof message.message === "string") return message.message;
    return "";
}

function processMessage(message) {
    const parsed = parseStatusPayload(getMessageText(message));
    if (!parsed) return;
    store.apply(parsed);
    if (root) renderHud(root, store.getState());
}

function refreshFromContext() {
    const context = getContext();
    const chat = Array.isArray(context?.chat) ? context.chat : [];
    const message = chat.at(-1);
    if (!message) return;
    const key = [chat.length, message.send_date ?? "", getMessageText(message).length].join(":");
    if (key === lastMessageKey) return;
    lastMessageKey = key;
    processMessage(message);
}

function onMessageReceived(messageId) {
    const context = getContext();
    const message = Number.isInteger(messageId) ? context?.chat?.[messageId] : context?.chat?.at(-1);
    processMessage(message);
}

function initialize() {
    if (root) return;
    root = mountHud();
    renderHud(root, store.getState());

    if (eventSource && event_types?.MESSAGE_RECEIVED) {
        eventSource.on(event_types.MESSAGE_RECEIVED, onMessageReceived);
    }
    if (eventSource && event_types?.CHAT_CHANGED) {
        eventSource.on(event_types.CHAT_CHANGED, () => {
            lastMessageKey = null;
            refreshFromContext();
        });
    }
    refreshFromContext();
    console.info("[Dynamic Status HUD] initialized");
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
} else {
    initialize();
}