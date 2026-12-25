// =================================================================
// RRACT — SOP 問題回報（sop.html，2026-12-24）
// RR Helper 在 Google 簡報旁邊的側邊欄嵌入這一頁；插件只負責告訴這裡「目前在哪份簡報、哪一頁」
// 登入、上傳截圖、開單都用 RRACT 自己的功能（db.js），不經過 Apps Script
//   輪到自己的單可以直接在清單處理這一站（按鈕照 RRACT 路徑的設定），在 RRACT 處理也一樣，是同一張單
//   改選項、PIC：RRACT 設定 → SOP 回報　　改流程、期限、通知：RRACT 設定 → 路徑
// 和插件溝通（postMessage，都帶 rrh: 1）：
//   插件 → 這裡  { t: "page", url, title, no } 目前頁面（no＝第幾頁）、{ t: "ai", id, text／error } AI 摘要結果
//   這裡 → 插件  { t: "ready" }、{ t: "me", email }、{ t: "open", url } 開新分頁、{ t: "go", url } 切換簡報頁面、{ t: "ai", id, cfg, desc } 請插件呼叫 Smart（只有內網連得到）
// =================================================================
const SOP = {
  MAX_SIDE: 1600,               // 截圖壓縮後最長邊
  MAX_CARDS: 4,                 // 一筆回報最多幾張圖
  SHEET_KEY: "rract:sopSheet",  // 上次選的問題表
  LIST_KEY: "rract:sopList",    // 上次讀到的清單（先顯示，背景再更新）
  LIST_MAX: 5,                  // 最多留幾份簡報的清單
};
const NO_SCOPE = "（不需選擇）";
const ANY_SCOPE = "（不指定）";
const $ = (id) => document.getElementById(id);
const DB = () => window.RRACT_DB;

let page = { pid: "", pageId: "", url: "", title: "" }; // 目前頁面（插件告訴我們的）
let issues = [];      // 這份簡報的所有回報（含送出中的）
let loadedPid = "";
let sheetCfg = {};    // { 問題表名稱: { name, combos } }
let pageNo = {};      // 頁面 ID → 第幾頁（插件從簡報左邊的縮圖列讀到的）
let cards = [];       // 草稿：[{ pageId, url, img }]，同一頁可以有好幾張
let combos = [];      // 目前問題表的組合 [{ flow, scope, type, pic, pic2 }]
let allTypes = [];
let CF = null;        // RRACT 設定與使用者
let email = "";
let smart = null;     // AI 摘要的連線設定
let details = {};     // 展開的詳細內容：{ 案件編號: { open, at, c, log, error } }
let acts = {};        // 正在處理的單：{ 案件編號: { open, c, pick, note, reason, link, busy, error } }

// ---------- 本機暫存：只是讓下次打開快一點，讀不到也沒關係 ----------
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 無痕視窗 */ } };
const LIST = () => SOP.LIST_KEY + ":" + email;
function saveList(pid, rows) {
  const next = Object.entries({ ...(load(LIST()) || {}), [pid]: { at: Date.now(), rows } }).sort((a, b) => b[1].at - a[1].at).slice(0, SOP.LIST_MAX);
  store(LIST(), Object.fromEntries(next));
}

function log(msg, warn) {
  const div = document.createElement("div");
  if (warn) div.className = "warn";
  div.textContent = new Date().toTimeString().slice(0, 8) + " " + msg;
  $("log").prepend(div);
}
const zh = (e) => String((e && e.message) || e).split(" / ")[0];   // RRACT 的錯誤是「中文 / English」
const userName = (e) => ((CF && CF.users[e]) || {}).name || e;

// ---------- 和插件溝通 ----------
// 只接受插件的側邊欄；被其他網站嵌入時不運作
const inShell = window.parent !== window;
const shellOrigin = inShell ? String((location.ancestorOrigins || [])[0] || "") : "";
const blocked = inShell && !/^chrome-extension:\/\//.test(shellOrigin);
const toShell = (m) => { if (inShell && !blocked) window.parent.postMessage({ rrh: 1, ...m }, shellOrigin); };
const openTab = (url) => { if (inShell) toShell({ t: "open", url }); else window.open(url, "_blank", "noopener"); };
const aiWait = {};
window.addEventListener("message", (e) => {
  if (!inShell || e.source !== window.parent || e.origin !== shellOrigin || !e.data || e.data.rrh !== 1) return;
  if (e.data.t === "page") onPage(e.data.url, e.data.title, Number(e.data.no) || 0);
  if (e.data.t === "ai" && aiWait[e.data.id]) { aiWait[e.data.id](e.data); delete aiWait[e.data.id]; }
});

// ---------- 目前頁面 ----------

