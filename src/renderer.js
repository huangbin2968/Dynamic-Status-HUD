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
function openCharacterEditor(root, character, actions) {
    root.querySelector(".dsh-editor-overlay")?.remove();
    const overlay = element("div", "dsh-history-overlay dsh-editor-overlay");
    const panel = element("section", "dsh-history-panel dsh-editor-panel");
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "编辑角色状态");
    const header = element("header", "dsh-history-header");
    header.append(element("strong", "dsh-history-title", "✦ 编辑角色"));
    const close = element("button", "dsh-action", "关闭"); close.type = "button"; close.addEventListener("click", () => overlay.remove()); header.append(close); panel.append(header);
    const body = element("div", "dsh-editor-body"); const controls = {};
    const fieldLocks = { ...(actions.onGetFieldLocks?.(character) || {}) };
    const lockControls = {};
    const addLockControl = (key, label) => {
        const wrap = element("label", "dsh-lock-toggle");
        const checkbox = element("input"); checkbox.type = "checkbox"; checkbox.checked = fieldLocks[key] === true;
        const text = element("span", "", "锁定此项：" + label);
        wrap.append(checkbox, text); lockControls[key] = checkbox; body.append(wrap);
    };
    const bulkLockTools = element("div", "dsh-lock-bulk-tools");
    const lockAll = element("button", "dsh-action", "全部锁定"); lockAll.type = "button";
    const unlockAll = element("button", "dsh-action", "全部解锁"); unlockAll.type = "button";
    const syncLockControls = locked => { for (const checkbox of Object.values(lockControls)) checkbox.checked = locked; for (const row of fieldsList.children) if (row._dshLock) row._dshLock.checked = locked; };
    lockAll.addEventListener("click", () => syncLockControls(true));
    unlockAll.addEventListener("click", () => syncLockControls(false));
    bulkLockTools.append(lockAll, unlockAll);
    body.append(bulkLockTools);
    const addInput = (key, label, multiline = false) => {
        const wrap = element("label", "dsh-editor-field"); wrap.append(element("span", "", label));
        const input = element(multiline ? "textarea" : "input", "dsh-editor-input");
        if (!multiline) input.type = "text"; input.value = typeof character[key] === "string" ? character[key] : ""; input.rows = multiline ? 3 : 1;
        controls[key] = input; wrap.append(input); body.append(wrap);
    };
    addInput("name", "姓名"); addInput("identity", "身份"); addInput("thought", "想法", true); addInput("appearance", "当前形象", true);
    addInput("location", "所在位置"); addInput("mood", "情绪"); addInput("relationship", "关系");
    for (const [key, label] of [["name","姓名"],["identity","身份"],["thought","想法"],["appearance","当前形象"],["location","所在位置"],["mood","情绪"],["relationship","关系"],["fields","全部自定义字段"],["hostMemberId","酒馆成员绑定"],["avatar","头像"]]) addLockControl(key, label);
    addInput("hostMemberId", "酒馆成员 ID（手动绑定）");
    const memberWrap = element("label", "dsh-editor-field dsh-member-picker");
    memberWrap.append(element("span", "", "选择当前群聊成员"));
    const memberSelect = element("select", "dsh-editor-input");
    const emptyOption = element("option", "", "不绑定 / 解除绑定"); emptyOption.value = ""; memberSelect.append(emptyOption);
    const members = Array.isArray(actions.onGroupMembers?.()) ? actions.onGroupMembers() : [];
    for (const member of members) {
        const option = element("option", "", member.name + " · " + member.avatar);
        option.value = member.id; memberSelect.append(option);
    }
    memberSelect.value = controls.hostMemberId.value;
    const memberPreview = element("div", "dsh-member-preview");
    const previewImage = element("img", "dsh-member-preview-image");
    const previewName = element("span", "dsh-member-preview-name", "未绑定成员");
    const updatePreview = () => {
        const member = members.find(item => item.id === memberSelect.value);
        previewName.textContent = member ? member.name + " · " + member.avatar : "未绑定成员";
        if (member) { previewImage.src = member.avatarUrl; previewImage.alt = member.name + " 头像"; previewImage.hidden = false; }
        else { previewImage.removeAttribute("src"); previewImage.hidden = true; }
    };
    memberSelect.addEventListener("change", () => { controls.hostMemberId.value = memberSelect.value; updatePreview(); });
    updatePreview();
    memberPreview.append(previewImage, previewName);
    memberWrap.append(memberSelect, memberPreview);
    if (!members.length) memberWrap.append(element("small", "dsh-member-empty", "当前环境未检测到群聊成员；仍可手动填写成员头像文件名。"));
    body.append(memberWrap);
    body.append(element("div", "dsh-editor-section-title", "自定义状态字段"));
    const fieldsList = element("div", "dsh-editor-fields");
    const addField = (field = {}) => {
        const row = element("div", "dsh-editor-field-row");
        const label = element("input", "dsh-editor-input"); label.type = "text"; label.placeholder = "字段名称"; label.maxLength = 100; label.value = typeof field.label === "string" ? field.label : "";
        const value = element("textarea", "dsh-editor-input"); value.placeholder = "字段内容"; value.rows = 2; value.value = typeof field.value === "string" ? field.value : "";
        const lockLabel = element("label", "dsh-custom-field-lock");
        const lock = element("input"); lock.type = "checkbox";
        lock.checked = fieldLocks["field:" + label.value] === true;
        lockLabel.append(lock, element("span", "", "锁定"));
        const remove = element("button", "dsh-action dsh-danger", "删除"); remove.type = "button"; remove.addEventListener("click", () => row.remove());
        row.append(label, value, lockLabel, remove); row._dshLabel = label; row._dshValue = value; row._dshLock = lock; fieldsList.append(row);
    };
    for (const field of (Array.isArray(character.fields) ? character.fields : [])) addField(field);
    const add = element("button", "dsh-action", "＋ 添加字段"); add.type = "button"; add.addEventListener("click", () => addField());
    body.append(fieldsList, add);
    const footer = element("footer", "dsh-editor-footer");
    const cancel = element("button", "dsh-action", "取消"); cancel.type = "button"; cancel.addEventListener("click", () => overlay.remove());
    const save = element("button", "dsh-action dsh-settings-save", "保存修改"); save.type = "button";
    save.addEventListener("click", () => {
        if (!controls.name.value.trim()) { window.alert("角色姓名不能为空。"); controls.name.focus(); return; }
        const patch = Object.fromEntries(Object.entries(controls).map(([key, input]) => [key, input.value.trim()]));
        patch.fields = Array.from(fieldsList.children).map(row => ({ label: row._dshLabel.value.trim(), value: row._dshValue.value })).filter(field => field.label && field.value.trim()).slice(0, 100);
        if (actions.onSaveCharacter(character, patch)) {
            for (const [key, checkbox] of Object.entries(lockControls)) actions.onSetFieldLock?.(character, key, checkbox.checked);
            for (const row of fieldsList.children) {
                const label = row._dshLabel.value.trim();
                if (label) actions.onSetFieldLock?.(character, "field:" + label, row._dshLock.checked);
            }
            if (Object.values(lockControls).every(checkbox => checkbox.checked)) actions.onSetAllFieldLocks?.(character, true);
            else if (Object.values(lockControls).every(checkbox => !checkbox.checked)) actions.onSetAllFieldLocks?.(character, false);
            overlay.remove();
        }
    });
    footer.append(cancel, save); panel.append(body, footer); overlay.append(panel);
    overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });
    root.append(overlay); controls.name.focus();
}
function renderCharacter(root, character, actions, chatKey) {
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
    const activeLocks = actions.onGetFieldLocks?.(character) || {};
    if (Object.values(activeLocks).some(Boolean)) title.append(element("span", "dsh-lock-indicator", "🔒 部分状态已锁定"));
    if (character.identity) title.append(element("p", "dsh-identity", character.identity));
    const bindingStatus = actions.onGroupBindingStatus?.(character);
    if (bindingStatus) {
        title.append(element("div", "dsh-binding-status is-" + bindingStatus.state, bindingStatus.label));
        if (bindingStatus.state === "missing" || bindingStatus.state === "conflict") {
            const clearBinding = element("button", "dsh-action dsh-binding-clear", "解除绑定");
            clearBinding.type = "button";
            clearBinding.addEventListener("click", () => actions.onClearGroupBinding?.(character));
            title.append(clearBinding);
        }
    }
    identity.append(title);
    heading.append(identity);
    const controls = element("div", "dsh-card-controls");
    const edit = element("button", "dsh-action", "编辑");
    edit.type = "button";
    edit.addEventListener("click", () => openCharacterEditor(root, character, actions));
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

function openHistory(root, actions) {
    root.querySelector(".dsh-history-overlay")?.remove();
    const overlay = element("div", "dsh-history-overlay");
    overlay.setAttribute("role", "presentation");
    const panel = element("section", "dsh-history-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "状态历史");
    const header = element("header", "dsh-history-header");
    header.append(element("strong", "dsh-history-title", "✦ 状态历史"));
    const close = element("button", "dsh-action", "关闭");
    close.type = "button";
    close.addEventListener("click", () => overlay.remove());
    header.append(close);
    panel.append(header);

    const history = Array.isArray(actions.onHistory?.()) ? actions.onHistory() : [];
    const characters = Array.isArray(actions.onCharacters?.()) ? actions.onCharacters() : [];
    const timelineHeading = element("div", "dsh-history-timeline-heading");
    timelineHeading.append(element("strong", "", "角色状态时间线"));
    timelineHeading.append(element("small", "", "按时间倒序查看每位角色的状态变化"));
    panel.append(timelineHeading);
    const filters = element("div", "dsh-history-filters");
    const characterFilter = element("select", "dsh-setting-select");
    characterFilter.setAttribute("aria-label", "按角色筛选历史");
    const allOption = element("option", "", "全部角色");
    allOption.value = "";
    characterFilter.append(allOption);
    for (const character of characters) {
        const option = element("option", "", character.name);
        option.value = character.id;
        characterFilter.append(option);
    }
    const fieldFilter = element("select", "dsh-setting-select");
    fieldFilter.setAttribute("aria-label", "按变化字段筛选历史");
    for (const [value, label] of [["", "全部字段"], ["name", "姓名"], ["identity", "身份"], ["thought", "想法"], ["appearance", "形象"], ["location", "位置"], ["mood", "情绪"], ["relationship", "关系"], ["fields", "自定义字段"], ["avatar", "头像"]]) {
        const option = element("option", "", label); option.value = value; fieldFilter.append(option);
    }
    const typeFilter = element("select", "dsh-setting-select");
    typeFilter.setAttribute("aria-label", "按事件类型筛选历史");
    for (const [value, label] of [["", "全部事件"], ["status-update", "状态更新"], ["status-reconciled", "消息编辑 / 删除回滚"], ["character-created", "角色创建"], ["character-edited", "角色编辑"], ["character-removed", "角色移除"], ["backup-restored", "备份恢复"], ["legacy-state-migrated", "旧数据迁移"]]) {
        const option = element("option", "", label);
        option.value = value;
        typeFilter.append(option);
    }
    const search = element("input", "dsh-history-search");
    search.type = "search";
    search.placeholder = "搜索角色、事件或消息 ID…";
    search.setAttribute("aria-label", "搜索状态历史");
    filters.append(characterFilter, fieldFilter, typeFilter, search);
    panel.append(filters);

    const list = element("div", "dsh-history-list");
    const labels = {
        "status-update": "状态更新",
        "status-reconciled": "消息编辑 / 删除回滚",
        "character-created": "角色创建",
        "character-removed": "角色移除",
        "character-edited": "角色编辑",
        "backup-restored": "备份恢复",
        "legacy-state-migrated": "旧数据迁移"
    };
    const renderList = () => {
        list.replaceChildren();
        const selectedCharacter = characterFilter.value;
        const selectedType = typeFilter.value;
        const selectedField = fieldFilter.value;
        const query = search.value.trim().toLocaleLowerCase();
        const filtered = [...history].reverse().filter(item => {
            if (selectedCharacter && item.characterId !== selectedCharacter && !(Array.isArray(item.changes) && item.changes.some(change => change.characterId === selectedCharacter))) return false;
            if (selectedType && item.type !== selectedType) return false;
            if (selectedField && !(Array.isArray(item.changes) && item.changes.some(change => (change.fields || []).includes(selectedField)))) return false;
            if (query) {
                const changeText = Array.isArray(item.changes) ? item.changes.flatMap(change => [change.name, change.characterId, change.kind, ...(change.fields || [])]).join(" ") : "";
                const haystack = [item.name, item.characterId, item.messageId, item.type, labels[item.type], item.source, changeText]
                    .filter(Boolean).join(" ").toLocaleLowerCase();
                if (!haystack.includes(query)) return false;
            }
            return true;
        });
        if (!filtered.length) {
            list.append(element("p", "dsh-empty", history.length ? "没有符合筛选条件的记录。" : "当前聊天还没有历史记录。"));
            return;
        }
        for (const item of filtered) {
            const row = element("article", "dsh-history-item");
            const top = element("div", "dsh-history-item-top");
            top.append(element("strong", "dsh-history-event", labels[item.type] || "状态事件"));
            let time = "时间未知";
            if (item.at) {
                const parsed = new Date(item.at);
                if (!Number.isNaN(parsed.getTime())) time = parsed.toLocaleString();
            }
            top.append(element("time", "dsh-history-time", time));
            row.append(top);
            const detail = item.name || item.characterId || (Number.isInteger(item.messageIndex) ? "消息 #" + (item.messageIndex + 1) : "");
            if (detail) row.append(element("div", "dsh-history-detail", detail));
            if (item.messageId) row.append(element("div", "dsh-history-detail", "消息 ID：" + item.messageId));
            if (Array.isArray(item.changes)) {
                const changes = element("div", "dsh-history-changes");
                for (const change of item.changes) {
                    const kind = change.kind === "added" ? "新增角色" : change.kind === "removed" ? "移除角色" : "更新字段";
                    const line = element("div", "dsh-history-change", (change.name || change.characterId) + " · " + kind);
                    if (change.fields?.length) line.append(element("small", "dsh-history-change-fields", change.fields.join("、")));
                    if (Array.isArray(change.fieldChanges)) {
                        for (const fieldChange of change.fieldChanges) {
                            const detail = element("div", "dsh-history-field-diff");
                            detail.append(element("strong", "", fieldChange.key));
                            detail.append(element("div", "dsh-history-before", "原值：" + (fieldChange.before === null ? "（无）" : JSON.stringify(fieldChange.before))));
                            detail.append(element("div", "dsh-history-after", "新值：" + (fieldChange.after === null ? "（无）" : JSON.stringify(fieldChange.after))));
                            line.append(detail);
                        }
                    }
                    changes.append(line);
                }
                if (changes.childElementCount) row.append(changes);
            }
            list.append(row);
        }
    };
    characterFilter.addEventListener("change", renderList);
    typeFilter.addEventListener("change", renderList);
    search.addEventListener("input", renderList);
    renderList();
    panel.append(list);
    overlay.append(panel);
    overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });
    root.append(overlay);
    close.focus();
    const onKey = event => {
        if (event.key === "Escape" && overlay.isConnected) {
            overlay.remove();
            document.removeEventListener("keydown", onKey);
        }
    };
    document.addEventListener("keydown", onKey);
}

