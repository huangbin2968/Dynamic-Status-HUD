function textElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = String(text == null ? "" : text);
    return element;
}
export function renderStatusPanel(characters, settings = {}) {
    if (!Array.isArray(characters) || characters.length === 0) return null;
    const theme = ["gold","sakura","ocean","violet","emerald","custom"].includes(settings.theme) ? settings.theme : "gold";
    const layout = ["vertical","grid","horizontal"].includes(settings.layout) ? settings.layout : "vertical";
    const root = document.createElement("section");
    root.className = "dsh-panel dsh-theme-" + theme + " dsh-layout-" + layout
        + (settings.compact ? " dsh-panel--compact" : "");
    root.setAttribute("aria-label", "动态状态栏");
    if (theme === "custom" && /^#[0-9a-f]{6}$/i.test(settings.accentColor || "")) {
        root.style.setProperty("--dsh-accent", settings.accentColor);
    }
    if (settings.showHeader !== false) root.append(textElement("div", "dsh-panel__header", "📋 动态状态栏"));
    const cards = document.createElement("div");
    cards.className = "dsh-panel__cards";
    for (const character of characters) {
        const override = settings.characterOverrides?.[character.id] || {};
        if (override.hidden) continue;
        const card = document.createElement("article");
        card.className = "dsh-card";
        card.dataset.characterId = String(character.id || "");
        if (/^#[0-9a-f]{6}$/i.test(override.accentColor || "")) card.style.setProperty("--dsh-card-accent", override.accentColor);
        card.append(textElement("h3", "dsh-card__name", override.displayName || character.name || "未命名角色"));
        const hiddenFields = new Set(Array.isArray(override.hiddenFields) ? override.hiddenFields : []);
        const order = Array.isArray(override.fieldOrder) ? override.fieldOrder : [];
        const visibleItems = (Array.isArray(character.items) ? character.items : []).filter(item => !hiddenFields.has(item.label)).sort((a,b) => {
            const ai=order.indexOf(a.label), bi=order.indexOf(b.label); return (ai<0?9999:ai)-(bi<0?9999:bi);
        });
        for (const item of visibleItems) {
            const row = document.createElement("div");
            row.className = "dsh-item dsh-item--" + (item.category || "other");
            row.dataset.category = item.category || "other";
            row.append(textElement("span", "dsh-item__label", item.label));
            row.append(textElement("span", "dsh-item__value", item.value));
            card.append(row);
        }
        if (settings.showComments !== false && character.comment) {
            card.append(textElement("p", "dsh-card__comment", character.comment));
        }
        cards.append(card);
    }
    root.append(cards);
    return root;
}