/** 從 Slides 網址取出簡報 ID 與頁面 ID；不是 Slides 回傳 null */
function parseSlidesUrl(url) {
  const m = String(url || "").match(/docs\.google\.com\/presentation\/(?:u\/\d+\/)?d\/([\w-]+)/);   // 登入多個帳號時網址會多一段 /u/1/
  if (!m) return null;
  const s = String(url).match(/#slide=id\.([\w-]+)/) || String(url).match(/[?&]slide=id\.([\w-]+)/);   // 網址有兩個時，# 後面的才是目前這一頁
  return { pid: m[1], pageId: s ? s[1] : "" };
}

function onPage(url, title, no) {
  const p = parseSlidesUrl(url);
  if (!p) return;   // 切到別的分頁，維持原本的頁面
  if (no > 0 && pageNo[p.pageId] !== no) { pageNo[p.pageId] = no; renderCards(); }
  const deck = p.pid !== page.pid, moved = p.pageId !== page.pageId;
  page = { ...p, url, title: String(title || "").replace(/ - Google (簡報|Slides)$/, "") };
  if (!CF || (!deck && !moved)) return;
  if (deck) loadIssues(); else renderIssues();
}

// ---------- 回報清單 ----------

/** RRACT 的案件摘要 → 清單的一筆 */
function issueOf(r) {
  const RES = { improved: "已完成", disposed: "不處理", not_improved: "未完成" };
  const open = r.status === "open", k = r.cls || {}, sj = r.subj || {}, last = r.last, line = r.line || [], names = r.assigneeNames || [];
  const at = line.findIndex((s) => s.n === r.step);
  return {
    id: r.id, pid: sj.pid, url: new URL("./#/case/" + r.id, location.href.split(/[?#]/)[0]).href,
    sheet: k.sheet, flow: k.flow, scope: k.scope, type: k.type, core: r.title, ai: r.ai || "",
    time: r.createdAt, who: r.initiator, whoName: r.initiatorName, page: sj.loc || "", pages: sj.pages || [],
    closed: !open, step: r.step, updatedAt: r.updatedAt || 0,
    myPic: [r.pic, r.pic2].includes(email),
    myTurn: open && (r.assignees || []).concat(r.dlg || []).includes(email),   // 輪到我（或我是副 PIC、代理人）
    status: open ? (r.stepName || {}).zh || "處理中" : r.status === "cancelled" ? "終止" : RES[r.result] || "已結案",
    wait: names.length > 2 ? names[0] + " 等 " + names.length + " 人" : names.join("、"),
    pic: r.picName + (r.pic2Name ? "（副 " + r.pic2Name + "）" : ""),
    due: open && r.due ? new Date(r.due).getMonth() + 1 + "/" + new Date(r.due).getDate() : "", late: open && !!r.due && r.due < Date.now(),
    reply: last && (last.note || last.link || last.sn) ? (last.label ? last.label.zh + (last.note ? "：" : "") : "") + last.note + "（" + last.by + "）" : "",
    replyLink: (last && last.link) || "", replySn: (last && last.sn) || 0,
    shots: r.shots || [], plus: (r.plus || []).length, plusMine: (r.plus || []).includes(email),
    // 主線每一站：走過 done、目前 now、還沒到空白
    line: line.map((s, i) => ({ name: s.zh, at: (s.done || {}).at, skip: ((s.done || {}).label || {}).zh, st: !open ? (r.result === "improved" ? "done" : "") : at >= 0 && i < at ? "done" : i === at ? "now" : "" })),
  };
}

async function loadIssues() {
  if (!page.pid) return;
  const pid = page.pid, t = Date.now();
  const put = (rows) => { issues = issues.filter((x) => x.local && x.pid === pid).concat(rows.map(issueOf)); loadedPid = pid; renderIssues(); };
  if (loadedPid !== pid) {   // 先顯示上次的清單，背景讀到新的再換上
    const hit = (load(LIST()) || {})[pid];
    if (hit) put(hit.rows); else { updateBadge(); $("issueList").innerHTML = '<div class="muted">讀取中…</div>'; }
  }
  $("reloadBtn").classList.add("spin");
  try {
    const r = await DB().api("s_list", { pid });
    if (pid !== page.pid) return;   // 讀取期間換了簡報
    $("viewReport").classList.toggle("blocked", !r.allowed);
    saveList(pid, r.list);
    put(r.list);
    log("清單 " + r.list.length + " 筆，" + (Date.now() - t) + " ms");
  } catch (e) {
    log("讀取失敗：" + e.message, true);
    if (loadedPid !== pid) $("issueList").innerHTML = '<div class="warn">讀取失敗，請按右上角的重新整理</div>';
  } finally {
    if (pid === page.pid) $("reloadBtn").classList.remove("spin");
  }
}

function badgeClass(it) {
  if (it.local) return it.failed ? "badge fail" : "badge local";
  if (it.status === "已完成") return "badge done";
  return it.closed ? "badge no" : "badge doing";
}

/** 已回報問題分頁旁的數字：這一頁還沒結案的回報筆數 */
function updateBadge() {
  // 「已回報問題」旁的數字＝這一頁處理中的件數，提醒不要重複提問；輪到自己處理的件數只有處理人看得到，另外一行
  const cnt = (f) => (loadedPid === page.pid ? issues.filter((it) => !it.closed && f(it)).length : 0);
  const here = cnt((it) => it.pages.includes(page.pageId)), n = here, turn = cnt((it) => it.myTurn);
  $("nHere").textContent = here;
  $("nAll").textContent = cnt(() => true);
  $("nMine").textContent = cnt((it) => it.who === email || it.myPic || it.myTurn);
  $("turnNote").style.display = turn ? "" : "none";
  $("turnTxt").textContent = "輪到你處理 " + turn + " 件";
  $("hereNote").style.display = here ? "" : "none";
  $("hereTxt").textContent = "這一頁已經有 " + here + " 筆處理中的回報";
  const b = $("pageBadge");
  b.textContent = n;
  b.style.display = n ? "" : "none";
  b.title = n ? "這一頁有 " + n + " 筆處理中的回報" : "";
}

function showTab(name) {
  $("viewReport").style.display = name === "report" ? "" : "none";
  $("viewList").style.display = name === "list" ? "" : "none";
  $("tabReport").classList.toggle("active", name === "report");
  $("tabList").classList.toggle("active", name === "list");
}

let listScope = "page";   // page 這一頁 / all 整份簡報 / mine 我的
let listStatus = "open";  // open 處理中 / closed 已結案
let listMultiSheet = false; // 這份簡報的回報分布在兩張以上問題表 → 卡片才顯示問題表名稱

/** 毫秒 → 2026-12-16 16:11 */
function fmtTime(ms) {
  const d = new Date(ms), p2 = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes());
}

function renderIssues() {
  updateBadge();
  const box = $("issueList");
  if (loadedPid !== page.pid) return;
  const mode = listScope;
  listMultiSheet = new Set(issues.map((it) => it.sheet).filter((x) => x)).size > 1;
  const isOpen = (it) => !it.closed;
  // 範圍都只在這份簡報裡（list 只讀目前簡報的回報）
  const scoped = issues.filter((it) => {
    if (mode === "mine") return it.who === email || it.myPic || it.myTurn;   // 我回報的＋我負責的（PIC、副 PIC）
    if (mode === "all") return true;
    return it.pages.includes(page.pageId);
  });
  const nOpen = scoped.filter(isOpen).length;
  $("nOpen").textContent = nOpen;
  $("nClosed").textContent = scoped.length - nOpen;
  const list = scoped.filter((it) => (listStatus === "open") === isOpen(it));

  // 重畫時保留正在打字的位置（換頁、背景更新都會重畫）
  const el0 = document.activeElement, focus = el0 && el0.dataset && el0.dataset.f && box.contains(el0) ? { f: el0.dataset.f, at: el0.selectionStart } : null;
  box.innerHTML = "";
  if (!list.length) {
    const WHERE = { page: "這一頁", all: "這份簡報", mine: "你在這份簡報" };
    box.innerHTML = '<div class="muted">' + WHERE[mode] + (listStatus === "open" ? "目前沒有處理中的回報" : "還沒有已結案的回報") + "</div>";
    return;
  }
  if (mode === "mine") list.sort((x, y) => (y.myTurn ? 1 : 0) - (x.myTurn ? 1 : 0));   // 輪到我的排前面
  for (const it of list) box.append(buildItem(it, mode));
  if (focus) { const el = box.querySelector('[data-f="' + focus.f + '"]'); if (el) { el.focus(); if (el.setSelectionRange) el.setSelectionRange(focus.at, focus.at); } }
}

function buildItem(it, mode) {
  const card = document.createElement("div");
  card.className = "item";

  // 第一列：核心問題｜狀態、+1
  const top = document.createElement("div");
  top.className = "item-top";
  const core = document.createElement("div");
  core.className = "item-core";
  core.textContent = it.core || "(未填核心問題)";
  const side = document.createElement("div");
  side.className = "item-side";
  const badge = document.createElement("span");
  badge.className = badgeClass(it);
  badge.textContent = it.status;
  side.append(badge);
  if (!it.local) {
    // +1 按鈕和人數分開，避免「+1 0」看起來像「+10」
    const btn = document.createElement("button");
    btn.className = "plus" + (it.plusMine ? " on" : "");
    btn.textContent = "+1";
    btn.disabled = !!it.plusMine || it.who === email || it.closed;
    btn.title = it.who === email ? "自己的回報不用 +1" : it.plusMine ? "你已經 +1" : "我也遇到";
    btn.onclick = () => addPlus(it);
    side.append(btn);
  }
  top.append(core, side);
  card.append(top);

  // 26.12.17：資訊分兩行
  //   第一行 簡報資訊：（清單裡有兩張以上問題表才顯示問題表）問題流程 · 問題類型 · 頁碼（「這一頁」不顯示頁碼）
  //   第二行 回報資訊：回報人 · 時間 · 幾人遇到
  const meta1 = document.createElement("div");
  meta1.className = "item-meta";
  meta1.textContent = [listMultiSheet ? it.sheet : "", it.flow, it.type, mode !== "page" ? it.page : ""]
    .filter((x) => x).join(" · ") + (mode !== "page" && it.pages.length > 1 ? "（共 " + it.pages.length + " 頁）" : "");
  const meta2 = document.createElement("div");
  meta2.className = "item-meta2";
  meta2.textContent = [it.who === email ? "我" : it.whoName || it.who, fmtTime(it.time), !it.local && it.plus ? it.plus + " 人遇到" : ""]
    .filter((x) => x).join(" · ");
  if (meta1.textContent) card.append(meta1);
  card.append(meta2);

  card.append(buildDetail(it));

  if (!it.local && it.line && it.line.length) card.append(buildSteps(it));

  if (it.reply) {
    const rp = document.createElement("div");
    rp.className = "reply";
    rp.textContent = it.reply + (it.replySn ? " · 附圖 " + it.replySn + " 張" : "") + (it.replyLink ? "　" : "");
    if (it.replyLink) rp.append(linkBtn(it, { url: it.replyLink }));
    card.append(rp);
  }

  const links = document.createElement("div");
  links.className = "links";
  const shots = document.createElement("div");
  if (it.shots.length && it.id) {
    const a = document.createElement("button");
    a.className = "link";
    a.textContent = it.open ? "收起截圖" : "看截圖（" + it.shots.length + "）";
    a.onclick = async () => {
      it.open = !it.open;
      renderIssues();
      if (!it.open || it.imgsSm) return;
      it.imgsSm = (await DB().api("s_shots", { id: it.id }).catch(() => ({ imgs: {} }))).imgs;
      renderIssues();
    };
    links.append(a);
    if (it.open) it.shots.forEach((id, i) => shots.append(buildShot(it, id, i)));
  }
  if (mode !== "page" && it.pages.length && it.pid) {
    // 跳到那一頁：在目前的 Slides 分頁換網址，側邊欄會跟著切到那一頁
    const go = document.createElement("button");
    go.className = "link";
    go.textContent = "前往該頁";
    go.onclick = () => {
      const url = "https://docs.google.com/presentation/d/" + it.pid + "/edit#slide=id." + it.pages[0];
      if (inShell) toShell({ t: "go", url }); else window.open(url, "_blank", "noopener");
    };
    links.append(go);
  }
  if (it.url) {
    const op = document.createElement("button");
    op.className = "link";
    op.textContent = "開啟案件";
    op.onclick = () => openTab(it.url);
    links.append(op);
  }
  if (it.failed && it.error) {
    const er = document.createElement("div");
    er.className = "warn";
    er.textContent = it.error;
    card.append(er);
  }
  if (it.failed) {
    const retry = document.createElement("button");
    retry.className = "link";
    retry.textContent = "重新送出";
    retry.onclick = () => sendIssue(it);
    links.append(retry);
  }
  if (it.myTurn && !(acts[it.id] || {}).open) {
    const b = document.createElement("button");
    b.className = "do-btn";
    b.textContent = "處理這一站";
    b.onclick = () => openAct(it);
    card.append(b);
  }
  if (it.myTurn && (acts[it.id] || {}).open) card.append(buildAct(it));
  if (links.children.length) card.append(links);
  if (shots.children.length) card.append(shots);
  return card;
}

function buildSteps(it) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;gap:6px";
  const head = document.createElement("div");
  head.className = "steps-head";
  const l = document.createElement("span");
  l.textContent = it.closed ? "PIC " + it.pic : it.myTurn ? "輪到你處理" : "等 " + (it.wait || "—") + " 處理";
  const r = document.createElement("span");
  if (it.due) {
    r.textContent = (it.late ? "已逾期 " : "期限 ") + it.due;
    if (it.late) r.className = "late";
  }
  head.append(l, r);
  const row = document.createElement("div");
  row.className = "line";
  row.style.gridTemplateColumns = "repeat(" + it.line.length + ", minmax(0, 1fr))";
  for (const s of it.line) {
    const d = document.createElement("div");
    d.className = "line-s" + (s.st ? " " + s.st : "");
    // 站名有括號時只顯示括號裡的字，例如「PIC 處理 (講義調整)」→ 講義調整；下面是完成時間，或「不需公告」這類按鈕名稱
    const col = document.createElement("div"), nm = document.createElement("div"), tm = document.createElement("div");
    col.title = s.name + (s.st === "done" ? "：完成" : s.st === "now" ? "：目前" : "") + (s.at ? " " + fmtTime(s.at) : "");
    nm.className = "line-n" + (s.st ? " " + s.st : "");
    nm.textContent = (s.name.match(/[(（]([^()（）]+)[)）]\s*$/) || [])[1] || s.name;
    tm.className = "line-t";
    tm.textContent = s.skip || (s.at ? fmtTime(s.at).slice(5) : "");
    col.append(d, nm, tm);
    row.append(col);
  }
  wrap.append(head, row);
  return wrap;
}

// ---------- 詳細內容：AI 摘要（有的話）、問題內容、建議作法、各站的 Remark；展開時才讀 ----------
function buildDetail(it) {
  const key = it.id || (it.data || {}).ref, v = details[key] = details[key] || { open: false };
  const box = document.createElement("details"), sum = document.createElement("summary"), body = document.createElement("div");
  box.className = "item-ai";
  sum.textContent = "詳細內容";
  body.className = "item-ai-body";
  box.append(sum, body);
  // 每一段一個區塊：標題粗體，AI 摘要底色不同
  const add = (title, text, cls) => {
    if (!text) return;
    const sec = document.createElement("div"), h = document.createElement("div"), t = document.createElement("div");
    sec.className = "sec " + (cls || "");
    h.className = "sec-h";
    h.textContent = title;
    if (typeof text === "string") t.textContent = text; else t.append(...text);
    t.className = "sec-t";
    sec.append(h, t);
    body.append(sec);
  };
  const draw = () => {
    body.innerHTML = "";
    const d = it.data, c = v.c;
    if (d) { add("問題內容", d.detail || d.core); add("建議更改作法", d.suggest); return; }   // 送出中的
    if (it.ai && !/^[=#（]|^Loading/i.test(it.ai)) add("AI 摘要", it.ai, "ai");
    if (!c) { body.append(v.error || "讀取中…"); return; }
    add("問題內容", c.scenario);
    add("建議更改作法", c.suggest);
    const notes = v.log.filter((l) => l.note || l.link || (l.shots || []).length).map((l) => {
      const r = document.createElement("div"), w = document.createElement("div"), x = document.createElement("div");
      r.className = "note-r";
      w.className = "note-w";
      w.textContent = userName(l.by) + " · " + (l.label ? l.label.zh : { resubmit: "補充說明", comment: "留言", setpic: "更換 PIC", reassign: "改派" }[l.act] || "紀錄") + (l.n && l.act === "return" ? " · 第 " + l.n + " 次退回" : "");
      x.textContent = l.note;
      r.append(w);
      if (l.note) r.append(x);
      const ls = l.links && l.links.length ? l.links : l.link ? [{ url: l.link }] : [];
      if (ls.length) { const y = document.createElement("div"); y.className = "note-l"; y.append(...ls.map((o) => linkBtn(it, o))); r.append(y); }
      if ((l.shots || []).length) { const y = document.createElement("div"); y.className = "ph"; y.append(...l.shots.map((o, i) => noteShot(o, i, v.imgs))); r.append(y); }
      return r;
    });
    if (notes.length) add("處理說明", notes);
  };
  const read = async () => {
    if (it.data || (v.c && v.at === it.updatedAt) || v.busy) return;
    v.busy = true;
    try { const r = await DB().api("c_get", { id: it.id }); v.imgs = r.log.some((l) => (l.shots || []).length) ? (await DB().api("s_shots", { id: it.id }).catch(() => ({ imgs: {} }))).imgs : {}; v.c = r.c; v.log = r.log; v.at = it.updatedAt; v.error = ""; } catch (e) { v.error = zh(e); }
    v.busy = false;
    if (box.isConnected) draw(); else renderIssues();
  };
  box.open = v.open;
  if (v.open) { draw(); read(); }
  sum.onclick = () => { v.open = !box.open; if (v.open) { draw(); read(); } };
  return box;
}

/** 處理時附的連結：這一份簡報的某一頁直接切過去，其他的開新分頁。用一般的超連結，不用等插件放行網址 */
function linkBtn(it, o) {
  const url = String(o.url || ""), id = (url.match(/\/presentation\/d\/([\w-]+)/) || [])[1], here = !!id && id === it.pid && /slide=id\./.test(url);
  const a = document.createElement("a");
  a.className = "link";
  a.textContent = o.rm || o.file || (here ? "看修改的那一頁" : "開啟連結");
  a.title = url;
  if (/^https?:\/\//.test(url)) { a.href = url; a.target = "_blank"; a.rel = "noopener"; }
  a.onclick = (e) => { if (inShell && here && page.pid === it.pid) { e.preventDefault(); toShell({ t: "go", url }); } };
  return a;
}
/** 處理時附的截圖：縮圖，點一下放大；沒有小圖就到 Drive 看 */
function noteShot(o, i, imgs) {
  const url = "https://drive.google.com/file/d/" + encodeURIComponent(o.f) + "/view", src = (imgs || {})[o.k], b = document.createElement("button");
  if (!src) { b.className = "link"; b.textContent = "第 " + (i + 1) + " 張（在 Google Drive 看）"; b.onclick = () => openTab(url); return b; }
  b.className = "th";
  b.title = "點一下放大";
  b.append(Object.assign(new Image(), { src, alt: "截圖 " + (i + 1) }));
  b.onclick = () => bigShot(src, url);
  return b;
}
function bigShot(src, url) {
  const d = document.createElement("div"), bar = document.createElement("div"), a = document.createElement("button"), x = document.createElement("button");
  d.className = "big"; bar.className = "big-bar";
  a.textContent = "開原圖"; a.onclick = (e) => { e.stopPropagation(); openTab(url); };
  x.textContent = "關閉";
  if (url) bar.append(a);
  bar.append(x);
  d.append(Object.assign(new Image(), { src, alt: "截圖" }), bar);
  const close = () => { d.remove(); document.removeEventListener("keydown", esc); }, esc = (e) => { if (e.key === "Escape") close(); };
  d.onclick = close;
  document.addEventListener("keydown", esc);
  document.body.append(d);
  x.focus();
}

// ---------- 在清單直接處理這一站 ----------
// 按鈕、Remark、原因、連結都讀這張單的路徑設定，規則由 RRACT 檢查，跟在案件頁按是同一個動作

async function openAct(it) {
  if (!details[it.id]) details[it.id] = { open: true };   // 處理時把內容一起打開
  else details[it.id].open = true;
  const a = acts[it.id] = { ...(acts[it.id] || { pick: "", note: "", reason: "", link: "", shots: [] }), open: true, c: null, error: "" };
  renderIssues();
  try {
    a.c = (await DB().api("c_get", { id: it.id })).c;
    const bs = actBtns(a.c);
    if (!bs.some((b) => b.id === a.pick)) a.pick = bs.length === 1 ? bs[0].id : "";
  } catch (e) { a.error = zh(e); }
  renderIssues();
}

/** 這一站可以在這裡按的按鈕；要填欄位、要追蹤的站回傳空的（到 RRACT 處理） */
function actBtns(c) {
  const s = c.snap.steps.find((x) => x.no === c.step) || {};
  if (c.step === 1) return [{ id: "_resubmit", kind: "fwd", label: { zh: "重新送出" }, remark: "opt", to: 0, shot: (s.btns || []).some((x) => x.shot) }];   // 被退回補充說明
  return (s.groups || []).length || s.action === "monitor" ? [] : s.btns || [];
}

function actGo(c, b) {
  if (!b.to) return "";
  const s = c.snap.steps.find((x) => x.no === b.to), e = s ? null : DB().endOf(c.snap, b.to);
  return s ? s.no + ". " + s.name.zh : e ? "案件結束：" + ({ improved: "已完成", disp: "不處理", notimp: "未完成", cancel: "終止" }[e.out] || "結案") : "";
}

function buildAct(it) {
  const a = acts[it.id], box = document.createElement("div"), mk = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt) x.textContent = txt; return x; };
  box.className = "act";
  box.dataset.it = it.id;
  const close = mk("button", "link", "收起");
  close.onclick = () => { a.open = false; renderIssues(); };
  const head = mk("div", "act-head");
  head.append(mk("b", "", it.status), close);
  box.append(head);
  if (!a.c) { box.append(mk("div", a.error ? "warn" : "muted", a.error || "讀取中…")); return box; }

  const bs = actBtns(a.c);
  if (!bs.length) { box.append(mk("div", "muted", "這一站要填其他欄位，請按「開啟案件」到 RRACT 處理")); return box; }
  const row = mk("div", "act-pick");
  for (const b of bs) {
    const x = mk("button", (b.kind === "ret" ? "ret" : "") + (a.pick === b.id ? " on" : ""), b.label.zh);
    x.disabled = !!a.busy;
    x.onclick = () => { a.pick = b.id; a.reason = ""; a.error = ""; renderIssues(); };
    row.append(x);
  }
  if (bs.length > 1) box.append(row);

  const b = bs.find((x) => x.id === a.pick);
  if (b) {
    const go = actGo(a.c, b), live = (l) => (l || []).filter((o) => !o.off), e = b.to && DB().endOf(a.c.snap, b.to);
    const list = b.kind === "fwd" ? live(b.opts) : live(b.reasons).length ? live(b.reasons) : e && e.out === "cancel" ? live(DB().termReasons(CF.conf)) : [];
    if (go) box.append(mk("div", "muted", "→ " + go));
    if (list.length) {
      const sel = mk("select");
      sel.append(new Option(b.kind === "fwd" ? "請選結果" : "請選原因", ""));
      list.forEach((o) => sel.append(new Option(o.zh, o.k)));
      sel.value = a.reason;
      sel.onchange = () => { a.reason = sel.value; };
      box.append(sel);
    }
    if ((b.remark || "none") !== "none") {
      const ta = mk("textarea");
      ta.dataset.f = it.id + "-note";
      ta.placeholder = (b.remarkLabel ? b.remarkLabel.zh : "Remark") + (b.remark === "req" ? "（必填）" : "（選填）");
      ta.value = a.note;
      ta.oninput = () => { a.note = ta.value; };
      box.append(ta);
    }
    if (b.link) {
      const lk = mk("div", "act-link"), inp = mk("input"), here = mk("button", "", "帶入目前這一頁");
      inp.type = "text";
      inp.dataset.f = it.id + "-link";
      inp.placeholder = "連結（選填）";
      inp.value = a.link;
      inp.oninput = () => { a.link = inp.value; };
      here.onclick = () => { a.link = "https://docs.google.com/presentation/d/" + page.pid + "/edit#slide=id." + page.pageId; renderIssues(); };
      lk.append(inp, here);
      box.append(lk);
    }
    if (b.shot) {
      const z = mk("div", "dz"), pk = mk("button", "link", "選圖片"), f = mk("input");
      f.type = "file"; f.accept = "image/*"; f.multiple = true; f.hidden = true;
      pk.onclick = () => f.click();
      f.onchange = () => actShots(it.id, [...f.files]);
      z.append(mk("span", "", "在上面的框按 Ctrl+V 貼上截圖，最多 " + DB().SHOT_MAX + " 張"), pk, f);
      box.append(z);
      if (a.shots.length) {
        const ph = mk("div", "ph");
        a.shots.forEach((o, i) => {
          const w = mk("span", "shd"), im = Object.assign(new Image(), { src: o.img, alt: "截圖 " + (i + 1) }), x = mk("button", "", "×");
          im.onclick = () => bigShot(o.img);
          x.setAttribute("aria-label", "移除第 " + (i + 1) + " 張");
          x.disabled = !!a.busy;
          x.onclick = () => { a.shots.splice(i, 1); renderIssues(); };
          w.append(im, x); ph.append(w);
        });
        box.append(ph);
      }
    }
    const ok = mk("button", "act-ok" + (b.kind === "ret" ? " ret" : ""), a.busy ? "送出中…" : b.label.zh);
    ok.disabled = !!a.busy;
    ok.onclick = () => sendAct(it, b);
    box.append(ok);
  }
  if (a.error) box.append(mk("div", "warn", a.error));
  return box;
}

/** 把截圖加到正在處理的那張單 */
async function actShots(id, files) {
  const a = acts[id], left = DB().SHOT_MAX - a.shots.length;
  if (files.length > left) alert("最多 " + DB().SHOT_MAX + " 張圖");
  for (const f of files.slice(0, left)) { try { a.shots.push(await DB().shotFrom(f)); } catch (e) { alert(zh(e)); } }
  renderIssues();
}
/** 貼上時要算在哪張單：游標在哪個處理框就是哪張；在「已回報問題」分頁只開著一個可以附圖的框時，也算它的 */
function pasteTo(el) {
  const own = el && el.closest && el.closest(".act"), can = (id) => { const a = acts[id]; return a && a.open && a.c && !a.busy && actBtns(a.c).some((b) => b.id === a.pick && b.shot); };
  if (own) return can(own.dataset.it) ? own.dataset.it : "no";
  const l = [...document.querySelectorAll(".act")].filter((x) => x.offsetParent).map((x) => x.dataset.it).filter(can);
  return l.length === 1 ? l[0] : "";
}

async function sendAct(it, b) {
  const a = acts[it.id], link = a.link.trim();
  if (a.busy) return;
  a.busy = true; a.error = "";
  renderIssues();
  const im = b.shot ? a.shots : [], p = b.id === "_resubmit" ? { id: it.id, act: "resubmit", note: a.note } : { id: it.id, act: "press", btn: b.id, note: a.note, reason: a.reason, outcome: a.reason, links: b.link && link ? [{ url: link }] : [] };
  try {
    if (im.length) {
      if (im.some((x) => !x.f)) await DB().driveToken();     // 授權會跳視窗，要在按下按鈕的當下
      await DB().api("c_act", { ...p, check: true });     // 先檢查可以送出，再上傳
      p.shots = await DB().shotSend(it.id, im, (CF.conf.sop || {}).folder);
    }
    await DB().api("c_act", p);
    delete acts[it.id];
    log(it.id + " 已送出：" + b.label.zh);
    await loadIssues();
  } catch (e) {
    a.busy = false;
    a.error = zh(e);
    // 別人已經處理過：重新讀取清單，文字先留著
    if (/沒有這個動作|已經結束|不是你處理/.test(a.error)) { a.open = false; alert("這張單剛剛有人處理過，清單已更新"); await loadIssues(); }
  }
  renderIssues();
}

/** 截圖：直接從 Google Drive 顯示；沒有權限或被擋住時改成文字連結 */
function buildShot(it, id, i) {
  const url = "https://drive.google.com/file/d/" + encodeURIComponent(id) + "/view", src = (it.imgsSm || {})[i + 1];
  if (!src) {
    const b = document.createElement("button");
    b.className = "link";
    b.textContent = it.imgsSm ? "第 " + (i + 1) + " 張（在 Google Drive 看）" : "讀取中…";
    b.style.display = "block";
    b.onclick = () => openTab(url);
    return b;
  }
  const img = document.createElement("img");
  img.src = src;
  img.className = "shot";
  img.alt = "截圖 " + (i + 1);
  img.title = "點一下用新分頁開原圖";
  img.onclick = () => openTab(url);
  return img;
}

/** 顯示用的小圖：最長邊 1600，存在 RRACT（原圖在 Drive） */
function smallImage(b64) {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      c.getContext("2d").drawImage(img, 0, 0);
      let out = "";
      for (const q of [0.8, 0.6, 0.4]) { out = c.toDataURL("image/webp", q); if (out.length < 600000) break; }
      ok(out);
    };
    img.onerror = () => ok("");
    img.src = "data:image/jpeg;base64," + b64;
  });
}

