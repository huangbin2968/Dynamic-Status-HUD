function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function safeUiGet(key, fallback) {
    try { const value = localStorage.getItem(key); return value === null ? fallback : value; }
    catch { return fallback; }
}
function safeUiSet(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { console.warn("[Dynamic Status HUD] UI preference could not be saved", error); }
}
function addDetail(container, label, value) {
    if (typeof value !== "string" || !value.trim()) return;
    const row = element("div", "dsh-detail");
    row.append(element("span", "dsh-detail-label", label), element("span", "dsh-detail-value", value));
    container.append(row);
}
function initials(name) {
    return Array.from(String(name || "?").trim()).slice(0, 2).join("") || "?";
}
function renderCharacter(character, actions, chatKey) {
    const card = element("article", "dsh-character");
    const heading = element("div", "dsh-character-heading");
    const identity = element("div", "dsh-card-identity");
    const avatarWrap = element("div", "dsh-avatar-wrap");
    const avatar = element("div", "dsh-avatar-fallback", initials(character.name));
    const avatarSrc = character.avatar || actions.onResolveAvatar?.(character);
    if (avatarSrc) {
        const image = element("img", "dsh-avatar");
        image.alt = character.name + " 头像";
        image.src = avatarSrc;
        image.addEventListener("error", () => image.remove(), { once: true });
        avatarWrap.append(image);
    }
    if (!avatarWrap.childElementCount) avatarWrap.append(avatar);
    identity.append(avatarWrap);
    const title = element("div", "dsh-character-title");
    title.append(element("h3", "dsh-name", character.name));
    if (character.identity) title.append(element("p", "dsh-identity", character.identity));
    identity.append(title);
    heading.append(identity);
    const controls = element("div", "dsh-card-controls");
    const edit = element("button", "dsh-action", "编辑");
    edit.type = "button";
    edit.addEventListener("click", () => actions.onEdit(character));
    const remove = element("button", "dsh-action dsh-danger", "移除");
    remove.type = "button";
    remove.addEventListener("click", () => actions.onRemove(character));
    const toggle = element("button", "dsh-collapse", "−");
    toggle.type = "button";
    const expandedKey = "dsh:expanded:" + encodeURIComponent(chatKey || "default") + ":" + encodeURIComponent(character.id);
    let expanded = safeUiGet(expandedKey, "true") !== "false";
    toggle.textContent = expanded ? "−" : "+";
    toggle.setAttribute("aria-label", (expanded ? "折叠 " : "展开 ") + character.name + " 状态");
    toggle.setAttribute("aria-expanded", String(expanded));
    controls.append(edit, remove, toggle);
    heading.append(controls);
    card.append(heading);

    const body = element("div", "dsh-character-body");
    addDetail(body, "想法", character.thought);
    addDetail(body, "当前形象", character.appearance);
    addDetail(body, "所在位置", character.location);
    addDetail(body, "情绪", character.mood);
    addDetail(body, "关系", character.relationship);
    if (Array.isArray(character.fields)) for (const field of character.fields) addDetail(body, field.label, field.value);
    if (!body.childElementCount) body.append(element("p", "dsh-empty", "等待该角色的状态数据…"));
    body.hidden = !expanded;
    toggle.addEventListener("click", () => {
        expanded = !expanded;
        body.hidden = !expanded;
        toggle.textContent = expanded ? "−" : "+";
        toggle.setAttribute("aria-expanded", String(expanded));
        safeUiSet(expandedKey, String(expanded));
    });
    card.append(body);

    const avatarTools = element("div", "dsh-avatar-tools");
    const upload = element("button", "dsh-action", "更换头像");
    upload.type = "button";
    const file = element("input");
    file.type = "file";
    file.accept = "image/png,image/jpeg,image/webp,image/gif";
    file.hidden = true;
    file.addEventListener("change", async () => {
        const selected = file.files?.[0];
        if (!selected) return;
        if (!/^image\/(png|jpeg|webp|gif)$/.test(selected.type) || selected.size > 1_500_000) {
            window.alert("请选择 PNG、JPG、WEBP 或 GIF 图片，文件不能超过 1.5 MB。");
            file.value = "";
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") actions.onAvatarChange(character, reader.result);
        };
        reader.onerror = () => window.alert("头像读取失败，请重试。");
        reader.readAsDataURL(selected);
        file.value = "";
    });
    upload.addEventListener("click", () => file.click());
    const lock = element("button", "dsh-action", character.avatarLocked ? "头像已锁定" : "锁定头像");
    lock.type = "button";
    lock.setAttribute("aria-pressed", String(Boolean(character.avatarLocked)));
    lock.addEventListener("click", () => actions.onAvatarLock(character, !character.avatarLocked));
    const clear = element("button", "dsh-action", "恢复自动");
    clear.type = "button";
    clear.addEventListener("click", () => actions.onAvatarClear(character));
    avatarTools.append(upload, lock, clear, file);
    card.append(avatarTools);
    return card;
}
function downloadBackup(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = element("a");
    link.href = url;
    link.download = "dynamic-status-hud-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
export function mountHud(actions) {
    let root = document.getElementById("dynamic-status-hud");
    if (root) return root;
    root = element("div", "dsh-shell");
    root.id = "dynamic-status-hud";
    const tab = element("button", "dsh-tab", "✦ 状态");
    tab.type = "button";
    tab.setAttribute("aria-controls", "dsh-drawer");
    tab.setAttribute("aria-expanded", safeUiGet("dsh:drawer-open", "true"));
    const drawer = element("section", "dsh-drawer");
    drawer.id = "dsh-drawer";
    drawer.setAttribute("aria-label", "动态状态栏");
    if (safeUiGet("dsh:drawer-open", "true") !== "true") drawer.classList.add("is-closed");
    tab.addEventListener("click", () => {
        const closed = drawer.classList.toggle("is-closed");
        tab.setAttribute("aria-expanded", String(!closed));
        safeUiSet("dsh:drawer-open", String(!closed));
    });
    const header = element("header", "dsh-header");
    const brand = element("div", "dsh-brand");
    brand.append(element("span", "dsh-mark", "✦"), element("span", "dsh-heading", "动态状态栏"));
    const tools = element("div", "dsh-tools");
    const count = element("span", "dsh-count", "0 位角色");
    count.dataset.roleCount = "true";
    const add = element("button", "dsh-action", "新增角色");
    add.type = "button";
    add.addEventListener("click", () => actions.onAddCharacter());
    const backup = element("button", "dsh-action", "导出");
    backup.type = "button";
    backup.addEventListener("click", () => downloadBackup(actions.onExport()));
    const restore = element("button", "dsh-action", "导入");
    restore.type = "button";
    const file = element("input");
    file.type = "file";
    file.accept = "application/json,.json";
    file.hidden = true;
    file.addEventListener("change", async () => {
        const selected = file.files?.[0];
        if (!selected) return;
        try {
            const parsed = JSON.parse(await selected.text());
            if (!actions.onImport(parsed)) window.alert("备份文件无效或版本不兼容。");
        } catch { window.alert("无法读取备份文件，请确认它是有效的 JSON。"); }
        file.value = "";
    });
    restore.addEventListener("click", () => file.click());
    const close = element("button", "dsh-action dsh-close", "收起");
    close.type = "button";
    close.addEventListener("click", () => tab.click());
    tools.append(count, add, backup, restore, close, file);
    header.append(brand, tools);
    drawer.append(header);
    const content = element("div", "dsh-content");
    content.dataset.content = "true";
    drawer.append(content);
    root.append(tab, drawer);
    document.body.append(root);
    return root;
}
export function renderHud(root, state, actions) {
    if (!root?.isConnected) return;
    const content = root.querySelector("[data-content]");
    const count = root.querySelector("[data-role-count]");
    content.replaceChildren();
    const characters = Array.isArray(state?.characters) ? state.characters : [];
    count.textContent = characters.length + " 位角色";
    if (!characters.length) {
        content.append(element("p", "dsh-empty dsh-empty-main", "尚无角色状态。AI 输出 <status> JSON </status> 后将在这里显示。"));
        return;
    }
    for (const character of characters) content.append(renderCharacter(character, actions, state.chatKey));
}

function renderInlineCharacter(character) {
    const card = element("section", "dsh-inline-character");
    const heading = element("div", "dsh-inline-heading");
    if (character.avatar) {
        const avatar = element("img", "dsh-inline-avatar");
        avatar.alt = character.name + " 头像";
        avatar.src = character.avatar;
        avatar.addEventListener("error", () => avatar.remove(), { once: true });
        heading.append(avatar);
    }
    const name = element("strong", "dsh-inline-name", character.name);
    heading.append(name);
    if (character.identity) heading.append(element("span", "dsh-inline-identity", character.identity));
    card.append(heading);
    const details = element("div", "dsh-inline-details");
    addDetail(details, "想法", character.thought);
    addDetail(details, "当前形象", character.appearance);
    addDetail(details, "位置", character.location);
    addDetail(details, "情绪", character.mood);
    addDetail(details, "关系", character.relationship);
    if (Array.isArray(character.fields)) for (const field of character.fields) addDetail(details, field.label, field.value);
    if (details.childElementCount) card.append(details);
    return card;
}

/** Attach a compact, safe HTML rendering to the matching host chat message. */
export function renderInlineStatus(messageElement, payload) {
    if (!messageElement) return false;
    messageElement.querySelectorAll(":scope > .dsh-inline-status").forEach(node => node.remove());
    if (!payload || !Array.isArray(payload.characters) || !payload.characters.length) return false;
    const wrapper = element("section", "dsh-inline-status");
    wrapper.setAttribute("aria-label", "本条消息的角色状态");
    const label = element("div", "dsh-inline-label", "✦ 本轮状态");
    wrapper.append(label);
    for (const character of payload.characters) {
        const normalized = character && typeof character.name === "string" ? character : null;
        if (normalized) wrapper.append(renderInlineCharacter(normalized));
    }
    if (!wrapper.querySelector(".dsh-inline-character")) return false;
    messageElement.append(wrapper);
    return true;
}
