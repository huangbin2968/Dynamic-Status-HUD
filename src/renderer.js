function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function addDetail(container, label, value) {
    if (typeof value !== "string" || !value.trim()) return;
    const row = element("div", "dsh-detail");
    row.append(element("span", "dsh-detail-label", label));
    row.append(element("span", "dsh-detail-value", value));
    container.append(row);
}

function renderCharacter(character) {
    const card = element("article", "dsh-character");
    const heading = element("div", "dsh-character-heading");
    const title = element("div", "dsh-character-title");
    title.append(element("h3", "dsh-name", character.name));
    if (character.identity) title.append(element("p", "dsh-identity", character.identity));
    heading.append(title);
    const toggle = element("button", "dsh-collapse", "−");
    toggle.type = "button";
    toggle.setAttribute("aria-label", `Toggle ${character.name} details`);
    heading.append(toggle);
    card.append(heading);

    const body = element("div", "dsh-character-body");
    addDetail(body, "想法", character.thought);
    addDetail(body, "当前形象", character.appearance);
    addDetail(body, "所在位置", character.location);
    addDetail(body, "情绪", character.mood);
    addDetail(body, "关系", character.relationship);
    if (Array.isArray(character.fields)) {
        for (const field of character.fields) addDetail(body, field.label, field.value);
    }
    if (!body.childElementCount) {
        body.append(element("p", "dsh-empty", "等待该角色的状态数据…"));
    }
    toggle.addEventListener("click", () => {
        const collapsed = body.hidden;
        body.hidden = !collapsed;
        toggle.textContent = collapsed ? "−" : "+";
        toggle.setAttribute("aria-expanded", String(collapsed));
    });
    card.append(body);
    return card;
}

export function mountHud() {
    let root = document.getElementById("dynamic-status-hud");
    if (root) return root;
    root = element("section", "dsh-hud");
    root.id = "dynamic-status-hud";
    root.setAttribute("aria-label", "动态状态栏");
    const header = element("header", "dsh-header");
    const brand = element("div", "dsh-brand");
    brand.append(element("span", "dsh-mark", "✦"));
    brand.append(element("span", "dsh-heading", "动态状态栏"));
    const count = element("span", "dsh-count", "0 位角色");
    count.dataset.roleCount = "true";
    header.append(brand, count);
    root.append(header);
    const content = element("div", "dsh-content");
    content.dataset.content = "true";
    root.append(content);
    document.body.append(root);
    return root;
}

export function renderHud(root, state) {
    if (!root?.isConnected) return;
    const content = root.querySelector("[data-content]");
    const count = root.querySelector("[data-role-count]");
    content.replaceChildren();
    const characters = Array.isArray(state?.characters) ? state.characters : [];
    count.textContent = `${characters.length} 位角色`;
    if (!characters.length) {
        content.append(element("p", "dsh-empty dsh-empty-main", "尚无角色状态。AI 输出 <status> JSON </status> 后将在这里显示。"));
        return;
    }
    for (const character of characters) content.append(renderCharacter(character));
}