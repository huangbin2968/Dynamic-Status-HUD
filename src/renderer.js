function textElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = String(text == null ? "" : text);
    return element;
}
function presenceLabel(presence) {
    return ({ active: "在场", away: "暂时离场", exited: "永久退场" })[presence] || "状态未知";
}
export function renderStatusPanel(characters, settings = {}, changeSet = null) {
    if (!Array.isArray(characters) || characters.length === 0) return null;
    const theme = ["gold","sakura","ocean","violet","emerald","custom"].includes(settings.theme) ? settings.theme : "gold";
    const layout = ["vertical","grid","horizontal"].includes(settings.layout) ? settings.layout : "vertical";
    const root = document.createElement("section");
    root.className = "dsh-panel dsh-theme-" + theme + " dsh-layout-" + layout + (settings.compact ? " dsh-panel--compact" : "");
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
    const visibleCharacters = characters.filter(character => !settings.characterOverrides?.[character.id]?.hidden);
    if (!visibleCharacters.length) return null;
    const overview = textElement("div", "dsh-panel__overview", "当前追踪 " + visibleCharacters.length + " 位角色");
    root.append(overview);
    const cards = document.createElement("div");
    cards.className = "dsh-panel__cards";
    for (const character of visibleCharacters) {
        const override = settings.characterOverrides?.[character.id] || {};
        if (override.hidden) continue;
        const change = changesById.get(character.id);
        const card = document.createElement("article");
        card.className = "dsh-card" + (change?.isNew ? " dsh-card--new" : "");
        card.dataset.characterId = String(character.id || "");
        card.dataset.presence = character.presence || "active";
        card.setAttribute("aria-label", (override.displayName || character.name || "未命名角色") + "的状态卡片");
        if (/^#[0-9a-f]{6}$/i.test(override.accentColor || "")) card.style.setProperty("--dsh-card-accent", override.accentColor);
        const cardTop = document.createElement("div");
        cardTop.className = "dsh-card__top";
        cardTop.append(textElement("h3", "dsh-card__name", override.displayName || character.name || "未命名角色"));
        cardTop.append(textElement("span", "dsh-card__status", presenceLabel(character.presence || "active")));
        card.append(cardTop);
        if (character.presence === "away" || character.presence === "exited") {
            card.classList.add(character.presence === "exited" ? "dsh-card--exited" : "dsh-card--away");
        }
        if (change?.presenceChanged) card.append(textElement("div", "dsh-card__presence-change",
            "角色状态：" + presenceLabel(change.previousPresence) + " → " + presenceLabel(change.currentPresence)));
        if (change && ((change.addedFields || []).length || (change.updatedFields || []).length || (change.removedFields || []).length)) {
            const parts = [];
            if ((change.addedFields || []).length) parts.push("新增 " + change.addedFields.length);
            if ((change.updatedFields || []).length) parts.push("更新 " + change.updatedFields.length);
            if ((change.removedFields || []).length) parts.push("移除 " + change.removedFields.length);
            if (change.nameChanged) parts.push("名称变化");
            card.append(textElement("div", "dsh-card__change", parts.join(" · ")));
        }
        const hiddenFields = new Set(Array.isArray(override.hiddenFields) ? override.hiddenFields : []);
        const order = Array.isArray(override.fieldOrder) ? override.fieldOrder : [];
        const allItems = Array.isArray(character.items) ? character.items : [];
        const visibleItems = allItems.filter(item => !hiddenFields.has(item.label)).sort((a,b) => {
            const ai=order.indexOf(a.label), bi=order.indexOf(b.label); return (ai<0?9999:ai)-(bi<0?9999:bi);
        });
        for (const item of visibleItems) {
            const fieldChanges = Array.isArray(change?.fieldChanges) ? change.fieldChanges : [];
            const fieldChange = fieldChanges.find(entry => entry.label === item.label);
            const row = document.createElement("div");
            row.className = "dsh-item dsh-item--" + (item.category || "other") + (fieldChange ? " dsh-item--" + fieldChange.type : "");
            row.dataset.category = item.category || "other";
            row.setAttribute("aria-label", item.label + "：" + item.value);
            row.append(textElement("span", "dsh-item__label", item.label));
            row.append(textElement("span", "dsh-item__value", item.value));
            card.append(row);
        }
        for (const removed of change?.removedFields || []) card.append(textElement("div", "dsh-card__removed", "已移除：" + removed));
        if (settings.showComments !== false && character.comment) card.append(textElement("p", "dsh-card__comment", character.comment));
        const details = document.createElement("details");
        details.className = "dsh-card__details";
        const summary = document.createElement("summary");
        summary.textContent = "查看完整资料";
        details.append(summary);
        const meta = textElement("div", "dsh-card__detail-meta", "角色 ID：" + (character.id || "未知") + " · " + presenceLabel(character.presence || "active"));
        details.append(meta);
        const detailList = document.createElement("div");
        detailList.className = "dsh-card__detail-list";
        if (!allItems.length) detailList.append(textElement("p", "dsh-settings__hint", "暂无状态字段"));
        for (const item of allItems) {
            const detailRow = document.createElement("div");
            detailRow.className = "dsh-card__detail-row";
            detailRow.append(textElement("span", "dsh-card__detail-label", item.label + (item.category ? " · " + item.category : "")));
            detailRow.append(textElement("span", "dsh-card__detail-value", item.value));
            detailList.append(detailRow);
        }
        details.append(detailList);
        if (character.comment) details.append(textElement("p", "dsh-card__comment", "旁观者短评：" + character.comment));
        card.append(details);
        cards.append(card);
    }
    root.append(cards);
    return root;
}