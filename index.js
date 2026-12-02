import { getContext } from "../../../extensions.js";
import { eventSource, event_types } from "../../../../script.js";
import { setLocalVariable } from "../../../../variables.js";
import { parseStatusPayload, mergeCharacterStates } from "./src/status-parser.js";
import { renderStatusPanel } from "./src/renderer.js";

const EXTENSION_ID = "dynamic-status-hud";
const STATE_KEY = "dsh_state_v1";
const HISTORY_KEY = "dsh_history_v1";
const RENDER_RETRY_DELAYS = [0, 100, 300, 800];
const STATUS_OPEN_RE = /<status(?:\\s[^>]*)?>/i;
const STATUS_CLOSE_RE = /<\\/status\\s*>/i;
let initialized = false;
let rebuildQueued = false;

function getMessageElement(messageId) {
    const id = String(messageId);
    if (!/^\\d+$/.test(id)) return null;
    return document.querySelector('.mes[mesid="' + id + '"] .mes_text');
}

/**
 * Hide the status payload in the rendered message only.
 * The source message object and transcript are deliberately left untouched,
 * so edits, swipes and history reconstruction can still parse the original data.
 */
function hideStatusSource(target) {
    if (!target) return;

    // If the host preserves the payload as an HTML/custom element, hide it directly.
    target.querySelectorAll("status").forEach(element => {
        element.hidden = true;
        element.dataset.dshStatusSource = "true";
    });

    // Markdown renderers may display the tags as text inside paragraph-like blocks.
    // Hide only the rendered blocks spanning the opening and closing markers.
    let insideStatus = false;
    const children = Array.from(target.children);
    for (const child of children) {
        if (child.classList.contains("dsh-panel")) continue;
        const content = child.textContent || "";

        if (!insideStatus && STATUS_OPEN_RE.test(content)) {
            insideStatus = true;
        }

        if (insideStatus) {
            child.hidden = true;
            child.dataset.dshStatusSource = "true";
            if (STATUS_CLOSE_RE.test(content)) {
                insideStatus = false;
            }
        }
    }
}

function clearRenderedPanels() {
    document.querySelectorAll(".mes_text > .dsh-panel").forEach(element => element.remove());
}

function renderForMessage(messageId, characters) {
    const target = getMessageElement(messageId);
    if (!target) return false;

    target.querySelectorAll(":scope > .dsh-panel").forEach(element => element.remove());
    hideStatusSource(target);

    const panel = renderStatusPanel(characters);
    if (panel) target.append(panel);
    return Boolean(panel);
}

function scheduleRender(messageId, characters) {
    for (const delay of RENDER_RETRY_DELAYS) {
        window.setTimeout(() => renderForMessage(messageId, characters), delay);
    }
}

/**
 * Rebuild state from the authoritative chat transcript.
 * This makes edits, swipes, deletions and regenerations reversible:
 * removed or replaced messages no longer contribute to the resulting state.
 */
function rebuildFromChat() {
    const context = getContext();
    if (!Array.isArray(context.chat)) return;

    let characters = [];
    const entries = [];

    context.chat.forEach((message, index) => {
        if (!message || message.is_user || message.is_system || typeof message.mes !== "string") return;

        const parsed = parseStatusPayload(message.mes);
        if (!parsed.length) return;

        characters = mergeCharacterStates(characters, parsed);
        entries.push({
            messageId: String(index),
            timestamp: message.send_date || new Date().toISOString(),
            characters: JSON.parse(JSON.stringify(characters)),
            changes: parsed,
        });
    });

    const timestamp = new Date().toISOString();
    const state = {
        characters,
        updatedAt: timestamp,
        lastMessageId: entries.length ? entries[entries.length - 1].messageId : null,
    };

    setLocalVariable(STATE_KEY, JSON.stringify(state));
    setLocalVariable(HISTORY_KEY, JSON.stringify({ entries: entries.slice(-100) }));

    clearRenderedPanels();
    for (const entry of entries) {
        scheduleRender(Number(entry.messageId), entry.characters);
    }
}

function queueRebuild() {
    if (rebuildQueued) return;
    rebuildQueued = true;
    window.setTimeout(() => {
        rebuildQueued = false;
        rebuildFromChat();
    }, 80);
}

function restoreLatestPanel() {
    rebuildFromChat();
}

function init() {
    if (initialized) return;
    initialized = true;

    const requiredEvents = [
        event_types.MESSAGE_RECEIVED,
        event_types.MESSAGE_UPDATED,
        event_types.MESSAGE_EDITED,
        event_types.MESSAGE_SWIPED,
        event_types.MESSAGE_DELETED,
        event_types.MESSAGE_SWIPE_DELETED,
        event_types.MORE_MESSAGES_LOADED,
        event_types.CHAT_CHANGED,
    ];

    const missingEvents = requiredEvents.filter(eventName => !eventName);
    if (missingEvents.length) {
        console.error("[" + EXTENSION_ID + "] Some host events are unavailable; lifecycle support may be limited.");
    }

    for (const eventName of requiredEvents.filter(Boolean)) {
        eventSource.on(eventName, queueRebuild);
    }

    console.info("[" + EXTENSION_ID + "] loaded");
    window.setTimeout(restoreLatestPanel, 500);
}

init();