// ---------- 草稿：貼上截圖，貼上當下綁定頁面 ----------

document.addEventListener("paste", (e) => {
  const list = (e.clipboardData && e.clipboardData.items) || [];
  for (const item of list) {
    if (item.type.indexOf("image") !== 0) continue;
    e.preventDefault();
    const to = pasteTo(e.target);
    if (to === "no") { log("這個按鈕沒有開放附截圖", true); return; }
    if (to) { actShots(to, [item.getAsFile()]); return; }
    if (!page.pageId) { log("網址沒有頁面 ID，請先點選投影片再貼上", true); return; }
    if (cards.length >= SOP.MAX_CARDS) { alert("一筆回報最多 " + SOP.MAX_CARDS + " 張圖"); return; }
    const bind = { pageId: page.pageId, url: page.url };   // 貼上當下的頁面
    resizeImage(item.getAsFile()).then((b64) => {
      // 每次貼上都新增一張；同一頁的圖排在一起（插在那一頁最後一張後面）
      const card = { ...bind, img: b64 };
      let last = -1;
      cards.forEach((c, i) => { if (c.pageId === bind.pageId) last = i; });
      if (last >= 0) cards.splice(last + 1, 0, card); else cards.push(card);
      log("貼上截圖 " + Math.round(b64.length * 0.75 / 1024) + " KB → 頁面 " + bind.pageId);
      renderCards();
    });
    return;
  }
});

function resizeImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, SOP.MAX_SIDE / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85).split(",")[1]);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderCards() {
  const box = $("cards");
  box.innerHTML = "";
  cards.forEach((c, i) => {
    const card = document.createElement("div");
    card.className = "card";
    const img = document.createElement("img");
    img.src = "data:image/jpeg;base64," + c.img;
    // 同一頁的第一張＝那頁的快照，其他＝附圖
    const firstOfPage = cards.findIndex((x) => x.pageId === c.pageId) === i;
    const info = document.createElement("div");
    info.className = "card-info";
    info.textContent = "第 " + (i + 1) + " 張 · " + (firstOfPage ? "快照" : "附圖") + (pageNo[c.pageId] ? " · P." + pageNo[c.pageId] : "");
    info.title = info.textContent;
    const del = document.createElement("button");
    del.textContent = "刪除";
    del.onclick = () => { cards.splice(i, 1); renderCards(); };
    card.append(img, info, del);
    box.append(card);
  });
  const pageCount = new Set(cards.map((c) => c.pageId)).size;
  $("draftInfo").textContent = cards.length ? cards.length + " 張圖，" + pageCount + " 頁" : "";
}

$("coreIssue").addEventListener("input", () => { $("coreCount").textContent = $("coreIssue").value.length; });

