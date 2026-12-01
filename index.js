import { eventSource, event_types } from "../../../../scripts/events.js";
import { getContext } from "../../../../scripts/extensions.js";
import { parseStatusPayload } from "./src/parser.js";
import { detectHostCapabilities, getMountedMessageIndex, isRelevantChatMutation } from "./src/host-compat.js";
import { createChatSurfaceParticipant } from "./src/chat-surface.js";
import { getActiveGroupMembers, getGroupBindingStatus, resolveBoundGroupAvatar } from "./src/host-adapter.js";
import { createStatusStore } from "./src/store.js";
import { mountHud, renderHud, renderInlineStatus } from "./src/renderer.js";

const EXTENSION_ID = "dynamic-status-hud";
const store = createStatusStore(EXTENSION_ID);
let root = null;
let activeChatKey = null;
let snapshotTimer = null;
let chatObserver = null;
let observedChatRoot = null;
let inlineFrame = 0;
let managedSurfaceWarningShown = false;
let hostMode = null;
let participantRegistration = null;
let eventListenersRegistered = false;
const SETTINGS_KEY = EXTENSION_ID + ":settings:v1";
const DEFAULT_SETTINGS = { inlineEnabled: true, autoSnapshotHours: 24, theme: "black-gold" };
const THEMES = new Set(["black-gold", "moon-blue", "violet"]);
function getSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
        return {
            inlineEnabled: typeof saved?.inlineEnabled === "boolean" ? saved.inlineEnabled : DEFAULT_SETTINGS.inlineEnabled,
            autoSnapshotHours: [0, 24, 168].includes(Number(saved?.autoSnapshotHours)) ? Number(saved.autoSnapshotHours) : DEFAULT_SETTINGS.autoSnapshotHours,
            theme: THEMES.has(saved?.theme) ? saved.theme : DEFAULT_SETTINGS.theme
        };
    } catch { return { ...DEFAULT_SETTINGS }; }
}
function saveSettings(settings) {
    const clean = {
        inlineEnabled: Boolean(settings?.inlineEnabled),
        autoSnapshotHours: [0, 24, 168].includes(Number(settings?.autoSnapshotHours)) ? Number(settings.autoSnapshotHours) : 24,
        theme: THEMES.has(settings?.theme) ? settings.theme : DEFAULT_SETTINGS.theme
    };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean)); } catch (error) { console.warn("[Dynamic Status HUD] settings could not be saved", error); }
    return clean;
}

