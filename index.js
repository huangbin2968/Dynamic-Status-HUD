/* Dynamic Status Bar — TauriTavern / SillyTavern front-end extension */
(() => {
  "use strict";
  const ROOT_ID = "dsb-root", PREF_KEY = "dsb-ui-preferences-v1";
  const MARKER = /<!--\s*DSB_STATE\s*:\s*([\s\S]*?)\s*-->/g;
  const defaults = { collapsed: false, enabled: true };
  let prefs = { ...defaults }, observer = null, queued = false, fingerprint = "";

  function readPrefs() {
    try { prefs = { ...defaults, ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}") }; }
    catch (_) { prefs = { ...defaults }; }
  }
  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (_) {}
  }
  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[c]);
  }
  function latestState() {
    const nodes = Array.from(document.querySelectorAll("#chat .mes .mes_text, #chat .mes .mes_reasoning"));
    for (let i = nodes.length - 1; i >= 0; i--) {
      let m, last = null; MARKER.lastIndex = 0;
      while ((m = MARKER.exec(nodes[i].innerHTML || "")) !== null) {
        try { const x = JSON.parse(m[1].trim()); if (x && Array.isArray(x.characters)) last = x; } catch (_) {}
      }
      if (last) return last;
    }
    return { characters: [] };
  }
  function tone(v) {
    v = String(v || "").toLowerCase();
    if (/开心|愉快|兴奋|喜悦|happy|joy/.test(v)) return "positive";
    if (/愤怒|生气|敌意|angry|hostile/.test(v)) return "negative";
    if (/紧张|恐惧|害怕|焦虑|nervous|afraid/.test(v)) return "warning";
    return "neutral";
  }
  function field(label, value, icon) {
    if (value == null || String(value).trim() === "") return "";
    return '<div class="dsb-field"><span class="dsb-field-label">' + icon + ' ' + esc(label) +
      '</span><span class="dsb-field-value">' + esc(value) + '</span></div>';
  }
  function card(ch, i) {
    const emotion = ch.emotion || "未记录";
    const items = [
      field("当前想法", ch.thought, "💭"), field("当前形象", ch.appearance, "👗"),
      field("情绪状态", emotion, "🎭"), field("当前动作", ch.action, "⚔️"),
      field("所在位置", ch.location, "📍"), field("角色关系", ch.relationship, "🤝"),
      ...(Array.isArray(ch.extra) ? ch.extra.slice(0, 8).map(x => field(x.label || "其他", x.value, x.icon || "✦")) : [])
    ].filter(Boolean).join("");
    return '<section class="dsb-character"><header class="dsb-character-head">' +
      '<div class="dsb-avatar">' + esc((ch.name || "角").slice(0,1)) + '</div>' +
      '<div class="dsb-identity"><strong>' + esc(ch.name || ("角色 " + (i+1))) + '</strong><small>' +
      esc(ch.identity || "身份未记录") + '</small></div><span class="dsb-emotion dsb-' + tone(emotion) +
      '">' + esc(emotion) + '</span></header><div class="dsb-fields">' +
      (items || '<p class="dsb-empty">等待角色状态数据……</p>') + '</div>' +
      (ch.commentary ? '<p class="dsb-commentary">' + esc(ch.commentary) + '</p>' : "") + '</section>';
  }
  function dockToComposer(root) {
    const composer = document.querySelector("#send_form");
    if (!composer) return;
    const top = composer.getBoundingClientRect().top;
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const bottom = Math.max(8, viewportHeight - top + 8);
    root.style.bottom = `calc(${bottom}px + env(safe-area-inset-bottom))`;
    root.style.maxHeight = `min(68vh, ${Math.max(120, top - 20)}px)`;
  }
  function render() {
    queued = false;
    let root = document.getElementById(ROOT_ID);
    if (!root) { root = document.createElement("aside"); root.id = ROOT_ID; root.setAttribute("aria-label","动态状态栏"); document.body.appendChild(root); }
    if (!prefs.enabled) { root.hidden = true; return; }
    root.hidden = false;
    dockToComposer(root);
    const state = latestState(), chars = state.characters.slice(0, 12);
    const stamp = state.updated_at ? "更新于 " + esc(state.updated_at) : "随剧情更新";
    const body = chars.length ? chars.map(card).join("") :
      '<div class="dsb-empty-state"><span>✧</span><strong>尚无状态数据</strong><p>请将 PROMPT_TEMPLATE.md 中的规则加入角色卡或 Author Note。</p></div>';
    const fp = JSON.stringify([state, prefs]);
    if (fp === fingerprint) return;
    fingerprint = fp;
    root.innerHTML = '<div class="dsb-panel ' + (prefs.collapsed ? "is-collapsed" : "") + '">' +
      '<button class="dsb-titlebar" type="button" aria-expanded="' + (!prefs.collapsed) + '">' +
      '<span class="dsb-title">📋 动态状态栏</span><span class="dsb-title-meta">' + stamp +
      '</span><span class="dsb-chevron">' + (prefs.collapsed ? "＋" : "－") + '</span></button>' +
      '<div class="dsb-content">' + body + '</div><footer class="dsb-footer"><span>动态状态系统</span>' +
      '<button class="dsb-refresh" type="button">刷新</button></footer></div>';
    root.querySelector(".dsb-titlebar")?.addEventListener("click", () => { prefs.collapsed = !prefs.collapsed; savePrefs(); render(); });
    root.querySelector(".dsb-refresh")?.addEventListener("click", () => { fingerprint = ""; render(); });
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(render); } }
  function addSettings() {
    const host = document.querySelector("#extensions_settings2, #extensions_settings");
    if (!host || document.getElementById("dsb-settings")) return;
    const box = document.createElement("div"); box.id = "dsb-settings"; box.className = "extension_container";
    box.innerHTML = '<h3>📋 动态状态栏</h3><label class="dsb-setting-row"><input id="dsb-enabled" type="checkbox"> 启用动态状态栏</label>' +
      '<label class="dsb-setting-row"><input id="dsb-collapsed" type="checkbox"> 默认折叠</label>' +
      '<p class="notes">状态数据保存在聊天消息中；回滚时随消息历史恢复。</p>';
    host.appendChild(box);
    const on = box.querySelector("#dsb-enabled"), collapsed = box.querySelector("#dsb-collapsed");
    on.checked = prefs.enabled; collapsed.checked = prefs.collapsed;
    on.addEventListener("change", () => { prefs.enabled = on.checked; savePrefs(); schedule(); });
    collapsed.addEventListener("change", () => { prefs.collapsed = collapsed.checked; savePrefs(); schedule(); });
  }
  function start() {
    readPrefs(); addSettings(); schedule();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    const chat = document.getElementById("chat");
    if (chat) { observer = new MutationObserver(schedule); observer.observe(chat, { childList:true, subtree:true, characterData:true }); }
    const settingsObserver = new MutationObserver(addSettings);
    settingsObserver.observe(document.body, { childList:true, subtree:true });
    window.addEventListener("pagehide", () => { observer?.disconnect(); settingsObserver.disconnect(); }, { once:true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once:true });
  else start();
})();
