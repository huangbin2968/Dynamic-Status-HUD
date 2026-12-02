import { getContext } from "../../../extensions.js";
import { eventSource, event_types } from "../../../../script.js";
import { setLocalVariable } from "../../../../variables.js";
import { parseStatusPayload, mergeCharacterStates } from "./src/status-parser.js";
import { renderStatusPanel } from "./src/renderer.js";
import { createChangeSet } from "./src/change-tracker.js";

const EXTENSION_ID = "dynamic-status-hud";
const STATE_KEY = "dsh_state_v1";
const HISTORY_KEY = "dsh_history_v1";
const SETTINGS_KEY = "dynamic_status_hud";
const DEFAULT_SETTINGS = Object.freeze({
    enabled: true, hideSource: true, showHeader: true, compact: false, debug: false,
    theme: "gold", layout: "vertical", accentColor: "#c9a45c", showComments: true,
    characterOverrides: {}, historyLimit: 100,
});
const THEMES = ["gold", "sakura", "ocean", "violet", "emerald", "custom"];
const LAYOUTS = ["vertical", "grid", "horizontal"];
const RENDER_RETRY_DELAYS = [0, 100, 300, 800];
const STATUS_OPEN_RE = /<status(?:\s[^>]*)?>/i;
const STATUS_CLOSE_RE = /<\/status\s*>/i;
let initialized = false;
let rebuildQueued = false;
let settings = { ...DEFAULT_SETTINGS };
let historyEntries = [];