// ---------- 送出：先放進清單，背景再送 ----------

function submit() {
  const core = $("coreIssue").value.trim(), suggest = $("suggestion").value.trim();
  if ($("flow").value === "請選擇") { alert("請選擇問題流程"); return; }
  if (!core) { alert("請填寫「一句話核心問題」\n（同時有兩個不同問題，請分開送出）"); return; }
  if (!suggest) { alert("請填寫「建議更改作法/內容」"); return; }
  if (!page.pid) { alert("目前分頁不是 Google Slides"); return; }
  if (!cards.length && !page.pageId) { alert("請先點選投影片，或貼上截圖"); return; }

  const shots = cards.slice(), pages = uniq(shots.length ? shots.map((c) => c.pageId) : [page.pageId]);   // 沒有截圖＝目前這一頁
  const nos = pages.map((x) => pageNo[x]).filter(Boolean).sort((x, y) => x - y);
  const it = {
    local: true, pid: page.pid, id: "", who: email, time: Date.now(), page: "", pages, shots: [],
    type: $("issueType").value, flow: $("flow").value, sheet: $("sheet").value, core, status: "送出中", imgs: shots,
    data: {
      loc: nos.length ? "P." + nos.join("、") : "",
      ref: crypto.randomUUID(),   // 這次送出的編號：按「重新送出」也不會開成兩張
      pid: page.pid, pages, deckTitle: page.title, sheet: $("sheet").value, flow: $("flow").value, scope: curScope(), type: $("issueType").value,
      prio: ($("priority").value.match(/^P\d/) || [""])[0], core, detail: $("detailContext").value.trim(), suggest,
    },
  };
  issues.unshift(it);

  // 清空表單，可以繼續寫下一筆
  cards = [];
  renderCards();
  ["coreIssue", "detailContext", "suggestion"].forEach((k) => { $(k).value = ""; });
  $("coreCount").textContent = "0";
  sendIssue(it);
}

