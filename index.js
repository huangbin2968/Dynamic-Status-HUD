import { getContext } from "../../../extensions.js";
import { eventSource, event_types } from "../../../../script.js";
import { setLocalVariable } from "../../../../variables.js";
import { parseStatusPayload, mergeCharacterStates } from "./src/status-parser.js";
import { renderStatusPanel } from "./src/renderer.js";

const EXTENSION_ID = "dynamic-status-hud";
const STATE_KEY = "dsh_state_v1";
const HISTORY_KEY = "dsh_history_v1";
const SETTINGS_KEY = "dynamic_status_hud";
const DEFAULT_SETTINGS = Object.freeze({
    enabled: true, hideSource: true, showHeader: true, compact: false, debug: false,
    theme: "gold", layout: "vertical", accentColor: "#c9a45c", showComments: true,
});
const THEMES = ["gold", "sakura", "ocean", "violet", "emerald", "custom"];
const LAYOUTS = ["vertical", "grid", "horizontal"];
const RENDER_RETRY_DELAYS = [0, 100, 300, 800];
const STATUS_OPEN_RE = /<status(?:\s[^>]*)?>/i;
const STATUS_CLOSE_RE = /<\/status\s*>/i;
let initialized = false;
let rebuildQueued = false;
let settings = { ...DEFAULT_SETTINGS };

function loadSettings() {
    const context = getContext();
    const allSettings = context.extensionSettings || {};
    const saved = allSettings[SETTINGS_KEY] || {};
    settings = { ...DEFAULT_SETTINGS, ...saved };
    if (!THEMES.includes(settings.theme)) settings.theme = DEFAULT_SETTINGS.theme;
    if (!LAYOUTS.includes(settings.layout)) settings.layout = DEFAULT_SETTINGS.layout;
    allSettings[SETTINGS_KEY] = settings;
    context.saveSettingsDebounced?.();
}
function saveSettings() {
    getContext().saveSettingsDebounced?.();
    queueRebuild();
}
async function initSettingsUI() {
    const context = getContext();
    if (typeof context.renderExtensionTemplateAsync !== "function") return;
    try {
        const html = await context.renderExtensionTemplateAsync("third-party/Dynamic-Status-HUD", "settings", {});
        const host = document.querySelector("#extensions_settings2, #extensions_settings");
        if (!host || document.querySelector("#dsh-settings")) return;
        host.insertAdjacentHTML("beforeend", html);
        const root = document.querySelector("#dsh-settings");
        if (!root) return;
        root.querySelectorAll("[data-dsh-setting]").forEach(input => {
            const key = input.dataset.dshSetting;
            if (!(key in DEFAULT_SETTINGS)) return;
            if (input.type === "checkbox") input.checked = Boolean(settings[key]);
            else input.value = String(settings[key] ?? DEFAULT_SETTINGS[key]);
            const handler = () => {
                settings[key] = input.type === "checkbox" ? input.checked : input.value;
                if (key === "theme" && settings.theme !== "custom") {
                    const colorInput = root.querySelector('[data-dsh-setting="accentColor"]');
                    if (colorInput) colorInput.disabled = settings.theme !== "custom";
                }
                saveSettings();
            };
            input.addEventListener("change", handler);
            if (key === "theme") {
                const colorInput = root.querySelector('[data-dsh-setting="accentColor"]');
                if (colorInput) colorInput.disabled = settings.theme !== "custom";
            }
        });
    } catch (error) {
        console.error("[" + EXTENSION_ID + "] Failed to initialize settings UI:", error);
    }
}
function getMessageElement(messageId) {
    const id = String(messageId);
    if (!/^\d+$/.test(id)) return null;
    return document.querySelector('.mes[mesid="' + id + '"] .mes_text');
}
function updateStatusSourceVisibility(target) {
    if (!target) return;
    target.querySelectorAll('[data-dsh-status-source="true"]').forEach(element => {
        element.hidden = false;
        delete element.dataset.dshStatusSource;
    });
    const shouldHide = settings.enabled && settings.hideSource && !settings.debug;
    target.classList.toggle("dsh-hide-status-source", shouldHide);
    if (!shouldHide) return;
    target.querySelectorAll("status").forEach(element => element.dataset.dshStatusSource = "true");
    let insideStatus = false;
    for (const child of Array.from(target.children)) {
        if (child.classList.contains("dsh-panel")) continue;
        const content = child.textContent || "";
        if (!insideStatus && STATUS_OPEN_RE.test(content)) insideStatus = true;
        if (insideStatus) {
            child.dataset.dshStatusSource = "true";
            if (STATUS_CLOSE_RE.test(content)) insideStatus = false;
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
    updateStatusSourceVisibility(target);
    if (!settings.enabled) return true;
    const panel = renderStatusPanel(characters, settings);
    if (panel) target.append(panel);
    return Boolean(panel);
}
function scheduleRender(messageId, characters) {
    for (const delay of RENDER_RETRY_DELAYS) window.setTimeout(() => renderForMessage(messageId, characters), delay);
}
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
    setLocalVariable(STATE_KEY, JSON.stringify({
        characters, updatedAt: new Date().toISOString(),
        lastMessageId: entries.length ? entries[entries.length - 1].messageId : null,
    }));
    setLocalVariable(HISTORY_KEY, JSON.stringify({ entries: entries.slice(-100) }));
    clearRenderedPanels();
    for (const entry of entries) scheduleRender(Number(entry.messageId), entry.characters);
}
function queueRebuild() {
    if (rebuildQueued) return;
    rebuildQueued = true;
    window.setTimeout(() => { rebuildQueued = false; rebuildFromChat(); }, 80);
}
function init() {
    if (initialized) return;
    initialized = true;
    loadSettings();
    const requiredEvents = [
        event_types.MESSAGE_RECEIVED, event_types.MESSAGE_UPDATED, event_types.MESSAGE_EDITED,
        event_types.MESSAGE_SWIPED, event_types.MESSAGE_DELETED, event_types.MESSAGE_SWIPE_DELETED,
        event_types.MORE_MESSAGES_LOADED, event_types.CHAT_CHANGED,
    ];
    if (requiredEvents.some(eventName => !eventName)) {
        console.error("[" + EXTENSION_ID + "] Some host events are unavailable; lifecycle support may be limited.");
    }
    for (const eventName of requiredEvents.filter(Boolean)) eventSource.on(eventName, queueRebuild);
    initSettingsUI();
    console.info("[" + EXTENSION_ID + "] loaded");
    window.setTimeout(rebuildFromChat, 500);
}
init();