function messageText(message) {
    if (!message) return "";
    if (typeof message.mes === "string") return message.mes;
    if (typeof message.message === "string") return message.message;
    return "";
}
function getChatKey(context) {
    const character = context?.characterId ?? context?.character?.avatar ?? "solo";
    const group = context?.groupId ?? context?.group_id ?? "";
    const chat = context?.chatMetadata?.chat_id ?? context?.chatMetadata?.chatId ?? "";
    return [group || "character", character, chat || context?.chat?.[0]?.send_date || "default"].join(":");
}
function resolveHostAvatar(character) {
    const context = getContext();
    if (context?.groupId !== undefined && context?.groupId !== null && context?.groupId !== "") return resolveBoundGroupAvatar(character, context);
    const characterIndex = context?.characterId;
    const hostCharacter = Number.isInteger(characterIndex) ? context?.characters?.[characterIndex] : context?.character;
    if (!hostCharacter || hostCharacter.name !== character.name || typeof hostCharacter.avatar !== "string") return null;
    return "/characters/" + encodeURIComponent(hostCharacter.avatar);
}
function getActions() {
    return {
        onAddCharacter() {
            const name = window.prompt("角色姓名");
            if (!name?.trim()) return;
            const identity = window.prompt("角色身份（可留空）", "");
            if (identity === null) return;
            if (!store.addCharacter({ id: "manual-" + Date.now().toString(36), name: name.trim(), identity }, "user")) {
                window.alert("创建角色失败，请检查角色名称。");
            }
            refreshHud();
        },
        onSaveCharacter(character, patch) {
            const binding = typeof patch.hostMemberId === "string" ? patch.hostMemberId.trim() : "";
            if (binding && store.getState().characters.some(item => item.id !== character.id && item.hostMemberId === binding)) {
                window.alert("这个酒馆成员已经绑定给其他状态角色。请先解除原绑定。");
                return false;
            }
            const ok = store.updateCharacter(character.id, patch, "user");
            if (!ok) window.alert("保存角色状态失败，请重试。");
            else refreshHud();
            return ok;
        },
        onGetFieldLocks(character) { return store.getState().userOverrides?.locks?.[character.id] || {}; },
        onSetAllFieldLocks(character, locked) {
            const ok = store.setAllFieldLocks(character.id, locked);
            if (ok) refreshHud();
            return ok;
        },
        onSetFieldLock(character, key, locked) {
            const ok = store.setFieldLock(character.id, key, locked);
            if (ok) refreshHud();
            return ok;
        },
        onGroupMembers() { return getActiveGroupMembers(getContext()); },
        onGroupBindingStatus(character) { return getGroupBindingStatus(character, store.getState().characters, getContext()); },
        onClearGroupBinding(character) {
            const ok = store.updateCharacter(character.id, { hostMemberId: "" }, "user");
            if (ok) refreshHud();
            return ok;
        },
        onEdit(character) {
            const thought = window.prompt("角色想法", character.thought || "");
            if (thought === null) return;
            const appearance = window.prompt("当前形象", character.appearance || "");
            if (appearance === null) return;
            store.updateCharacter(character.id, { thought, appearance }, "user");
            refreshHud();
        },
        onRemove(character) {
            if (!window.confirm("从当前聊天的状态栏移除「" + character.name + "」？")) return;
            store.removeCharacter(character.id, "user");
            refreshHud();
        },
        onAvatarChange(character, dataUrl) {
            if (store.updateCharacter(character.id, { avatar: dataUrl, avatarLocked: true }, "user")) refreshHud();
        },
        onAvatarLock(character, locked) {
            store.updateCharacter(character.id, { avatarLocked: locked }, "user");
            refreshHud();
        },
        onAvatarClear(character) {
            store.updateCharacter(character.id, { avatar: "", avatarLocked: false }, "user");
            refreshHud();
        },
        onResolveAvatar: resolveHostAvatar,
        onHistory() { return store.getState().history; },
        onGetSettings() { return getSettings(); },
        onSaveSettings(settings) {
            const saved = saveSettings(settings);
            rebuildFromChat();
            return saved;
        },
        onSnapshots() { return store.getSnapshots(); },
        onCreateSnapshot() { return store.createSnapshot("manual"); },
        onRestoreSnapshot(id) {
            const ok = store.restoreSnapshot(id);
            if (ok) refreshHud();
            return ok;
        },
        onExport() { return store.exportBackup(); },
        onImport(backup) {
            const ok = store.importBackup(backup);
            if (ok) refreshHud();
            return ok;
        }
    };
}
function refreshHud() {
    if (!root) return;
    root.dataset.theme = getSettings().theme;
    renderHud(root, store.getState(), getActions());
}
function removeInlineStatus(node) {
    node?.querySelectorAll?.(":scope > .dsh-inline-status").forEach(item => item.remove());
}
function renderMountedInlineStatuses() {
    const context = getContext();
    const chat = Array.isArray(context?.chat) ? context.chat : [];
    const settings = getSettings();
    const capabilities = detectHostCapabilities(context, window);
    // ChatSurface ownership is an explicit host decision. Do not mutate managed message DOM.
    if (capabilities.managedChatSurface) {
        if (!managedSurfaceWarningShown) {
            console.info("[Dynamic Status HUD] ChatSurface owns message projection; inline DOM decoration is paused. Drawer state remains available.");
            managedSurfaceWarningShown = true;
        }
        return;
    }
    const chatRoot = document.querySelector("#chat");
    if (!chatRoot) return;
    for (const node of chatRoot.querySelectorAll(".mes")) {
        const index = getMountedMessageIndex(node, chat.length);
        if (index === null) continue;
        const payload = parseStatusPayload(messageText(chat[index]));
        if (settings.inlineEnabled && payload) renderInlineStatus(node, payload, settings.theme);
        else removeInlineStatus(node);
    }
}
function scheduleMountedInlineRender() {
    if (inlineFrame) return;
    inlineFrame = requestAnimationFrame(() => {
        inlineFrame = 0;
        renderMountedInlineStatuses();
    });
}
function installChatObserver() {
    const chatRoot = document.querySelector("#chat");
    if (!chatRoot || chatRoot === observedChatRoot) return;
    chatObserver?.disconnect();
    observedChatRoot = chatRoot;
    chatObserver = new MutationObserver(records => {
        if (records.some(isRelevantChatMutation)) scheduleMountedInlineRender();
    });
    // Virtualized hosts may reuse an existing .mes node and only change its
    // mesid or replace descendants. Observe those changes as well as mounts.
    chatObserver.observe(chatRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["mesid", "data-mesid"]
    });
}
function rebuildFromChat() {
    const context = getContext();
    const chat = Array.isArray(context?.chat) ? context.chat : [];
    const key = getChatKey(context);
    if (key !== activeChatKey) {
        activeChatKey = key;
        store.setChat(key);
    }
    const entries = [];
    for (let index = 0; index < chat.length; index++) {
        const message = chat[index];
        const payload = parseStatusPayload(messageText(message));
        if (!payload) continue;
        const messageId = message?.mesId ?? message?.id ?? message?.send_date ?? String(index);
        entries.push({ payload, metadata: { messageIndex: index, messageId } });
    }
    store.rebuild(entries);
    if (hostMode !== "managed") {
        installChatObserver();
        renderMountedInlineStatuses();
    }
    refreshHud();
}
function initializeHud() {
    if (root || !document.body) return;
    root = mountHud(getActions());
    rebuildFromChat();
    if (hostMode !== "managed") installChatObserver();
    console.info("[Dynamic Status HUD] M2 drawer UI initialized (" + hostMode + " renderer)");
}
function registerMessageEvents() {
    if (eventListenersRegistered || !eventSource?.on) return;
    eventListenersRegistered = true;
    for (const name of ["MESSAGE_RECEIVED", "MESSAGE_SENT", "CHAT_CHANGED", "MESSAGE_UPDATED", "MESSAGE_EDITED"]) {
        const type = event_types?.[name];
        if (type) eventSource.on(type, rebuildFromChat);
    }
}
function deferHudInitialization() {
    if (document.body) initializeHud();
    else document.addEventListener("DOMContentLoaded", initializeHud, { once: true });
}

/** Register before the first chat projection and choose exactly one renderer. */
export function activate() {
    if (hostMode !== null) return;
    const capabilities = detectHostCapabilities(getContext(), window);
    const api = window.__TAURITAVERN__?.api?.chatSurface;
    if (capabilities.managedChatSurface) {
        if (api?.protocolVersion !== 1 || typeof api?.registerParticipant !== "function") {
            throw new Error("[Dynamic Status HUD] ChatSurface ownership is required, but Participant v1 is unavailable.");
        }
        hostMode = "managed";
        participantRegistration = api.registerParticipant(createChatSurfaceParticipant({
            getPayload(mesid) {
                const chat = getContext()?.chat;
                if (!Array.isArray(chat) || !Number.isInteger(mesid) || mesid < 0 || mesid >= chat.length) return null;
                return parseStatusPayload(messageText(chat[mesid]));
            },
            getSettings,
            render: renderInlineStatus
        }));
    } else {
        hostMode = "legacy";
    }
    registerMessageEvents();
    deferHudInitialization();
    console.info("[Dynamic Status HUD] Activated using " + hostMode + " message renderer");
}