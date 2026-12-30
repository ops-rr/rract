/* RRACT 畫布式路徑設定（12/22）
 * 設定 → 路徑：畫站別、拉線、排欄位、試跑。存檔走 db.js 的 cfg_route_save；流程規則（btnWhy、goTo、routeProblems）也在 db.js。
 * X＝app.js 傳進來的工具（DB、CF、btnBox、groupBlock…）；RO＝唯讀（設定頁上的流程圖）
 */
(() => {
function canvas(host, X, RO) {
const ac = new AbortController(), $ = (id) => host.querySelector('#' + id);
const { DB, CF, api, esc, U: TR } = X;
const cf = CF.conf, D = { caseTypes: cf.caseTypes };
const UNITS = Object.fromEntries(Object.entries(cf.units).map(([k, u]) => [k, [u.zh, u.en]]));
const RULE = { initiator: ['啟案人', 'Initiator'], initiator_sup: ['啟案人的主管', "Initiator's supervisor"], member: ['成員本人', 'Member'], member_tl: ['成員的 TL', "Member's TL"], pic: ['這張單的 PIC', 'PIC of this case'] };
const outOf = (k) => (itemR() && { improved: ['已完成', 'Completed', '#14632F'], notimp: ['未完成', 'Not completed', '#B42318'], disp: ['不處理', 'No action', '#5A6270'] }[k]) || OUT[k];   // 事項的單：結果名稱不同
const itemR = (r) => ((D && D.caseTypes[(r || R()).type]) || {}).kind === 'item';   // 事項的單：沒有成員，有 PIC
const RULE_NOW = () => Object.keys(RULE).filter((x) => (itemR() ? !['member', 'member_tl'].includes(x) : x !== 'pic'));
const ACT = { create: ['建立', 'Create'], reply: ['回覆', 'Reply'], review: ['審核', 'Review'], check: ['複核', 'Check'], monitor: ['追蹤', 'Monitor'], close: ['結案判定', 'Decide'] };
const FT = { line: '單行文字', text: '多行文字', select: '下拉選單', multi: '下拉複選', date: '日期', int: '整數', person: '人員', link: '連結' };
const TAGC = { create: ['#F1F2F4', '#16191D'], reply: ['#E5E6F5', '#000184'], review: ['#E5E6F5', '#000184'], check: ['#E5E6F5', '#000184'], monitor: ['#E3F3E8', '#14632F'], close: ['#E3F3E8', '#14632F'] };
const KIND = { fwd: ['送出（藍框）', '#000184'], ret: ['退回（紅框）', '#e51d25'], oth: ['其他（橘框）', '#B4410A'] };
const OUT = { improved: ['已改善', 'Improved', '#14632F'], notimp: ['未改善', 'Not improved', '#B42318'], disp: ['已處置', 'Action taken', '#B42318'], cancel: ['終止', 'Terminated', '#5A6270'], withdraw: ['平反成立', 'Appeal upheld', '#B4410A'] };
const COND = { '': '一直可以按', allMet: '每位成員都達標才能按', extend: '近 3 次平均夠高且有進步才能按', first: '這一站送出過就不能按（被退回重寫時）' };
const SOD = { '': '不限制', member: '成員和成員的主管不能處理', init: '再加上啟案人不能處理', appeal: '再加上把單送來的人也不能處理' };
const MTYPE = { caselog: '案件監控', wjcount: 'QA 評分的 WJ 次數', score: '測驗成績', evidence: '完成證據', report: '定期回報', daily: '每日指標', rate: '比率' };
const JUDGE = { count: '達標次數', each: '每次都要達標', avg: '近 N 次平均' };
const clone = (x) => JSON.parse(JSON.stringify(x)), N = (o) => (o ? TR(o.zh, o.en || o.zh) : '');
const NW = 220, RH = 26, COLW = 290, ROW0 = 102;
const nodeH = (s) => ROW0 + Math.max(1, (s.btns || []).length) * RH + 8;
const routeTitle0 = (r) => `${(D.caseTypes[r.type] || {}).name ? TR(D.caseTypes[r.type].name.zh, D.caseTypes[r.type].name.en) : r.type} · ${N(r.name)}`;
host.className = 'cvx' + (RO ? ' embed' : ''); host.dataset.mode = RO ? 'view' : 'edit';
host.innerHTML = `<header class="top"><b>RRACT</b><span class="rt">${esc(routeTitle0(X.route))}</span><span class="spacer"></span>
    <button class="btn sm editonly" id="bUndo" type="button" disabled>復原</button><button class="btn sm" id="bClose" type="button">離開</button><button class="btn sm primary editonly" id="bSave" type="button">儲存路徑</button></header>
  <div class="sub2"><span class="seg modes" role="group" aria-label="檢視"><button type="button" data-m="edit" class="on">編輯路徑</button><button type="button" data-m="run">試跑一張單</button></span><span class="spacer"></span><span class="sub">儲存後，新開的單照新版走；已經開的單照開單時的版本</span></div>
  <div class="work">
  <section class="cv" id="cv" aria-label="路徑流程畫布">
    <div class="legend"><span><i style="border-color:#000184"></i>${esc(TR('送出（藍框按鈕）', 'Submit'))}</span><span><i style="border-color:#e51d25;border-top-style:dashed"></i>${esc(TR('退回（紅框按鈕）', 'Return'))}</span><span><i style="border-color:#B4410A"></i>${esc(TR('其他（橘框按鈕）', 'Other'))}</span><span class="editonly">點站別打開設定，點空白處收起來</span><span class="viewonly">${esc(TR('拖曳移動，Ctrl＋滾輪縮放', 'Drag to pan, Ctrl + wheel to zoom'))}</span></div>
    <div class="world" id="world"><svg id="edges" aria-hidden="true"></svg><div id="nodes"></div></div>
    <div class="tbar" id="tbar">
      <div style="position:relative" class="editonly"><button class="btn sm primary" id="bAdd" type="button" aria-expanded="false">新增站別</button><div class="addm" id="addm" hidden></div></div>
      <span class="sep editonly"></span>
      <button class="btn sm ghost" id="zOut" type="button" aria-label="縮小">－</button><span class="zv" id="zv">100%</span><button class="btn sm ghost" id="zIn" type="button" aria-label="放大">＋</button>
      <span class="sep"></span>
      <button class="btn sm ghost" id="bFit" type="button">${esc(TR('全部顯示', 'Show all'))}</button>
      <button class="btn sm ghost editonly" id="bTidy" type="button">整理排列</button>
      <span class="sep editonly"></span>
      <button class="btn sm ghost editonly" id="bRoute" type="button">路徑設定</button>
      <button class="btn sm chk editonly" id="bChk" type="button" hidden></button>
    </div>
    <div class="toast" id="toast" hidden></div>
  </section>
  <aside class="panel" id="panel" aria-label="屬性面板"></aside>
</div>
<div class="mask" id="mask" hidden><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgT"><div class="dh"><h3 id="dlgT"></h3><span class="spacer"></span><span id="dlgX" class="row"></span><button class="btn sm" id="dlgClose" type="button">關閉</button></div><div class="db" id="dlgB"></div></div></div>`;
function close() { ac.abort(); ro.disconnect(); host.remove(); document.body.style.overflow = ''; }
// ───── 讀進來：站用代號（id）連線，存檔時再換回站號 ─────
let S = null, U = { open: new Set(), sel: null, tab: 'screen', fsel: null, lang: X.lang === 'en' ? 'en' : 'zh', pvMsg: '', hl: '', route: false }, view = { z: 1, x: 0, y: 0 };
let undo = [], dirty = false;
const nid = (p) => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
function load(r0) {
  const r = clone(r0), id = (n) => 's' + n;
  r.steps.forEach((s) => {
    s.id = id(s.no); (s.btns || []).forEach((b) => { if (typeof b.to === 'number') b.to = id(b.to); [b.opts, b.reasons].forEach((l) => (l || []).forEach((o) => { o.old = true; })); });
    if (s.postpone) (s.postpone.reasons || []).forEach((o) => { o.old = true; });
    if (s.action === 'monitor') { if (!(s.noFill || []).length) s.noFill = clone(DB().NOFILL_DEFAULT); s.noFill.forEach((o) => { o.old = true; }); }
  });
  (r.monitorItems || []).forEach((it) => { const d = DB().depOf(it, r.monitorItems); if (d) it.dep = Object.assign({}, d); delete it.needIf; if (it.sure) it.sure = id(it.sure); });
  r.ends = r.ends || [];
  if (r.steps.some((s) => !s.pos) || r.ends.some((e) => !e.pos)) layout(r);
  return r;
}
function fresh() {
  S = { r: load(X.route), fields: clone(CF.fields), opt: clone(CF.opts) };
  Object.values(S.fields).forEach((g) => g.fields.forEach((f) => { f._o = 1; if (f.noFuture && !f.dMax) f.dMax = 'today'; }));
  Object.values(S.opt).forEach((o) => { o._o = 1; });
  S.base = Object.fromEntries(Object.keys(S.fields).map((g) => [g, JSON.stringify(outGroup(g))]));
}
/** 主線（每站第一顆送出按鈕）排前面，其他站照原本順序：站號跟著流程走 */
function renumber(r) {
  const st = r.steps, line = []; let s = st.find((x) => x.action === 'create');
  while (s && !line.includes(s)) { line.push(s); const b = DB().fwdBtn(s), n = b && st.find((x) => x.id === b.to); s = n; }
  if (line.length) r.steps = line.concat(st.filter((x) => !line.includes(x)));
}
/** 存檔格式：去向換成站號；選項、欄位的暫時標記拿掉 */
function outRoute() {
  const r = R(), x = clone(r), no = (to) => { const i = r.steps.findIndex((s) => s.id === to); return i >= 0 ? i + 1 : (r.ends || []).some((e) => e.id === to) ? to : ''; };
  x.steps = x.steps.map((s, i) => { delete s.id; s.no = i + 1; s.btns = (s.btns || []).map((b) => Object.assign(b, { to: no(b.to) })); return s; });
  (x.monitorItems || []).forEach((it) => { if (it.sure) it.sure = no(it.sure) || -1; });     // -1＝那一站刪掉了，檢查會提醒重選
  return x;
}
function outGroup(g) {
  const d = S.fields[g];
  return { name: d.name, fields: d.fields.map((f) => { const o = clone(f); delete o._o; delete o.optOff; if (o.opts) o.opts = o.opts.map((k) => Object.assign({ k, zh: (S.opt[k] || {}).zh || '', en: (S.opt[k] || {}).en || '' }, (f.optOff || []).includes(k) ? { off: true } : {})); return o; }) };
}
const refsOf = (g, k) => Object.entries(S.fields).flatMap(([gg, d]) => d.fields.filter((f) => f.optFrom === `${g}|${k}`).map((f) => ({ g: gg, f, nm: `${d.name.zh} · ${f.name.zh}` })));   // 哪些欄位在引用這個欄位的選項
const outFields = () => Object.fromEntries(Object.keys(S.fields).filter((g) => JSON.stringify(outGroup(g)) !== S.base[g] && (S.base[g] || R().steps.some((s) => (s.groups || []).includes(g)))).map((g) => [g, outGroup(g)]));
function layout(r) {
  // 以「建立」為起點往後排欄（退回線不算），同一欄由上往下
  const st = r.steps, by = {}, depth = {}, cr = st.find((s) => s.action === 'create') || st[0];
  if (!cr) return;
  const q = [cr.id]; depth[cr.id] = 0;
  while (q.length) { const id = q.shift(), s = st.find((x) => x.id === id); if (!s) continue; (s.btns || []).filter((x) => x.kind !== 'ret' && x.to && st.some((y) => y.id === x.to)).forEach((x) => { if (depth[x.to] == null) { depth[x.to] = depth[id] + 1; q.push(x.to); } }); }
  let md = Math.max(0, ...Object.values(depth)); st.forEach((s) => { if (depth[s.id] == null) depth[s.id] = ++md; });
  // 主線：沿著每站第一個藍框按鈕走
  const main = new Set(); let cur = cr; while (cur && !main.has(cur.id)) { main.add(cur.id); const f = (cur.btns || []).find((x) => x.kind === 'fwd' && st.some((y) => y.id === x.to)); cur = f ? st.find((y) => y.id === f.to) : null; }
  const Y0 = 320, mainBottom = Y0 + Math.max(0, ...st.filter((s) => main.has(s.id)).map(nodeH)) + 90;
  st.forEach((s) => { const d = depth[s.id]; (by[d] = by[d] || []).push(s); });
  // 平反這類「一張單只能按一次」的橘框按鈕接出去的站放在主線上面
  const upper = new Set(), uq = [];
  st.forEach((s) => (s.btns || []).forEach((x) => { if (x.kind === 'oth' && x.max === 1 && st.some((y) => y.id === x.to) && !main.has(x.to)) { upper.add(x.to); uq.push(x.to); } }));
  while (uq.length) { const uid = uq.shift(), s = st.find((y) => y.id === uid); (s.btns || []).forEach((x) => { if (x.kind !== 'ret' && st.some((y) => y.id === x.to) && !main.has(x.to) && !upper.has(x.to)) { upper.add(x.to); uq.push(x.to); } }); }
  Object.entries(by).forEach(([d, list]) => {
    const mains = list.filter((s) => main.has(s.id)), rest = list.filter((s) => !main.has(s.id));
    mains.forEach((s) => { s.pos = { x: 200 + d * COLW, y: Y0 }; });
    let up = Y0, down = mainBottom;
    rest.forEach((s) => { if (upper.has(s.id)) { up -= nodeH(s) + 70; s.pos = { x: 200 + d * COLW, y: up }; } else { s.pos = { x: 200 + d * COLW, y: down + 60 }; down += nodeH(s) + 60; } });
  });
  // 結束點放在連到它的站右邊
  (r.ends || []).forEach((e, i) => {
    const src = st.filter((s) => (s.btns || []).some((x) => x.to === e.id));
    const right = src.length ? Math.max(...src.map((s) => s.pos.x)) : 200 + i * COLW, s0 = src.find((s) => s.pos.x === right) || src[0];
    const bi = s0 ? s0.btns.findIndex((x) => x.to === e.id) : 0;
    e.pos = { x: right + COLW, y: s0 ? s0.pos.y + ROW0 + bi * RH - 24 + i * 6 : Y0 };
  });
  // 結束點不要疊在一起
  const ends = (r.ends || []).slice().sort((a, b2) => a.pos.x - b2.pos.x || a.pos.y - b2.pos.y);
  ends.forEach((e, i) => ends.slice(0, i).forEach((o) => { if (Math.abs(o.pos.x - e.pos.x) < 150 && Math.abs(o.pos.y - e.pos.y) < 64) e.pos = { x: e.pos.x, y: o.pos.y + 70 }; }));
}
const R = () => S.r;
const sOf = (id) => R().steps.find((s) => s.id === id);
const eOf = (id) => (R().ends || []).find((e) => e.id === id);
const noOf = (s) => R().steps.indexOf(s) + 1;
const ruleName = (v, li) => { v = String(v || ''); if (li == null) li = X.lang === 'en' ? 1 : 0; if (v.startsWith('unit:')) return (UNITS[v.slice(5)] || [v.slice(5), v.slice(5)])[li || 0]; return (RULE[v] || ['—', '—'])[li || 0]; };
const optName = (k, li) => { const o = S.opt[k]; return o ? (li ? o.en : o.zh) || o.zh : k; };
const routeTitle = (r) => `${(D.caseTypes[r.type] || {}).name ? D.caseTypes[r.type].name.zh : r.type} · ${r.name.zh}`;
const L = (o, li) => (o ? (li ? o.en || o.zh : o.zh) : '');
function toName(to, li) {
  const s = sOf(to); if (s) return li ? `Step ${noOf(s)} ${L(s.name, 1)}` : `第 ${noOf(s)} 站「${s.name.zh}」`;
  const e = eOf(to); if (e) return li ? `Case ends: ${outOf(e.out)[1]}` : `案件結束：${outOf(e.out)[0]}`;
  return li ? 'Not connected' : '還沒連線';
}
function save() { dirty = true; }
function push() { undo.push(JSON.stringify(S)); if (undo.length > 60) undo.shift(); $('bUndo').disabled = false; }
function doUndo() { const x = undo.pop(); if (!x) return; S = JSON.parse(x); $('bUndo').disabled = !undo.length; if (U.sel && U.sel.id && !sOf(U.sel.id) && !eOf(U.sel.id)) U.sel = null; all(); toast('已復原上一步'); }
function changed(full) { save(); DB().optSync(S.fields); renumber(R()); renderCanvas(); if (full !== false) renderPanel(); }

// ───── 畫布 ─────
const cv = $('cv'), world = $('world'), nodesEl = $('nodes'), svg = $('edges');
const startRect = (r) => { const cr = r.steps.find((s) => s.action === 'create') || r.steps[0]; return cr ? { x: cr.pos.x - 150, y: cr.pos.y + 4, w: 96, h: 40, to: cr.id } : null; };
function rectOf(id) { const s = sOf(id); if (s) return { x: s.pos.x, y: s.pos.y, w: NW, h: nodeH(s) }; const e = eOf(id); if (e) return { x: e.pos.x, y: e.pos.y, w: 130, h: 48 }; return null; }
function nodeHTML(r, s, i) {
  const [bg, fg] = TAGC[s.action] || TAGC.create, tag = `${i + 1}. ${ACT[s.action][X.lang === 'en' ? 1 : 0]}`;
  const ch = [];
  if (s.action === 'monitor') ch.push(TR(`觀察 ${(r.monitorItems || []).length} 項`, `${(r.monitorItems || []).length} item(s)`));
  else (s.groups || []).forEach((g) => S.fields[g] && ch.push(N(S.fields[g].name)));
  if (!ch.length && s.action !== 'close') ch.push(TR('不用填欄位', 'No fields'));
  if (s.postpone && s.postpone.on) ch.push(TR('可延期', 'Can postpone'));
  const sel = U.sel && U.sel.t === 'step' && U.sel.id === s.id;
  const rows = (s.btns || []).map((b2) => `<div class="brow ${sel && U.hl === b2.id ? 'on' : ''}" data-b="${b2.id}"><i class="k" style="background:${KIND[b2.kind][1]}"></i><span>${esc(N(b2.label) || '（沒有名稱）')}</span>${b2.to && (sOf(b2.to) || eOf(b2.to)) ? '' : '<em>未連線</em>'}<i class="port out" data-port="${s.id}|${b2.id}" title="拉到一站或結束點"></i></div>`).join('') || '<div class="brow"><span class="sub">還沒有按鈕</span></div>';
  return `<div class="node ${sel ? 'sel' : ''}" data-id="${s.id}" tabindex="0" role="button" aria-label="${esc(`第 ${i + 1} 站 ${s.name.zh}`)}" style="left:${s.pos.x}px;top:${s.pos.y}px;height:${nodeH(s)}px">
    <div class="nh"><span class="tag" style="background:${bg};color:${fg}">${esc(tag)}</span><span class="due">${s.due ? TR(s.due + ' 天', s.due + 'd') : s.dueDay ? TR('當天 ' + s.dueDay, 'Same day ' + s.dueDay) : ''}</span></div>
    <div class="nm">${esc(N(s.name) || '未命名')}</div><div class="who">${esc(ruleName(s.assignee))}${s.sod ? TR('・職責分離', ' · SoD') : ''}</div>
    <div class="chs">${ch.map((c) => `<span>${esc(c)}</span>`).join('')}</div><div class="brows">${rows}</div><i class="port pin"></i></div>`;
}
function endHTML(e) {
  const o = outOf(e.out) || OUT.improved, sel = U.sel && U.sel.t === 'end' && U.sel.id === e.id;
  return `<div class="vn end ${sel ? 'sel' : ''}" data-end="${e.id}" tabindex="0" role="button" aria-label="${esc('結束點 ' + o[0])}" style="left:${e.pos.x}px;top:${e.pos.y}px;width:130px;height:48px;color:${o[2]}"><span>${TR('結束', 'End')}</span><span style="font-size:12px">${esc(TR(o[0], o[1]))}</span><i class="port pin"></i></div>`;
}
function edges(r) {
  const out = [], st = r.steps;
  st.forEach((s, si) => (s.btns || []).forEach((b2, bi) => { if (b2.to && rectOf(b2.to)) out.push({ s, b: b2, bi, si, ti: st.findIndex((x) => x.id === b2.to) }); }));
  return out;
}
function pathOf(e, lane, r) {
  const A = rectOf(e.s.id), T = rectOf(e.b.to), x1 = A.x + A.w + 6, y1 = A.y + ROW0 + e.bi * RH + RH / 2, tx = T.x - 6, ty = sOf(e.b.to) ? T.y + 27 : T.y + T.h / 2;
  if (tx > x1 + 30) { const dx = Math.max(40, (tx - x1) / 2); return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${tx - dx} ${ty}, ${tx} ${ty}`; }
  const lo = Math.min(T.x, A.x), hi = Math.max(T.x + T.w, A.x + A.w);
  const below = Math.max(A.y + A.h, T.y + T.h, ...r.steps.filter((s) => s.pos.x + NW > lo && s.pos.x < hi && Math.abs(s.pos.y - A.y) < 80).map((s) => s.pos.y + nodeH(s)));
  const yb = below + 26 + lane * 18, xo = x1 + 18 + lane * 6, xi = tx - 18 - lane * 6;
  return `M ${x1} ${y1} L ${xo - 8} ${y1} Q ${xo} ${y1} ${xo} ${y1 + 8} L ${xo} ${yb - 8} Q ${xo} ${yb} ${xo - 8} ${yb} L ${xi + 8} ${yb} Q ${xi} ${yb} ${xi} ${yb - 8} L ${xi} ${ty + 8} Q ${xi} ${ty} ${xi + 8} ${ty} L ${tx} ${ty}`;
}
function renderCanvas() {
  const r = R();
  const sr = startRect(r);
  nodesEl.innerHTML = r.steps.map((s, i) => nodeHTML(r, s, i)).join('') + (r.ends || []).map(endHTML).join('');
  const E = edges(r); let lane = 0;
  const marker = Object.entries(KIND).map(([k, [, c]]) => `<marker id="ar_${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${c}"/></marker>`).join('');
  const startEdge = sr ? (() => { const T = rectOf(sr.to); return `<path d="M ${sr.x + sr.w + 6} ${sr.y + sr.h / 2} L ${T.x - 6} ${T.y + 27}" stroke="#000184" stroke-width="1.8" fill="none" marker-end="url(#ar_fwd)"/>`; })() : '';
  svg.innerHTML = `<defs>${marker}</defs>${E.map((e) => {
    const back = !(rectOf(e.b.to).x - 6 > rectOf(e.s.id).x + NW + 36), d = pathOf(e, back ? lane++ % 6 : 0, r), c = KIND[e.b.kind][1];
    const sel = U.sel && U.sel.t === 'step' && U.sel.id === e.s.id && U.hl === e.b.id;
    return `<g class="e ${sel ? 'sel' : ''}" data-eb="${e.s.id}|${e.b.id}"><path class="hit" d="${d}"/><path class="vis" d="${d}" stroke="${c}" ${e.b.kind === 'ret' ? 'stroke-dasharray="6 4"' : ''} marker-end="url(#ar_${e.b.kind})"/></g>`;
  }).join('')}`;
  decorate();
  if (RO) return;
  const n = checks(r).length; $('bChk').hidden = !n; $('bChk').textContent = `${n} 個提醒`;
}
function applyView() { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; $('zv').textContent = Math.round(view.z * 100) + '%'; }
function fit() {
  const r = R(), rs = r.steps.map((s) => ({ x: s.pos.x, y: s.pos.y, w: NW, h: nodeH(s) + 60 })).concat((r.ends || []).map((e) => ({ x: e.pos.x, y: e.pos.y, w: 130, h: 48 })));
  if (!rs.length) return;
  const x0 = Math.min(...rs.map((a) => a.x)), y0 = Math.min(...rs.map((a) => a.y)), x1 = Math.max(...rs.map((a) => a.x + a.w)), y1 = Math.max(...rs.map((a) => a.y + a.h));
  const W = cv.clientWidth, H = cv.clientHeight - 70;
  view.z = Math.max(0.3, Math.min(1.1, Math.min((W - 60) / (x1 - x0), (H - 70) / (y1 - y0))));
  view.x = (W - (x1 - x0) * view.z) / 2 - x0 * view.z; view.y = 46 + (H - 40 - (y1 - y0) * view.z) / 2 - y0 * view.z;
  applyView();
}
function zoomAt(f, cx, cy) {
  const z = Math.max(0.25, Math.min(2, view.z * f)); if (cx == null) { cx = cv.clientWidth / 2; cy = cv.clientHeight / 2; }
  view.x = cx - (cx - view.x) * (z / view.z); view.y = cy - (cy - view.y) * (z / view.z); view.z = z; applyView();
}
const toWorld = (ev) => { const b = cv.getBoundingClientRect(); return { x: (ev.clientX - b.left - view.x) / view.z, y: (ev.clientY - b.top - view.y) / view.z }; };
let tt = 0;
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 4200); }
function connect(sid, bid, to) {
  const s = sOf(sid), b2 = s && s.btns.find((x) => x.id === bid); if (!b2) return;
  if (to === sid) { toast('不能連回自己這一站。'); return; }
  const t = sOf(to);
  push(); b2.to = to; if (!panel.hidden) { U.sel = { t: 'step', id: sid }; U.hl = bid; U.tab = 'btns'; } changed();
  toast(`「${b2.label.zh}」現在會${eOf(to) ? '讓' : '送到'}${toName(to)}。`);
}

// ───── 檢查 ─────
function reach(r, from, useRet) {
  const seen = new Set([from]), q = [from];
  while (q.length) { const s = sOf(q.shift()); if (!s) continue; (s.btns || []).forEach((b2) => { if ((useRet || b2.kind !== 'ret') && b2.to && !seen.has(b2.to)) { seen.add(b2.to); q.push(b2.to); } }); }
  return seen;
}
const checks = () => DB().routeProblems(outRoute(), S.fields, cf).map((x) => x.zh);

// ───── 處理人畫面 ─────
function pathBefore(r, s) {
  // 能走到這一站（不算退回）的站，照站號排
  return r.steps.filter((x) => x !== s && reach(r, x.id, false).has(s.id));
}
function fieldsOf(g) { return (S.fields[g] || { fields: [] }).fields; }
function condText(f, li) {
  const c = f.showIf; if (!c) return '';
  const gf = fieldsOf(c.g || f._g || '').find((x) => x.key === c.key) || Object.values(S.fields).flatMap((g) => g.fields).find((x) => x.key === c.key);
  return `${gf ? (li ? gf.name.en : gf.name.zh) : c.key}${li ? ' is ' : '選'}${(c.in || []).map((k) => optName(k, li)).join(li ? ' / ' : '、')}${li ? '' : '時才出現'}`;
}
function control(f, li, val, name) {
  const T = (zh, en) => (li ? en : zh), opts = (f.opts || []).filter((k) => !(f.optOff || []).includes(k));
  if (f.type === 'text') return `<textarea class="in" name="${name}" placeholder="${T('請輸入', 'Type here')}"></textarea>`;
  if (f.type === 'select') return `<select class="in" name="${name}"><option value="">${T('請選擇', 'Select')}</option>${opts.map((k) => `<option value="${k}" ${val === k ? 'selected' : ''}>${esc(optName(k, li))}</option>`).join('')}</select>`;
  if (f.type === 'multi') return `<div class="msel">${opts.map((k) => `<label class="ck"><input type="checkbox" name="${name}" value="${k}" ${[].concat(val || []).includes(k) ? 'checked' : ''}> ${esc(optName(k, li))}</label>`).join('') || `<span class="sub">${T('還沒有選項', 'No options yet')}</span>`}</div>`;
  if (f.type === 'date') return `<input class="in" type="date" name="${name}">`;
  if (f.type === 'int') return `<input class="in" type="number" name="${name}" placeholder="0">`;
  if (f.type === 'person') return `<select class="in" name="${name}"><option>${T('選擇人員', 'Pick a person')}</option></select>`;
  if (f.type === 'link') { const c = DB().linkCfg(f); return `<input class="in" name="${name}" placeholder="https://"><div class="sub">${T(`${c.many ? `可以貼 ${c.min}–${c.max} 個連結` : '貼一個連結'}${c.upload ? '，或上傳照片、PDF' : ''}`, `${c.many ? `${c.min}–${c.max} links` : 'One link'}${c.upload ? ', or upload photos / PDF' : ''}`)}</div>`; }
  return `<input class="in" name="${name}" placeholder="${T('請輸入', 'Type here')}">`;
}
function usedBy(g, r0, s0) {
  const out = r0.steps.filter((s) => s !== s0 && (s.groups || []).includes(g)).map((s) => `這條路徑第 ${noOf(s)} 站`);
  Object.entries(cf.routes).filter(([k]) => k !== X.key).forEach(([, r]) => r.steps.forEach((s) => { if ((s.groups || []).includes(g)) out.push(`${routeTitle(r)} 第 ${s.no} 站`); }));
  return out;
}
function groupHTML(r, s, g, o) {
  const def = S.fields[g]; if (!def) return '';
  const li = o.lang === 'en' ? 1 : 0, ed = o.edit, vals = o.vals || {};
  const vis = (f) => !f.showIf || ed || (f.showIf.g && f.showIf.g !== g && !o.run ? true : (f.showIf.in || []).some((k) => [].concat(vals[`${f.showIf.g || g}|${f.showIf.key}`] || []).includes(k)));
  const rows = def.fields.map((f) => {
    if (!ed && f.off) return '';
    const on = ed && U.fsel && U.fsel.g === g && U.fsel.k === f.key;
    const row = `<div class="fr ${f.w === 'half' ? 'half' : ''} ${on ? 'on' : ''} ${f.off ? 'off' : ''}" data-g="${g}" data-k="${esc(f.key)}" ${ed ? `draggable="true" tabindex="0" role="button" aria-label="${esc('欄位 ' + f.name.zh)}"` : ''} ${!vis(f) ? 'hidden' : ''}>
      ${ed ? '<span class="hd" aria-hidden="true"></span>' : ''}<label>${esc(li ? f.name.en || f.name.zh : f.name.zh)}${f.req ? '<span class="req">*</span>' : ''}${ed && f.off ? '<span class="sub">（已停用）</span>' : ''}</label>
      ${control(f, li, vals[`${g}|${f.key}`], `${g}|${f.key}`)}
      ${f.showIf ? `<div class="cond">${esc((li ? 'Shows when ' : '') + condText(Object.assign({ _g: g }, f), li))}</div>` : ''}
      ${f.lv === 'case' ? `<div class="case">${li ? 'Filled once for the whole case' : '整張單填一次'}</div>` : ''}</div>`;
    return row + (on ? fieldEditor(r, s, g, f) : '');
  }).join('');
  const used = ed ? usedBy(g, r, s) : [];
  return `<div class="grp" data-grp="${g}"><div class="gh">${ed && (s.groups || []).length > 1 ? `<span class="ghd" draggable="true" tabindex="0" role="button" data-gh="${g}" title="拖曳換順序，或用上下鍵" aria-label="${esc(`移動「${def.name.zh}」，用上下鍵`)}"></span>` : ''}${ed ? `<input class="in gin" data-gname="${g}" value="${esc(li ? def.name.en : def.name.zh)}" aria-label="欄位組名稱（${li ? 'English' : '中文'}）">` : `<b>${esc(li ? def.name.en : def.name.zh)}</b>`}
      ${ed ? `<span class="spacer"></span>${used.length ? `<button class="btn sm" type="button" data-gcopy="${g}">複製成這站專用</button>` : ''}<button class="btn sm ghost danger" type="button" data-gdel="${g}">從這站拿掉</button>` : ''}</div>
    ${used.length ? `<div class="shared">這組欄位也用在：${esc(used.join('、'))}。在這裡改，那些站會一起變；只想改這站，先按「複製成這站專用」。</div>` : ''}
    <div class="fgrid">${rows || `<div class="sub" style="grid-column:1/-1">${ed ? '這組還沒有欄位，從下面新增。組名的英文切到 English 改。' : ''}</div>`}</div>
    ${ed ? `<div class="addf"><span class="sub">新增欄位</span>${Object.entries(FT).map(([k, n]) => `<button class="btn" type="button" data-fadd="${g}|${k}">${n}</button>`).join('')}</div>` : ''}</div>`;
}
function fieldEditor(r, s, g, f) {
  const sel = (k, v, opts) => `<select class="in" data-fe="${k}">${opts.map(([a, b2]) => `<option value="${a}" ${String(v) === String(a) ? 'selected' : ''}>${esc(b2)}</option>`).join('')}</select>`;
  const condSrc = [];
  pathBefore(r, s).concat([s]).forEach((x) => (x.groups || []).forEach((gg) => fieldsOf(gg).forEach((ff) => { if (['select', 'multi'].includes(ff.type) && !(gg === g && ff.key === f.key)) condSrc.push([`${gg}|${ff.key}`, `${S.fields[gg].name.zh} · ${ff.name.zh}`]); })));
  const cv0 = f.showIf ? `${f.showIf.g || g}|${f.showIf.key}` : '';
  const cf = cv0 ? fieldsOf(cv0.split('|')[0]).find((x) => x.key === cv0.split('|')[1]) : null;
  const opts = (f.opts || []), refs = refsOf(g, f.key), srcF = f.optFrom ? fieldsOf(f.optFrom.split('|')[0]).find((x) => x.key === f.optFrom.split('|')[1]) : null;
  // 可以引用的欄位：有自己選項的下拉。已經用過的欄位，來源要包含它現有的選項，不然進行中的單會看不到原本選的答案
  const srcs = refs.length ? [] : Object.entries(S.fields).flatMap(([gg, d]) => d.fields.filter((x) => ['select', 'multi'].includes(x.type) && !x.optFrom && !x.off && x !== f && (x.opts || []).length && (!f._o || opts.every((k) => x.opts.includes(k)))).map((x) => [`${gg}|${x.key}`, `${d.name.zh} · ${x.name.zh}（${x.opts.length} 個）`]));
  if (srcF && !srcs.some((x) => x[0] === f.optFrom)) srcs.push([f.optFrom, `${S.fields[f.optFrom.split('|')[0]].name.zh} · ${srcF.name.zh}`]);
  const optHTML = `<div class="fl">選項來源${refs.length ? `<div class="sub">這些選項也用在：${esc(refs.map((x) => x.nm).join('、'))}。在這裡改，那些欄位會一起變。</div>` : srcs.length ? `<select class="in" data-fe="optFrom" aria-label="選項來源"><option value="">自己設定</option>${srcs.map(([v, n]) => `<option value="${esc(v)}" ${v === f.optFrom ? 'selected' : ''}>跟「${esc(n)}」一樣</option>`).join('')}</select>` : `<div class="sub">${f._o ? '用過的欄位只能引用包含現有選項的欄位，目前沒有。要換一套選項，請停用這個欄位再新增一個。' : '自己設定（目前沒有其他下拉欄位可以引用）'}</div>`}</div>`;
  return `<div class="fed" data-fg="${g}" data-fk="${esc(f.key)}"><h5>欄位設定</h5>
    <div class="pg"><label>名稱（中文）<input class="in" data-fe="zh" value="${esc(f.name.zh)}"></label><label>名稱（English）<input class="in" data-fe="en" value="${esc(f.name.en)}"></label>
      <label>類型${f._o ? `<input class="in" value="${esc(FT[f.type] || f.type)}" disabled title="已經用過的欄位不能改類型">` : sel('type', f.type, Object.entries(FT))}</label>
      <label>誰填${sel('lv', f.lv, [['member', '每位成員各填一次'], ['case', '整張單填一次']])}</label>
      <label class="wide" style="flex-direction:row;gap:18px;align-items:center;color:var(--ink)"><span class="ck"><input type="checkbox" data-fe="req" ${f.req ? 'checked' : ''}> 必填</span>
        <span class="row" style="gap:6px"><span class="sub">寬度</span><span class="seg"><button type="button" data-fw="full" class="${f.w !== 'half' ? 'on' : ''}">整行</button><button type="button" data-fw="half" class="${f.w === 'half' ? 'on' : ''}">半行</button></span></span></label></div>
    ${['select', 'multi'].includes(f.type) ? optHTML + (f.optFrom ? `<div class="fl">選項<div class="chips">${opts.filter((k) => !(f.optOff || []).includes(k)).map((k) => `<span class="pill">${esc(optName(k))}</span>`).join('')}</div><div class="sub">跟著來源變。要自己改，按「改成自己的」。</div><div><button class="btn sm" type="button" data-oown>改成自己的</button></div></div>` : `<div class="fl">選項<div class="ol">${opts.map((k, j) => { const o = S.opt[k] || { zh: k, en: '' }, off = (f.optOff || []).includes(k); return `<div class="olr ${off ? 'off' : ''}"><input class="in" data-oz="${k}" value="${esc(o.zh)}" placeholder="中文"><input class="in" data-oe="${k}" value="${esc(o.en)}" placeholder="English">${o._o ? `<label class="ck"><input type="checkbox" data-ooff="${k}" ${off ? 'checked' : ''}> 停用</label>` : `<button class="btn sm ghost danger" type="button" data-odel="${j}">移除</button>`}</div>`; }).join('')}<div><button class="btn sm" type="button" data-oadd>新增選項</button></div></div></div>`) : ''}
    ${f.type === 'int' ? `<div class="pg"><label>最小<input class="in" type="number" data-fx="min" value="${f.min ?? ''}" placeholder="不限"></label><label>最大<input class="in" type="number" data-fx="max" value="${f.max ?? ''}" placeholder="不限"></label></div>` : ''}
    ${f.type === 'link' ? (() => { const c = DB().linkCfg(f); return `<div class="fl">連結<div class="row" style="gap:6px 14px"><label class="ck"><input type="checkbox" data-fx="many" ${c.many ? 'checked' : ''}> 可以填多筆</label><label class="ck"><input type="checkbox" data-fx="upload" ${c.upload ? 'checked' : ''}> 可以上傳照片、PDF</label></div></div>${c.many ? `<div class="pg"><label>至少幾個<input class="in" type="number" min="1" max="20" data-fx="lmin" value="${c.min}"></label><label>最多幾個<input class="in" type="number" min="1" max="20" data-fx="lmax" value="${c.max}"></label></div>` : ''}<div class="sub">上傳的檔案存進專員所屬單位的資料夾（設定 → 單位）。單位沒設資料夾就只能貼連結。</div>`; })() : ''}
    ${f.type === 'person' ? `<div class="fl">從哪些單位選<div class="row" style="gap:4px 12px">${Object.entries(UNITS).map(([k, u]) => `<label class="ck"><input type="checkbox" data-fu="${esc(k)}" ${(f.units || []).includes(k) ? 'checked' : ''}> ${esc(u[0])}</label>`).join('')}</div><label class="ck"><input type="checkbox" data-fx="notMember" ${f.notMember ? 'checked' : ''}> 不能選成員本人</label></div>` : ''}
    ${f.type === 'date' ? `<div class="pg"><label>最早<select class="in" data-fx="dMin"><option value="">不限</option><option value="submit" ${f.dMin === 'submit' ? 'selected' : ''}>送出當天</option></select></label><label>最晚<select class="in" data-fx="dMax"><option value="">不限</option><option value="today" ${f.dMax === 'today' ? 'selected' : ''}>今天</option><option value="monEnd" ${f.dMax === 'monEnd' ? 'selected' : ''}>追蹤期結束日</option></select></label></div><label class="ck"><input type="checkbox" data-fx="planDue" ${f.planDue ? 'checked' : ''}> 這是改善措施的預計完成日（顯示在案件上方）</label>` : ''}
    <div class="pg"><label>顯示條件${sel('cond', cv0, [['', '一直顯示']].concat(condSrc))}</label>
      ${cf ? `<div class="fl wide">選到這些時才出現<div class="msel">${(cf.opts || []).map((k) => `<label class="ck"><input type="checkbox" data-cin="${k}" ${(f.showIf.in || []).includes(k) ? 'checked' : ''}> ${esc(optName(k))}</label>`).join('')}</div></div>` : '<span></span>'}</div>
    <div class="row">${f._o ? `<button class="btn sm" type="button" data-foff>${f.off ? '重新啟用' : '停用這個欄位'}</button><span class="sub">用過的欄位只能停用，舊單照樣顯示。</span>` : `<button class="btn sm danger" type="button" data-fdel>刪除這個欄位</button>`}<span class="spacer"></span><button class="btn sm primary" type="button" data-fdone>完成</button></div></div>`;
}
function slotsHTML(r, li) {
  return (r.monitorItems || []).map((it) => `<div class="grp"><b>${esc(li ? it.name.en : it.name.zh)}</b><div class="sub">${esc(MTYPE[it.type])} · ${li ? 'Target' : '目標'} ${it.target ?? '—'}${it.type === 'score' ? ` · ${JUDGE[it.judge || 'count']}・${it.times || 1} 次` : ''}${it.auto ? '・分數由 RRTP 帶入' : ''}</div></div>`).join('') || '<div class="grp"><span class="sub">還沒有觀察項目</span></div>';
}
/** 有依賴的項目，什麼時候要填；一直要填就回傳空字串 */
const depName = (r, it) => { const d = DB().depOf(it, r.monitorItems), u = d && r.monitorItems.find((y) => y.id === d.item); return u ? DB().depWord({ dep: d, up: { it: u } }).zh + '時才要填' : ''; };
/** 沒有條件的自動按鈕：要等哪些項目填好 */
function needText(r) {
  const l = r.monitorItems || [];
  return l.length ? `<div class="sub wide">會等這些填完：${esc(l.map((it) => `「${it.name.zh}」${depName(r, it) ? `（${depName(r, it)}）` : ''}`).join('、'))}。</div>` : '';
}
/** 觀察項目的達標標準，寫成一句話 */
function targetText(r) {
  return (r.monitorItems || []).filter((it) => !DB().depOf(it, r.monitorItems)).map((it) => `「${it.name.zh}」` + (it.type !== 'score' ? '填完' : it.judge === 'avg' ? `近 ${it.n || 3} 次平均 ${it.target} 以上` : (it.judge === 'each' ? `${it.times || 1} 次都要 ${it.target} 以上` : `有 ${it.times || 1} 次 ${it.target} 以上`))).join('、') || '還沒設定觀察項目';
}
function condNote(b2, li) {
  const T = (zh, en) => (li ? en : zh), out = [];
  if (b2.cond === 'allMet') out.push(T('每位成員都達標才能按', 'Only when every member met the target'));
  if (b2.cond === 'extend') out.push(T(`近 3 次平均 ≥ ${b2.thr && b2.thr.avgMin != null ? b2.thr.avgMin : '—'} 且比立案時進步 ≥ ${b2.thr && b2.thr.gainMin != null ? b2.thr.gainMin : '—'} 才能按`, `Only when the last-3 average ≥ ${b2.thr && b2.thr.avgMin} and up ≥ ${b2.thr && b2.thr.gainMin}`));
  if (b2.max) out.push(T(`一張單最多按 ${b2.max} 次`, `Up to ${b2.max} time(s) per case`));
  if (b2.days) out.push(T(`期限延 ${b2.days} 天`, `Extends due by ${b2.days} day(s)`));
  if (b2.cond === 'first') out.push(T('這一站送出過就不能按', 'Not available after this step has been submitted'));
  if (b2.auto) out.push(b2.cond === 'allMet' ? T('全部達標時系統自動按', 'Pressed automatically when everyone is on target') : T('該填的都填完時系統自動按', 'Pressed automatically when all items are in'));
  return out.join('；');
}
function actsHTML(r, s, li) {
  const o = outRoute(), st = o.steps[r.steps.indexOf(s)];
  return X.inLang(li ? 'en' : 'zh', () => `<div class="apwrap flow">${st.btns.map((b) => X.btnBox(o, b, '')).join('') || `<div class="sub">${li ? 'No buttons yet' : '這站還沒有按鈕'}</div>`}</div>`);
}
function screenHTML(r, s, o) {
  const li = o.lang === 'en' ? 1 : 0, T = (zh, en) => (li ? en : zh), i = r.steps.indexOf(s), c = ['ACT-2612-001', '（示範）案件標題', '(Sample) case title'];
  const prev = pathBefore(r, s).filter((x) => (x.groups || []).length);
  const prevHTML = prev.length ? `<details class="prev" ${o.edit ? '' : 'open'}><summary>${T(`前面幾站填的內容（${prev.length} 站）`, `Filled in earlier steps (${prev.length})`)}</summary><div class="pbd">${prev.map((x) => `<dl class="ro"><h5>${r.steps.indexOf(x) + 1}. ${esc(L(x.name, li))}</h5>${x.groups.map((g) => fieldsOf(g).filter((f) => !f.off).map((f) => { const v = null; return `<dt>${esc(li ? f.name.en : f.name.zh)}</dt><dd>${v == null ? '<span class="sub">—</span>' : esc(S.opt[v] ? optName(v, li) : v)}</dd>`; }).join('')).join('')}</dl>`).join('')}</div></details>` : '';
  const body = s.action === 'monitor' ? slotsHTML(r, li) : (s.groups || []).map((g) => groupHTML(r, s, g, o)).join('');
  const addG = o.edit && s.action !== 'monitor' ? `<div class="row"><select class="in" id="gAdd" style="flex:1"><option value="">加入欄位組…</option>${Object.entries(S.fields).filter(([g]) => !(s.groups || []).includes(g)).map(([g, d]) => `<option value="${g}">${esc(d.name.zh)}（${d.fields.length} 欄）</option>`).join('')}<option value="__new">新建一組欄位</option></select></div>` : '';
  return `<div class="scr ${o.edit ? 'ed' : ''}">
    <div class="chead"><div class="t">${esc(c[0])} · ${esc(li ? c[2] : c[1])}</div><div class="m"><span class="pill mine">${T('輪到你', 'Your turn')} · ${i + 1}. ${esc(L(s.name, li))}</span><span class="pill">${esc(ruleName(s.assignee, li))}</span>${s.due ? `<span class="pill late">${T(`期限 ${s.due} 天`, `Due in ${s.due} day(s)`)}</span>` : ''}<span class="pill">${itemR(r) ? T('對象：（示範）講義第 12 頁', 'Subject: (sample) handout p.12') : T('成員', 'Member') + '：Agent A（BPO）'}</span></div></div>
    ${prevHTML}${body}${addG}${o.edit ? '' : U.pvMsg ? `<div class="pvmsg">${esc(U.pvMsg)}</div>` : ''}${actsHTML(r, s, li)}</div>`;
}

// ───── 面板 ─────
const panel = $('panel');
function ruleSel(k, v, empty, attr) { return `<select class="in" ${attr || 'data-sp'}="${k}">${empty ? `<option value="">${esc(empty)}</option>` : ''}${RULE_NOW().map((x) => [x, RULE[x][0]]).concat(Object.keys(UNITS).map((x) => ['unit:' + x, '單位：' + UNITS[x][0]])).map(([a, b2]) => `<option value="${a}" ${v === a ? 'selected' : ''}>${esc(b2)}</option>`).join('')}</select>`; }
function optList(key, list, lead) {
  return `<div class="fl">${esc(lead)}<div class="ol">${(list || []).map((o, j) => `<div class="olr ${o.off ? 'off' : ''}"><input class="in" data-li="${key}|${j}|zh" value="${esc(o.zh)}" placeholder="中文"><input class="in" data-li="${key}|${j}|en" value="${esc(o.en)}" placeholder="English">${o.old ? `<label class="ck"><input type="checkbox" data-lo="${key}|${j}" ${o.off ? 'checked' : ''}> 停用</label>` : `<button class="btn sm ghost danger" type="button" data-ld="${key}|${j}">移除</button>`}</div>`).join('')}<div><button class="btn sm" type="button" data-la="${key}">新增選項</button></div></div></div>`;
}
// key：'pp'＝延期原因、'noFill'、或 'b:<按鈕 id>:opts|reasons'
function listRef(s, key) {
  if (key === 'pp') { s.postpone = s.postpone || { on: false }; return (s.postpone.reasons = s.postpone.reasons || []); }
  if (key.startsWith('b:')) { const [, bid, f] = key.split(':'), b2 = s.btns.find((x) => x.id === bid); return (b2[f] = b2[f] || []); }
  return (s[key] = s[key] || []);
}
function toOptions(r, s, v) {
  const st = r.steps.filter((x) => x !== s).map((x) => [x.id, `第 ${noOf(x)} 站「${x.name.zh}」`]);
  const en = (r.ends || []).map((e) => [e.id, `結束：${outOf(e.out)[0]}`]);
  return `<option value="">還沒連線</option><optgroup label="站別">${st.map(([a, n]) => `<option value="${a}" ${v === a ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup><optgroup label="結束點">${en.map(([a, n]) => `<option value="${a}" ${v === a ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="__new">新增一個結束點…</option></optgroup>`;
}
/** 按鈕、通知的卡片平常收合，標題列看得到是哪一個、有沒有問題；點標題或「展開」才編輯 */
const foldHead = (k, op, no, name, info, bad) => `<div class="fh" data-fold="${esc(k)}"><b>${esc(no)}</b><span class="fn">${esc(name)}</span><span class="fi">${esc(info)}</span>${bad ? '<span class="fbad">有問題</span>' : ''}</div><button class="btn sm ghost" type="button" data-fold="${esc(k)}" aria-expanded="${op}">${op ? '收合' : '展開'}</button>`;
/** 路徑檢查的問題，依按鈕代碼、n:通知代碼分組 */
const probs = () => { const o = {}; DB().routeProblems(outRoute(), S.fields, cf).forEach((x) => { if (x.btn) (o[x.btn] = o[x.btn] || []).push(x.zh.replace(/^第 \d+ 站(「[^」]*」)?：/, '')); }); return o; };
const warnOf = (l) => (l ? `<div class="warnbox">${l.map(esc).join('<br>')}</div>` : '');
function btnsHTML(r, s) {
  const er = probs();
  const cards = (s.btns || []).map((b2, j) => { const k = 'b:' + b2.id, op = U.open.has(k); return `<div class="bcard ${b2.kind} ${U.hl === b2.id ? 'pick' : ''}" data-bc="${b2.id}">
    <div class="bh">${foldHead(k, op, `按鈕 ${j + 1}`, N(b2.label) || '（沒有名稱）', b2.to ? `到${toName(b2.to)}` : '還沒連線', er[b2.id])}<button class="btn sm ghost" type="button" data-bmv="${b2.id}|-1" ${j ? '' : 'disabled'}>上移</button><button class="btn sm ghost" type="button" data-bmv="${b2.id}|1" ${j < s.btns.length - 1 ? '' : 'disabled'}>下移</button><button class="btn sm ghost danger" type="button" data-bdel="${b2.id}">刪除</button></div>${op ? `
    ${warnOf(er[b2.id])}<div class="pg"><label>按鈕文字（中文）<input class="in" data-bf="zh" value="${esc(b2.label.zh)}"></label><label>按鈕文字（English）<input class="in" data-bf="en" value="${esc(b2.label.en)}"></label>
      <label>種類<select class="in" data-bf="kind">${Object.entries(KIND).map(([k, [n]]) => `<option value="${k}" ${b2.kind === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>按了之後到<select class="in" data-bf="to">${toOptions(r, s, b2.to)}</select></label>
      <label>Remark<select class="in" data-bf="remark">${[['none', '不用填'], ['opt', '選填'], ['req', '必填']].map(([a, n]) => `<option value="${a}" ${(b2.remark || 'none') === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>一張單最多按幾次<input class="in" type="number" min="1" data-bf="max" value="${b2.max ?? ''}" placeholder="不限"></label>
      <label class="wide">可以按的條件<select class="in" data-bf="cond">${Object.entries(COND).map(([a, n]) => `<option value="${a}" ${(b2.cond || '') === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${b2.cond === 'extend' ? `<label>近 3 次平均至少<input class="in" type="number" data-bf="avgMin" value="${(b2.thr || {}).avgMin ?? ''}"></label><label>比立案時進步至少<input class="in" type="number" data-bf="gainMin" value="${(b2.thr || {}).gainMin ?? ''}"></label>` : ''}
      ${sOf(b2.to) && sOf(b2.to).action === 'monitor' ? `<label>回到追蹤時期限延幾天<input class="in" type="number" min="1" data-bf="days" value="${b2.days ?? ''}" placeholder="照追蹤站"></label>` : ''}
      ${b2.cond === 'extend' ? `<label class="wide">立案時的分數是哪個欄位<select class="in" data-bf="base"><option value="">請選</option>${pathBefore(r, s).flatMap((x) => (x.groups || []).flatMap((g) => fieldsOf(g).filter((f) => ['line', 'int'].includes(f.type)).map((f) => [`${g}|${f.key}`, `${S.fields[g].name.zh} · ${f.name.zh}`]))).map(([a, n]) => `<option value="${a}" ${(b2.thr || {}).base === a ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
      ${s.action === 'monitor' && b2.kind === 'fwd' && ['', 'allMet'].includes(b2.cond || '') ? `<label class="wide" style="flex-direction:row"><span class="ck"><input type="checkbox" data-bf="auto" ${b2.auto ? 'checked' : ''}> ${b2.cond === 'allMet' ? '全部成員達標時，系統自動按這顆' : '該填的都填完時，系統自動按這顆（測驗考滿就算，不管有沒有達標）'}</span></label>${b2.cond === 'allMet' ? `<div class="sub wide">達標標準：${esc(targetText(r))}。在「觀察項目」頁改。</div>` : needText(r)}` : ''}
      <label class="wide" style="flex-direction:row"><span class="ck"><input type="checkbox" data-bf="link" ${b2.link ? 'checked' : ''}> 可以附連結</span><span class="ck" style="margin-left:14px"><input type="checkbox" data-bf="shot" ${b2.shot ? 'checked' : ''}> 可以附截圖</span>${b2.kind === 'ret' ? `<span class="ck" style="margin-left:14px"><input type="checkbox" data-bf="rewrite" ${b2.noRewrite ? '' : 'checked'}> 計入退回次數</span>` : ''}</label></div>
    ${b2.kind === 'fwd' ? optList(`b:${b2.id}:opts`, b2.opts, '結果選項（選填，例如「通過」「通過（有小瑕疵）」）') : optList(`b:${b2.id}:reasons`, b2.reasons, b2.kind === 'ret' ? '退回原因（不設就只寫 Remark）' : '原因選項（選填）')}` : ''}
  </div>`; }).join('');
  return `<div class="sub">每個按鈕就是處理人畫面上的一個框，可以拉線到任何一站或結束點。在畫布上從按鈕右邊的圓點拉線也可以。</div>${cards}<div class="row"><button class="btn sm" type="button" data-badd="fwd">新增送出按鈕</button><button class="btn sm" type="button" data-badd="ret">新增退回按鈕</button><button class="btn sm" type="button" data-badd="oth">新增其他按鈕</button></div>`;
}
const dueUnitSel = (s) => `<select class="in" data-sp="dueUnit"><option value="">日曆天</option><option value="work" ${s.dueUnit === 'work' ? 'selected' : ''}>台灣工作天</option></select>`;
/** 批次處理（12/26）：能不能批次、展開時顯示什麼 */
function batchSet(r, s) {
  const no = DB().batchNo(r, s); if (no) return `<div class="sub">${esc(no)}。</div>`;
  const on = !!s.batch, show = (s.batch || {}).show || [], ct = cf.caseTypes[r.type], prev = pathBefore(r, s), seen = new Set(), mon = (r.monitorItems || []).length && prev.some((x) => x.action === 'monitor');
  const gs = [['案件資料', DB().batchFields(r, ct).map(([k, n]) => [k, n[0]])]].concat(prev.map((x) => [`第 ${noOf(x)} 站「${x.name.zh}」`, (x.groups || []).filter((g) => S.fields[g] && !seen.has(g) && seen.add(g)).flatMap((g) => fieldsOf(g).filter((f) => !f.off).map((f) => [`${g}.${f.key}`, f.name.zh]))]), mon ? [['觀察結果', [['mon', r.monitorItems.map((x) => x.name.zh).join('、')]]]] : []).filter(([, l]) => l.length);
  return `<label class="ck"><input type="checkbox" data-sp="btOn" ${on ? 'checked' : ''}> 可以批次處理</label><div class="sub">處理人有 2 張以上停在這一站時，可以一次按「${esc(DB().batchBtn(r, s).label.zh)}」。改這裡不用重開單。</div>${on ? `<div class="fl" style="margin-top:10px">展開時要顯示什麼<div class="sub">都不勾就用預設：${s.action === 'close' && mon ? '觀察結果' : '案件資料和前面各站填過的欄位'}。</div></div>${gs.map(([g, l]) => `<div class="fl" style="margin-top:8px">${esc(g)}<div class="row" style="gap:6px 18px">${l.map(([k, n]) => `<label class="ck"><input type="checkbox" data-sp="btShow" value="${esc(k)}" ${show.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div></div>`).join('')}` : ''}`;
}
function rulesHTML(r, s) {
  const blk = (t, inner) => `<div class="blk"><h4>${esc(t)}</h4>${inner}</div>`;
  let h = blk('基本', `<div class="pg"><label>這站做什麼<select class="in" data-sp="action" ${s.action === 'create' ? 'disabled' : ''}>${Object.entries(ACT).filter(([a]) => a !== 'create' || s.action === 'create').map(([a, n]) => `<option value="${a}" ${s.action === a ? 'selected' : ''}>${n[0]}</option>`).join('')}</select></label>
    <label>處理人${ruleSel('assignee', s.assignee)}</label>
    ${s.action === 'monitor' ? '' : `<label>期限<select class="in" data-sp="dueKind"><option value="">不設期限</option><option value="day" ${!s.due && s.dueDay ? 'selected' : ''}>當天</option><option value="n" ${s.due ? 'selected' : ''}>幾天</option></select></label>`}
    ${s.action === 'monitor' || s.due ? `<label>${s.action === 'monitor' ? '期限' : '給幾天'}<span class="row" style="flex-wrap:nowrap"><input class="in num" type="number" min="${s.action === 'monitor' ? 0 : 1}" data-sp="due" value="${s.due || 0}">${dueUnitSel(s)}</span></label>`
      : s.dueDay ? `<label>幾點截止<input class="in" type="time" data-sp="dueDay" value="${esc(s.dueDay)}"></label><label>算哪種天${dueUnitSel(s)}</label><div class="sub wide">${s.dueDay} 前進到這一站，當天 ${s.dueDay} 到期；之後才進站的算下一天。${s.dueUnit === 'work' ? '遇到台灣假日，順延到下一個上班日。' : '日曆天：假日照樣算。'}</div>` : ''}
    <label class="wide">職責分離<select class="in" data-sp="sod" ${['check', 'close'].includes(s.action) ? 'data-min="1"' : ''}>${Object.entries(SOD).filter(([a]) => a || !['check', 'close'].includes(s.action)).map(([a, n]) => `<option value="${a}" ${(s.sod || '') === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="wide" style="flex-direction:row"><span class="ck"><input type="checkbox" data-sp="tag" ${s.tag === 'disp' ? 'checked' : ''}> 案件清單上標「處置分支」</span></label></div>`);
  if (s.action !== 'create' && s.action !== 'monitor') { const p = s.postpone || {}; h += blk('延期', `<div class="row"><label class="ck"><input type="checkbox" data-sp="ppOn" ${p.on ? 'checked' : ''}> 處理人可以申請延期</label>${p.on ? `<span class="sub">最多</span><input class="in num" type="number" min="1" data-sp="ppMax" value="${p.max || 1}"><span class="sub">次，每次</span><input class="in num" type="number" min="1" data-sp="ppDays" value="${p.days || 1}"><span class="sub">天</span><label class="ck"><input type="checkbox" data-sp="ppNoRet" ${p.noOnReturn ? 'checked' : ''}> 被退回重寫時不能延期</label>` : ''}</div>${p.on ? optList('pp', p.reasons, '延期原因') : ''}`); }
  if (['review', 'check', 'close'].includes(s.action)) h += blk('批次處理', batchSet(r, s));
  return h;
}
// ───── 通知（12/23）：每站各自設定，可以複製到其他站 ─────
const NTT = { enter: ['輪到你處理', 'Your turn'], return: ['退回給你修改', 'Returned to you'], before: ['快到期限了', 'Due soon'], overdue: ['已逾期', 'Overdue'], close: ['案件已結案', 'Case closed'], owe: ['有項目要補', 'Something to add'], daily: ['追蹤日報', 'Tracking summary'] };
const ntWhen = (s) => Object.entries(DB().NT_WHEN).filter(([k]) => (s.action !== 'create' || ['return', 'close'].concat(R().auto === 'qasa' ? ['enter', 'before', 'overdue'] : []).includes(k)) && (!DB().NT_MON.includes(k) || s.action === 'monitor'));
/** 可以代入的欄位：這一站之前各站的欄位；不是「剛進站」的時機，這一站自己的也可以 */
function ntFields(r, s, n) {
  const at = r.steps.indexOf(s), own = ['return', 'close', 'owe'].includes(n.when), seen = new Set();
  return r.steps.map((x, i) => ({ x, i, l: i < at || (own && i === at) ? (x.groups || []).filter((g) => S.fields[g] && !seen.has(g) && seen.add(g)).flatMap((g) => S.fields[g].fields.filter((f) => !f.off).map((f) => ({ ref: `${g}.${f.key}`, nm: `${S.fields[g].name.zh}／${f.name.zh}` }))) : [] })).filter((y) => y.l.length);
}
/** 用到內部單位填的欄位：群組裡的 BPO 也看得到，要提醒 */
function ntInner(r, n) {
  const refs = [...`${n.title || ''} ${n.text || ''}`.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1].match(DB().NT_REF)).filter(Boolean);
  const inn = (a) => /^initiator/.test(a) || (/^unit:/.test(a) && !DB().unitExt(cf, a.slice(5)));
  return [...new Set(refs.filter((m) => r.steps.some((x) => (x.groups || []).includes(m[1]) && inn(String(x.action === 'create' ? 'initiator' : x.assignee)))).map((m) => DB().ntDec(`{${m[0]}}`, S.fields)))];
}
const ntWarn = (r, n) => { const l = ntInner(r, n); return l.length ? `<div class="warnbox">${esc(l.join('、'))} 是內部單位填的欄位，群組裡的每個人都看得到，請確認可以給 BPO 看。</div>` : ''; };
const eg0 = (T) => T('Agent A：複習完成證據', 'Agent A: Review evidence');
/** 每日彙總的樣子：內容由 Apps Script 依追蹤中的單整理，這裡只放範例 */
const dailyPv = (r, T) => `<div class="ntpv"><b>${esc(T(`${r.name.zh}｜追蹤日報 12/30`, `${r.name.en} | Tracking summary 12/30`))}</b>
  <div>${esc(T('追蹤中 12 張，新成績 5 筆（達標 3、未達標 2）', '12 tracking, 5 new results (3 met, 2 below target)'))}</div><div style="margin-top:6px">${esc(T('需要注意', 'Needs attention'))}</div>
  <div>${esc(T('ACT-2612-013 Agent B：60%，未達標（目標 75，已考 1 / 3）', 'ACT-2612-013 Agent B: 60%, below target (target 75, 1 of 3 taken)'))}</div><div>${esc(T('ACT-2612-009 Agent C：要補「複習完成證據」', 'ACT-2612-009 Agent C: add "Review evidence"'))}</div>
  <div style="margin-top:6px">${esc(T('其餘 10 張沒有要注意的狀況', '10 others with nothing to flag'))}</div><div class="ntbt">${esc(T('查看案件', 'Open cases'))}</div></div>`;
function ntPreview(r, s, n) {
  const g = (cf.seatalkGroups || {})[n.grp], li = !!g && g.lang !== 'zh', T = (zh, en) => (li ? en : zh), i = noOf(s), end = n.when === 'close';
  if (n.when === 'daily') return dailyPv(r, T);
  const rb = r.steps.flatMap((x) => x.btns || []).filter((b) => b.kind === 'ret' && b.to === s.id), rs = rb.flatMap((b) => (b.reasons || []).filter((o) => !o.off));     // 會退回到這一站的按鈕、它們的原因
  const at = [!end && n.who ? T('處理人', 'Assignee') : '', !end && n.sup ? T('處理人的主管', 'Supervisor') : '', !end && n.dlg ? T('處理人的代理人', 'Delegate') : '', n.ini ? T('啟案人', 'Initiator') : '', n.plus ? T('按過 +1 的人', 'People who +1') : ''].concat(n.mails || []).filter(Boolean).map((x) => '@' + x).join(' ');
  const DUE = `2026/12/30 ${s.action === 'monitor' ? '23:59' : s.dueDay && !s.due ? s.dueDay : '15:17'}`;
  const rows = [`ACT-2612-001 ${T('案件標題', 'Case title')}`, T(`第 ${i} 站 ${s.name.zh}`, `Step ${i} ${s.name.en || s.name.zh}`), n.when === 'return' && rs[0] ? T('退回原因：', 'Reason: ') + T(rs[0].zh, rs[0].en) : '', n.when === 'return' ? T('Remark：（退回的人寫的）', 'Remark: (written by the person who returned it)') : '', n.when === 'owe' ? T('要補：', 'To add: ') + eg0(T) : end ? T('結果：已改善', 'Result: Improved') : s.due || s.action === 'monitor' ? T('期限：', 'Due: ') + DUE : ''].filter(Boolean);
  const eg = ['ACT-2612-001', T('案件標題', 'Case title'), 'Agent A', 'agent.a', 'agent.a@example.com', T(s.name.zh, s.name.en || s.name.zh), DUE, '3', '1', T('內容不完整', 'Incomplete'), eg0(T), T('請補上完整的證據', 'Please add the full evidence'), T('（示範）講義第 12 頁', '(sample) handout p.12'), 'Ivy',
    '251486197258272', 'BC', 'Wawa Chu', '12/23 15:39', T('（示範）QA 的扣分說明', '(sample) QA comment'), 'https://…/#/case/ACT-2612-001'];     // 順序和 NT_TOKENS 一樣
  const fill = (x) => String(x).replace(/\{([^{}]*)\}/g, (m, k) => { if (DB().NT_REF.test(k)) return DB().ntDec(m, S.fields).replace('{', '〔').replace('}', '〕'); const j = DB().NT_TOKENS.findIndex((y) => y.includes(k.trim().toLowerCase())); return j < 0 ? m : eg[j]; });
  const tip = n.when === 'return' && rb.length && !rs.length ? '<div class="sub">退回到這一站的按鈕還沒設原因選項，訊息只會有 Remark。要顯示原因，到那顆按鈕的「退回原因」新增。</div>' : '';
  return `${tip}<div class="ntpv"><b>${esc((n.title || '').trim() ? fill(n.title) : T(...NTT[n.when] || ['', '']))}</b>${at ? `<div class="ntat">${esc(at)}</div>` : ''}${(n.text || '').trim() ? `<div style="white-space:pre-wrap">${esc(fill(n.text))}</div>` : rows.map((x) => `<div>${esc(x)}</div>`).join('')}${n.type === 'text' ? (DB().ntLink(n) ? `<div class="ntat">https://…/#/case/ACT-2612-001</div>` : '') : `<div class="ntbt">${esc(T('開啟案件', 'Open case'))}</div>`}</div>`;
}
/** 收合時的摘要：[什麼時候發, 群組、提醒誰或時間] */
const isBot = (n) => !!(cf.seatalkGroups || {})[n.grp] && DB().ntVia(cf.seatalkGroups[n.grp]) === 'bot';
const grpName = (g) => `${g.zh}（${DB().ntVia(g) === 'bot' ? 'Bot' : '系統帳號'}）`;
function ntSum(n) {
  const g = (cf.seatalkGroups || {})[n.grp], end = n.when === 'close', w = (DB().NT_WHEN[n.when] || ['還沒選時機'])[0];
  const at = [!end && n.who ? '處理人' : '', !end && n.sup ? '主管' : '', !end && n.dlg ? '代理人' : '', n.ini ? '啟案人' : '', n.plus ? '+1 的人' : '', (n.mails || []).length ? `${n.mails.length} 個 Email` : ''].filter(Boolean);
  return [n.when === 'before' ? `期限前 ${n.days || 1} 天` : n.when === 'overdue' ? `逾期第 ${n.from || 1} 天${n.repeat ? '起，每天' : ''}` : n.when === 'enter' && n.via ? `從${(viaBtns(R(), curStep() || {}).find((x) => x[0] === n.via) || [0, '（找不到的按鈕）'])[1]}進來` : w, [g ? grpName(g) : '還沒選群組', n.when === 'daily' ? n.time || '11:30' : at.length ? '@' + at.join('、') : '', isBot(n) && n.how === 'both' ? '另外私訊 TW' : isBot(n) && n.how === 'dm' ? 'TW 只私訊' : ''].filter(Boolean).join(' · ')];
}
/** 會通到這一站的按鈕（退回的不算，那是「被退回到這一站」）。只有一顆就不用選 */
const viaBtns = (r, s) => r.steps.flatMap((x) => (x.btns || []).filter((b) => b.kind !== 'ret' && b.to === s.id).map((b) => [b.id, `第 ${noOf(x)} 站「${b.label.zh}」`]));
function viaHTML(r, s, n) {
  if (n.when !== 'enter') return '';
  const l = viaBtns(r, s), gone = n.via && !l.some((x) => x[0] === n.via);
  if (l.length < 2 && !n.via) return '';
  return `<label>從哪裡進來<select class="in" data-nf="via"><option value="">不限</option>${l.map(([k, zh]) => `<option value="${esc(k)}" ${n.via === k ? 'selected' : ''}>${esc(zh)}</option>`).join('')}${gone ? `<option value="${esc(n.via)}" selected>（找不到這顆按鈕）</option>` : ''}</select></label><div class="sub wide">有通知指定了某顆按鈕時，從那顆按鈕進來只發指定的，不會再發「不限」的。</div>`;
}
function notifyHTML(r, s) {
  const er = probs(), gs = Object.entries(cf.seatalkGroups || {}), l = s.notify || [];
  const cards = l.map((n, i) => { const end = n.when === 'close', day = n.when === 'daily', ck = (k, zh) => `<label class="ck"><input type="checkbox" data-nf="${k}" ${n[k] ? 'checked' : ''}> ${zh}</label>`;
    const k = 'n:' + n.id, op = U.open.has(k), sum = ntSum(n);
    return `<div class="bcard" data-ni="${i}"><div class="bh">${foldHead(k, op, `通知 ${i + 1}`, n.nm || sum[0], (n.nm ? [sum[0]] : []).concat(sum[1]).filter(Boolean).join(' · '), er[k])}<button class="btn sm ghost danger" type="button" data-ndel>刪除</button></div>${!op ? '' : `
    ${warnOf(er[k])}<label class="fl">識別名稱（只給自己看，不會發出去；留空就顯示摘要）<input class="in" type="text" maxlength="40" data-nf="nm" value="${esc(n.nm || '')}"></label>
    <div class="pg"><label>什麼時候發<select class="in" data-nf="when">${ntWhen(s).map(([k, x]) => `<option value="${k}" ${n.when === k ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></label>
      ${n.when === 'before' ? `<label>期限前幾天<input class="in" type="number" min="1" data-nf="days" value="${n.days || 1}"></label>` : n.when === 'overdue' ? `<label>發幾次<select class="in" data-nf="repeat"><option value="">只發一次</option><option value="1" ${n.repeat ? 'selected' : ''}>每天一次，直到處理完</option></select></label><label>逾期第幾天開始發<input class="in" type="number" min="1" data-nf="from" value="${n.from || 1}"></label><span class="sub" style="align-self:end">例如第 1 天提醒處理人，另外加一則第 3 天提醒主管。${s.dueUnit === 'work' ? '這一站期限是工作天：假日不算也不發，到期後的第 1 個上班日是第 1 天。' : '這一站期限是日曆天：假日照樣算、照樣發。'}</span>` : day ? `<label>每天幾點發<input class="in" type="time" data-nf="time" value="${esc(n.time || '11:30')}"></label><span class="sub wide" style="grid-column:1/-1">這條路徑追蹤中的單整理成一則，只在台灣上班日發；沒有追蹤中的單就不發。改時間大約 10 分鐘後生效。</span>` : '<span></span>'}
      ${viaHTML(r, s, n)}
      <label>發到哪個群組<select class="in" data-nf="grp"><option value="">請選</option>${gs.map(([k, g]) => `<option value="${esc(k)}" ${n.grp === k ? 'selected' : ''}>${esc(grpName(g))}</option>`).join('')}</select></label>
      ${day ? '' : `<label>類型<select class="in" data-nf="type"><option value="card">卡片</option><option value="text" ${n.type === 'text' ? 'selected' : ''}>文字</option></select></label>`}
      ${day || n.type !== 'text' ? '' : `<div class="fl wide"><label class="ck"><input type="checkbox" data-nf="link" ${n.noLink ? '' : 'checked'}> 最下面附上案件連結</label><div class="sub">取消後，收到的人要自己到 RRACT 找單，建議只用在不用再處理的通知，例如結案。內文有放「案件連結」時，最下面不會重複附。</div></div>`}
      ${day || !isBot(n) ? '' : `<label class="wide">怎麼通知<select class="in" data-nf="how"><option value="grp">只發群組</option><option value="both" ${n.how === 'both' ? 'selected' : ''}>發群組，另外私訊要提醒的 TW 同仁</option><option value="dm" ${n.how === 'dm' ? 'selected' : ''}>只私訊，私訊不到的人改在群組 @</option></select><span class="sub">私訊對象是下面勾的人裡的 TW 同仁。BPO 不能私訊，一律在群組 @。同一張單發到這個群組的通知都收在同一個討論串，串裡的討論會帶回案件頁。</span></label>`}
      ${day ? '' : `<div class="fl wide">提醒誰（@）<div class="row" style="gap:6px 16px">${end ? '' : ck('who', '這一站的處理人') + ck('sup', '處理人的主管') + ck('dlg', itemR() ? '處理人的代理人、副 PIC' : '處理人的代理人')}${ck('ini', '啟案人')}${itemR() ? ck('plus', '按過 +1 的人') : ''}</div>${end ? '' : `<div class="sub">${String(s.assignee).startsWith('unit:') ? '處理人是單位時，會提醒該單位目前所有能處理這張單的人。' : ''}代理人隨時可以代為處理這一站，要提醒他就勾「處理人的代理人」。</div>`}</div>`}
      <label class="wide">其他人的 Email（可以多個，用逗號或換行分開）<textarea class="in" rows="2" data-nf="mails">${esc((n.mails || []).join('\n'))}</textarea></label>
      ${day ? '' : `<label class="wide">標題（留空用預設）<input class="in" type="text" maxlength="100" data-nf="title" value="${esc(DB().ntDec(n.title, S.fields))}" placeholder="${esc((NTT[n.when] || [''])[(cf.seatalkGroups || {})[n.grp] && cf.seatalkGroups[n.grp].lang !== 'zh' ? 1 : 0] || '')}"></label>
      <label class="wide">內文（留空用預設：單號、站名、期限）<textarea class="in" rows="3" maxlength="1000" data-nf="text">${esc(DB().ntDec(n.text, S.fields))}</textarea></label>
      <div class="fl wide">插入案件資料<div class="row" style="gap:6px">${DB().NT_TOKENS.filter(([k]) => (k !== '要補的項目' || n.when === 'owe') && (r.auto === 'qasa' || !DB().NT_QA.includes(k)) && (k !== 'RID' || DB().typeShow(cf.caseTypes[r.type]).rids) && (itemR() || !['對象', 'PIC'].includes(k))).map(([k]) => `<button class="btn sm" type="button" data-ntk="${k}">${k}</button>`).join('')}</div>${(() => { const fl = ntFields(r, s, n); return fl.length ? `<select class="in" data-ntf style="margin-top:8px"><option value="">插入前面站填過的欄位</option>${fl.map((y) => `<optgroup label="第 ${y.i + 1} 站 ${esc(y.x.name.zh)}">${y.l.map((f) => `<option value="${esc(f.nm)}">${esc(f.nm)}</option>`).join('')}</optgroup>`).join('')}</select>` : ''; })()}</div>`}</div>
    <div data-ntw>${ntWarn(r, n)}</div>
    <div class="sub">預覽</div>
    <div data-ntp>${ntPreview(r, s, n)}</div>`}</div>`; }).join('');
  return `<div class="sub">這一站的 SeaTalk 通知。送出後大約一分鐘內會收到；期限前和逾期的通知只在早上 9 點到晚上 8 點發。改了通知，進行中的單也會用新的設定，已經排好的期限前、逾期提醒也會換成新的群組和內容。</div>
    ${gs.length ? '' : '<div class="warnbox">還沒有 SeaTalk 群組，先到「設定 → SeaTalk 群組」新增。</div>'}${cards || '<div class="sub">這一站還沒有通知。</div>'}
    <div class="row"><button class="btn sm" type="button" id="ntAdd">新增通知</button>${l.length ? '<button class="btn sm" type="button" id="ntCopy">複製到其他站</button>' : ''}</div>
    ${l.some((n) => n.when === 'enter') && !l.some((n) => n.when === 'return') ? '<div class="sub">沒有另外設「被退回到這一站」，退回時會用「進到這一站」的通知，標題改成「退回給你修改」。</div>' : ''}`;
}
/** 插到剛剛在打的那一格（標題或內文），沒點過就放內文 */
function ntInsert(el, k) {
  const card = el.closest('[data-ni]'), box = card.querySelector(`[data-nf=${U.ntf && U.ntf.i === card.dataset.ni ? U.ntf.k : 'text'}]`);
  box.setRangeText(`{${k}}`, box.selectionStart, box.selectionEnd, 'end'); box.focus(); box.dispatchEvent(new Event('input', { bubbles: true }));
}
/** 複製到其他站：一樣的不重複加；那一站不能用的時機跳過 */
function ntCopyTo(s, ids) {
  const sig = (n) => JSON.stringify([n.when, n.days || 0, n.from || 1, n.time || '', !!n.repeat, n.grp, !!n.who, !!n.sup, !!n.dlg, !!n.ini, !!n.plus, (n.mails || []).join(), n.type || 'card', !!n.noLink, n.via || '', n.title || '', n.text || '']); let k = 0, skip = 0;
  ids.map(sOf).forEach((x) => (s.notify || []).forEach((n) => {
    const dueBad = ['before', 'overdue'].includes(n.when) && x.action !== 'monitor' && ((!(x.due > 0) && !(x.dueDay && n.when === 'overdue')) || (n.when === 'before' && (n.days || 1) >= x.due));
    if (dueBad || n.via || !ntWhen(x).some(([w]) => w === n.when)) { skip++; return; }
    x.notify = x.notify || []; if (x.notify.some((y) => sig(y) === sig(n))) return;
    x.notify.push(Object.assign(clone(n), { id: nid('n') })); k++;
  }));
  return `已複製 ${k} 則${skip ? `，${skip} 則因為那一站沒有期限、期限太短或時機不適用（含指定從哪顆按鈕進來的）而跳過` : ''}`;
}
function itemsHTML(r) { return `<div class="mitems">${X.monItemsHtml(r)}</div>`; }
const ckList = (key, opts, on) => `<div class="row" style="gap:6px 18px">${opts.map(([k, n]) => `<label class="ck"><input type="checkbox" data-rl="${key}|${esc(k)}" ${(on || []).includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div>`;
/** RRTP 的測驗類別；已經勾、但 RRTP 刪掉的也列出來，才能取消 */
const catOpts = (r) => { const l = (CF.quizCats || []).map((x) => [x.id, x.name]); return l.concat((r.quizCats || []).filter((k) => !l.some(([y]) => y === k)).map((k) => [k, `${k}（RRTP 已經沒有）`])); };
/** 有專員的單位；已經勾的也列出來，才能取消 */
const agUnits = (r) => { const has = new Set(Object.values(CF.users || {}).filter((u) => u.role === 'agent').map((u) => u.unit).concat(r.units || [])); return Object.keys(UNITS).filter((k) => has.has(k)); };
/** 案件清單（12/26）：這條路徑的單在清單上顯示什麼，下面用一張假的單預覽 */
function listHTML(r) {
  const ct = cf.caseTypes[r.type], p = DB().listCfg(r, ct), F = DB().LIST_F;
  const s = { id: 'ACT-0000-001', type: r.type, route: X.key, kind: itemR() ? 'item' : '', title: '案件標題', members: ['a'], memberNames: ['專員姓名'], rids: ['250000000000001'], source: 'online', cls: { flow: '流程', scope: '適用範圍', type: '問題類型' }, subj: { name: '文件名稱', loc: 'P.1' }, picName: '姓名' };
  const [a, b] = DB().listCells(s, r, { a: { name: '專員姓名', unit: 'x', sup: 'b' }, b: { name: '主管姓名' } }, Object.assign({}, cf, { units: { x: { zh: '單位', en: 'Unit' } }, routes: Object.assign({}, cf.routes, { [X.key]: r }) }), false);
  const sel = (i, n) => `<label>${n}<select class="in" data-rr="list${i}"><option value="">不顯示</option>${DB().listOpts(ct).map((k) => `<option value="${k}" ${p[i] === k ? 'selected' : ''}>${esc(F[k][0])}</option>`).join('')}</select></label>`;
  const cell = (l) => `<td>${l.map((x, i) => `<div class="${i ? 'sub' : 'ttl'}">${esc(x)}</div>`).join('')}</td>`;
  return `<div class="blk"><h4>案件清單</h4><div class="sub" style="margin-bottom:8px">這條路徑的單在清單上要顯示什麼。存檔後舊單也會一起變；沒有資料的那一行不顯示。</div>
      <div class="pg">${sel(0, '標題 第一行')}${sel(1, '標題 第二行')}${sel(2, '對象 第一行')}${sel(3, '對象 第二行')}</div>
      <table class="t" style="min-width:0;margin-top:10px"><thead><tr><th style="width:55%">標題</th><th>對象</th></tr></thead><tbody><tr>${cell(a)}${cell(b)}</tr></tbody></table></div>`;
}
function routeHTML(r) {
  // 爭議已由「提出平反」這類按鈕取代（12/26）：只有還開著爭議的舊路徑才顯示，讓它關得掉；這次編輯關掉後先留著，才能改回來
  const dispOn = !r.noDispute || !(cf.routes[X.key] || r).noDispute;
  // 只有一條路徑接 QASA 時不用分單位，欄位不顯示（12/24）
  const wjOther = r.auto === 'qasa' ? Object.keys(cf.routes).find((k) => k !== X.key && cf.routes[k].active && cf.routes[k].auto === 'qasa') : '', wc = wjOther ? DB().wjClash(cf, X.key, r) : '';
  const cl = DB().quizClash(cf, X.key, r), ck = checks(r).concat(wc ? [`和「${cf.routes[wc].name.zh}」都接 QASA，但勾到同一個單位（或兩條都沒勾單位），兩條都啟用時不能儲存`] : [], cl ? [`和「${cf.routes[cl].name.zh}」的適用單位、測驗類別重疊，兩條都啟用時不能儲存`] : []);
  return `<div class="ph"><div class="t1"><h2>${esc(routeTitle(r))}</h2><span class="pill">v${r.version}</span><span class="spacer"></span><button class="btn sm" type="button" data-close>收合</button></div><div class="sub" style="margin:4px 0 10px">整條路徑的設定。</div></div>
  <div class="pb">
    ${ck.length ? `<div class="warnbox"><b>${ck.length} 個提醒</b><ul class="help" style="color:inherit;margin-top:4px">${ck.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<div class="okbox">這條路徑沒有發現問題：每一站都走得到，也都走得到結束點。</div>'}
    <div class="blk"><h4>基本</h4><div class="pg"><label>名稱（中文）<input class="in" data-rp="zh" value="${esc(r.name.zh)}"></label><label>名稱（English）<input class="in" data-rp="en" value="${esc(r.name.en)}"></label>
      <label>案件類型<input class="in" value="${esc((D.caseTypes[r.type] || {}).name ? D.caseTypes[r.type].name.zh : r.type)}" disabled></label><label class="ck" style="flex-direction:row;align-self:end;color:var(--ink)"><input type="checkbox" data-rp="active" ${r.active ? 'checked' : ''}> 啟用這條路徑</label></div></div>
    <div class="blk"><h4>路徑規則</h4><div class="row" style="gap:6px 18px">${dispOn ? `<label class="ck"><input type="checkbox" data-rp="noDispute" ${r.noDispute ? 'checked' : ''}> 不開放爭議</label>` : ''}<label class="ck"><input type="checkbox" data-rp="noCorrection" ${r.noCorrection ? 'checked' : ''}> 不開放要求更正</label>${DB().typeShow(cf.caseTypes[r.type]).rids ? `<label class="ck"><input type="checkbox" data-rp="oneRid" ${r.oneRid ? 'checked' : ''}> 一位專員、一筆 RID 開一張單</label>` : ''}</div>
      ${DB().typeShow(cf.caseTypes[r.type]).rids ? `<label class="fl" style="margin-top:10px">同一個 RID<select class="in" data-rr="ridBy" style="max-width:320px"><option value="">整個 RID 一張單</option><option value="agent" ${r.ridBy === 'agent' ? 'selected' : ''}>每位專員各一張單</option></select></label><div class="sub" style="margin:4px 0 10px">只跟這條路徑進行中的單比；別條路徑有單時只提示，不會擋。</div>` : ''}
      ${!r.noDispute ? `<div class="pg"><label>爭議裁決${ruleSel('rDec', r.disputeDecider || '', '不設', 'data-rr')}</label><label>上訴仲裁${ruleSel('rArb', r.appealArbiter || '', '不設', 'data-rr')}</label><label>成績修正${ruleSel('rCor', r.correctionOwner || '', '不設', 'data-rr')}</label></div>` : ''}</div>
    ${r.type === 'QUIZ' ? `<div class="blk"><h4>什麼時候用這條路徑</h4><div class="sub" style="margin-bottom:8px">RRTP 確認立案時，依專員的單位和測驗類別自動選路徑，達標標準、成績同步也照這條路徑。啟用中的測驗路徑不能重疊。</div>
      <div class="fl">適用單位（都不勾＝不限）${ckList('units', Object.keys(UNITS).map((k) => [k, UNITS[k][0]]), r.units)}</div>
      <div class="fl" style="margin-top:10px">測驗類別（都不勾＝名稱有「晨練」的）${(CF.quizCats || []).length || (r.quizCats || []).length ? ckList('quizCats', catOpts(r), r.quizCats) : '<div class="sub">還沒有從 RRTP 讀到類別，Apps Script 執行一次 syncTest 或等下一次成績同步就會出現。</div>'}</div></div>` : ''}
    ${r.type !== 'QUIZ' && DB().typeShow(cf.caseTypes[r.type]).rids ? `<div class="blk"><h4>自動立案</h4><label class="ck"><input type="checkbox" data-rp="autoQ" ${r.auto === 'qasa' ? 'checked' : ''}> QASA 出現 WJ 時，用這條路徑自動開單</label>
      ${r.auto === 'qasa' ? `<div class="sub" style="margin:6px 0 8px">一件 WJ 開一張，${r.tagGo ? 'QA 標好 L1／L2 的直接進下一站，其他的停在第 1 站等人補' : '停在第 1 站等人補 L1／L2 再送出'}。${r.ridBy === 'agent' ? '同一個 RID 每位專員各一張。' : '同一個 RID 只開一張；QASA 上的專員和單子不同時，由下面選的人決定要不要換人。'}</div>
      ${DB().typeShow(cf.caseTypes[r.type]).l2 ? `<label class="ck"><input type="checkbox" data-rp="tagGo" ${r.tagGo ? 'checked' : ''}> 評語有 L1／L2 標籤就自動送出第 1 站</label><div class="sub" style="margin:4px 0 10px">標籤寫在評語最前面，例如 02-01︿。沒標、標錯，或標到停用的分類，還是停在第 1 站。沒開的話只帶入分類，不送出。</div>` : ''}
      <label class="fl">誰補分類並送出<select class="in" data-rr="rAuto"><option value="qa">原本評分的 QA</option>${Object.keys(UNITS).filter((k) => !DB().unitExt(cf, k)).map((k) => `<option value="unit:${k}" ${r.autoBy === 'unit:' + k ? 'selected' : ''}>單位：${esc(UNITS[k][0])}</option>`).join('')}</select></label>
      <div class="sub" style="margin-top:6px">${String(r.autoBy || '').startsWith('unit:') ? '啟案人記成這個單位，單位裡的人都能處理；原評分 QA 另外記在案件的「QA 評分資料」。' : '啟案人就是原評分的 QA。'}</div>
      ${wjOther ? `<div class="fl" style="margin-top:10px">哪些單位的專員出現 WJ，用這條路徑開單<div class="sub" style="margin:2px 0 6px">「${esc(cf.routes[wjOther].name.zh)}」也接 QASA，所以要分單位。都不勾＝另一條沒勾到的都走這條。</div>${ckList('units', agUnits(r).map((k) => [k, UNITS[k][0]]), r.units)}</div>` : ''}` : ''}</div>` : ''}
    ${listHTML(r)}
    <div class="blk"><h4>關注人</h4><div class="sub" style="margin-bottom:8px">不用處理、但開單起就能看這條路徑所有單的人。TW 單位、啟案人、成員的 TL、處理過的人本來就看得到，不用勾。</div>
      ${ckList('watch', [['tl_sup', '成員 TL 的主管']].concat(Object.keys(UNITS).filter((k) => DB().unitExt(cf, k)).map((k) => ['unit:' + k, `單位：${UNITS[k][0]}`])), r.watch)}</div>
    <div class="blk"><h4>畫布怎麼用</h4><ul class="help">
      <li>每一站下面列出它的按鈕。從按鈕右邊的圓點拉到任何一站或結束點，就是按了之後去哪。</li>
      <li>藍框是送出、紅框是退回（虛線）、橘框是其他（平反、延長觀察、轉處置、終止）。</li>
      <li>站可以隨意擺；按「整理排列」會照流向重新排好。</li>
      <li>點一站，右邊「畫面與欄位」就是處理人看到的畫面：點欄位改設定、拖拉換順序、設整行或半行。</li>
      <li>改好後按上面的「試跑一張單」，用這條路徑實際走一次。</li>
      <li>空白處拖曳移動畫布，按住 Ctrl 滾輪縮放；選了站可以用方向鍵微調。</li></ul></div>
  </div>`;
}
function endPanel(r, e) {
  const src = r.steps.flatMap((s) => (s.btns || []).filter((b2) => b2.to === e.id).map((b2) => `第 ${noOf(s)} 站「${s.name.zh}」的「${b2.label.zh}」`));
  return `<div class="ph"><div class="t1"><h2>結束點</h2><span class="spacer"></span><button class="btn sm" type="button" data-close>收合</button></div><div class="sub" style="margin:4px 0 10px">案件走到這裡就結束，結果照這裡記錄。</div></div>
  <div class="pb"><div class="blk"><h4>結果</h4><label class="fl">案件結果<select class="in" data-ep="out">${Object.keys(OUT).filter((k) => !(itemR() && k === 'withdraw' && e.out !== k)).map((k) => [k, outOf(k)]).map(([k, v]) => `<option value="${k}" ${e.out === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <div class="sub">${src.length ? `連進來的按鈕：${esc(src.join('、'))}` : '還沒有按鈕連到這裡。'}</div><div><button class="btn sm danger" type="button" id="eDel">刪除這個結束點</button></div></div></div>`;
}
/** 重畫面板：同一站、同一頁就停在原來的位置，游標留在原來那一格；換頁、換站才回到最上面 */
function renderPanel() {
  const key = () => JSON.stringify([MODE, U.sel, U.tab, U.route]), pb = () => panel.querySelector('.pb'), a = document.activeElement, top = pb() ? pb().scrollTop : 0, same = U.pk === key() && MODE === 'edit', hl = U.hl !== U.phl;
  if (U.hl && hl) U.open.add('b:' + U.hl);      // 在畫布上點了哪一顆，就展開哪一顆
  const F = ['bf', 'nf', 'sp', 'rp', 'rl', 'rr', 'li', 'lo', 'k'].find((k) => a && panel.contains(a) && a.dataset[k] !== undefined), box = F && a.closest('[data-bc],[data-ni]');
  const q = F && (box ? (box.dataset.bc ? `[data-bc="${box.dataset.bc}"] ` : `[data-ni="${box.dataset.ni}"] `) : '') + `[data-${F}="${CSS.escape(a.dataset[F])}"]`, nth = q && !box ? [...panel.querySelectorAll(q)].indexOf(a) : 0;
  renderPanel0();
  if (same && pb()) { pb().scrollTop = top; const e = q && panel.querySelectorAll(q)[nth]; if (e) e.focus({ preventScroll: true }); }
  if (U.tab === 'btns' && U.hl && hl) { const c = panel.querySelector(`[data-bc="${U.hl}"]`); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' }); }
  U.pk = key(); U.phl = U.hl;
}
function renderPanel0() {
  if (MODE === 'run') { panelOpen(true); runPanel(); return; }
  if (U.sel) U.route = false;
  panelOpen(!!U.sel || !!U.route);
  if (!U.sel && !U.route) { panel.innerHTML = ''; return; }
  const r = R();
  if (!U.sel) { panel.innerHTML = routeHTML(r); return; }
  if (U.sel.t === 'end') { const e = eOf(U.sel.id); if (!e) { U.sel = null; renderPanel(); return; } panel.innerHTML = endPanel(r, e); return; }
  const s = sOf(U.sel.id); if (!s) { U.sel = null; renderPanel(); return; }
  const i = r.steps.indexOf(s), [bg, fg] = TAGC[s.action];
  const tabs = [['screen', '畫面與欄位'], ['btns', `按鈕與去向（${(s.btns || []).length}）`], ['rules', '站別設定'], ['notify', `通知${(s.notify || []).length ? `（${s.notify.length}）` : ''}`]].concat(s.action === 'monitor' ? [['items', '觀察項目']] : []);
  if (!tabs.some((t) => t[0] === U.tab)) U.tab = 'screen';
  const head = `<div class="ph"><div class="t1"><span class="tag" style="background:${bg};color:${fg}">${i + 1}. ${ACT[s.action][0]}</span><span class="spacer"></span>${s.action !== 'create' ? '<button class="btn sm ghost danger" type="button" id="sDel">刪除這站</button>' : ''}<button class="btn sm" type="button" data-close>收合</button></div>
    <input class="in nmin" data-sp="nzh" value="${esc(s.name.zh)}" aria-label="站名（中文）"><input class="in enin" data-sp="nen" value="${esc(s.name.en)}" placeholder="English name" aria-label="站名（English）">
    <div class="tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${U.tab === k}" class="${U.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div></div>`;
  let body = '';
  if (U.tab === 'screen') body = `<div class="row"><b style="font-size:13.5px">處理人看到的畫面</b><span class="spacer"></span><span class="seg" aria-label="畫面語言"><button type="button" data-lang="zh" class="${U.lang === 'zh' ? 'on' : ''}">中文</button><button type="button" data-lang="en" class="${U.lang === 'en' ? 'on' : ''}">English</button></span><button class="btn sm" type="button" id="bBig">放大預覽</button></div>
    <div class="sub">${s.action === 'monitor' ? '追蹤站的畫面是觀察項目的格子，到「觀察項目」頁調整。' : '點欄位改設定，拖左邊的點換順序。下面的框就是這站的按鈕，在「按鈕與去向」調整。'}</div>${screenHTML(r, s, { edit: true, lang: U.lang })}`;
  else if (U.tab === 'btns') body = btnsHTML(r, s);
  else if (U.tab === 'rules') body = rulesHTML(r, s);
  else if (U.tab === 'notify') body = notifyHTML(r, s);
  else body = itemsHTML(r);
  panel.innerHTML = head + `<div class="pb">${body}</div>`;
}
function all() { renderCanvas(); applyView(); renderPanel(); }

// ───── 畫布操作 ─────
let drag = null;
cv.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0 || ev.target.closest('.tbar,.legend,.toast')) return;
  const port = ev.target.closest('[data-port]'), node = ev.target.closest('.node'), edge = ev.target.closest('.e'), en = ev.target.closest('[data-end]');
  const p = toWorld(ev);
  if (MODE !== 'edit') { drag = { t: 'pan', x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y, moved: true }; cv.classList.add('panning'); cv.setPointerCapture(ev.pointerId); return; }
  if (port) { const [sid, bid] = port.dataset.port.split('|'); drag = { t: 'link', sid, bid }; ev.preventDefault(); cv.setPointerCapture(ev.pointerId); return; }
  if (node) { const s = sOf(node.dataset.id), row = ev.target.closest('[data-b]'); drag = { t: 'node', id: s.id, dx: p.x - s.pos.x, dy: p.y - s.pos.y, moved: false, row: row && row.dataset.b }; cv.setPointerCapture(ev.pointerId); return; }
  if (en) { const e = eOf(en.dataset.end); drag = { t: 'end', id: e.id, dx: p.x - e.pos.x, dy: p.y - e.pos.y, moved: false }; cv.setPointerCapture(ev.pointerId); return; }
  if (edge) { const [sid, bid] = edge.dataset.eb.split('|'); U.sel = { t: 'step', id: sid }; U.hl = bid; U.phl = ''; U.tab = 'btns'; U.fsel = null; renderCanvas(); renderPanel(); return; }
  drag = { t: 'pan', x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y, moved: false }; cv.classList.add('panning'); cv.setPointerCapture(ev.pointerId);
});
cv.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  if (drag.t === 'pan') { const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; view.x = drag.vx + dx; view.y = drag.vy + dy; applyView(); return; }
  const p = toWorld(ev);
  if (drag.t === 'node' || drag.t === 'end') {
    const o = drag.t === 'node' ? sOf(drag.id) : eOf(drag.id), nx = Math.round((p.x - drag.dx) / 10) * 10, ny = Math.round((p.y - drag.dy) / 10) * 10;
    if (!drag.moved && Math.abs(nx - o.pos.x) + Math.abs(ny - o.pos.y) < 6) return;
    if (!drag.moved) { push(); drag.moved = true; }
    o.pos = { x: nx, y: ny }; renderCanvas(); return;
  }
  if (drag.t === 'link') {
    const s = sOf(drag.sid), bi = s.btns.findIndex((x) => x.id === drag.bid), x1 = s.pos.x + NW, y1 = s.pos.y + ROW0 + bi * RH + RH / 2;
    let t = svg.querySelector('.tmpline'); if (!t) { t = document.createElementNS('http://www.w3.org/2000/svg', 'path'); t.setAttribute('class', 'tmpline'); svg.appendChild(t); }
    t.setAttribute('d', `M ${x1} ${y1} C ${x1 + 60} ${y1}, ${p.x - 60} ${p.y}, ${p.x} ${p.y}`);
    nodesEl.querySelectorAll('.target').forEach((n) => n.classList.remove('target'));
    const over = document.elementFromPoint(ev.clientX, ev.clientY), n = over && over.closest('.node,[data-end]'); if (n && n.dataset.id !== drag.sid) n.classList.add('target');
  }
});
cv.addEventListener('pointerup', (ev) => {
  if (!drag) return; const d = drag; drag = null; cv.classList.remove('panning');
  if (d.t === 'pan') { if (!d.moved) { U.sel = null; U.route = false; U.fsel = null; U.hl = ''; renderCanvas(); renderPanel(); } return; }
  if (d.t === 'node') {
    if (d.moved) changed(false);
    else {
      if (d.row) { U.sel = { t: 'step', id: d.id }; U.hl = d.row; U.phl = ''; U.tab = 'btns'; U.fsel = null; }
      else if (!(U.sel && U.sel.t === 'step' && U.sel.id === d.id)) { U.sel = { t: 'step', id: d.id }; U.fsel = null; U.pvMsg = ''; U.hl = ''; }
      renderCanvas(); renderPanel();
    }
    const n = nodesEl.querySelector(`[data-id="${d.id}"]`); if (n) n.focus({ preventScroll: true }); return;
  }
  if (d.t === 'end') { if (d.moved) changed(false); else { U.sel = { t: 'end', id: d.id }; renderCanvas(); renderPanel(); } return; }
  if (d.t === 'link') { const over = document.elementFromPoint(ev.clientX, ev.clientY), n = over && over.closest('.node,[data-end]'); renderCanvas(); if (n) connect(d.sid, d.bid, n.dataset.id || n.dataset.end); else toast('拉到一站或結束點上放開，就會連過去。'); }
});
cv.addEventListener('wheel', (ev) => {
  ev.preventDefault(); const b = cv.getBoundingClientRect();
  if (ev.ctrlKey || ev.metaKey) zoomAt(ev.deltaY < 0 ? 1.1 : 1 / 1.1, ev.clientX - b.left, ev.clientY - b.top);
  else { view.x -= ev.deltaX; view.y -= ev.deltaY; applyView(); }
}, { passive: false });
cv.addEventListener('keydown', (ev) => {
  const n = ev.target.closest && ev.target.closest('.node,[data-end]'); if (!n || MODE !== 'edit') return;
  const isEnd = !!n.dataset.end, o = isEnd ? eOf(n.dataset.end) : sOf(n.dataset.id);
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); U.sel = { t: isEnd ? 'end' : 'step', id: o.id }; U.hl = ''; renderCanvas(); renderPanel(); const m = nodesEl.querySelector(isEnd ? `[data-end="${o.id}"]` : `[data-id="${o.id}"]`); if (m) m.focus(); return; }
  const mv = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[ev.key];
  if (mv) { ev.preventDefault(); push(); o.pos = { x: o.pos.x + mv[0] * (ev.shiftKey ? 5 : 1), y: o.pos.y + mv[1] * (ev.shiftKey ? 5 : 1) }; changed(false); const m = nodesEl.querySelector(isEnd ? `[data-end="${o.id}"]` : `[data-id="${o.id}"]`); if (m) m.focus(); }
});
document.addEventListener('keydown', onKey, { signal: ac.signal });
function onKey(ev) {
  if (RO) return;
  const typing = ev.target.closest && ev.target.closest('input,textarea,select');
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !typing && MODE === 'edit') { ev.preventDefault(); doUndo(); }
  if (ev.key === 'Escape') { if (!$('mask').hidden) closeDlg(); else if (MODE === 'edit' && !typing) closePanel(); }
}

// 工具列
$('zIn').onclick = () => zoomAt(1.15); $('zOut').onclick = () => zoomAt(1 / 1.15); $('bFit').onclick = fit;
$('bTidy').onclick = () => { push(); layout(R()); changed(); fit(); toast('照流向重新排好了。'); };
$('bRoute').onclick = () => { const on = U.route && !U.sel; U.sel = null; U.route = !on; renderCanvas(); renderPanel(); };
$('bChk').onclick = () => { U.sel = null; U.route = true; renderCanvas(); renderPanel(); };
const addm = $('addm');
const NEWST = [['reply', '回覆站', '處理人填欄位後送出'], ['review', '審核站', '通過或退回'], ['check', '複核站', '獨立的人確認'], ['monitor', '追蹤站', '觀察成績或指標一段時間'], ['close', '結案判定站', '決定案件結果'], ['end:improved', '結束點：已改善', ''], ['end:notimp', '結束點：未改善', ''], ['end:disp', '結束點：已處置', ''], ['end:cancel', '結束點：終止', ''], ['end:withdraw', '結束點：平反成立', '']];
/** 事項的單：不列追蹤站和平反結案，結束點用自己的名稱 */
const newList = () => NEWST.filter(([k]) => !(itemR() && ['monitor', 'end:withdraw'].includes(k))).map(([k, n, d]) => (itemR() && k.startsWith('end:') ? [k, '結束點：' + outOf(k.slice(4))[0], d] : [k, n, d]));
const drawAdd = () => { addm.innerHTML = `<div class="sub">新的站會放在畫面中間，再拉線接起來</div>` + newList().map(([k, n, d]) => `<button type="button" data-new="${k}"><b>${n}</b>${d ? `　<span class="sub" style="padding:0">${d}</span>` : ''}</button>`).join(''); };
$('bAdd').onclick = () => { drawAdd(); addm.hidden = !addm.hidden; $('bAdd').setAttribute('aria-expanded', String(!addm.hidden)); };
function centerPos() { return { x: Math.round(((cv.clientWidth / 2 - view.x) / view.z - NW / 2) / 10) * 10, y: Math.round(((cv.clientHeight / 2 - view.y) / view.z - 80) / 10) * 10 }; }
function addEnd(out, pos) { const r = R(), e = { id: nid('e'), out, pos: pos || centerPos() }; r.ends = (r.ends || []).concat(e); return e; }
addm.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-new]'); if (!b) return; addm.hidden = true; $('bAdd').setAttribute('aria-expanded', 'false');
  const r = R(), k = b.dataset.new;
  push();
  if (k.startsWith('end:')) { const e = addEnd(k.slice(4)); U.sel = { t: 'end', id: e.id }; changed(); toast('加了一個結束點。從按鈕右邊的圓點拉線過來。'); return; }
  if (k === 'monitor' && r.steps.some((s) => s.action === 'monitor')) { undo.pop(); toast('一條路徑只能有一個追蹤站。'); return; }
  const lbl = k === 'review' || k === 'check' ? { zh: '通過', en: 'Approve' } : k === 'monitor' ? { zh: '送出', en: 'Submit' } : k === 'close' ? { zh: '已改善', en: 'Improved' } : { zh: '送出', en: 'Submit' };
  const s = { id: nid('s'), name: { zh: '新的' + ACT[k][0] + '站', en: 'New step' }, action: k, assignee: k === 'reply' ? (itemR() ? 'pic' : 'member_tl') : 'unit:TWQA', groups: [], due: k === 'monitor' ? 7 : 1, pos: centerPos(), btns: [{ id: nid('b'), kind: 'fwd', label: lbl, to: '', remark: 'opt' }] };
  if (k === 'monitor') {     // 追蹤站預設兩顆自動按鈕（12/27）：達標直接結案；資料齊了但沒達標，送下一站處理
    s.noFill = []; s.btns[0].auto = true;
    const e = (r.ends || []).find((x) => x.out === 'improved') || addEnd('improved', { x: s.pos.x + 420, y: s.pos.y - 60 });
    s.btns.unshift({ id: nid('b'), kind: 'fwd', label: { zh: '達標結案', en: 'Close (target met)' }, to: e.id, remark: 'opt', cond: 'allMet', auto: true });
    s.btns.push({ id: nid('b'), kind: 'oth', label: { zh: '無法完成追蹤', en: 'Unable to complete' }, to: '', remark: 'req', cond: '', reasons: clone(DB().NOFILL_DEFAULT) });     // 12/28：取代內建的「無法補齊成績」
  }
  r.steps.push(s); U.sel = { t: 'step', id: s.id }; U.hl = s.btns[0].id; U.tab = 'btns'; changed();
  toast(`加了第 ${noOf(s)} 站。先從別站拉一條線進來，再把它的「${lbl.zh}」拉到下一站${k === 'monitor' ? '（沒達標時要處理的那一站）；「無法完成追蹤」也拉到要處理的那一站。達標會自動結案' : ''}。`);
});
document.addEventListener('pointerdown', (ev) => { if (!addm.hidden && !ev.target.closest('#addm,#bAdd')) { addm.hidden = true; $('bAdd').setAttribute('aria-expanded', 'false'); } }, { signal: ac.signal });
$('bUndo').onclick = doUndo;
$('bSave').onclick = async () => {
  const n = checks(R()); if (n.length) { U.sel = null; U.route = true; renderCanvas(); renderPanel(); toast(`還有 ${n.length} 個問題要處理，才能儲存。`); return; }
  $('bSave').disabled = true;
  try { const res = await api('cfg_route_save', { key: X.key, isNew: X.isNew, from: X.from || '', route: outRoute(), fields: outFields() }); close(); X.onSaved(res); }
  catch (e) { toast(e.message.split(' / ')[0]); $('bSave').disabled = false; }
};
$('bClose').onclick = () => { if (!dirty || confirm('還沒儲存，確定要離開嗎？改過的內容不會保留。')) close(); };

// ───── 面板操作 ─────
function stepSet(s, k, v, el) {
  const r = R();
  if (k === 'nzh') s.name.zh = v; else if (k === 'nen') s.name.en = v;
  else if (k === 'action') { if (v === 'monitor' && r.steps.some((x) => x !== s && x.action === 'monitor')) { toast('一條路徑只能有一個追蹤站。'); return 'redraw'; } s.action = v; if (['check', 'close'].includes(v) && !s.sod) s.sod = 'member'; if (v === 'monitor') { delete s.dueDay; s.groups = []; s.noFill = s.noFill || []; } }
  else if (k === 'assignee') { s.assignee = v; const u = /^unit:/.test(v) ? v.slice(5) : ''; if (u || /^member/.test(v)) { s.dueUnit = u && !DB().unitExt(cf, u) ? 'work' : undefined; return 'redraw'; } }     // TW 單位預設工作天，BPO 預設日曆天，可以再改
  else if (k === 'dueKind') { s.due = v === 'n' ? 1 : 0; if (v === 'day') s.dueDay = '18:00'; else delete s.dueDay; return 'redraw'; }
  else if (k === 'due') s.due = s.action === 'monitor' ? Math.max(0, Number(v) || 0) : Math.max(1, Number(v) || 1);
  else if (k === 'dueDay') { if (v) s.dueDay = v; return 'redraw'; }
  else if (k === 'dueUnit') { s.dueUnit = v || undefined; if (s.dueDay) return 'redraw'; }
  else if (k === 'sod') s.sod = el.value; else if (k === 'tag') { if (el.checked) s.tag = 'disp'; else delete s.tag; }
  else if (k === 'btOn') { if (el.checked) s.batch = { show: [] }; else delete s.batch; return 'redraw'; }
  else if (k === 'btShow') { const on = [...panel.querySelectorAll('[data-sp=btShow]')].filter((x) => x.checked).map((x) => x.value); s.batch = { show: on }; }     // 照畫面順序存
  else if (k === 'ppOn') { s.postpone = Object.assign(s.postpone || { max: 1, days: 1, reasons: [] }, { on: el.checked }); }
  else if (k === 'ppMax') s.postpone.max = Number(v) || 1; else if (k === 'ppDays') s.postpone.days = Number(v) || 1; else if (k === 'ppNoRet') s.postpone.noOnReturn = el.checked;
  return '';
}
const curStep = () => (U.sel && U.sel.t === 'step' ? sOf(U.sel.id) : null);
const btnOf = (el) => { const c = el.closest('[data-bc]'), s = curStep(); return c && s ? s.btns.find((x) => x.id === c.dataset.bc) : null; };
panel.addEventListener('focusin', (ev) => { if (MODE !== 'edit') return; if (ev.target.matches('input,textarea,select')) panel._pushed = false; const k = ev.target.dataset.nf; if (['title', 'text'].includes(k)) U.ntf = { i: ev.target.closest('[data-ni]').dataset.ni, k }; });
const pushOnce = () => { if (!panel._pushed) { push(); panel._pushed = true; } };
panel.addEventListener('input', (ev) => {
  if (MODE !== 'edit') return;
  const el = ev.target, r = R(), s = curStep();
  if (el.closest('.scr') && !el.closest('.fed') && !el.matches('.gin')) return;
  if (!el.matches('input[type=text],input:not([type]),textarea')) return;
  pushOnce();
  if (el.dataset.sp && s) { stepSet(s, el.dataset.sp, el.value, el); save(); renderCanvas(); return; }
  if (el.dataset.rp) { r.name[el.dataset.rp] = el.value; save(); renderCanvas(); return; }
  if (el.dataset.li && s) { const [k, j, l] = el.dataset.li.split('|'); listRef(s, k)[j][l] = el.value; save(); return; }
  if (el.dataset.bf) { const b2 = btnOf(el); if (b2 && (el.dataset.bf === 'zh' || el.dataset.bf === 'en')) { b2.label[el.dataset.bf] = el.value; save(); renderCanvas(); } return; }
  if (el.closest('.mitems')) { X.readMonItems(panel, r); save(); renderCanvas(); return; }
  if (['title', 'text'].includes(el.dataset.nf) && s) {     // 邊打邊更新預覽，不重畫整個面板（游標才不會跑掉）
    pushOnce();
    const card = el.closest('[data-ni]'), n = curStep().notify[Number(card.dataset.ni)]; n[el.dataset.nf] = DB().ntEnc(el.value, S.fields); save(); card.querySelector('[data-ntp]').innerHTML = ntPreview(R(), s, n); card.querySelector('[data-ntw]').innerHTML = ntWarn(R(), n); return;
  }
  if (el.dataset.nf === 'nm' && s) { s.notify[Number(el.closest('[data-ni]').dataset.ni)].nm = el.value; save(); return; }
  if (el.dataset.nf === 'mails' && s) { s.notify[Number(el.closest('[data-ni]').dataset.ni)].mails = el.value.split(/[\s,;，；、]+/).filter(Boolean); save(); return; }
  if (el.dataset.gname) { S.fields[el.dataset.gname].name[U.lang === 'en' ? 'en' : 'zh'] = el.value; save(); renderCanvas(); return; }
  const fed = el.closest('.fed');
  if (fed) {
    const f = fieldsOf(fed.dataset.fg).find((x) => x.key === fed.dataset.fk);
    if (el.dataset.fe === 'zh' || el.dataset.fe === 'en') { f.name[el.dataset.fe] = el.value; const lab = panel.querySelector(`.fr[data-g="${fed.dataset.fg}"][data-k="${CSS.escape(f.key)}"] > label`); if (lab) lab.firstChild.textContent = U.lang === 'en' ? f.name.en || f.name.zh : f.name.zh; }
    if (el.dataset.oz) S.opt[el.dataset.oz].zh = el.value;
    if (el.dataset.oe) S.opt[el.dataset.oe].en = el.value;
    save();
  }
});
panel.addEventListener('change', (ev) => {
  if (MODE !== 'edit') return;
  const el = ev.target, r = R(), s = curStep();
  if (el.id === 'gAdd') {
    const g = el.value; if (!g) return; push();
    if (g === '__new') { const code = nid('G_').toUpperCase(); S.fields[code] = { name: { zh: '新欄位組', en: 'New group' }, fields: [] }; s.groups.push(code); }
    else s.groups.push(g);
    changed(); return;
  }
  if (el.closest('.scr') && !el.closest('.fed')) return;
  if (el.dataset.ntf !== undefined) { if (el.value) ntInsert(el, el.value); el.value = ''; return; }
  if (el.dataset.nf && s) {
    const n = s.notify[Number(el.closest('[data-ni]').dataset.ni)], k = el.dataset.nf;
    if (['title', 'text', 'nm'].includes(k)) return;
    if (k === 'mails') { renderPanel(); return; }
    if (k === 'link') { push(); if (el.checked) delete n.noLink; else n.noLink = true; changed(); return; }     // 只記「不附」，沒設過的照舊附上
    push(); n[k] = el.type === 'checkbox' ? el.checked : ['days', 'from'].includes(k) ? Math.max(1, Math.floor(Number(el.value)) || 1) : k === 'repeat' ? !!el.value : el.value;
    if (k === 'when' && el.value === 'close' && !n.ini) n.ini = true;
    changed(); return;
  }
  if (el.matches('input[type=text],input:not([type]),textarea')) return;
  if (/^list\d$/.test(el.dataset.rr || '')) { push(); r.list = DB().listCfg(r, cf.caseTypes[r.type]).slice(); r.list[Number(el.dataset.rr.slice(4))] = el.value; changed(); return; }
  if (el.dataset.rr) { push(); r[{ rDec: 'disputeDecider', rArb: 'appealArbiter', rCor: 'correctionOwner', rAuto: 'autoBy', ridBy: 'ridBy' }[el.dataset.rr]] = el.value; changed(); return; }
  if (el.dataset.sp && s) { pushOnce(); if (stepSet(s, el.dataset.sp, el.value, el) === 'redraw') { renderCanvas(); renderPanel(); return; } changed(); return; }
  if (el.dataset.rl) { push(); const [k, v] = el.dataset.rl.split('|'), l = (r[k] || []).filter((x) => x !== v); r[k] = el.checked ? l.concat(v) : l; changed(); return; }
  if (el.dataset.rp === 'autoQ') { push(); if (el.checked) { r.auto = 'qasa'; r.autoBy = r.autoBy || 'qa'; } else { delete r.auto; delete r.autoBy; delete r.tagGo; } changed(); return; }
  if (el.dataset.rp === 'tagGo') { push(); if (el.checked) r.tagGo = true; else delete r.tagGo; changed(); return; }
  if (el.dataset.rp) { push(); if (['active', 'noDispute', 'noCorrection', 'oneRid', 'noAgree'].includes(el.dataset.rp)) r[el.dataset.rp] = el.checked; changed(); return; }
  if (el.dataset.ep) { push(); eOf(U.sel.id).out = el.value; changed(); return; }
  if (el.dataset.lo && s) { push(); const [k, j] = el.dataset.lo.split('|'); listRef(s, k)[j].off = el.checked; changed(); return; }
  if (el.dataset.bf) {
    const b2 = btnOf(el); if (!b2) return; push(); const k = el.dataset.bf;
    if (k === 'to') { if (el.value === '__new') { const e = addEnd('improved', { x: s.pos.x + COLW, y: s.pos.y + 160 }); b2.to = e.id; toast('加了一個結束點，到畫布上點它可以改結果。'); } else b2.to = el.value; }
    else if (k === 'kind') b2.kind = el.value;
    else if (k === 'remark' || k === 'cond') { b2[k] = el.value; if (k === 'cond' && !['', 'allMet'].includes(el.value)) delete b2.auto; }
    else if (k === 'link' || k === 'shot' || k === 'auto') b2[k] = el.checked;
    else if (k === 'base') { b2.thr = b2.thr || {}; b2.thr.base = el.value; }
    else if (k === 'rewrite') b2.noRewrite = !el.checked;
    else if (k === 'max' || k === 'days') b2[k] = el.value === '' ? null : Math.max(1, Number(el.value) || 1);
    else if (k === 'avgMin' || k === 'gainMin') { b2.thr = b2.thr || {}; b2.thr[k] = el.value === '' ? null : Number(el.value); }
    U.hl = U.phl = b2.id; changed(); return;
  }
  if (el.closest('.mitems')) { push(); X.readMonItems(panel, r); save(); if (['type', 'judge', 'dep', 'many', 'stop'].includes(el.dataset.k)) changed(); else renderCanvas(); return; }
  const fed = el.closest('.fed');
  if (fed) {
    push(); const g = fed.dataset.fg, f = fieldsOf(g).find((x) => x.key === fed.dataset.fk);
    if (el.dataset.fe === 'type') { f.type = el.value; if (['select', 'multi'].includes(f.type) && !(f.opts || []).length) { f.opts = [newOpt('選項一', 'Option 1'), newOpt('選項二', 'Option 2')]; } }
    if (el.dataset.fx) { const k = el.dataset.fx; f[k] = ['notMember', 'planDue', 'many', 'upload'].includes(k) ? el.checked : ['min', 'max', 'lmin', 'lmax'].includes(k) ? (el.value === '' ? null : Number(el.value)) : el.value; }
    if (el.dataset.fu) f.units = el.checked ? (f.units || []).concat(el.dataset.fu) : (f.units || []).filter((u) => u !== el.dataset.fu);
    if (el.dataset.fe === 'type' && f.type === 'person' && !(f.units || []).length) f.units = ['TWQA'].filter((u) => UNITS[u]);
    if (el.dataset.fe === 'type' && !['select', 'multi'].includes(f.type)) delete f.optFrom;
    if (el.dataset.fe === 'optFrom') {
      if (!el.value) ownOpts(g, f);
      else {   // 換成別套選項：指到原本選項的顯示條件先清掉勾選
        const [sg, sk] = el.value.split('|'), src = fieldsOf(sg).find((x) => x.key === sk);
        condOf(g, f).forEach((x) => { x.showIf.in = (x.showIf.in || []).filter((k) => src.opts.includes(k)); });
        f.optFrom = el.value;
      }
    }
    if (el.dataset.fe === 'lv') f.lv = el.value;
    if (el.dataset.fe === 'req') f.req = el.checked;
    if (el.dataset.fe === 'cond') { if (!el.value) delete f.showIf; else { const [cg, ck] = el.value.split('|'); f.showIf = { key: ck, in: [] }; if (cg !== g) f.showIf.g = cg; } }
    if (el.dataset.cin) { const k = el.dataset.cin; f.showIf.in = el.checked ? (f.showIf.in || []).concat(k) : f.showIf.in.filter((x) => x !== k); }
    if (el.dataset.ooff) { const k = el.dataset.ooff; f.optOff = (f.optOff || []).filter((x) => x !== k).concat(el.checked ? [k] : []); }
    changed();
  }
});
/** 顯示條件指到這個欄位的欄位 */
function condOf(g, f) { return Object.entries(S.fields).flatMap(([gg, d]) => d.fields.filter((x) => x.showIf && (x.showIf.g || gg) === g && x.showIf.key === f.key)); }
/** 不再引用：新欄位複製一份選項，之後改名互不影響；用過的欄位沿用同一批選項（舊單才對得上），改名會一起變 */
function ownOpts(g, f) {
  delete f.optFrom;
  if (f._o) { toast('改成自己的了。之後新增、停用各自獨立；原有選項的名稱還是共用的，改名會一起變。'); return; }
  const map = {}; (f.opts || []).forEach((k) => { map[k] = newOpt((S.opt[k] || {}).zh || k, (S.opt[k] || {}).en || k); });
  f.opts = f.opts.map((k) => map[k]); if (f.optOff) f.optOff = f.optOff.map((k) => map[k]);
  condOf(g, f).forEach((x) => { x.showIf.in = (x.showIf.in || []).map((k) => map[k] || k); });
}
function newOpt(zh, en) { const k = nid('o_'); S.opt[k] = { zh, en }; return k; }
panel.addEventListener('click', (ev) => {
  if (MODE !== 'edit') return;
  const el = ev.target.closest('button,[data-fold],[data-g][data-k]'); if (!el) return;
  const r = R(), s = curStep();
  if (el.dataset.close != null) { closePanel(); return; }
  if (el.id === 'ntAdd') { const s = curStep(), one = Object.keys(cf.seatalkGroups || {}), last = (s.notify || []).at(-1); push(); const id = nid('n'); U.open.add('n:' + id); s.notify = (s.notify || []).concat({ id, when: s.action === 'create' ? 'return' : 'enter', grp: last ? last.grp : one.length === 1 ? one[0] : '', who: true, sup: false, ini: false, mails: [], type: 'card' }); changed(); return; }
  if (el.dataset.ntk) { ntInsert(el, el.dataset.ntk); return; }
  if (el.dataset.fold) { if (!U.open.delete(el.dataset.fold)) U.open.add(el.dataset.fold); renderPanel(); return; }
  if (el.dataset.ndel !== undefined) { push(); curStep().notify.splice(Number(el.closest('[data-ni]').dataset.ni), 1); changed(); return; }
  if (el.id === 'ntCopy') { const s = curStep(); openDlg('複製到其他站', `<div class="sub">把這一站的 ${s.notify.length} 則通知加到勾選的站，原本的通知會保留。</div><div class="ntcp">${R().steps.filter((x) => x !== s).map((x) => `<label class="ck"><input type="checkbox" data-ntc="${x.id}" ${x.action === 'create' ? '' : 'checked'}> 第 ${noOf(x)} 站 ${esc(x.name.zh)}</label>`).join('')}</div><div class="row"><button class="btn sm primary" type="button" id="ntGo">複製</button></div>`); return; }
  if (el.dataset.tab) { U.tab = el.dataset.tab; U.fsel = null; renderPanel(); return; }
  if (el.dataset.lang) { U.lang = el.dataset.lang; renderPanel(); return; }
  if (el.id === 'bBig') { openBig(); return; }
  if (el.id === 'sDel') { push(); r.steps = r.steps.filter((x) => x !== s); r.steps.forEach((x) => (x.btns || []).forEach((b2) => { if (b2.to === s.id) b2.to = ''; })); U.sel = null; changed(); toast(`刪掉了「${s.name.zh}」，連到它的按鈕變成未連線。按「復原」可以拿回來。`); return; }
  if (el.id === 'eDel') { push(); const id = U.sel.id; r.ends = r.ends.filter((e) => e.id !== id); r.steps.forEach((x) => (x.btns || []).forEach((b2) => { if (b2.to === id) b2.to = ''; })); U.sel = null; changed(); toast('結束點刪掉了。'); return; }
  if (el.id === 'addItem') { push(); X.readMonItems(panel, r); let n = (r.monitorItems || []).length + 1; while (r.monitorItems.some((x) => x.id === 'item' + n)) n++; r.monitorItems.push({ id: 'item' + n, type: 'caselog', name: { zh: '', en: '' }, target: 10, min: null, max: null, required: true }); changed(); return; }
  if (el.dataset.mmv) { push(); X.readMonItems(panel, r); const i = Number(el.closest('[data-mi2]').dataset.mi2), [m] = r.monitorItems.splice(i, 1); r.monitorItems.splice(i + Number(el.dataset.mmv), 0, m); changed(); return; }
  if (el.dataset.mdel !== undefined) { push(); X.readMonItems(panel, r); r.monitorItems.splice(Number(el.closest('[data-mi2]').dataset.mi2), 1); changed(); return; }
  if (el.dataset.badd && s) { push(); const k = el.dataset.badd, b2 = { id: nid('b'), kind: k, label: k === 'ret' ? { zh: '退回', en: 'Return' } : k === 'fwd' ? { zh: '送出', en: 'Submit' } : { zh: '新按鈕', en: 'New button' }, to: '', remark: k === 'ret' ? 'req' : 'opt' }; s.btns = (s.btns || []).concat(b2); U.hl = b2.id; changed(); toast('加了按鈕。到畫布上從它右邊的圓點拉線，或在下拉選單選去向。'); return; }
  if (el.dataset.bdel && s) { push(); s.btns = s.btns.filter((x) => x.id !== el.dataset.bdel); changed(); return; }
  if (el.dataset.bmv && s) { const [id, d] = el.dataset.bmv.split('|'), i = s.btns.findIndex((x) => x.id === id), j = i + Number(d); if (j < 0 || j >= s.btns.length) return; push(); const t = s.btns[i]; s.btns[i] = s.btns[j]; s.btns[j] = t; U.hl = U.phl = id; changed(); return; }
  if (el.dataset.la && s) { push(); listRef(s, el.dataset.la).push({ k: nid('o_'), zh: '', en: '' }); changed(); return; }
  if (el.dataset.ld && s) { push(); const [k, j] = el.dataset.ld.split('|'); listRef(s, k).splice(Number(j), 1); changed(); return; }
  if (el.dataset.gdel && s) { push(); s.groups = s.groups.filter((g) => g !== el.dataset.gdel); U.fsel = null; changed(); toast('這組欄位從這站拿掉了，欄位組本身還在。'); return; }
  if (el.dataset.gcopy && s) {
    push(); const g = el.dataset.gcopy, code = nid(g.slice(0, 11) + '_').toUpperCase(), src = S.fields[g];
    S.fields[code] = { name: { zh: src.name.zh + '（這站專用）', en: src.name.en + ' (this step)' }, fields: src.fields.map((f) => { const o = Object.assign(clone(f), { _o: 0 }), sf = (o.optFrom || '').split('|'); if (sf[0] === g) o.optFrom = `${code}|${sf[1]}`; return o; }) };
    s.groups = s.groups.map((x) => (x === g ? code : x)); U.fsel = null; changed(); toast('複製好了，現在改這組只影響這一站。'); return;
  }
  if (el.dataset.fadd && s) {
    push(); const [g, type] = el.dataset.fadd.split('|'), f = { key: nid('f'), lv: itemR() ? 'case' : 'member', type, req: false, name: { zh: '新的' + FT[type] + '欄位', en: 'New field' } };
    if (['select', 'multi'].includes(type)) f.opts = [newOpt('選項一', 'Option 1'), newOpt('選項二', 'Option 2')];
    S.fields[g].fields.push(f); U.fsel = { g, k: f.key }; changed(); return;
  }
  const fed = el.closest('.fed'), ff = fed ? fieldsOf(fed.dataset.fg).find((x) => x.key === fed.dataset.fk) : null;
  if (el.dataset.fw && ff) { push(); if (el.dataset.fw === 'half') ff.w = 'half'; else delete ff.w; changed(); return; }
  if (el.matches('[data-oadd]') && ff) { push(); ff.opts = (ff.opts || []).concat(newOpt('', '')); changed(); return; }
  if (el.dataset.odel && ff) { push(); ff.opts.splice(Number(el.dataset.odel), 1); changed(); return; }
  if (el.matches('[data-oown]') && ff) { push(); ownOpts(fed.dataset.fg, ff); changed(); return; }
  if (el.matches('[data-foff]') && ff) { push(); ff.off = !ff.off; changed(); return; }
  if (el.matches('[data-fdel]') && ff && refsOf(fed.dataset.fg, ff.key).length) { toast(`不能刪除：${refsOf(fed.dataset.fg, ff.key).map((x) => x.nm).join('、')} 正在引用它的選項。`); return; }
  if (el.matches('[data-fdel]') && ff) { push(); const g = fed.dataset.fg; S.fields[g].fields = S.fields[g].fields.filter((x) => x !== ff); U.fsel = null; changed(); return; }
  if (el.matches('[data-fdone]')) { U.fsel = null; renderPanel(); return; }
  if (el.matches('.fr[data-g]') && el.closest('.ed')) { const g = el.dataset.g, k = el.dataset.k; U.fsel = U.fsel && U.fsel.g === g && U.fsel.k === k ? null : { g, k }; renderPanel(); const fe = panel.querySelector('.fed [data-fe="zh"]'); if (fe) fe.focus({ preventScroll: false }); }
});
panel.addEventListener('keydown', (ev) => { const fr = ev.target.closest('.ed .fr[data-g]'); if (fr && ev.target === fr && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); fr.click(); } });
// 欄位組換順序：拖標題左邊的點，或用上下鍵；只影響這一站
let gdrag = null;
function moveGroup(s, g, at) { const l = s.groups.filter((x) => x !== g); l.splice(at, 0, g); if (l.join() === s.groups.join()) return; push(); s.groups = l; changed(); }
panel.addEventListener('keydown', (ev) => {
  const h = ev.target.closest('.ghd'); if (!h || !['ArrowUp', 'ArrowDown'].includes(ev.key)) return;
  ev.preventDefault(); const s = curStep(), g = h.dataset.gh, i = s.groups.indexOf(g), j = i + (ev.key === 'ArrowUp' ? -1 : 1);
  if (j < 0 || j >= s.groups.length) return;
  moveGroup(s, g, j); const n = panel.querySelector(`.ghd[data-gh="${g}"]`); if (n) n.focus();
});
panel.addEventListener('dragstart', (ev) => { const h = ev.target.closest('.ghd'); if (!h) return; gdrag = h.dataset.gh; const box = h.closest('.grp'); box.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', gdrag); ev.dataTransfer.setDragImage(box, 12, 12); } catch (e) { /* 有些瀏覽器不給設 */ } });
panel.addEventListener('dragend', () => { gdrag = null; });
panel.addEventListener('dragover', (ev) => {
  if (!gdrag) return; const b0 = ev.target.closest('.ed .grp[data-grp]');
  panel.querySelectorAll('.dropA,.dropB').forEach((x) => x.classList.remove('dropA', 'dropB'));
  if (!b0 || b0.dataset.grp === gdrag) return;
  ev.preventDefault(); const l = curStep().groups; b0.classList.add(l.indexOf(gdrag) > l.indexOf(b0.dataset.grp) ? 'dropB' : 'dropA');   // 組很高，拖到對方身上就換到它的位置，不分上下半
});
panel.addEventListener('drop', (ev) => {
  if (!gdrag) return; const b0 = ev.target.closest('.ed .grp[data-grp]'); if (!b0 || b0.dataset.grp === gdrag) return;
  ev.preventDefault(); const g = gdrag, s = curStep(); gdrag = null;
  moveGroup(s, g, s.groups.indexOf(b0.dataset.grp));
});
let fdrag = null;
panel.addEventListener('dragstart', (ev) => { const fr = ev.target.closest('.ed .fr[data-g]'); if (!fr) return; fdrag = { g: fr.dataset.g, k: fr.dataset.k }; fr.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', fdrag.k); } catch (e) { /* 有些瀏覽器不給設 */ } });
panel.addEventListener('dragend', () => { fdrag = null; panel.querySelectorAll('.dragging,.dropA,.dropB').forEach((x) => x.classList.remove('dragging', 'dropA', 'dropB')); });
panel.addEventListener('dragover', (ev) => {
  if (!fdrag) return; const fr = ev.target.closest('.ed .fr[data-g]');
  panel.querySelectorAll('.dropA,.dropB').forEach((x) => x.classList.remove('dropA', 'dropB'));
  if (!fr || fr.dataset.g !== fdrag.g || fr.dataset.k === fdrag.k) return;
  ev.preventDefault(); const b = fr.getBoundingClientRect(); fr.classList.add(ev.clientY < b.top + b.height / 2 ? 'dropB' : 'dropA');
});
panel.addEventListener('drop', (ev) => {
  if (!fdrag) return; const fr = ev.target.closest('.ed .fr[data-g]');
  if (!fr || fr.dataset.g !== fdrag.g) { toast('欄位只能在同一組裡換順序。要搬到別組，請在那組新增。'); return; }
  ev.preventDefault(); const before = fr.classList.contains('dropB'), list = S.fields[fdrag.g].fields;
  const f = list.find((x) => x.key === fdrag.k); push(); list.splice(list.indexOf(f), 1);
  const at = list.findIndex((x) => x.key === fr.dataset.k); list.splice(before ? at : at + 1, 0, f); fdrag = null; changed();
});

// ───── 對話框 ─────
let lastFocus = null;
function openDlg(title, html, extra) { lastFocus = document.activeElement; $('dlgT').textContent = title; $('dlgB').innerHTML = html; $('dlgX').innerHTML = extra || ''; $('mask').hidden = false; $('dlgClose').focus(); }
function closeDlg() { $('mask').hidden = true; U.pvMsg = ''; if (lastFocus) lastFocus.focus(); }
$('dlgClose').onclick = closeDlg;
$('mask').addEventListener('click', (ev) => { if (ev.target === $('mask')) closeDlg(); if (ev.target.id === 'ntGo') { const s = curStep(), ids = [...$('mask').querySelectorAll('[data-ntc]:checked')].map((x) => x.dataset.ntc); if (ids.length) push(); const m = ids.length ? ntCopyTo(s, ids) : '沒有勾選任何一站'; closeDlg(); changed(); toast(m); } });
let bigVals = {};
function openBig() { bigVals = {}; U.pvMsg = ''; drawBig(true); }
function drawBig(first) {
  const r = R(), s = sOf(U.sel.id), all2 = {}; Object.entries(bigVals).forEach(([k, v]) => { const [, g, f] = k.split('|'); (all2[g] = all2[g] || {})[f] = v; });
  const html = X.inLang(U.lang, () => X.withFields(S.fields, S.opt, () => `<div class="scr real"><div class="sub">這是處理人在案件頁填寫時的樣子，可以選選看條件欄位。</div>
    <div class="mcard"><div class="mhead"><span class="mname">Agent A</span></div>${(s.groups || []).map((g) => X.groupBlock(g, 'case', all2[g] || {}, true, 'case', all2) + X.groupBlock(g, 'member', all2[g] || {}, true, 'm1', all2)).join('') || (s.action === 'monitor' ? slotsHTML(r, U.lang === 'en') : '<span class="sub">這一站不用填欄位</span>')}</div>
    ${actsHTML(r, s, U.lang === 'en')}</div>`));
  const seg = `<span class="seg"><button type="button" data-blang="zh" class="${U.lang === 'zh' ? 'on' : ''}">中文</button><button type="button" data-blang="en" class="${U.lang === 'en' ? 'on' : ''}">English</button></span>`;
  if (first) openDlg(`處理人畫面預覽：第 ${noOf(s)} 站`, html, seg); else { $('dlgB').innerHTML = html; $('dlgX').innerHTML = seg; }
}
$('mask').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-blang]'); if (b) { U.lang = b.dataset.blang; drawBig(); renderPanel(); return; }
  if (ev.target.closest('[data-press]')) toast('預覽不會真的送出。要走流程請用「試跑一張單」。');
});
$('mask').addEventListener('change', (ev) => {
  const el = ev.target; if (!el.name || !el.closest('.scr')) return;
  if (el.tagName !== 'SELECT' && el.type !== 'checkbox') { bigVals[el.name] = el.value; return; }
  if (el.type === 'checkbox') bigVals[el.name] = [...$('dlgB').querySelectorAll(`input[name="${CSS.escape(el.name)}"]:checked`)].map((x) => x.value);
  else bigVals[el.name] = el.value;
  const keep = el.name; drawBig(); const again = $('dlgB').querySelector(`[name="${CSS.escape(keep)}"]`); if (again) again.focus();
});
// ───── 試跑一張單：只在瀏覽器裡走，不會開單 ─────
let MODE = RO ? 'view' : 'edit', T = null, RL = U.lang;
const PPL = [{ n: 'Agent A', tl: 'Rommel（BPO TL）' }, { n: 'Agent B', tl: 'Jane（BPO TL）' }];
const score = () => (R().monitorItems || []).find((it) => it.type === 'score') || { target: 75 };
const demo = () => { const g = score().target; return { met: ['都達標', [g + 3, g + 7, g + 5]], prog: ['有進步，但沒達標', [g - 1, g - 1, g - 1]], bad: ['沒進步', [g - 17, g - 15, g - 16]] }; };
const avgOf = (k) => { const x = demo()[k]; return x ? Math.round(x[1].reduce((a, b) => a + b, 0) / x[1].length * 10) / 10 : null; };
const base0 = () => score().target - 18;   // 示範：立案時的分數
const oneMember = (r) => (itemR(r) ? '這個類型沒有成員，由 PIC 處理' : (D.caseTypes[r.type] || {}).split ? '這個類型一位成員一張單' : r.oneRid ? '這條路徑一位成員、一筆 RID 一張單' : '');
function runStart(n) {
  const r = R(), cr = r.steps.find((s) => s.action === 'create') || r.steps[0];
  T = { key: r.key, step: cr ? cr.id : '', n: oneMember(r) ? 1 : n || (T && T.key === r.key ? T.n : 1), me: 0, cnt: {}, left: {}, seen: [], trail: [], log: [], vals: { case: {}, 0: {}, 1: {} }, box: {}, done: {}, mon: '', it: {}, pp: {}, ret: '', back0: '', due: 0, end: '', err: '', back: [] };
  if (cr) { T.due = cr.due || 0; T.day = cr.due ? '' : cr.dueDay || ''; }
}
const runStep = () => sOf(T.step);
const perMember = (s) => T.n > 1 && ['reply', 'monitor'].includes(s.action) && ['member', 'member_tl'].includes(s.assignee);
const whoNow = (s) => (s.assignee === 'member_tl' ? PPL[T.me].tl : s.assignee === 'member' ? PPL[T.me].n : ruleName(s.assignee));
const runVals = () => Object.assign({}, T.vals.case, T.vals[T.me]);
/**
 * 試跑的追蹤結果：把選的示範結果換成假的填寫紀錄，交給正式的 monStatus 判斷（規則只有一份，不在這裡另外寫）
 * T.mon＝測驗成績的示範（met／prog／bad）；T.it[代碼]＝其他項目選了 ok 或 miss
 */
function monNow() {
  const all = R().monitorItems || [], now = Date.now(), DAY = 864e5, off = { met: [3, 7, 5], prog: [-1, -1, -1], bad: [-17, -15, -16] }[T.mon], ents = [];
  const used = new Set(all.map((it) => (DB().depOf(it, all) || {}).item)), hasScore = all.some((it) => it.type === 'score');
  // 沒被別人依賴的項目跟著示範結果走，不用一個一個選；證據和回報當作處理人有填
  const val = (it) => (it.type === 'score' ? (T.mon ? 'x' : '') : T.it[it.id] || (hasScore && T.mon && !DB().depOf(it, all) && !used.has(it.id) ? (['evidence', 'report'].includes(it.type) || T.mon === 'met' ? 'ok' : 'miss') : ''));
  const add = (it, x) => ents.push(Object.assign({ mid: 't', item: it.id, at: now - 1, link: 'x', date: '2026-01-01' }, x));
  all.forEach((it) => {
    const v = val(it), n = Math.max(1, Number(it.target) || 1);
    if (it.type === 'score' && v) for (let k = 0; k < (it.times || 1); k++) add(it, { slot: k + 1, value: it.target + off[k % 3] });
    if (v !== 'ok' && it.type === 'wjcount' && v) { for (let k = 0; k <= it.target; k++) add(it, { rid: 'R' + k, result: 'wj', sure: true, date: DB().dayKey(now - 10 * DAY) }); return; }
    if (v !== 'ok') return;
    if (it.type === 'evidence') add(it); else if (it.type === 'rate') add(it, { value: it.target, sample: it.minSample || 1 }); else if (it.type === 'wjcount') add(it, { rid: 'R1', result: 'ok', date: DB().dayKey(now - 10 * DAY) });
    else for (let k = 0; k < (it.type === 'daily' ? it.minDays || 1 : n); k++) add(it, { value: it.target, date: 'd' + k, rid: 'R' + k });
  });
  const picked = all.length > 0 && all.every((it) => DB().depOf(it, all) || val(it));
  const st = DB().monStatus({ items: all, startAt: now - 30 * DAY, endAt: picked ? now - (all.some((it) => it.type === 'wjcount') ? 5 * DAY : 1) : now + DAY }, ents, 't', now);
  return { st, val, picked, owe: st.items.filter((x) => x.up && !x.skip && !x.wait && !x.st.met), done: !!st.stop || (picked && st.items.every((x) => x.res)) };
}
/** 這顆按鈕現在能不能按；不能就回傳原因 */
function blocked(s, b) {
  if (!b.to || !(sOf(b.to) || eOf(b.to))) return '還沒連線，存檔時會擋下';
  if (b.max && (T.cnt[b.id] || 0) >= b.max) return `這張單已經按過 ${T.cnt[b.id]} 次，最多 ${b.max} 次`;
  if (b.cond === 'first' && T.left[s.id]) return '這一站已經送出過，被退回重寫時不能再按';
  if (b.cond === 'allMet') { const w = monNow(); if (!w.done) return '還沒有追蹤結果'; if (!w.st.ok) return '還有項目沒達標'; }
  if (b.cond === 'extend') {
    if (!T.mon) return '還沒有追蹤結果';
    const a = avgOf(T.mon), t = b.thr || {};
    if (t.avgMin != null && a < t.avgMin) return `近 3 次平均 ${a}，沒到 ${t.avgMin}`;
    if (t.gainMin != null && a - base0() < t.gainMin) return `比立案時（${base0()}）只進步 ${Math.round((a - base0()) * 10) / 10} 分，沒到 ${t.gainMin} 分`;
  }
  if (b.kind === 'fwd' && perMember(s) && T.done[T.me]) return '你已經送出，等另一位 TL 或成員';
  if (b.kind === 'fwd' && s.action === 'monitor') { const w = monNow(); if (w.owe.length) return `先補「${w.owe[0].it.name.zh}」（上面按「填好」）`; if (!w.done) return '先填追蹤結果（在上面選）'; }
  return '';
}
function enter(id, b) {
  const e = eOf(id), s = sOf(id);
  T.done = {}; T.me = 0; T.box = {};
  if (e) { T.end = id; T.due = 0; return; }
  if (!s) return;
  T.step = id; T.due = s.due || 0; T.day = s.due ? '' : s.dueDay || '';
  if (s.action === 'monitor') { T.mon = ''; T.it = {}; if (b && b.days) T.due = b.days; }
  T.ret = b && b.kind === 'ret' && !b.noRewrite ? id : '';
}
function press(b, x, auto) {
  const s = runStep(), step = s.id;
  T.back.push(JSON.stringify(Object.assign({}, T, { back: [] }))); if (T.back.length > 40) T.back.shift();
  T.err = '';
  const row = { who: auto ? '系統' : whoNow(s), from: noOf(s), b: b.label.zh, kind: b.kind, to: toName(b.to), note: x.note || '', pick: x.pick || '' };
  if (b.kind === 'fwd' && perMember(s) && !auto) {
    T.done[T.me] = 1;
    if (Object.keys(T.done).length < T.n) { row.to = `等其他人送出（${Object.keys(T.done).length} / ${T.n}）`; T.log.unshift(row); T.me = [0, 1].find((i) => !T.done[i]) ?? 0; T.box = {}; return; }
  }
  T.cnt[b.id] = (T.cnt[b.id] || 0) + 1;
  if (b.kind === 'fwd') T.left[step] = 1;
  if (!T.seen.includes(step)) T.seen.push(step);
  T.trail.push(b.id); T.log.unshift(row);
  // 退回到建立站再送出，會直接回到原本退回的那一站（跟正式的一樣）
  if (runStep().action === 'create' && T.back0) { const k = T.back0; T.back0 = ''; enter(k, b); return; }
  if (b.kind === 'ret' && (sOf(b.to) || {}).action === 'create') T.back0 = step;
  enter(b.to, b);
}
/** 面板打開時畫布變窄，選到的站被擋到就移回看得到的地方 */
function panelOpen(v) {
  if (panel.hidden === !v) return;
  panel.hidden = !v; host.querySelector('.work').classList.toggle('full', !v);
  const q = v && MODE === 'edit' && U.sel && rectOf(U.sel.id); if (!q) return;
  const over = q.x * view.z + view.x + q.w * view.z + 30 - cv.clientWidth; if (over > 0) { view.x -= over; applyView(); }
}
function closePanel() { U.sel = null; U.route = false; U.fsel = null; U.hl = ''; renderCanvas(); renderPanel(); }
const Z0 = 0.85;
function show(id) {   // 試跑時畫面跟著單走
  const q = rectOf(id); if (!q) return; view.z = Math.max(view.z, Z0);
  view.x = cv.clientWidth * 0.42 - (q.x + q.w / 2) * view.z; view.y = cv.clientHeight * 0.45 - (q.y + q.h / 2) * view.z; applyView();
}
function home() {   // 打開時從開單站看起，站名看得清楚；要看全部按「全部顯示」
  const r = R(), a = r.steps.find((s) => s.action === 'create') || r.steps[0]; if (!a) return;
  view.z = Z0; view.x = 30 - a.pos.x * Z0; view.y = cv.clientHeight * 0.42 - (a.pos.y + 60) * Z0; applyView();
}
function decorate() {
  if (MODE !== 'run' || !T) return;
  const at = T.end || T.step;
  nodesEl.querySelectorAll('.node,[data-end]').forEach((n) => { const id = n.dataset.id || n.dataset.end; n.classList.remove('sel'); n.classList.toggle('seen', T.seen.includes(id)); if (id === at) { n.classList.add('cur'); n.insertAdjacentHTML('beforeend', `<span class="here">${T.end ? '案件結束' : '單在這裡'}</span>`); } });
  const last = T.trail[T.trail.length - 1];
  svg.querySelectorAll('.e').forEach((g) => { const b = g.dataset.eb.split('|')[1]; g.classList.toggle('went', T.trail.includes(b)); g.classList.toggle('last', b === last); });
}
function runActs(s, li) {
  const o = outRoute(), st = o.steps[noOf(s) - 1];
  return X.inLang(li ? 'en' : 'zh', () => `<div class="apwrap flow">${st.btns.map((b, i) => X.btnBox(o, b, blocked(s, s.btns[i]))).join('') || '<div class="why">這站沒有按鈕，單會卡在這裡。</div>'}</div>`);
}
function monHTML(r, li) {
  const w = monNow(), T2 = (zh, en) => (li ? en : zh), hasScore = w.st.items.some((x) => x.it.type === 'score');
  const pick = (x, v, n) => `<button class="btn sm ${w.val(x.it) === v ? 'primary' : ''}" type="button" data-mit="${esc(x.it.id)}|${v}">${n}</button>`;
  const line = (x) => {
    const it = x.it, d = x.up && DB().depWord(x);
    if (it.type === 'score') return T.mon ? `${x.st.slots.map((e) => e.value).join('、')}（目標 ${it.target}）：${x.res === 'ok' ? '達標' : '沒達標'}` : `還沒有成績（目標 ${it.target}）`;
    if (x.skip) return '不用填';
    if (x.wait) return `${d.zh}時才要填`;
    if (x.up) return x.st.met ? '已填好' : `${d.zh}，要補 ${pick(x, 'ok', '填好（示範）')}`;
    return `${pick(x, 'ok', '達標')} ${pick(x, 'miss', '沒達標')}`;
  };
  return `<div class="grp"><div class="gh"><b>${T2('追蹤結果', 'Monitoring result')}</b><span class="sub">示範：選結果填進去</span></div>
    ${hasScore ? `<div class="row">${Object.entries(demo()).map(([k, d]) => `<button class="btn sm ${T.mon === k ? 'primary' : ''}" type="button" data-mon="${k}">${d[0]}</button>`).join('')}</div>` : ''}
    ${w.st.items.map((x) => `<div style="margin-top:10px"><b style="font-size:13px">${esc(L(x.it.name, li))}</b>${x.it.auto ? ' <span class="auto">分數由 RRTP 帶入</span>' : ''}<div class="sub">${line(x)}</div></div>`).join('')}</div>`;
}
function runPanel() {
  const r = R(); if (!T || T.key !== r.key || !(sOf(T.step))) runStart();
  const s = runStep(); if (!s) { panel.innerHTML = '<div class="pb"><div class="warnbox">這條路徑沒有站別可以試跑。</div></div>'; return; }
  const li = RL === 'en' ? 1 : 0, c = ['試跑', '（示範）案件', '(Sample) case'], n = checks(r).length, one = oneMember(r);
  const prev = r.steps.filter((x) => T.seen.includes(x.id) && x !== s && (x.groups || []).length);
  const val = (g, f) => { const v = [].concat(runVals()[`${g}|${f.key}`] ?? ''); return v.map((k) => (S.opt[k] ? optName(k, li) : k)).filter(Boolean).join('、') || '—'; };
  const prevH = prev.length ? `<details class="prev"><summary>前面填過的內容（${prev.length} 站）</summary><div class="pbd">${prev.map((x) => `<dl class="ro"><h5>${noOf(x)}. ${esc(L(x.name, li))}</h5>${x.groups.map((g) => fieldsOf(g).filter((f) => !f.off).map((f) => `<dt>${esc(L(f.name, li))}</dt><dd>${esc(val(g, f))}</dd>`).join('')).join('')}</dl>`).join('')}</div></details>` : '';
  const from = T.log[0] && T.log[0].note && !T.end ? `<div class="note"><b>${esc(T.log[0].who)}</b>：${esc(T.log[0].b)}${T.log[0].pick ? `（${esc(T.log[0].pick)}）` : ''}<br>${esc(T.log[0].note)}</div>` : '';
  const pp = s.postpone && s.postpone.on ? (() => { const u = T.pp[s.id] || 0, no = s.postpone.noOnReturn && T.ret === s.id ? '被退回重寫時不能延期' : u >= s.postpone.max ? `已延 ${u} 次，用完了` : ''; return `<div class="row"><button class="btn sm" type="button" data-pp ${no ? 'disabled' : ''}>延期 ${s.postpone.days} 天</button><span class="sub">${esc(no || `已用 ${u} / ${s.postpone.max} 次`)}</span></div>`; })() : '';
  const hasF = s.action !== 'monitor' && (s.groups || []).length;
  const mem = perMember(s) ? `<div class="row"><span class="sub">你現在是</span><span class="seg">${[0, 1].map((i) => `<button type="button" data-me="${i}" class="${T.me === i ? 'on' : ''}">${esc(s.assignee === 'member' ? PPL[i].n : PPL[i].tl)}${T.done[i] ? '・已送出' : ''}</button>`).join('')}</span></div><div class="sub">藍框照成員各自送出，全部送完才往下；紅框、橘框作用在整張單。</div>` : '';
  const top = panel.querySelector('.pb') ? panel.querySelector('.pb').scrollTop : 0;
  panel.innerHTML = `<div class="runh"><div class="row"><h2>${esc(c[0])} · ${esc(L({ zh: c[1], en: c[2] }, li))}</h2></div>
      <div class="row">${T.end ? '<span class="pill">已結束</span>' : `<span class="pill mine">${noOf(s)}. ${esc(L(s.name, li))}</span><span class="pill">${esc(whoNow(s))}</span>${T.day ? `<span class="pill late">期限 當天 ${T.day}${T.due ? ` + ${T.due} 天` : ''}</span>` : T.due ? `<span class="pill late">期限 ${T.due} 天</span>` : ''}${T.ret === s.id ? '<span class="pill late">退回重寫</span>' : ''}`}</div>
      <div class="row"><button class="btn sm" type="button" data-rback ${T.back.length ? '' : 'disabled'}>退一步</button><button class="btn sm" type="button" data-rnew>重開一張</button>
        <label class="row sub" style="gap:6px">成員 <select class="in" id="rN" style="width:auto;min-height:28px;padding:2px 8px" ${one ? 'disabled' : ''}><option value="1">1 位</option><option value="2" ${T.n === 2 ? 'selected' : ''}>2 位</option></select></label>
        <span class="spacer"></span><span class="seg"><button type="button" data-rl="zh" class="${li ? '' : 'on'}">中文</button><button type="button" data-rl="en" class="${li ? 'on' : ''}">English</button></span></div>${one ? `<div class="sub">${esc(one)}</div>` : ''}</div>
    <div class="pb">${n ? `<div class="warnbox">這條路徑還有 ${n} 個提醒，走到沒接好的地方會停住。</div>` : ''}
      ${T.end ? `<div class="done"><b>案件結束：${esc(outOf(eOf(T.end).out)[0])}</b><div class="sub">一共按了 ${T.trail.length} 次按鈕。可以按「退一步」換一條路走，或重開一張。</div></div>` : `
      <div class="scr">${from}${prevH}${mem}${s.action === 'monitor' ? monHTML(r, li) : ''}${hasF ? `<div class="row"><button class="btn sm" type="button" data-fill>填入示範內容</button></div>${s.groups.map((g) => groupHTML(r, s, g, { edit: false, run: true, lang: RL, vals: runVals() })).join('')}` : ''}
        ${T.err ? `<div class="err" role="alert">${esc(T.err)}</div>` : ''}${runActs(s, li)}${pp}</div>`}
      <div class="blk"><h4>處理紀錄</h4>${T.log.length ? `<ol class="log">${T.log.map((x) => `<li><b>${esc(x.b)}</b> · 第 ${x.from} 站 · ${esc(x.who)}<span class="sub">${esc(x.to)}${x.pick ? ` · ${esc(x.pick)}` : ''}${x.note ? ` · ${esc(x.note)}` : ''}</span></li>`).join('')}</ol>` : '<div class="sub">還沒有動作。</div>'}</div>
      <div class="sub">試跑不會真的開單。改派、留言、要求更正、爭議沒有放進來。</div></div>`;
  const v = runVals();
  panel.querySelectorAll('.scr [name]').forEach((el) => { const x = v[el.name]; if (el.type === 'checkbox') el.checked = [].concat(x || []).includes(el.value); else if (x != null) el.value = x; });
  panel.querySelectorAll('[data-bx]').forEach((b) => { const w = T.box[b.dataset.bx] || {}; b.querySelectorAll('[data-b]').forEach((e) => { if (w[e.dataset.b] != null) e.value = w[e.dataset.b]; }); });
  panel.querySelector('.pb').scrollTop = top;
}
const setVal = (name, x) => { const [g, k] = name.split('|'), f = fieldsOf(g).find((y) => y.key === k); T.vals[f && f.lv === 'case' ? 'case' : T.me][name] = x; };
function runDraw(move) { renderCanvas(); runPanel(); if (move) { show(T.end || T.step); panel.querySelector('.pb').scrollTop = 0; } }
function missing(s) {
  const last = !perMember(s) || Object.keys(T.done).length === T.n - 1, out = [];
  panel.querySelectorAll('.grp[data-grp] .fr[data-g]').forEach((row) => {
    if (row.hidden) return; const f = fieldsOf(row.dataset.g).find((x) => x.key === row.dataset.k); if (!f || !f.req || (f.lv === 'case' && !last)) return;
    const x = runVals()[`${row.dataset.g}|${f.key}`]; if (x == null || !String(x).trim()) out.push(row);
  });
  return out;
}
panel.addEventListener('click', (ev) => {
  if (MODE !== 'run') return; const el = ev.target.closest('button'); if (!el) return; const s = runStep(), ds = el.dataset;
  if (ds.rl) { RL = ds.rl; runPanel(); return; }
  if (ds.rnew != null) { runStart(T.n); runDraw(true); return; }
  if (ds.rback != null) { const bk = T.back, x = JSON.parse(bk.pop()); T = Object.assign(x, { back: bk }); runDraw(true); return; }
  if (ds.me) { T.me = Number(ds.me); T.err = ''; T.box = {}; runPanel(); return; }
  if (ds.pp != null) { T.back.push(JSON.stringify(Object.assign({}, T, { back: [] }))); T.pp[s.id] = (T.pp[s.id] || 0) + 1; T.due += s.postpone.days; T.log.unshift({ who: whoNow(s), from: noOf(s), b: `延期 ${s.postpone.days} 天`, to: '留在原站', note: '' }); runDraw(); return; }
  if (ds.mon || ds.mit) {
    if (ds.mon) { T.mon = ds.mon; T.it = {}; } else { const [k, v] = ds.mit.split('|'); T.it[k] = v; }
    T.err = ''; const w = monNow();
    if (w.owe.length) toast(`${DB().depWord(w.owe[0]).zh}，還要先補「${w.owe[0].it.name.zh}」。`);
    if (!w.done) { runDraw(); return; }
    const fwd = (s.btns || []).filter((b) => b.kind === 'fwd' && b.auto && !(s.groups || []).length);
    // 跟正式的一樣：全部達標先看「達標才能按」那顆，其他結果只會按沒有條件的那顆
    const au = (w.st.ok && fwd.find((b) => b.cond === 'allMet')) || (w.st.met && fwd.find((b) => !b.cond));   // 期滿還沒填完的，等處理人自己按
    if (au) { press(au, { note: au.cond ? '全部達標，系統自動按' : '該填的都填完，系統自動按' }, true); toast('系統自動按了「' + au.label.zh + '」。'); runDraw(true); } else runDraw(); return;
  }
  if (ds.fill != null) {
    s.groups.forEach((g) => fieldsOf(g).forEach((f) => { const k = `${g}|${f.key}`, sm = null; if (runVals()[k]) return; const o = (f.opts || [])[0];
      setVal(k, sm ?? (f.type === 'select' ? o : f.type === 'multi' ? [o] : f.type === 'date' ? '2026-12-31' : f.type === 'int' ? '1' : f.type === 'link' ? 'https://docs.google.com/…' : f.type === 'person' ? '' : f.req ? '示範內容' : '')); }));
    T.err = ''; runPanel(); return;
  }
  if (ds.press) {
    const b = s.btns.find((x) => x.id === ds.press), v = T.box[b.id] || {}, pk = ((b.kind === 'fwd' ? b.opts : b.reasons) || []).filter((o) => !o.off).concat(b.kind !== 'fwd' && !(b.reasons || []).some((o) => !o.off) && (eOf(b.to) || {}).out === 'cancel' ? DB().termReasons(cf).filter((o) => !o.off) : []), pick = pk.find((o) => o.k === v.pick);
    const bad = (m) => { T.err = m; runPanel(); const e = panel.querySelector('.err'); if (e) e.scrollIntoView({ block: 'center' }); };
    if (b.kind === 'fwd') { const ms = missing(s), keys = ms.map((x) => [x.dataset.g, x.dataset.k]); if (ms.length) { bad(`還有 ${ms.length} 個必填欄位沒填。`); keys.forEach(([g, k]) => { const x = panel.querySelector(`.fr[data-g="${g}"][data-k="${CSS.escape(k)}"]`); if (x) x.classList.add('miss'); }); return; } }
    if (pk.length && !pick) return bad(`「${b.label.zh}」要先選${b.kind === 'fwd' ? '結果' : '原因'}。`);
    if (b.remark === 'req' && !(v.note || '').trim()) return bad(`「${b.label.zh}」要填${b.remarkLabel ? b.remarkLabel.zh : ' Remark'}。`);
    press(b, { note: (v.note || '').trim(), pick: pick ? pick.zh : '' }); runDraw(true);
  }
});
panel.addEventListener('input', (ev) => {
  if (MODE !== 'run') return; const el = ev.target, bx = el.closest('[data-bx]');
  if (bx && el.dataset.b) { (T.box[bx.dataset.bx] = T.box[bx.dataset.bx] || {})[el.dataset.b] = el.value; return; }
  if (el.name && el.type !== 'checkbox') { setVal(el.name, el.value); const w = el.closest('.fr'); if (w) w.classList.remove('miss'); }
});
panel.addEventListener('change', (ev) => {
  if (MODE !== 'run') return; const el = ev.target;
  if (el.id === 'rN') { runStart(Number(el.value)); runDraw(true); return; }
  if (!el.name || el.closest('[data-bx]')) return;
  if (el.type === 'checkbox') setVal(el.name, [...panel.querySelectorAll(`input[name="${CSS.escape(el.name)}"]:checked`)].map((x) => x.value));
  if (el.tagName === 'SELECT' || el.type === 'checkbox') { const k = el.name; runPanel(); const a = panel.querySelector(`[name="${CSS.escape(k)}"]`); if (a) a.focus(); }
});

function setMode(m) {
  MODE = m; host.dataset.mode = m; U.sel = null; U.route = false; U.fsel = null; U.hl = '';
  host.querySelectorAll('[data-m]').forEach((b) => { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-pressed', String(b.dataset.m === m)); });
  if (m === 'run') runStart();
  $('toast').hidden = true; all(); home(); if (m === 'run' && T) show(T.step);
}
host.querySelector('.modes').addEventListener('click', (ev) => { const b = ev.target.closest('[data-m]'); if (b) setMode(b.dataset.m); });

// ───── 開始 ─────
fresh();
const ro = new ResizeObserver(() => { if (RO) fit(); else applyView(); });
if (RO) { panel.hidden = true; host.querySelector('.work').classList.add('full'); all(); requestAnimationFrame(fit); }
else { document.body.style.overflow = 'hidden'; setMode('edit'); if (X.isNew) { dirty = true; U.route = true; renderPanel(); } }
ro.observe(cv);
cv.addEventListener('scroll', () => { cv.scrollLeft = 0; cv.scrollTop = 0; });   // 聚焦站別時瀏覽器會自己捲，畫布只用平移
return { close };
}
window.RRACT_CANVAS = {
  /** 打開編輯：蓋滿整個畫面 */
  edit(X) { const h = document.createElement('div'); document.body.appendChild(h); return canvas(h, X, false); },
  /** 唯讀流程圖：畫在指定的容器裡 */
  view(box, X) { const h = document.createElement('div'); box.replaceChildren(h); return canvas(h, X, true); },
};
})();