async function sendIssue(it) {
  const t = Date.now(), retry = !!it.failed;
  it.failed = false;
  it.error = "";
  it.status = "送出中";
  renderIssues();
  try {
    // 有截圖要先取得上傳授權：會跳 Google 視窗，一定要在按下按鈕的當下
    if (it.imgs.some((c) => !c.fileId)) await DB().driveToken();
    await DB().api("s_submit", { ...it.data, check: true });   // 先檢查，沒問題才上傳
    const folder = (CF.conf.sop || {}).folder;
    if (it.imgs.length && !folder) throw new Error("還沒設定截圖資料夾，請洽 SOP Team");
    const t1 = Date.now();
    await Promise.all(it.imgs.map(async (c, i) => {
      if (c.fileId) return;   // 重送時，傳過的不再傳
      const name = "SOP_" + it.data.ref.slice(0, 8) + "_" + (i + 1) + ".jpg";
      const r = await DB().driveUpload(new File([Uint8Array.from(atob(c.img), (x) => x.charCodeAt(0))], name, { type: "image/jpeg" }), folder, name);
      c.fileId = (r.url.match(/\/d\/([\w-]+)/) || r.url.match(/[?&]id=([\w-]+)/) || [])[1] || "";
    }));
    const t2 = Date.now();
    const r = await DB().api("s_submit", { ...it.data, retry, shots: it.imgs.map((c) => c.fileId) });
    const { data, imgs } = it;
    delete details[data.ref];
    delete it.data;
    delete it.imgs;
    Object.assign(it, issueOf(r.row), { local: false });
    log("送出完成 " + it.id + "：上傳 " + (t2 - t1) + " ms、開單 " + (Date.now() - t2) + " ms，全部 " + (Date.now() - t) + " ms");
    if (imgs.length) Promise.all(imgs.map((c) => smallImage(c.img))).then((x) => DB().api("s_shots_save", { id: it.id, imgs: x })).catch((e) => log("截圖小圖沒存到：" + e.message, true));
    summarize(it, data);   // 背景產生 AI 摘要，不影響這筆已經送出
  } catch (e) {
    it.failed = true;
    it.error = zh(e);
    it.status = "送出失敗";
    log("送出失敗：" + e.message, true);
  }
  renderIssues();
}

