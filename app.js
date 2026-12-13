/* RRACT — 前端（資料直接讀寫 Firestore，見 db.js）
 * 頁面：#/todo 我的待辦、#/cases 案件、#/new 建立案件、#/case/ACT-2612-001 案件詳情、#/config 設定（唯讀）
 * 公告、Dashboard 下一輪做（2026-12-13）
 */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* 無法儲存時忽略 */ } },
  };
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtD = (ms) => { if (!ms) return '—'; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const fmtDT = (ms) => { if (!ms) return '—'; const d = new Date(ms); return `${d.getFullYear()}/${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };

  // ───────── i18n（中英對照；BPO 預設英文、TW 預設中文，右上角可切換）─────────
  let lang = store.get('rract:lang') || '';
  const I18N = {
    zh: {
      appSub: 'RR 輔導追蹤平台', signIn: '請使用公司 Google 帳號登入', signInGoogle: '使用 Google 帳號登入', signOut: '登出', loading: '載入中…',
      previewPick: '預覽模式：選一位示範使用者登入', previewReset: '重設示範資料', previewTag: '預覽',
      navTodo: '我的待辦', navCases: '案件', navNew: '建立案件', navAnn: '公告', navDash: 'Dashboard', navConfig: '設定', soon: '下一輪',
      errTitle: '發生錯誤', reLogin: '登入已失效，請重新登入',
      todo: '我的待辦', todoEmpty: '目前沒有輪到你處理的案件', cases: '案件', tabOpen: '進行中', tabClosed: '已結束', tabAll: '全部', search: '搜尋單號、標題、成員、RID',
      colCase: '案件', colStep: '目前步驟', colWho: '處理人', colDue: '期限', colMembers: '成員', colStatus: '狀態', empty: '沒有案件',
      overdue: '逾期', dueIn: '剩 {n} 天', dueToday: '今天到期',
      st_open: '進行中', st_closed: '已結案', st_cancelled: '已撤銷', res_improved: '已改善', res_not_improved: '未改善',
      sev_high: '高', sev_medium: '中', sev_low: '低', src_online: '線上', src_offline: '線下',
      // 建立
      newCase: '建立案件', type: '案件類型', route: '路徑', title: '標題', scenario: '錯誤情境與正確做法', l2: 'L2 錯誤分類', severity: '嚴重度', source: '來源', sopNode: 'SOP 節點',
      members: '成員與 RID', addMember: '＋ 成員', member: '成員', rids: 'RID（一行一筆或用逗號分隔）', pickAgent: '選擇專員', remove: '移除',
      routePreview: '路徑與處理人', previewHint: '選好路徑和成員後，這裡會顯示每一步交給誰', create: '建立', cancel: '取消', created: '已建立 {id}',
      // 詳情
      back: '← 案件', facts: '案件內容', initiator: '啟案人', createdAt: '建立時間', steps: '流程', log: '處理紀錄', yourTurn: '輪到你處理',
      waitFor: '等待 {who} 處理', fieldsFor: '{name} 的回覆', caseLevel: '整張單', notFilled: '未填', saved: '已儲存', save: '儲存', submit: '送出',
      approve: '通過', returnTo: '退回到', returnBtn: '退回', note: '備註', reasonReq: '原因（必填）', correction: '要求更正', correctionHint: '判斷沒問題、但單子內容錯了（算錯人、RID 貼錯、情境寫錯），退回啟案人修正',
      resubmit: '修正後重新送出', closeAs: '結案結果', closeBtn: '結案', cancelCase: '撤銷案件', reassign: '改派', reassignTo: '改派給',
      cancelAsk: '確定撤銷 {id}？', submittedPart: '已送出，等其他成員完成後才會進到下一步', advanced: '已送出，進到下一步',
      act_create: '建立', act_approve: '通過', act_return: '退回', act_submit: '送出', act_close: '結案', act_cancel: '撤銷', act_correction: '要求更正', act_resubmit: '修正後重送', act_reassign: '改派',
      actingFor: '代理 {who}', returnedNote: '被退回修正：', missingN: '還有 {n} 個必填欄位', doneTag: '已送出', sod: '職責分離',
      monitorSoon: 'Monitor 的觀察項目（案件監控、成績、每日指標等）下一輪做，現在先用文字回報追蹤結果。',
      // 設定
      config: '設定（唯讀）', configHint: '路徑、L1/L2、使用者都放在 Config Sheet，由同步程式寫進系統；這裡只能看。', users: '使用者', unit: '單位', role: '角色', sup: '直屬主管',
      stepNo: '步驟', stepName: '名稱', action: '動作', assignee: '執行者', groups: '欄位組', due: '期限', days: '{n} 天', retTo: '可退回',
    },
    en: {
      appSub: 'RR Coaching & Tracking', signIn: 'Sign in with your company Google account', signInGoogle: 'Sign in with Google', signOut: 'Sign out', loading: 'Loading…',
      previewPick: 'Preview: pick a demo user', previewReset: 'Reset demo data', previewTag: 'Preview',
      navTodo: 'My tasks', navCases: 'Cases', navNew: 'New case', navAnn: 'Announcements', navDash: 'Dashboard', navConfig: 'Settings', soon: 'Next round',
      errTitle: 'Something went wrong', reLogin: 'Session expired, please sign in again',
      todo: 'My tasks', todoEmpty: 'Nothing is waiting for you', cases: 'Cases', tabOpen: 'Open', tabClosed: 'Finished', tabAll: 'All', search: 'Search ID, title, member, RID',
      colCase: 'Case', colStep: 'Current step', colWho: 'With', colDue: 'Due', colMembers: 'Members', colStatus: 'Status', empty: 'No cases',
      overdue: 'Overdue', dueIn: '{n} days left', dueToday: 'Due today',
      st_open: 'Open', st_closed: 'Closed', st_cancelled: 'Cancelled', res_improved: 'Improved', res_not_improved: 'Not improved',
      sev_high: 'High', sev_medium: 'Medium', sev_low: 'Low', src_online: 'Online', src_offline: 'Offline',
      newCase: 'New case', type: 'Case type', route: 'Route', title: 'Title', scenario: 'Scenario and correct handling', l2: 'L2 error tags', severity: 'Severity', source: 'Source', sopNode: 'SOP node',
      members: 'Members and RIDs', addMember: '+ Member', member: 'Member', rids: 'RIDs (one per line or comma separated)', pickAgent: 'Choose agent', remove: 'Remove',
      routePreview: 'Route and assignees', previewHint: 'Pick a route and members to see who handles each step', create: 'Create', cancel: 'Cancel', created: '{id} created',
      back: '← Cases', facts: 'Case details', initiator: 'Initiator', createdAt: 'Created', steps: 'Workflow', log: 'Activity', yourTurn: 'Your turn',
      waitFor: 'Waiting for {who}', fieldsFor: 'Reply for {name}', caseLevel: 'Whole case', notFilled: 'Not filled', saved: 'Saved', save: 'Save', submit: 'Submit',
      approve: 'Approve', returnTo: 'Return to', returnBtn: 'Return', note: 'Note', reasonReq: 'Reason (required)', correction: 'Request correction', correctionHint: 'The judgement stands but the case details are wrong (wrong agent, RID or scenario): send back to the initiator',
      resubmit: 'Resubmit', closeAs: 'Result', closeBtn: 'Close case', cancelCase: 'Cancel case', reassign: 'Reassign', reassignTo: 'Reassign to',
      cancelAsk: 'Cancel {id}?', submittedPart: 'Submitted. The case moves on when all members are done', advanced: 'Submitted, moved to the next step',
      act_create: 'Created', act_approve: 'Approved', act_return: 'Returned', act_submit: 'Submitted', act_close: 'Closed', act_cancel: 'Cancelled', act_correction: 'Correction requested', act_resubmit: 'Resubmitted', act_reassign: 'Reassigned',
      actingFor: 'on behalf of {who}', returnedNote: 'Returned for correction: ', missingN: '{n} required field(s) left', doneTag: 'Submitted', sod: 'Separation of duties',
      monitorSoon: 'Monitor items (case log, scores, daily metrics, etc.) come next round. For now, report the result as text.',
      config: 'Settings (read-only)', configHint: 'Routes, L1/L2 and users are maintained in the Config Sheet and synced in. View only.', users: 'Users', unit: 'Unit', role: 'Role', sup: 'Supervisor',
      stepNo: 'Step', stepName: 'Name', action: 'Action', assignee: 'Assignee', groups: 'Field groups', due: 'Due', days: '{n} days', retTo: 'Can return to',
    },
  };
  const COL = () => (lang === 'en' ? ': ' : '：');
  const t = (k, v) => { let s = (I18N[lang] || I18N.zh)[k] ?? I18N.zh[k] ?? k; if (v) Object.entries(v).forEach(([a, b]) => { s = s.replace('{' + a + '}', b); }); return s; };
  const L = (n) => (n && typeof n === 'object' ? (lang === 'en' ? n.en || n.zh : n.zh || n.en) || '' : String(n || ''));
  function setLang(l) { lang = l; store.set('rract:lang', l); document.documentElement.lang = l === 'en' ? 'en' : 'zh-Hant'; route(); }

  let auth = null, me = null, authKnown = false, CF = null;
  const DB = () => window.RRACT_DB;
  function signOut() { me = null; auth = null; CF = null; lang = store.get('rract:lang') || ''; try { DB() && DB().signOut(); } catch (_) { /* */ } location.hash = ''; renderLogin(); }
  function expired() { me = null; renderLogin(t('reLogin')); }

  // ───────── API（db.js） ─────────
  async function api(action, payload = {}) {
    if (!DB() || !DB().api) throw new Error((DB() && DB().error) || 'Firebase not ready');
    try { return await DB().api(action, payload); }
    catch (e) { if (/Not signed in/.test(e.message || '')) expired(); throw e; }
  }
  const uName = (e) => (CF && CF.users[e] ? CF.users[e].name : e);

  // ───────── 共用元件 ─────────
  let toastTimer = null;
  function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600); }
  const app = () => $('#app');
  function langSeg() {
    return `<div class="seg" role="group" aria-label="Language"><button type="button" data-lang="zh" class="${lang === 'zh' ? 'on' : ''}">中文</button><button type="button" data-lang="en" class="${lang === 'en' ? 'on' : ''}">EN</button></div>`;
  }
  function bindCommon(root) {
    $$('[data-lang]', root).forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    const so = $('[data-signout]', root); if (so) so.addEventListener('click', signOut);
  }
  function shell(active, inner) {
    const a = (k, href, label) => `<a href="${href}" class="${active === k ? 'on' : ''}">${esc(label)}</a>`;
    const nav = `<nav class="nav">${a('todo', '#/todo', t('navTodo'))}${a('cases', '#/cases', t('navCases'))}${me.internal ? a('new', '#/new', t('navNew')) : ''}
      <span title="${esc(t('soon'))}">${esc(t('navAnn'))}</span><span title="${esc(t('soon'))}">${esc(t('navDash'))}</span>${me.internal ? a('config', '#/config', t('navConfig')) : ''}</nav>`;
    app().innerHTML = `<header class="top">
        <div class="brandmark"><span class="logo" aria-hidden="true">A</span><span>RRACT</span>${DB().preview ? `<span class="chip warn">${esc(t('previewTag'))}</span>` : ''}</div>
        ${nav}
        <div class="right">${langSeg()}<span class="muted hide-sm">${esc(me.name)}</span><button class="btn sm ghost" data-signout title="${esc(me.email)}">${esc(t('signOut'))}</button></div>
      </header><main id="main">${inner}</main>`;
    bindCommon(app());
    return $('#main');
  }
  function showError(e, where) {
    const el = where || $('#main') || app();
    el.innerHTML = `<div class="banner err"><b>${esc(t('errTitle'))}</b><br>${esc(e.message || e)}</div>`;
  }
  const spinBox = () => `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`;
  const stChip = (s) => `<span class="chip ${s.status === 'open' ? 'info' : s.status === 'closed' ? (s.result === 'not_improved' ? 'warn' : 'ok') : ''}">${esc(s.status === 'closed' && s.result ? t('res_' + s.result) : t('st_' + s.status))}</span>`;
  const sevChip = (v) => `<span class="chip ${v === 'high' ? 'sev-high' : v === 'low' ? '' : 'warn'}">${esc(t('sev_' + v))}</span>`;
  function dueChip(s) {
    if (s.status !== 'open' || !s.due) return '<span class="soft">—</span>';
    const days = Math.ceil((s.due - Date.now()) / 86400e3);
    if (days < 0) return `<span class="chip sev-high">${esc(t('overdue'))} ${fmtD(s.due)}</span>`;
    if (days === 0) return `<span class="chip warn">${esc(t('dueToday'))}</span>`;
    return `<span class="small">${fmtD(s.due)}</span> <span class="soft small">${esc(t('dueIn', { n: days }))}</span>`;
  }
  const tagName = (code) => { const x = CF.conf.tags[code]; return x ? `${code} ${L(x)}` : code; };

  // ───────── login ─────────
  function renderLogin(msg) {
    const pv = DB() && DB().preview;
    app().innerHTML = `<div class="login"><div class="card">
        <span class="logo" aria-hidden="true">A</span>
        <h1>RRACT</h1>
        <div class="muted">${esc(t('appSub'))}</div>
        ${msg ? `<div class="banner warn" style="width:100%">${esc(msg)}</div>` : ''}
        ${pv ? `<div class="small muted" style="margin-top:8px">${esc(t('previewPick'))}</div><div class="pv-users">${Object.entries(DB().demoUsers()).map(([e, u]) => `<button class="btn sm" type="button" data-pv="${esc(e)}">${esc(u.name)}</button>`).join('')}</div>`
          : `<div class="small muted" style="margin-top:8px">${esc(t('signIn'))}</div><button class="btn brand" id="gbtn" type="button">${esc(t('signInGoogle'))}</button>`}
        <div id="loginErr" class="banner err" hidden></div>
        <div style="margin-top:8px">${langSeg()}</div>
      </div></div>`;
    bindCommon(app());
    const err = (m) => { const e = $('#loginErr'); e.textContent = m; e.hidden = false; };
    if (!DB() || DB().error) { err((DB() && DB().error) || 'Firebase not ready'); if ($('#gbtn')) $('#gbtn').disabled = true; return; }
    $$('[data-pv]').forEach((b) => b.addEventListener('click', () => DB().signIn(b.dataset.pv).catch((e) => err(e.message))));
    if ($('#gbtn')) $('#gbtn').onclick = async () => { $('#gbtn').disabled = true; try { await DB().signIn(); } catch (e) { err(e.message); $('#gbtn').disabled = false; } };
  }

  async function boot() {
    app().innerHTML = `<div class="login">${spinBox()}</div>`;
    try {
      me = await api('me');
      CF = await api('cfg');
      if (!lang) { lang = me.lang === 'en' ? 'en' : 'zh'; document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant'; }
      route();
    } catch (e) {
      if (!auth) return;
      // 正式環境第一次使用：還沒有設定，管理員可以一鍵寫入草案設定
      if (/Config not found/.test(e.message) && me && me.isOwner) { renderInit(); return; }
      me = null;
      renderLogin(e.message);
    }
  }

  function renderInit() {
    app().innerHTML = `<div class="login"><div class="card">
        <span class="logo" aria-hidden="true">A</span><h1>RRACT</h1>
        <div class="banner info" style="width:100%;text-align:left">${lang === 'en' ? 'First use: write the draft routes and L1/L2 into the database. Users are synced later from the TW and BPO roster Sheets.' : '第一次使用：把路徑和 L1/L2 草案寫進資料庫。使用者名單之後由 TW、BPO 兩份名單 Sheet 同步。'}</div>
        <button class="btn brand" id="initBtn" type="button">${lang === 'en' ? 'Initialize settings' : '初始化設定'}</button>
        <div id="initErr" class="banner err" hidden></div>
        <button class="btn sm ghost" data-signout type="button">${esc(t('signOut'))}</button></div></div>`;
    bindCommon(app());
    $('#initBtn').onclick = async () => {
      $('#initBtn').disabled = true;
      try { await api('init_config'); me = null; boot(); }
      catch (e) { const x = $('#initErr'); x.textContent = e.message; x.hidden = false; $('#initBtn').disabled = false; }
    };
  }

  // ───────── router ─────────
  function route() {
    if (!authKnown) { app().innerHTML = `<div class="login">${spinBox()}</div>`; return; }
    if (!auth) { renderLogin(); return; }
    if (!me) { boot(); return; }
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    const [page, arg] = h.split('/');
    if (page === 'case' && arg) return viewCase(decodeURIComponent(arg));
    if (page === 'cases') return viewCases();
    if (page === 'new' && me.internal) return viewNew();
    if (page === 'config' && me.internal) return viewConfig();
    return viewTodo();
  }
  window.addEventListener('hashchange', route);

  // ───────── 清單（待辦、案件共用）─────────
  function caseRows(rows, showWho) {
    if (!rows.length) return `<div class="empty-state">${esc(t('empty'))}</div>`;
    return `<table class="list"><thead><tr><th>${esc(t('colCase'))}</th><th>${esc(t('colMembers'))}</th><th>${esc(t('colStep'))}</th>${showWho ? `<th>${esc(t('colWho'))}</th>` : ''}<th>${esc(t('colDue'))}</th><th>${esc(t('colStatus'))}</th></tr></thead><tbody>
      ${rows.map((s) => `<tr class="click" data-case="${esc(s.id)}">
        <td><b class="mono">${esc(s.id)}</b> ${sevChip(s.severity)}<div>${esc(s.title)}</div><div class="small soft">${esc(L(CF.conf.caseTypes[s.type] && CF.conf.caseTypes[s.type].name))}・${esc(L(s.routeName))}・${esc(t('src_' + s.source))}</div></td>
        <td class="small">${s.memberNames.map(esc).join('<br>')}</td>
        <td class="small">${s.status === 'open' ? `${s.step}. ${esc(L(s.stepName))}` : '<span class="soft">—</span>'}</td>
        ${showWho ? `<td class="small">${s.status === 'open' ? s.assigneeNames.map(esc).join('<br>') : '<span class="soft">—</span>'}</td>` : ''}
        <td>${dueChip(s)}</td><td>${stChip(s)}</td></tr>`).join('')}</tbody></table>`;
  }
  function bindRows(box) { $$('[data-case]', box).forEach((tr) => tr.addEventListener('click', () => { location.hash = '#/case/' + tr.dataset.case; })); }

  async function viewTodo() {
    const main = shell('todo', `<div class="row"><h1>${esc(t('todo'))}</h1></div><div class="card scroll-x" id="box">${spinBox()}</div>`);
    try {
      const rows = (await api('c_list')).filter((s) => s.status === 'open' && s.assignees.includes(me.email)).sort((a, b) => (a.due || 9e15) - (b.due || 9e15));
      $('#box', main).innerHTML = rows.length ? caseRows(rows, false) : `<div class="empty-state">${esc(t('todoEmpty'))}</div>`;
      bindRows(main);
    } catch (e) { showError(e, $('#box', main)); }
  }

  async function viewCases() {
    const main = shell('cases', `<div class="row"><h1>${esc(t('cases'))}</h1><span class="spacer"></span>
        <input type="search" id="q" class="search" placeholder="${esc(t('search'))}">
        <div class="seg" id="tabs"><button type="button" data-tab="open" class="on">${esc(t('tabOpen'))}</button><button type="button" data-tab="done">${esc(t('tabClosed'))}</button><button type="button" data-tab="all">${esc(t('tabAll'))}</button></div></div>
      <div class="card scroll-x" id="box">${spinBox()}</div>`);
    let rows = [], tab = 'open';
    const draw = () => {
      const q = $('#q', main).value.trim().toLowerCase();
      const list = rows.filter((s) => (tab === 'all' || (tab === 'open' ? s.status === 'open' : s.status !== 'open')))
        .filter((s) => !q || [s.id, s.title].concat(s.memberNames, s.members, s.rids || []).join(' ').toLowerCase().includes(q));
      $('#box', main).innerHTML = caseRows(list, true); bindRows(main);
    };
    $$('#tabs button', main).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; $$('#tabs button', main).forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    $('#q', main).addEventListener('input', draw);
    try { rows = await api('c_list'); draw(); } catch (e) { showError(e, $('#box', main)); }
  }

  // ───────── 建立案件 ─────────
  function l2Picker(sel) {
    const byL1 = {};
    Object.entries(CF.conf.tags).filter(([, x]) => x.active).forEach(([code, x]) => { (byL1[x.l1] = byL1[x.l1] || []).push([code, x]); });
    return Object.keys(byL1).sort().map((l1) => `<div class="l2grp"><div class="small soft">${esc(l1)} ${esc(L(CF.conf.l1[l1]))}</div>
      ${byL1[l1].map(([code, x]) => `<label class="ck"><input type="checkbox" name="l2" value="${esc(code)}" ${sel.includes(code) ? 'checked' : ''}> ${esc(code)} ${esc(L(x))}</label>`).join('')}</div>`).join('');
  }
  function viewNew() {
    const cf = CF.conf;
    const types = Object.entries(cf.caseTypes).filter(([, x]) => x.active);
    const agents = Object.entries(CF.users).filter(([, u]) => u.active && u.role === 'agent').sort((a, b) => a[1].name.localeCompare(b[1].name));
    const main = shell('new', `<div class="row"><h1>${esc(t('newCase'))}</h1></div>
      <div class="newgrid"><form class="card pad form" id="nf" autocomplete="off">
        <label class="k">${esc(t('type'))}</label><select name="type">${types.map(([k, x]) => `<option value="${esc(k)}">${esc(L(x.name))}</option>`).join('')}</select>
        <label class="k">${esc(t('route'))}</label><select name="route"></select>
        <label class="k">${esc(t('title'))}</label><input type="text" name="title" maxlength="80">
        <label class="k top">${esc(t('scenario'))}</label><textarea name="scenario" rows="4"></textarea>
        <label class="k top">${esc(t('l2'))}</label><div class="l2pick">${l2Picker([])}</div>
        <label class="k">${esc(t('severity'))}</label><div class="seg" id="sev">${['high', 'medium', 'low'].map((v) => `<button type="button" data-v="${v}" class="${v === 'medium' ? 'on' : ''}">${esc(t('sev_' + v))}</button>`).join('')}</div>
        <label class="k">${esc(t('source'))}</label><div class="seg" id="src">${['online', 'offline'].map((v) => `<button type="button" data-v="${v}" class="${v === 'online' ? 'on' : ''}">${esc(t('src_' + v))}</button>`).join('')}</div>
        <label class="k">${esc(t('sopNode'))}</label><input type="text" name="sopNode" maxlength="40">
        <label class="k top">${esc(t('members'))}</label><div><div id="mlist"></div><button class="btn sm" type="button" id="addM">${esc(t('addMember'))}</button></div>
        <span></span><div class="row"><button class="btn brand" type="submit" id="go">${esc(t('create'))}</button><a class="btn ghost" href="#/cases">${esc(t('cancel'))}</a><span id="nerr" class="small err-text"></span></div>
      </form>
      <aside class="card pad"><h2>${esc(t('routePreview'))}</h2><div id="rp" class="small muted" style="margin-top:10px">${esc(t('previewHint'))}</div></aside></div>`);
    const f = $('#nf', main);
    const pick = (id) => $(`#${id} .on`, main).dataset.v;
    ['sev', 'src'].forEach((id) => $$(`#${id} button`, main).forEach((b) => b.addEventListener('click', () => { $$(`#${id} button`, main).forEach((x) => x.classList.toggle('on', x === b)); })));
    const fillRoutes = () => {
      const rs = Object.entries(cf.routes).filter(([, r]) => r.active && r.type === f.type.value);
      f.route.innerHTML = rs.map(([k, r]) => `<option value="${esc(k)}">${esc(L(r.name))}</option>`).join('');
      refresh();
    };
    const addMember = () => {
      const row = document.createElement('div'); row.className = 'mrow';
      row.innerHTML = `<select data-m><option value="">${esc(t('pickAgent'))}</option>${agents.map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}（${esc(uName(u.sup))}）</option>`).join('')}</select>
        <textarea data-r rows="2" placeholder="${esc(t('rids'))}"></textarea><button class="btn sm ghost" type="button" data-x>${esc(t('remove'))}</button>`;
      $('[data-x]', row).onclick = () => { row.remove(); refresh(); };
      $('[data-m]', row).onchange = refresh;
      $('#mlist', main).appendChild(row);
    };
    const members = () => $$('.mrow', main).map((r) => ({ email: $('[data-m]', r).value, rids: $('[data-r]', r).value.split(/[\s,，、]+/).filter(Boolean) })).filter((m) => m.email);
    let seq = 0;
    async function refresh() {
      const my = ++seq, r = cf.routes[f.route.value];
      if (!r) return;
      try {
        const pv = await api('c_preview', { route: f.route.value, members: members() });
        if (my !== seq) return;
        $('#rp', main).innerHTML = `<ol class="rsteps">${r.steps.map((s) => { const p = pv.find((x) => x.no === s.no) || {};
          return `<li><b>${esc(L(s.name))}</b>${s.due ? ` <span class="soft">${esc(t('days', { n: s.due }))}</span>` : ''}<div class="${p.ok ? 'muted' : 'err-text'}">${p.ok ? p.who.map((w) => esc(w.name) + (w.actingFor ? ` <span class="chip">${esc(t('actingFor', { who: uName(w.actingFor) }))}</span>` : '')).join('、') : esc(p.err || '')}</div></li>`; }).join('')}</ol>`;
      } catch (e) { $('#rp', main).textContent = e.message; }
    }
    f.type.onchange = fillRoutes; f.route.onchange = refresh;
    $('#addM', main).onclick = addMember;
    addMember(); fillRoutes();
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      $('#go', main).disabled = true; $('#nerr', main).textContent = '';
      try {
        const r = await api('c_create', { type: f.type.value, route: f.route.value, title: f.title.value, scenario: f.scenario.value, l2: $$('[name=l2]:checked', f).map((x) => x.value),
          severity: pick('sev'), source: pick('src'), sopNode: f.sopNode.value, members: members() });
        toast(t('created', { id: r.id })); location.hash = '#/case/' + r.id;
      } catch (e) { $('#nerr', main).textContent = e.message; $('#go', main).disabled = false; }
    };
  }

  // ───────── 案件詳情 ─────────
  function fieldInput(f, v, name) {
    const val = v == null ? '' : v;
    if (f.type === 'text') return `<textarea name="${name}" rows="3">${esc(val)}</textarea>`;
    if (f.type === 'select') return `<select name="${name}"><option value=""></option>${f.opts.map((o) => `<option value="${o}" ${val === o ? 'selected' : ''}>${esc(L(CF.opts[o]))}</option>`).join('')}</select>`;
    if (f.type === 'date') return `<input type="date" name="${name}" value="${esc(val)}">`;
    return `<input type="text" name="${name}" value="${esc(val)}" ${f.type === 'link' ? 'placeholder="https://"' : ''}>`;
  }
  function fieldShow(f, v) {
    if (v == null || String(v).trim() === '') return `<span class="soft">${esc(t('notFilled'))}</span>`;
    if (f.type === 'select') return esc(L(CF.opts[v]));
    if (f.type === 'link' && /^https?:\/\//.test(v)) return `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>`;
    return esc(v).replace(/\n/g, '<br>');
  }
  /** 一個欄位組的區塊：可編輯（輪到我、這一步的欄位組）或唯讀 */
  function groupBlock(g, lv, vals, editable, prefix) {
    const def = CF.fields[g]; const fs = def.fields.filter((f) => f.lv === lv);
    if (!fs.length) return '';
    return `<div class="fg"><div class="fg-h">${esc(L(def.name))}</div>${fs.map((f) => `<div class="fg-r"><div class="fg-k">${esc(L(f.name))}${f.req && editable ? ' <span class="req">*</span>' : ''}</div>
      <div class="fg-v">${editable ? fieldInput(f, vals[f.key], `${prefix}|${g}|${f.key}`) : fieldShow(f, vals[f.key])}</div></div>`).join('')}</div>`;
  }

  async function viewCase(id) {
    const main = shell('cases', spinBox());
    let d;
    try { d = await api('c_get', { id }); } catch (e) { showError(e, main); return; }
    const c = d.c, step = c.snap.steps.find((s) => s.no === c.step) || {};
    const open = c.status === 'open';
    const myTurn = open && d.canAct;
    const mineAll = d.mine.includes('') || d.mine.includes('*') || me.isAdmin;
    const editMid = (mid) => myTurn && ['reply', 'monitor'].includes(step.action) && (mineAll || d.mine.includes(mid)) && !(c.done || {})[mid];
    const editCase = myTurn && ['reply', 'monitor', 'check'].includes(step.action) && mineAll && !(c.done || {}).case;
    // 已經走過的步驟的欄位組（顯示用）：目前這一步之前的所有步驟
    const shownGroups = uniqGroups(c.snap.steps.filter((s) => s.no <= c.step || c.status !== 'open'));
    const stepGroups = new Set(step.groups || []);
    const members = c.members.filter((m) => m.status !== 'removed');

    const caseVals = c.fields.case || {};
    const caseBlock = shownGroups.map((g) => groupBlock(g, 'case', caseVals[g] || {}, editCase && stepGroups.has(g), 'case')).join('');
    const memberBlocks = members.map((m) => {
      const mv = (c.fields.m || {})[m.id] || {};
      const ed = editMid(m.id) || (myTurn && step.action === 'check' && mineAll);
      const done = open && (c.done || {})[m.id];
      return `<div class="card pad mcard"><div class="row"><h2>${esc(uName(m.email))}</h2><span class="small soft">${esc(t('sup'))}${COL()}${esc(uName((CF.users[m.email] || {}).sup))}</span><span class="spacer"></span>${done ? `<span class="chip ok">${esc(t('doneTag'))}</span>` : ''}</div>
        <div class="rids">${m.rids.map((r) => `<span class="chip mono">${esc(r.rid)}</span>`).join(' ') || '<span class="soft small">—</span>'}</div>
        ${shownGroups.map((g) => groupBlock(g, 'member', mv[g] || {}, ed && stepGroups.has(g), m.id)).join('')}</div>`;
    }).join('');

    const lastReturn = [...d.log].reverse().find((l) => l.act === 'return' || l.act === 'correction');
    const actions = myTurn ? actionPanel(c, step) : '';
    main.innerHTML = `<div class="row"><a href="#/cases" class="small">${esc(t('back'))}</a></div>
      <div class="row case-h"><h1 class="mono">${esc(c.id)}</h1>${stChip(c)}${sevChip(c.severity)}<span class="chip">${esc(t('src_' + c.source))}</span><span class="spacer"></span>${open ? dueChip(c) : ''}</div>
      <h2 class="case-title">${esc(c.title)}</h2>
      <div class="casegrid">
        <div class="col">
          ${myTurn ? `<div class="banner info"><b>${esc(t('yourTurn'))}</b>${COL()}${c.step}. ${esc(L(step.name))}${c.step === 1 && lastReturn ? `<div class="small">${esc(t('returnedNote'))}${esc(lastReturn.note)}</div>` : ''}${step.action === 'monitor' ? `<div class="small">${esc(t('monitorSoon'))}</div>` : ''}</div>`
            : open ? `<div class="banner">${esc(t('waitFor', { who: (c.assignees || []).map((a) => uName(a.email)).join('、') }))}</div>` : ''}
          <div class="card pad"><h2>${esc(t('facts'))}</h2>
            <div class="kv2"><div class="k">${esc(t('type'))}</div><div>${esc(L(CF.conf.caseTypes[c.type] && CF.conf.caseTypes[c.type].name))}・${esc(L(c.routeName))}</div>
              <div class="k">${esc(t('initiator'))}</div><div>${esc(uName(c.initiator))}・${esc(fmtDT(c.createdAt))}</div>
              <div class="k">${esc(t('l2'))}</div><div>${(c.l2 || []).map((x) => `<span class="chip">${esc(tagName(x))}</span>`).join(' ') || '—'}</div>
              <div class="k">${esc(t('sopNode'))}</div><div>${esc(c.sopNode || '—')}</div>
              <div class="k">${esc(t('scenario'))}</div><div>${esc(c.scenario).replace(/\n/g, '<br>')}</div></div>
            ${caseBlock ? `<div class="case-fields">${caseBlock}</div>` : ''}</div>
          <form id="ff">${memberBlocks}</form>
          ${actions}
        </div>
        <div class="col side">
          <div class="card pad"><h2>${esc(t('steps'))}</h2>${stepList(c)}</div>
          <div class="card pad"><h2>${esc(t('log'))}</h2>${logList(d.log)}</div>
        </div>
      </div>`;
    // 整張單的欄位放在案件內容卡片裡，也要一起收進表單
    bindCaseActions(main, c, step);
  }
  function uniqGroups(steps) { const out = []; steps.forEach((s) => (s.groups || []).forEach((g) => { if (!out.includes(g)) out.push(g); })); return out; }
  function stepList(c) {
    return `<ol class="tracker">${c.snap.steps.map((s) => {
      const st = c.status !== 'open' ? 'done' : s.no < c.step ? 'done' : s.no === c.step ? 'now' : '';
      const who = s.no === c.step && c.status === 'open' ? (c.assignees || []).map((a) => uName(a.email) + (a.actingFor ? `（${t('actingFor', { who: uName(a.actingFor) })}）` : '')).join('、') : '';
      return `<li class="${st}"><span class="dotn">${s.no}</span><div><b>${esc(L(s.name))}</b>${who ? `<div class="small muted">${esc(who)}</div>` : ''}</div></li>`;
    }).join('')}</ol>`;
  }
  function logList(log) {
    if (!log.length) return '<div class="soft small">—</div>';
    return `<ul class="logl">${[...log].reverse().map((l) => `<li><div class="small"><b>${esc(t('act_' + l.act))}</b>・${esc(uName(l.by))}${l.actingFor ? `（${esc(t('actingFor', { who: uName(l.actingFor) }))}）` : ''}</div>
      <div class="small soft">${esc(fmtDT(l.at))}${l.step ? `・${esc(t('stepNo'))} ${l.step}` : ''}</div>${l.note ? `<div class="small">${esc(l.note)}</div>` : ''}</li>`).join('')}</ul>`;
  }
  function actionPanel(c, step) {
    const retOpts = (step.returnTo || []).map((n) => { const s = c.snap.steps.find((x) => x.no === n); return `<option value="${n}">${n}. ${esc(L(s && s.name))}</option>`; }).join('');
    const parts = [];
    if (c.step === 1) parts.push(`<button class="btn brand" type="button" data-a="resubmit">${esc(t('resubmit'))}</button>`);
    if (['reply', 'monitor'].includes(step.action)) parts.push(`<button class="btn" type="button" data-a="save">${esc(t('save'))}</button><button class="btn brand" type="button" data-a="submit">${esc(t('submit'))}</button>`);
    if (['review', 'check'].includes(step.action)) parts.push(`${step.action === 'check' && (step.groups || []).length ? `<button class="btn" type="button" data-a="save">${esc(t('save'))}</button>` : ''}<button class="btn ok" type="button" data-a="approve">${esc(t('approve'))}</button>`);
    if (step.action === 'close') parts.push(`<label class="small muted">${esc(t('closeAs'))}</label><select id="res"><option value="improved">${esc(t('res_improved'))}</option><option value="not_improved">${esc(t('res_not_improved'))}</option></select><button class="btn brand" type="button" data-a="close">${esc(t('closeBtn'))}</button>`);
    const ret = retOpts ? `<div class="row"><label class="small muted">${esc(t('returnTo'))}</label><select id="retTo">${retOpts}</select><button class="btn" type="button" data-a="return">${esc(t('returnBtn'))}</button></div>` : '';
    const adminRow = me.isAdmin ? `<div class="row"><label class="small muted">${esc(t('reassignTo'))}</label><select id="rsTo">${Object.entries(CF.users).filter(([, u]) => u.active).map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}</option>`).join('')}</select><button class="btn sm" type="button" data-a="reassign">${esc(t('reassign'))}</button></div>` : '';
    return `<div class="card pad actbox">
      <textarea id="actNote" rows="2" placeholder="${esc(t('note'))}"></textarea>
      <div class="row">${parts.join('')}<span class="spacer"></span><span id="aerr" class="small err-text"></span></div>
      ${ret}
      ${c.step !== 1 ? `<div class="row"><button class="btn sm" type="button" data-a="correction" title="${esc(t('correctionHint'))}">${esc(t('correction'))}</button>${c.initiator === me.email || me.isAdmin ? `<button class="btn sm danger" type="button" data-a="cancel">${esc(t('cancelCase'))}</button>` : ''}</div>` : ''}
      ${adminRow}</div>`;
  }
  function collectVals(main) {
    const vals = { case: {}, m: {} };
    $$('[name*="|"]', main).forEach((el) => {
      const [mid, g, k] = el.name.split('|');
      const box = mid === 'case' ? vals.case : (vals.m[mid] = vals.m[mid] || {});
      (box[g] = box[g] || {})[k] = el.value;
    });
    return vals;
  }
  function bindCaseActions(main, c, step) {
    $$('[data-a]', main).forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.a, note = ($('#actNote', main) || {}).value || '';
      const err = (m) => { const e = $('#aerr', main); if (e) e.textContent = m; else toast(m); };
      if (a === 'cancel' && !confirm(t('cancelAsk', { id: c.id }))) return;
      $$('[data-a]', main).forEach((x) => { x.disabled = true; });
      try {
        const hasFields = $$('[name*="|"]', main).length > 0;
        if (hasFields && ['save', 'submit', 'approve'].includes(a)) await api('c_save', { id: c.id, vals: collectVals(main) });
        if (a === 'save') { toast(t('saved')); viewCase(c.id); return; }
        const p = { id: c.id, act: a, note };
        if (a === 'return') p.to = $('#retTo', main).value;
        if (a === 'close') p.result = $('#res', main).value;
        if (a === 'reassign') p.to = $('#rsTo', main).value;
        const r = await api('c_act', p);
        if (a === 'submit') toast(r.advanced ? t('advanced') : t('submittedPart'));
        viewCase(c.id);
      } catch (e) { err(e.message); $$('[data-a]', main).forEach((x) => { x.disabled = false; }); }
    }));
  }

  // ───────── 設定（唯讀）─────────
  function viewConfig() {
    const cf = CF.conf;
    const rule = (r) => { if (!r) return '—'; if (r.startsWith('unit:')) return `${t('unit')}：${L(cf.units[r.slice(5)]) || r.slice(5)}`; return { initiator: lang === 'en' ? 'Initiator' : '啟案人', initiator_sup: lang === 'en' ? "Initiator's supervisor" : '啟案人的主管', member: lang === 'en' ? 'Member' : '成員本人', member_tl: lang === 'en' ? "Member's TL" : '成員的直屬主管' }[r] || r; };
    const routes = Object.entries(cf.routes).map(([k, r]) => `<div class="card pad"><div class="row"><h2>${esc(L(cf.caseTypes[r.type] && cf.caseTypes[r.type].name))}・${esc(L(r.name))}</h2><span class="chip mono">${esc(k)} v${r.version}</span>${r.active ? '' : '<span class="chip">inactive</span>'}</div>
      <table class="list"><thead><tr><th>${esc(t('stepNo'))}</th><th>${esc(t('stepName'))}</th><th>${esc(t('action'))}</th><th>${esc(t('assignee'))}</th><th>${esc(t('groups'))}</th><th>${esc(t('due'))}</th><th>${esc(t('retTo'))}</th></tr></thead><tbody>
      ${r.steps.map((s) => `<tr><td>${s.no}</td><td>${esc(L(s.name))}</td><td class="mono small">${esc(s.action)}${s.action === 'check' || s.action === 'close' ? ` <span class="chip">${esc(t('sod'))}</span>` : ''}</td><td class="small">${esc(rule(s.assignee))}</td><td class="small">${(s.groups || []).map((g) => esc(L(CF.fields[g].name))).join('、') || '—'}</td><td class="small">${s.due ? esc(t('days', { n: s.due })) : '—'}</td><td class="small">${(s.returnTo || []).join('、') || '—'}</td></tr>`).join('')}</tbody></table></div>`).join('');
    const tags = `<div class="card pad"><h2>L1 / L2</h2>${l2Picker([]).replace(/<input[^>]*>/g, '')}</div>`;
    const us = `<div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('users'))}</th><th>${esc(t('unit'))}</th><th>${esc(t('role'))}</th><th>${esc(t('sup'))}</th></tr></thead><tbody>
      ${Object.entries(CF.users).map(([e, u]) => `<tr><td>${esc(u.name)}<div class="small soft">${esc(e)}</div></td><td class="small">${esc(L(cf.units[u.unit]) || u.unit)}</td><td class="small mono">${esc(u.role)}</td><td class="small">${esc(uName(u.sup) || '—')}</td></tr>`).join('')}</tbody></table></div>`;
    shell('config', `<div class="row"><h1>${esc(t('config'))}</h1>${DB().preview ? `<span class="spacer"></span><button class="btn sm" id="reset" type="button">${esc(t('previewReset'))}</button>` : ''}</div>
      <div class="banner info">${esc(t('configHint'))}</div>${routes}${tags}${us}`);
    if ($('#reset')) $('#reset').onclick = async () => { await api('dev_reset'); CF = await api('cfg'); toast('OK'); viewConfig(); };
  }

  // ───────── 啟動 ─────────
  function start() {
    if (!DB()) return;
    if (DB().error) { authKnown = true; renderLogin(); return; }
    DB().onAuth((u) => { auth = u; authKnown = true; me = null; CF = null; route(); });
  }
  if (window.RRACT_DB) start(); else window.addEventListener('rract-db-ready', start, { once: true });
})();