function loadSettings() {
    const context = getContext();
    context.extensionSettings ??= {};
    const allSettings = context.extensionSettings;
    const saved = allSettings[SETTINGS_KEY] || {};
    settings = { ...DEFAULT_SETTINGS, ...saved };
    settings.characterOverrides = saved.characterOverrides && typeof saved.characterOverrides === "object" ? saved.characterOverrides : {};
    if (!THEMES.includes(settings.theme)) settings.theme = DEFAULT_SETTINGS.theme;
    if (!LAYOUTS.includes(settings.layout)) settings.layout = DEFAULT_SETTINGS.layout;
    settings.historyLimit = Math.max(20, Math.min(500, Number.parseInt(settings.historyLimit, 10) || DEFAULT_SETTINGS.historyLimit));
    allSettings[SETTINGS_KEY] = settings;
    context.saveSettingsDebounced?.();
}
function saveSettings() {
    getContext().saveSettingsDebounced?.();
    queueRebuild();
}
function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = filename; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportSettingsBackup() {
    const backup = {
        format: "dynamic-status-hud-settings", version: 1,
        exportedAt: new Date().toISOString(), settings: JSON.parse(JSON.stringify(settings)),
    };
    downloadJson("dynamic-status-hud-settings-backup.json", backup);
}
async function importSettingsBackup(file, root) {
    if (!file || file.size > 1024 * 1024) throw new Error("文件为空或超过 1 MB");
    const backup = JSON.parse(await file.text());
    if (backup?.format !== "dynamic-status-hud-settings" || backup?.version !== 1 || !backup.settings || typeof backup.settings !== "object") {
        throw new Error("备份文件格式不受支持");
    }
    const imported = backup.settings;
    const next = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (key === "characterOverrides") continue;
        if (typeof imported[key] === typeof DEFAULT_SETTINGS[key]) next[key] = imported[key];
    }
    if (!THEMES.includes(next.theme)) next.theme = DEFAULT_SETTINGS.theme;
    if (!LAYOUTS.includes(next.layout)) next.layout = DEFAULT_SETTINGS.layout;
    next.historyLimit = Math.max(20, Math.min(500, Number.parseInt(next.historyLimit, 10) || DEFAULT_SETTINGS.historyLimit));
    const sourceOverrides = imported.characterOverrides;
    if (sourceOverrides && typeof sourceOverrides === "object" && !Array.isArray(sourceOverrides)) {
        next.characterOverrides = {};
        for (const [id, value] of Object.entries(sourceOverrides)) {
            if (!value || typeof value !== "object" || Array.isArray(value)) continue;
            next.characterOverrides[id] = {
                hidden: Boolean(value.hidden), displayName: typeof value.displayName === "string" ? value.displayName.slice(0, 80) : "",
                hiddenFields: Array.isArray(value.hiddenFields) ? value.hiddenFields.filter(v => typeof v === "string").slice(0, 200) : [],
                fieldOrder: Array.isArray(value.fieldOrder) ? value.fieldOrder.filter(v => typeof v === "string").slice(0, 200) : [],
                accentColor: /^#[0-9a-f]{6}$/i.test(value.accentColor || "") ? value.accentColor : "",
            };
        }
    }
    settings = next;
    const context = getContext();
    context.extensionSettings ??= {};
    context.extensionSettings[SETTINGS_KEY] = settings;
    context.saveSettingsDebounced?.();
    root.querySelectorAll("[data-dsh-setting]").forEach(input => {
        const key = input.dataset.dshSetting;
        if (!(key in settings)) return;
        if (input.type === "checkbox") input.checked = Boolean(settings[key]);
        else input.value = String(settings[key]);
    });
    renderCharacterManager(root); renderHistoryTimeline(root); queueRebuild();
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
            input.addEventListener("change", () => {
                settings[key] = input.type === "checkbox" ? input.checked : (key === "historyLimit" ? Math.max(20, Math.min(500, Number.parseInt(input.value, 10) || DEFAULT_SETTINGS.historyLimit)) : input.value);
                if (key === "theme" && settings.theme !== "custom") {
                    const colorInput = root.querySelector('[data-dsh-setting="accentColor"]');
                    if (colorInput) colorInput.disabled = settings.theme !== "custom";
                }
                saveSettings();
            });
            if (key === "theme") {
                const colorInput = root.querySelector('[data-dsh-setting="accentColor"]');
                if (colorInput) colorInput.disabled = settings.theme !== "custom";
            }
        });
        const exportButton = root.querySelector("#dsh-export-settings");
        exportButton?.addEventListener("click", exportSettingsBackup);
        const importInput = root.querySelector("#dsh-import-settings");
        importInput?.addEventListener("change", async () => {
            const file = importInput.files?.[0];
            if (!file) return;
            try { await importSettingsBackup(file, root); window.alert("设置备份已导入。状态历史会根据当前聊天重新生成。"); }
            catch (error) { window.alert("导入失败：" + (error?.message || "文件无效")); }
            finally { importInput.value = ""; }
        });
        renderCharacterManager(root);
        renderHistoryTimeline(root);
    } catch (error) {
        console.error("[" + EXTENSION_ID + "] Failed to initialize settings UI:", error);
    }
}
function getCharactersInChat() {
    const chat = getContext().chat;
    if (!Array.isArray(chat)) return [];
    let characters = [];
    for (const message of chat) {
        if (!message || message.is_user || message.is_system || typeof message.mes !== "string") continue;
        characters = mergeCharacterStates(characters, parseStatusPayload(message.mes));
    }
    return characters;
}
function ensureCharacterOverride(id) {
    settings.characterOverrides ??= {};
    settings.characterOverrides[id] ??= { hidden: false, displayName: "", hiddenFields: [], fieldOrder: [], accentColor: "" };
    const value = settings.characterOverrides[id];
    value.hiddenFields = Array.isArray(value.hiddenFields) ? value.hiddenFields : [];
    value.fieldOrder = Array.isArray(value.fieldOrder) ? value.fieldOrder : [];
    return value;
}
function saveCharacterOverrides() {
    const context = getContext();
    context.extensionSettings ??= {};
    context.extensionSettings[SETTINGS_KEY] = settings;
    context.saveSettingsDebounced?.();
    queueRebuild();
}
function renderCharacterManager(root) {
    const host = root.querySelector("#dsh-character-manager");
    if (!host) return;
    host.replaceChildren();
    const characters = getCharactersInChat();
    if (!characters.length) {
        const empty = document.createElement("p");
        empty.className = "dsh-settings__hint";
        empty.textContent = "当前聊天还没有可管理的角色。AI 输出状态栏后，这里会自动列出角色。";
        host.append(empty);
        return;
    }
    for (const character of characters) {
        const override = ensureCharacterOverride(character.id);
        const section = document.createElement("section");
        section.className = "dsh-character-setting";
        const heading = document.createElement("h4");
        heading.textContent = character.name || character.id;
        section.append(heading);
        const hiddenLabel = document.createElement("label");
        hiddenLabel.className = "dsh-settings__row";
        const hidden = document.createElement("input");
        hidden.type = "checkbox"; hidden.checked = Boolean(override.hidden);
        hidden.addEventListener("change", () => { override.hidden = hidden.checked; saveCharacterOverrides(); });
        hiddenLabel.append(hidden, document.createTextNode("隐藏此角色卡片"));
        section.append(hiddenLabel);
        const nameWrap = document.createElement("label"); nameWrap.className = "dsh-settings__field";
        const nameCaption = document.createElement("span"); nameCaption.textContent = "卡片显示名称";
        const nameInput = document.createElement("input"); nameInput.type = "text"; nameInput.maxLength = 80;
        nameInput.placeholder = character.name || "留空使用原名"; nameInput.value = override.displayName || "";
        nameInput.addEventListener("change", () => { override.displayName = nameInput.value.trim(); saveCharacterOverrides(); });
        nameWrap.append(nameCaption, nameInput); section.append(nameWrap);
        const colorWrap = document.createElement("label"); colorWrap.className = "dsh-settings__field";
        const colorCaption = document.createElement("span"); colorCaption.textContent = "卡片强调色";
        const colorInput = document.createElement("input"); colorInput.type = "color";
        colorInput.value = /^#[0-9a-f]{6}$/i.test(override.accentColor) ? override.accentColor : "#c9a45c";
        colorInput.addEventListener("change", () => { override.accentColor = colorInput.value; saveCharacterOverrides(); });
        colorWrap.append(colorCaption, colorInput); section.append(colorWrap);
        const fieldsTitle = document.createElement("div"); fieldsTitle.className = "dsh-settings__subheading";
        fieldsTitle.textContent = "显示字段（取消勾选即隐藏）"; section.append(fieldsTitle);
        for (const item of character.items || []) {
            const fieldLabel = document.createElement("label"); fieldLabel.className = "dsh-settings__row dsh-field-toggle";
            const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.checked = !override.hiddenFields.includes(item.label);
            checkbox.addEventListener("change", () => {
                override.hiddenFields = checkbox.checked ? override.hiddenFields.filter(label => label !== item.label) : [...new Set([...override.hiddenFields, item.label])];
                saveCharacterOverrides();
            });
            fieldLabel.append(checkbox, document.createTextNode(item.label)); section.append(fieldLabel);
        }
        const orderTitle = document.createElement("div"); orderTitle.className = "dsh-settings__subheading";
        orderTitle.textContent = "字段顺序（使用上移/下移调整）"; section.append(orderTitle);
        const ordered = [...(character.items || [])].sort((a,b) => {
            const ai=override.fieldOrder.indexOf(a.label), bi=override.fieldOrder.indexOf(b.label);
            return (ai<0?9999:ai)-(bi<0?9999:bi);
        });
        ordered.forEach((item, position) => {
            const line=document.createElement("div"); line.className="dsh-order-row";
            const label=document.createElement("span"); label.textContent=item.label; line.append(label);
            for (const direction of ["up","down"]) {
                const button=document.createElement("button"); button.type="button"; button.textContent=direction==="up"?"上移":"下移";
                button.disabled=direction==="up"?position===0:position===ordered.length-1;
                button.addEventListener("click",()=>{
                    const current=ordered.map(entry=>entry.label), target=direction==="up"?position-1:position+1;
                    [current[position],current[target]]=[current[target],current[position]]; override.fieldOrder=current;
                    saveCharacterOverrides(); renderCharacterManager(root);
                });
                line.append(button);
            }
            section.append(line);
        });
        host.append(section);
    }
}
function renderHistoryTimeline(root) {
    const host = root.querySelector("#dsh-history-timeline");
    if (!host) return;
    host.replaceChildren();
    const title = document.createElement("div"); title.className = "dsh-settings__subheading"; title.textContent = "状态历史浏览器"; host.append(title);
    const controls = document.createElement("div"); controls.className = "dsh-history-controls";
    const makeField = (captionText, control) => { const label=document.createElement("label"); label.className="dsh-settings__field"; const caption=document.createElement("span"); caption.textContent=captionText; label.append(caption,control); return label; };
    const filter=document.createElement("select"); filter.setAttribute("aria-label","按角色筛选状态变化");
    const all=document.createElement("option"); all.value="*"; all.textContent="全部角色"; filter.append(all);
    const characterMap=new Map();
    for(const entry of historyEntries) for(const change of entry.changes?.characters||[]) if(change.id) characterMap.set(String(change.id),change.name||change.id);
    for(const [id,name] of characterMap){const option=document.createElement("option");option.value=id;option.textContent=name;filter.append(option);}
    const search=document.createElement("input");search.type="search";search.placeholder="角色名、字段名或新旧内容";search.setAttribute("aria-label","搜索状态变化");
    const range=document.createElement("select");
    for(const [value,label] of [["all","全部时间"],["1","最近 24 小时"],["7","最近 7 天"],["30","最近 30 天"]]){const option=document.createElement("option");option.value=value;option.textContent=label;range.append(option);}
    controls.append(makeField("筛选角色",filter),makeField("搜索变化",search),makeField("时间范围",range));host.append(controls);
    const summary=document.createElement("div");summary.className="dsh-history-summary";host.append(summary);
    const exportButton=document.createElement("button");exportButton.type="button";exportButton.className="dsh-history-export";exportButton.textContent="导出当前筛选历史（JSON）";host.append(exportButton);
    const list=document.createElement("div");list.className="dsh-history-list";host.append(list);
    const timestamp=entry=>{if(typeof entry.timestamp==="number")return entry.timestamp;const parsed=Date.parse(entry.timestamp);return Number.isNaN(parsed)?null:parsed;};
    const renderEntries=()=>{
        list.replaceChildren();const selectedId=filter.value,query=search.value.trim().toLocaleLowerCase(),days=range.value==="all"?null:Number(range.value),now=Date.now();
        const filtered=historyEntries.filter(entry=>{
            const changes=entry.changes||{},relevant=(changes.characters||[]).filter(change=>selectedId==="*"||String(change.id)===selectedId);
            if(!relevant.length)return false;
            if(!((changes.added||0)+(changes.updated||0)+(changes.removed||0)+(changes.presenceChanges||0)>0||relevant.some(change=>change.nameChanged||change.fieldChanges?.length)))return false;
            if(days!==null){const time=timestamp(entry);if(time===null||time<now-days*86400000)return false;}
            if(query){const haystack=relevant.map(change=>[change.name,change.id,...(change.fieldChanges||[]).flatMap(field=>[field.label,field.previousValue,field.currentValue,field.type])].join(" ")).join(" ").toLocaleLowerCase();if(!haystack.includes(query))return false;}
            return true;
        });
        const totals={added:0,updated:0,removed:0,presence:0};
        for(const entry of filtered)for(const change of (entry.changes.characters||[]).filter(c=>selectedId==="*"||String(c.id)===selectedId)){
            for(const field of change.fieldChanges||[])if(field.type==="added")totals.added++;else if(field.type==="updated")totals.updated++;else if(field.type==="removed")totals.removed++;
            if(change.presenceChanged)totals.presence++;
        }
        summary.textContent="匹配 "+filtered.length+" 条记录 · 新增 "+totals.added+" · 更新 "+totals.updated+" · 移除 "+totals.removed+" · 角色状态变化 "+totals.presence;
        exportButton.disabled=!filtered.length||selectedId==="*";exportButton.title=selectedId==="*"?"请先选择一个角色，再导出该角色的历史":"";
        exportButton.onclick=()=>{
            const payload={format:"dynamic-status-hud-character-history",version:1,exportedAt:new Date().toISOString(),character:{id:selectedId,name:characterMap.get(selectedId)||selectedId},filters:{search:search.value.trim(),range:range.value},entries:filtered.map(entry=>({messageId:entry.messageId,timestamp:entry.timestamp,changes:{characters:(entry.changes.characters||[]).filter(c=>String(c.id)===selectedId)}}))};
            downloadJson("dynamic-status-hud-history-"+selectedId.replace(/[^a-z0-9_-]/gi,"_")+".json",payload);
        };
        if(!filtered.length){const empty=document.createElement("p");empty.className="dsh-settings__hint";empty.textContent="当前筛选条件下没有状态变化记录。";list.append(empty);return;}
        for(const entry of [...filtered].reverse()){
            const row=document.createElement("details");row.className="dsh-history-entry";
            const relevant=(entry.changes.characters||[]).filter(c=>selectedId==="*"||String(c.id)===selectedId),date=new Date(timestamp(entry)??NaN);
            const summaryLine=document.createElement("summary");summaryLine.textContent=(Number.isNaN(date.getTime())?"时间未知":date.toLocaleString())+" · "+relevant.map(c=>c.name||c.id).join("、")+" · "+relevant.reduce((n,c)=>n+(c.fieldChanges||[]).length,0)+" 项字段变化";row.append(summaryLine);
            for(const change of relevant){
                const heading=document.createElement("div");heading.className="dsh-history-entry__names";heading.textContent=(change.name||change.id)+(change.nameChanged?"（身份名称变化）":"");row.append(heading);
                for(const field of change.fieldChanges||[]){
                    const line=document.createElement("div");line.className="dsh-history-field";
                    const label=document.createElement("strong");label.textContent=field.label+" · "+({added:"新增",updated:"更新",removed:"移除"}[field.type]||field.type);line.append(label);
                    if(field.type!=="added"){const before=document.createElement("div");before.className="dsh-history-value dsh-history-value--before";before.textContent="旧值："+String(field.previousValue??"（无）");line.append(before);}
                    if(field.type!=="removed"){const after=document.createElement("div");after.className="dsh-history-value dsh-history-value--after";after.textContent="新值："+String(field.currentValue??"（无）");line.append(after);}
                    row.append(line);
                }
                if(change.presenceChanged){const presence=document.createElement("div");presence.className="dsh-history-value";presence.textContent="角色状态："+(change.previousPresence||"active")+" → "+(change.currentPresence||"active");row.append(presence);}
            }
            list.append(row);
        }
    };
    filter.addEventListener("change",renderEntries);search.addEventListener("input",renderEntries);range.addEventListener("change",renderEntries);renderEntries();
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
function renderForMessage(messageId, characters, changes = null) {
    const target = getMessageElement(messageId);
    if (!target) return false;
    target.querySelectorAll(":scope > .dsh-panel").forEach(element => element.remove());
    updateStatusSourceVisibility(target);
    if (!settings.enabled) return true;
    const panel = renderStatusPanel(characters, settings, changes);
    if (panel) target.append(panel);
    return Boolean(panel);
}
function scheduleRender(messageId, characters, changes = null) {
    for (const delay of RENDER_RETRY_DELAYS) window.setTimeout(() => renderForMessage(messageId, characters, changes), delay);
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
        const previous = JSON.parse(JSON.stringify(characters));
        characters = mergeCharacterStates(characters, parsed);
        const changes = createChangeSet(previous, characters);
        entries.push({
            messageId: String(index),
            timestamp: message.send_date || new Date().toISOString(),
            characters: JSON.parse(JSON.stringify(characters)),
            changes,
        });
    });
    setLocalVariable(STATE_KEY, JSON.stringify({
        characters, updatedAt: new Date().toISOString(),
        lastMessageId: entries.length ? entries[entries.length - 1].messageId : null,
    }));
    historyEntries = entries.slice(-settings.historyLimit);
    setLocalVariable(HISTORY_KEY, JSON.stringify({ entries: historyEntries }));
    const settingsRoot = document.querySelector("#dsh-settings");
    if (settingsRoot) { renderCharacterManager(settingsRoot); renderHistoryTimeline(settingsRoot); }
    clearRenderedPanels();
    for (const entry of entries) scheduleRender(Number(entry.messageId), entry.characters, entry.changes);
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