async function addPlus(it) {
  // 先更新畫面，背景再送
  it.plusMine = true;
  it.plus++;
  renderIssues();
  try {
    it.plus = (await DB().api("s_plus", { id: it.id })).plus.length;
  } catch (e) {
    it.plusMine = false;
    it.plus--;
    alert(zh(e));
  }
  renderIssues();
}

// ---------- AI 摘要：Smart 只有內網連得到、也不讓網頁直接呼叫，請插件代為呼叫 ----------
async function summarize(it, d) {
  if (!inShell) return;
  const t = Date.now();
  try {
    if (!smart) smart = await DB().api("s_smart", {});
    if (!smart.key) return;   // 沒設定就不產生
    const desc = "【問題流程】" + d.flow + (d.scope ? "／" + d.scope : "") + "\n【問題類型】" + d.type + "\n【問題內容】\n" + d.core + (d.detail ? "\n\n" + d.detail : "") + "\n【建議更改作法】\n" + d.suggest;
    const id = crypto.randomUUID();
    const r = await new Promise((ok) => {
      aiWait[id] = ok;
      setTimeout(() => { if (aiWait[id]) { delete aiWait[id]; ok({ error: "等太久" }); } }, 90000);
      toShell({ t: "ai", id, cfg: { hash: smart.hash, key: smart.key, user: smart.user }, desc });
    });
    const ai = cleanReply(r.text);
    if (r.error || !ai) throw new Error(r.error || "回覆是空的");
    await DB().api("s_ai", { id: it.id, ai });
    it.ai = ai;
    renderIssues();
    log("AI 摘要 " + (Date.now() - t) + " ms");
  } catch (e) {
    log("AI 摘要失敗：" + e.message, true);
  }
}

/** Smart 的回覆有時是 JSON 字串：[{ "type": "text", "text": "..." }]，取出文字；
 *  再拿掉 Markdown 的標題、粗體與程式碼符號，側邊欄和資料表都只放純文字 */
