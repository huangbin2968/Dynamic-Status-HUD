function textElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = String(text == null ? "" : text);
    return element;
}

export function renderStatusPanel(characters, settings = {}) {
    if (!Array.isArray(characters) || characters.length === 0) return null;
    const root = document.createElement("section");
    root.className = "dsh-panel" + (settings.compact ? " dsh-panel--compact" : "");
    root.setAttribute("aria-label", "动态状态栏");
    if (settings.showHeader !== false) {
        root.append(textElement("div", "dsh-panel__header", "📋 动态状态栏"));
    }

    for (const character of characters) {
        const card = document.createElement("article");
        card.className = "dsh-card";
        card.dataset.characterId = String(character.id || "");
        card.append(textElement("h3", "dsh-card__name", character.name || "未命名角色"));
        for (const item of (Array.isArray(character.items) ? character.items : [])) {
            const row = document.createElement("div");
            row.className = "dsh-item";
            row.append(textElement("span", "dsh-item__label", item.label));
            row.append(textElement("span", "dsh-item__value", item.value));
            card.append(row);
        }
        if (character.comment) card.append(textElement("p", "dsh-card__comment", character.comment));
        root.append(card);
    }
    return root;
}
