function textElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = String(text == null ? "" : text);
    return element;
}
export function renderStatusPanel(characters, settings = {}, changeSet = null) {
    if (!Array.isArray(characters) || characters.length === 0) return null;
    const theme = ["gold","sakura","ocean","violet","emerald","custom"].includes(settings.theme) ? settings.theme : "gold";
    const layout = ["vertical","grid","horizontal"].includes(settings.layout) ? settings.layout : "vertical";
    const root = document.createElement("section");
    root.className = "dsh-panel dsh-theme-" + theme + " dsh-layout-" + layout
        + (settings.compact ? " dsh-panel--compact" : "");
    root.setAttribute("aria-label", "动态状态栏");
    if (theme === "custom" && /^#[0-9a-f]{6}$/i.test(settings.accentColor || "")) root.style.setProperty("--dsh-accent", settings.accentColor);
    if (settings.showHeader !== false) root.append(textElement("div", "dsh-panel__header", "📋 动态状态栏"));
    const changesById = new Map((changeSet?.characters || []).map(change => [change.id, change]));
    if (changeSet && (changeSet.added || changeSet.updated || changeSet.removed || changeSet.presenceChanges)) {
        const parts = [];
        if (changeSet.added) parts.push("新增 " + changeSet.added);
        if (changeSet.updated) parts.push("更新 " + changeSet.updated);
        if (changeSet.removed) parts.push("移除 " + changeSet.removed);
        if (changeSet.presenceChanges) parts.push("角色状态变化 " + changeSet.presenceChanges);
        root.append(textElement("div", "dsh-change-summary", parts.join(" · ")));
    }
    const cards = document.createElement("div");
    cards.className = "dsh-panel__cards";
    for (const character of characters) {
        const override = settings.characterOverrides?.[character.id] || {};
        if (override.hidden) continue;
        const change = changesById.get(character.id);
        const card = document.createElement("article");
        card.className = "dsh-card" + (change?.isNew ? " dsh-card--new" : "");
        card.dataset.characterId = String(character.id || "");
        if (/^#[0-9a-f]{6}$/i.test(override.accentColor || "")) card.style.setProperty("--dsh-card-accent", override.accentColor);
        card.append(textElement("h3", "dsh-card__name", override.displayName || character.name || "未命名角色"));
        if (character.presence === "away" || character.presence === "exited") {
            card.classList.add(character.presence === "exited" ? "dsh-card--exited" : "dsh-card--away");
            card.append(textElement("span", "dsh-presence-badge", character.presence === "exited" ? "永久退场" : "暂时离场"));
        }
        if (change?.presenceChanged) {
            const labels = { active: "在场", away: "暂时离场", exited: "永久退场" };
            card.append(textElement("div", "dsh-card__presence-change", "角色状态：" + (labels[change.previousPresence] || "未知") + " → " + (labels[change.currentPresence] || "未知")));
        }
        if (change && (change.addedFields.length || change.updatedFields.length || change.removedFields.length)) {
            const parts = [];
            if (change.addedFields.length) parts.push("新增 " + change.addedFields.length);
            if (change.updatedFields.length) parts.push("更新 " + change.updatedFields.length);
            if (change.removedFields.length) parts.push("移除 " + change.removedFields.length);
            if (change.nameChanged) parts.push("名称变化");
            card.append(textElement("div", "dsh-card__change", parts.join(" · ")));
        }
        const hiddenFields = new Set(Array.isArray(override.hiddenFields) ? override.hiddenFields : []);
        const order = Array.isArray(override.fieldOrder) ? override.fieldOrder : [];
        const visibleItems = (Array.isArray(character.items) ? character.items : []).filter(item => !hiddenFields.has(item.label)).sort((a,b) => {
            const ai=order.indexOf(a.label), bi=order.indexOf(b.label); return (ai<0?9999:ai)-(bi<0?9999:bi);
        });
        for (const item of visibleItems) {
            const fieldChange = change?.fieldChanges.find(entry => entry.label === item.label);
            const row = document.createElement("div");
            row.className = "dsh-item dsh-item--" + (item.category || "other") + (fieldChange ? " dsh-item--" + fieldChange.type : "");
            row.dataset.category = item.category || "other";
            row.append(textElement("span", "dsh-item__label", item.label));
            row.append(textElement("span", "dsh-item__value", item.value));
            card.append(row);
        }
        for (const removed of change?.removedFields || []) card.append(textElement("div", "dsh-card__removed", "已移除：" + removed));
        if (settings.showComments !== false && character.comment) card.append(textElement("p", "dsh-card__comment", character.comment));
        cards.append(card);
    }
    root.append(cards);
    return root;
}