function cleanReply(raw) {
  let text = String(raw || "").trim();
  if (/^[\[{]/.test(text)) {
    try {
      const v = JSON.parse(text);
      const arr = Array.isArray(v) ? v : [v];
      const parts = arr.map((x) => (x && typeof x === "object" ? x.text || "" : String(x || ""))).filter((x) => x);
      if (parts.length) text = parts.join("\n");
    } catch (_) { /* 不是 JSON，照原文 */ }
  }
  return text
    .replace(/^#{1,6}\s*/gm, "")   // 標題符號
    .replace(/\*\*/g, "")          // 粗體
    .replace(/`/g, "")              // 程式碼
    .replace(/\n{3,}/g, "\n\n")    // 多餘的空行
    .trim();
}

// ---------- 選項 ----------

const uniq = (list) => list.filter((x, i) => x && list.indexOf(x) === i);

/** 目前流程＋修改範圍符合的組合（範圍空白的列對任何範圍都成立） */
function matchedCombos() {
  const flow = $("flow").value;
  const scope = curScope();
  return combos.filter((c) => c.flow === flow && (!c.scope || c.scope === scope));
}

/** 問題表清單（RRACT 設定 → SOP 回報） */
function applySop(sop) {
  sheetCfg = {};
  const list = sop.sheets || [];
  for (const x of list) sheetCfg[x.name] = x;
  allTypes = sop.types || [];
  const prios = sop.prios || [];
  fillSelect($("priority"), prios, prios.find((x) => /^P2/.test(x)));   // 預設 P2
  const names = list.map((x) => x.name), last = load(SOP.SHEET_KEY);
  fillSelect($("sheet"), names, names.includes(last) ? last : names[0]);
  $("sheetBox").style.display = names.length > 1 ? "" : "none";   // 只有一張問題表就不用選
  onSheetChange(false);
}

/** 換問題表 → 換成那張表的流程和 PIC 規則 */
function onSheetChange(remember) {
  combos = (sheetCfg[$("sheet").value] || {}).combos || [];
  fillSelect($("flow"), ["請選擇"].concat(uniq(combos.map((c) => c.flow))));
  fillScope();
  if (remember) store(SOP.SHEET_KEY, $("sheet").value);
}

/** 重填下拉選單，保留原本選的值（還在選項裡的話），否則用 def */
function fillSelect(sel, list, def) {
  const keep = sel.value;
  sel.innerHTML = "";
  for (const t of list) {
    const o = document.createElement("option");
    o.textContent = t;
    sel.append(o);
  }
  if (list.includes(keep)) sel.value = keep;
  else if (def && list.includes(def)) sel.value = def;
}

/** 問題流程改了 → 修改範圍只列出這個流程有填的；沒有就停用
 *  同一個流程也有「範圍空白」的列時，多一個「（不指定）」 */
function fillScope() {
  const rows = combos.filter((c) => c.flow === $("flow").value);
  const list = uniq(rows.map((c) => c.scope));
  if (!list.length) fillSelect($("scope"), [NO_SCOPE]);
  else fillSelect($("scope"), rows.some((c) => !c.scope) ? [ANY_SCOPE].concat(list) : list);
  $("scope").disabled = !list.length;
  fillType();
}

/** 修改範圍改了 → 問題類型只列出符合的；符合的列裡有「類型空白」就列出全部類型 */
function fillType() {
  const rows = matchedCombos();
  const any = !combos.length || $("flow").value === "請選擇" || rows.some((c) => !c.type);
  const list = any ? allTypes : uniq(rows.map((c) => c.type));
  fillSelect($("issueType"), list.length ? list : allTypes);
  updatePic();
}

/** 目前選的內容要送交給誰（規則在 db.js 的 sopPic，送出時會再算一次） */
function updatePic() {
  if ($("flow").value === "請選擇") { $("picInfo").textContent = "—"; return; }
  const p = DB().sopPic(combos, $("flow").value, curScope(), $("issueType").value);
  $("picInfo").textContent = p && p.pic ? userName(p.pic) + (p.pic2 ? "（副 PIC " + userName(p.pic2) + "）" : "") : "（這個組合還沒設定 PIC）";
}
const curScope = () => ($("scope").disabled || $("scope").value === ANY_SCOPE ? "" : $("scope").value);

// ---------- 啟動 ----------

function gate(msg, login) {
  $("app").style.display = msg ? "none" : "";
  $("gate").style.display = msg ? "" : "none";
  $("gateMsg").textContent = msg || "";
  $("gateLogin").style.display = login ? "" : "none";
  $("gateTab").style.display = "none";     // 登入視窗開不起來時才出現
}

async function onUser(u) {
  CF = null; smart = null; acts = {}; details = {}; issues = []; loadedPid = "";
  if (!u) { email = ""; gate("請先登入 RRACT（公司 Google 帳號）", true); return; }
  email = u.email;
  gate("載入中…");
  try {
    const me = await DB().api("me");
    if (!me.can.sop_report) { gate("你還沒有 SOP 回報的權限，請聯絡管理員（" + email + "）", true); return; }
    CF = await DB().api("cfg");
    if (!CF.conf.sop) { gate("SOP 回報還沒設定，請管理員到 RRACT 設定 → SOP 回報", false); return; }
    $("testBox").style.display = me.isAdmin ? "" : "none";
    $("who").textContent = userName(email);
    applySop(CF.conf.sop);
    gate("");
    toShell({ t: "me", email });
    if (page.pid) loadIssues(); else $("issueList").innerHTML = '<div class="muted">請先打開一份 Google 簡報</div>';
  } catch (e) {
    gate(zh(e) + "（" + email + "）", true);
  }
}

$("gateLogin").onclick = async () => {
  $("gateLogin").disabled = true;
  try { await DB().signIn(); } catch (e) { $("gateMsg").textContent = "登入沒有完成：" + zh(e) + (inShell ? "。請再按一次「登入」；還是不行，就改按「在新分頁登入」。" : "。請再按一次「登入」。"); if (inShell) $("gateTab").style.display = ""; }
  $("gateLogin").disabled = false;
};
$("gateTab").onclick = () => openTab(new URL("./", location.href.split(/[?#]/)[0]).href);
$("tabReport").onclick = () => showTab("report");
$("tabList").onclick = () => showTab("list");
$("turnGo").onclick = () => { showTab("list"); $("scopeSeg").querySelector('[data-v="mine"]').click(); $("statusRow").querySelector('[data-v="open"]').click(); };
$("hereGo").onclick = () => { showTab("list"); $("scopeSeg").querySelector('[data-v="page"]').click(); };
$("submitBtn").onclick = submit;
$("reloadBtn").onclick = () => loadIssues();
function bindSeg(boxId, set) {
  const btns = $(boxId).querySelectorAll("button");
  btns.forEach((b) => b.onclick = () => {
    btns.forEach((x) => x.classList.toggle("active", x === b));
    set(b.dataset.v);
    renderIssues();
  });
}
bindSeg("scopeSeg", (v) => listScope = v);
bindSeg("statusRow", (v) => listStatus = v);
$("sheet").onchange = () => onSheetChange(true);
$("flow").onchange = fillScope;
$("scope").onchange = fillType;
$("issueType").onchange = updatePic;

function start() {
  if (blocked) { gate("這一頁只能在 RR Helper 的側邊欄使用", false); return; }
  if (DB().error) { gate(DB().error, false); return; }
  DB().onAuth(onUser);
  toShell({ t: "ready" });
}
if (window.RRACT_DB) start(); else window.addEventListener("rract-db-ready", start, { once: true });