function openSettings(root, actions) {
    root.querySelector(".dsh-settings-overlay")?.remove();
    const overlay = element("div", "dsh-history-overlay dsh-settings-overlay");
    const panel = element("section", "dsh-history-panel dsh-settings-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "状态栏设置");
    const header = element("header", "dsh-history-header");
    header.append(element("strong", "dsh-history-title", "✦ 状态栏设置"));
    const close = element("button", "dsh-action", "关闭");
    close.type = "button";
    close.addEventListener("click", () => overlay.remove());
    header.append(close);
    panel.append(header);
    const body = element("div", "dsh-settings-body");
    const current = actions.onGetSettings?.() || { inlineEnabled: true, autoSnapshotHours: 24 };
    const inlineRow = element("label", "dsh-setting-row");
    const inlineText = element("span", "dsh-setting-copy");
    inlineText.append(element("strong", "", "聊天内嵌状态栏"), element("small", "", "在包含状态数据的消息下方显示状态卡片"));
    const inline = element("input");
    inline.type = "checkbox";
    inline.checked = Boolean(current.inlineEnabled);
    inlineRow.append(inlineText, inline);
    body.append(inlineRow);
    const themeRow = element("label", "dsh-setting-row");
    const themeText = element("span", "dsh-setting-copy");
    themeText.append(element("strong", "", "界面主题"), element("small", "", "同步应用到状态抽屉和聊天内嵌卡片"));
    const theme = element("select", "dsh-setting-select");
    for (const [value, label] of [["black-gold", "黑金幻想"], ["moon-blue", "月夜深蓝"], ["violet", "秘境暗紫"]]) {
        const option = element("option", "", label);
        option.value = value;
        theme.append(option);
    }
    theme.value = current.theme || "black-gold";
    themeRow.append(themeText, theme);
    body.append(themeRow);
    const backupRow = element("label", "dsh-setting-row");
    const backupText = element("span", "dsh-setting-copy");
    backupText.append(element("strong", "", "自动快照"), element("small", "", "按所选周期保存当前聊天的状态和历史"));
    const interval = element("select", "dsh-setting-select");
    for (const [value, label] of [[0, "关闭"], [24, "每 24 小时"], [168, "每 7 天"]]) {
        const option = element("option", "", label);
        option.value = String(value);
        interval.append(option);
    }
    interval.value = String(current.autoSnapshotHours);
    backupRow.append(backupText, interval);
    body.append(backupRow);
    const snapshotsTitle = element("div", "dsh-snapshot-heading");
    snapshotsTitle.append(element("strong", "", "当前聊天的快照"));
    const make = element("button", "dsh-action", "立即创建");
    make.type = "button";
    snapshotsTitle.append(make);
    body.append(snapshotsTitle);
    const snapshotList = element("div", "dsh-snapshot-list");
    const renderSnapshots = () => {
        snapshotList.replaceChildren();
        const snapshots = actions.onSnapshots?.() || [];
        if (!snapshots.length) snapshotList.append(element("p", "dsh-empty", "还没有快照。"));
        for (const item of snapshots) {
            const row = element("div", "dsh-snapshot-row");
            const info = element("div", "dsh-snapshot-info");
            const date = new Date(item.at);
            info.append(element("strong", "", Number.isNaN(date.getTime()) ? "时间未知" : date.toLocaleString()));
            info.append(element("small", "", item.reason === "automatic" ? "自动快照" : "手动快照"));
            const restore = element("button", "dsh-action", "恢复");
            restore.type = "button";
            restore.addEventListener("click", () => {
                if (!window.confirm("恢复此快照会替换当前聊天的状态数据。建议先导出当前备份。确定继续吗？")) return;
                if (actions.onRestoreSnapshot?.(item.id)) {
                    window.alert("快照已恢复。");
                    overlay.remove();
                } else window.alert("快照恢复失败。");
            });
            row.append(info, restore);
            snapshotList.append(row);
        }
    };
    make.addEventListener("click", () => {
        if (actions.onCreateSnapshot?.()) window.alert("快照已创建。");
        renderSnapshots();
    });
    body.append(snapshotList);
    const footer = element("footer", "dsh-settings-footer");
    const save = element("button", "dsh-action dsh-settings-save", "保存设置");
    save.type = "button";
    save.addEventListener("click", () => {
        actions.onSaveSettings?.({ inlineEnabled: inline.checked, autoSnapshotHours: Number(interval.value), theme: theme.value });
        overlay.remove();
    });
    footer.append(save);
    body.append(footer);
    panel.append(body);
    overlay.append(panel);
    overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });
    root.append(overlay);
    renderSnapshots();
    close.focus();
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
    const settingsButton = element("button", "dsh-action", "设置");
    settingsButton.type = "button";
    settingsButton.addEventListener("click", () => openSettings(root, actions));
    const historyButton = element("button", "dsh-action", "历史");
    historyButton.type = "button";
    historyButton.addEventListener("click", () => openHistory(root, actions));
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
            if (selected.size > 5_000_000) { window.alert("备份文件超过 5 MB，已拒绝导入。"); return; }
            const parsed = JSON.parse(await selected.text());
            if (!window.confirm("导入备份会替换当前聊天的状态数据。建议先导出当前备份。确定继续吗？")) return;
            if (!actions.onImport(parsed)) window.alert("备份文件无效、数据不完整或版本不兼容，当前状态未更改。");
            else window.alert("备份导入成功。");
        } catch { window.alert("无法读取备份文件，请确认它是有效的 JSON。"); }
        file.value = "";
    });
    restore.addEventListener("click", () => file.click());
    const close = element("button", "dsh-action dsh-close", "收起");
    close.type = "button";
    close.addEventListener("click", () => tab.click());
    tools.append(count, settingsButton, historyButton, add, backup, restore, close, file);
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
    for (const character of characters) content.append(renderCharacter(root, character, actions, state.chatKey));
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
export function renderInlineStatus(messageElement, payload, theme = "black-gold") {
    if (!messageElement) return false;
    messageElement.querySelectorAll(":scope > .dsh-inline-status").forEach(node => node.remove());
    if (!payload || !Array.isArray(payload.characters) || !payload.characters.length) return false;
    const wrapper = element("section", "dsh-inline-status");
    wrapper.dataset.theme = ["black-gold", "moon-blue", "violet"].includes(theme) ? theme : "black-gold";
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
