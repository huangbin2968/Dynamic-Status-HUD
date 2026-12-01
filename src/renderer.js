function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function addDetail(container, label, value) {
    if (typeof value !== "string" || !value.trim()) return;
    const row = element("div", "dsh-detail");
    row.append(element("span", "dsh-detail-label", label), element("span", "dsh-detail-value", value));
    container.append(row);
}
function renderCharacter(character, actions) {
    const card = element("article", "dsh-character");
    const heading = element("div", "dsh-character-heading");
    const title = element("div", "dsh-character-title");
    title.append(element("h3", "dsh-name", character.name));
    if (character.identity) title.append(element("p", "dsh-identity", character.identity));
    heading.append(title);
    const controls = element("div", "dsh-card-controls");
    const edit = element("button", "dsh-action", "编辑");
    edit.type = "button";
    edit.addEventListener("click", () => actions.onEdit(character));
    const remove = element("button", "dsh-action dsh-danger", "移除");
    remove.type = "button";
    remove.addEventListener("click", () => actions.onRemove(character));
    const toggle = element("button", "dsh-collapse", "−");
    toggle.type = "button";
    toggle.setAttribute("aria-label", "折叠 " + character.name + " 状态");
    toggle.setAttribute("aria-expanded", "true");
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
    toggle.addEventListener("click", () => {
        body.hidden = !body.hidden;
        toggle.textContent = body.hidden ? "+" : "−";
        toggle.setAttribute("aria-expanded", String(!body.hidden));
    });
    card.append(body);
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
    root = element("section", "dsh-hud");
    root.id = "dynamic-status-hud";
    root.setAttribute("aria-label", "动态状态栏");
    const header = element("header", "dsh-header");
    const brand = element("div", "dsh-brand");
    brand.append(element("span", "dsh-mark", "✦"), element("span", "dsh-heading", "动态状态栏"));
    const tools = element("div", "dsh-tools");
    const count = element("span", "dsh-count", "0 位角色");
    count.dataset.roleCount = "true";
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
    tools.append(count, backup, restore, file);
    header.append(brand, tools);
    root.append(header);
    const content = element("div", "dsh-content");
    content.dataset.content = "true";
    root.append(content);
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
    for (const character of characters) content.append(renderCharacter(character, actions));
}