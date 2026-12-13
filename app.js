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
      myTurn: '輪到我', me: '我', nMembers: '{a} 人 / {r} 筆 RID', stepOf: '{n} / {m}', casesLead: '你建立、審核、回覆或追蹤的輔導改善案件。',
      searchL: '搜尋', allTypes: '全部類型', allTags: '全部分類', allSrc: '線上＋線下', tab_mine: '我的待辦', tab_open: '全部進行中', tab_done: '已結束',
      stMine: '等我處理', stMineSub: '其中 {n} 張逾期', stLate: '逾期', stLateSub: '超過步驟期限', stOpen: '進行中', stOpenSub: '共 {n} 位成員', stClosed: '本月結案', stClosedSub: '{n} 張已改善',
      role_admin: '管理員', role_staff: 'TW', role_lead: '主管', role_tl: 'TL', role_mgmt: '管理層', role_agent: '專員',
      replyDone: '已完成回覆', yourReply: '待你回覆', waiting: '等待回覆', opened: '{d} 由 {who} 建立', routeLocked: '路徑 v{v} 已鎖定',
      factsSub: '整張單共用', membersSub: '每位成員分開填寫', sbLater: '之後', sbDone: '完成', sbNow: '目前', sbNext: '下一步', dueOn: '期限 {d}', mDone: '{a} / {b} 位成員完成',
      rule_initiator: '啟案人', rule_initiator_sup: '啟案人的主管', rule_member: '成員本人', rule_member_tl: '成員的 TL',
      saveDraft: '儲存草稿', replyHint: '可以先儲存草稿，之後再回來填；按送出後才算完成。', actions: '其他動作', cancelHint: '整張單不再處理，需填原因',
      appSub: 'RR 輔導追蹤平台', signIn: '請使用公司 Google 帳號登入', signInGoogle: '使用 Google 帳號登入', signOut: '登出', loading: '載入中…',
      previewPick: '預覽模式：選一位示範使用者登入', previewReset: '重設示範資料', previewTag: '預覽',
      navTodo: '我的待辦', navCases: '案件', navNew: '建立案件', navAnn: '公告', navDash: 'Dashboard', navConfig: '設定', soon: '下一輪',
      errTitle: '發生錯誤', reLogin: '登入已失效，請重新登入',
      todoEmpty: '目前沒有輪到你處理的案件', cases: '案件', tabOpen: '進行中', tabClosed: '已結束', tabAll: '全部', search: '搜尋單號、標題、成員、RID',
      colCase: '案件', colStep: '目前步驟', colWho: '處理人', colDue: '期限', colMembers: '成員', colStatus: '狀態', empty: '沒有案件',
      overdue: '逾期',
      st_open: '進行中', st_closed: '已結案', st_cancelled: '已撤銷', res_improved: '已改善', res_not_improved: '未改善',
      sev_high: '高', sev_medium: '中', sev_low: '低', src_online: '線上', src_offline: '線下',
      // 建立
      newCase: '建立案件', type: '案件類型', route: '路徑', title: '標題', scenario: '錯誤情境與正確做法', l2: 'L2 錯誤分類', severity: '嚴重度', source: '來源', sopNode: 'SOP 節點',
      members: '成員與 RID', addMember: '＋ 成員', member: '成員', rids: 'RID（一行一筆或用逗號分隔）', pickAgent: '選擇專員', remove: '移除',
      routePreview: '路徑與處理人', previewHint: '選好路徑和成員後，這裡會顯示每一步交給誰', create: '建立', cancel: '取消', created: '已建立 {id}',
      // 詳情
      back: '返回案件', facts: '案件內容', initiator: '啟案人', createdAt: '建立時間', steps: '流程', log: '處理紀錄', yourTurn: '輪到你處理',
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
      myTurn: 'My turn', me: 'Me', nMembers: '{a} agents / {r} RIDs', stepOf: '{n} of {m}', casesLead: 'Coaching and improvement cases you start, review, reply to or follow.',
      searchL: 'Search', allTypes: 'All types', allTags: 'All tags', allSrc: 'Online + Offline', tab_mine: 'My tasks', tab_open: 'All open', tab_done: 'Closed',
      stMine: 'WAITING ON ME', stMineSub: '{n} overdue', stLate: 'OVERDUE', stLateSub: 'Past the step due date', stOpen: 'OPEN', stOpenSub: '{n} members in total', stClosed: 'CLOSED THIS MONTH', stClosedSub: '{n} improved',
      role_admin: 'Admin', role_staff: 'TW', role_lead: 'Lead', role_tl: 'TL', role_mgmt: 'Management', role_agent: 'Agent',
      replyDone: 'Reply complete', yourReply: 'Your reply', waiting: 'Waiting', opened: 'Opened {d} by {who}', routeLocked: 'Route v{v} locked',
      factsSub: 'filled once for the whole case', membersSub: 'each member is filled separately', sbLater: 'LATER', sbDone: 'DONE', sbNow: 'NOW', sbNext: 'NEXT', dueOn: 'due {d}', mDone: '{a} of {b} members done',
      rule_initiator: 'Initiator', rule_initiator_sup: "Initiator's supervisor", rule_member: 'Member', rule_member_tl: "Member's TL",
      saveDraft: 'Save draft', replyHint: 'You can save a draft and come back later. It only counts once you submit.', actions: 'Actions', cancelHint: 'Stop handling this case. A reason is required',
      appSub: 'RR Coaching & Tracking', signIn: 'Sign in with your company Google account', signInGoogle: 'Sign in with Google', signOut: 'Sign out', loading: 'Loading…',
      previewPick: 'Preview: pick a demo user', previewReset: 'Reset demo data', previewTag: 'Preview',
      navTodo: 'My tasks', navCases: 'Cases', navNew: 'New case', navAnn: 'Announcements', navDash: 'Dashboard', navConfig: 'Settings', soon: 'Next round',
      errTitle: 'Something went wrong', reLogin: 'Session expired, please sign in again',
      todoEmpty: 'Nothing is waiting for you', cases: 'Cases', tabOpen: 'Open', tabClosed: 'Finished', tabAll: 'All', search: 'Search ID, title, member, RID',
      colCase: 'Case', colStep: 'Current step', colWho: 'With', colDue: 'Due', colMembers: 'Members', colStatus: 'Status', empty: 'No cases',
      overdue: 'Overdue',
      st_open: 'Open', st_closed: 'Closed', st_cancelled: 'Cancelled', res_improved: 'Improved', res_not_improved: 'Not improved',
      sev_high: 'High', sev_medium: 'Medium', sev_low: 'Low', src_online: 'Online', src_offline: 'Offline',
      newCase: 'New case', type: 'Case type', route: 'Route', title: 'Title', scenario: 'Scenario and correct handling', l2: 'L2 error tags', severity: 'Severity', source: 'Source', sopNode: 'SOP node',
      members: 'Members and RIDs', addMember: '+ Member', member: 'Member', rids: 'RIDs (one per line or comma separated)', pickAgent: 'Choose agent', remove: 'Remove',
      routePreview: 'Route and assignees', previewHint: 'Pick a route and members to see who handles each step', create: 'Create', cancel: 'Cancel', created: '{id} created',
      back: 'Back to cases', facts: 'Case details', initiator: 'Initiator', createdAt: 'Created', steps: 'Workflow', log: 'Activity', yourTurn: 'Your turn',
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
    const nav = `<nav class="nav">${a('cases', '#/cases', t('navCases'))}<span title="${esc(t('soon'))}">${esc(t('navAnn'))}</span><span title="${esc(t('soon'))}">${esc(t('navDash'))}</span>${me.internal ? a('config', '#/config', t('navConfig')) : ''}</nav>`;
    const unit = CF && CF.conf.units[me.unit] ? L(CF.conf.units[me.unit]) : me.unit;
    app().innerHTML = `<header class="top">
        <div class="brandmark">RRACT${DB().preview ? `<span class="pill warn">${esc(t('previewTag'))}</span>` : ''}</div>
        ${nav}
        <div class="right">${langSeg()}<span class="who hide-sm">${esc(me.email)} · ${esc(unit)} · ${esc(t('role_' + me.role))}</span><button class="btn sm ghost" data-signout type="button">${esc(t('signOut'))}</button></div>
      </header><main id="main">${inner}</main>`;
    bindCommon(app());
    return $('#main');
  }
  function showError(e, where) {
    const el = where || $('#main') || app();
    el.innerHTML = `<div class="banner err"><b>${esc(t('errTitle'))}</b><br>${esc(e.message || e)}</div>`;
  }
  const spinBox = () => `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`;
  const isOverdue = (s) => s.status === 'open' && s.due && s.due < Date.now();
  const isMine = (s) => s.status === 'open' && (s.assignees || []).includes(me.email);
  /** 狀態標籤（照原型）：逾期、輪到我、進行中、已改善、未改善、已撤銷 */
  function statusPill(s) {
    if (s.status === 'open') {
      if (isOverdue(s)) return `<span class="pill late">${esc(t('overdue'))}</span>`;
      if (isMine(s)) return `<span class="pill mine">${esc(t('myTurn'))}</span>`;
      return `<span class="pill">${esc(t('st_open'))}</span>`;
    }
    if (s.status === 'closed') return `<span class="pill ${s.result === 'not_improved' ? 'late' : 'done'}">${esc(s.result ? t('res_' + s.result) : t('st_closed'))}</span>`;
    return `<span class="pill">${esc(t('st_' + s.status))}</span>`;
  }
  function dueText(s) {
    if (s.status !== 'open' || !s.due) return '<span class="soft">—</span>';
    return `<span class="${isOverdue(s) ? 'late-text' : ''}">${fmtD(s.due)}</span>`;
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
    if (page === 'new' && me.internal) return viewNew();
    if (page === 'config' && me.internal) return viewConfig();
    return viewCases(page === 'todo' ? 'mine' : '');
  }
  window.addEventListener('hashchange', route);

  // ───────── 案件清單（原型 Main：統計卡、分頁、篩選、表格）─────────
  function caseRows(rows) {
    if (!rows.length) return `<div class="empty-state">${esc(t('empty'))}</div>`;
    return `<table class="t"><thead><tr><th style="width:11%">${esc(t('colCase'))}</th><th style="width:27%">${esc(t('title'))}</th><th style="width:12%">${esc(t('type'))}</th><th style="width:11%">${esc(t('colMembers'))}</th><th style="width:16%">${esc(t('colStep'))}</th><th style="width:11%">${esc(t('colWho'))}</th><th style="width:6%">${esc(t('colDue'))}</th><th style="width:6%">${esc(t('colStatus'))}</th></tr></thead><tbody>
      ${rows.map((s) => {
        const total = (CF.conf.routes[s.route] || { steps: [] }).steps.length || '?';
        const who = s.status !== 'open' ? '<span class="soft">—</span>' : isMine(s) ? esc(t('me')) : s.assigneeNames.map(esc).join('<br>');
        return `<tr class="click" data-case="${esc(s.id)}">
        <td><a href="#/case/${esc(s.id)}" class="cid">${esc(s.id)}</a></td>
        <td><div class="ttl">${esc(s.title)}</div><div class="sub">${(s.l2 || []).map((x) => esc(tagName(x))).join('、') || '—'}</div></td>
        <td>${esc(L(CF.conf.caseTypes[s.type] && CF.conf.caseTypes[s.type].name))}<div class="sub">${esc(t('src_' + s.source))}・${esc(t('sev_' + s.severity))}</div></td>
        <td>${esc(t('nMembers', { a: s.members.length, r: (s.rids || []).length }))}<div class="sub">${s.memberNames.map(esc).join('、')}</div></td>
        <td>${s.status === 'open' ? `${esc(t('stepOf', { n: s.step, m: total }))} · ${esc(L(s.stepName))}` : '<span class="soft">—</span>'}</td>
        <td>${who}</td><td>${dueText(s)}</td><td>${statusPill(s)}</td></tr>`;
      }).join('')}</tbody></table>`;
  }
  function bindRows(box) { $$('[data-case]', box).forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.closest('a')) return; location.hash = '#/case/' + tr.dataset.case; })); }

  async function viewCases(startTab) {
    const cf = CF.conf;
    const main = shell('cases', `<div class="pagehead"><div><h1>${esc(t('cases'))}</h1><p class="lead">${esc(t('casesLead'))}</p></div>
        ${me.internal ? `<a class="btn primary" href="#/new">${esc(t('newCase'))}</a>` : ''}</div>
      <div class="stats4" id="stats">${spinBox()}</div>
      <div class="utabs" id="tabs"></div>
      <div class="filters">
        <label>${esc(t('searchL'))}<input type="search" id="q" placeholder="${esc(t('search'))}"></label>
        <label>${esc(t('type'))}<select id="fType"><option value="">${esc(t('allTypes'))}</option>${Object.entries(cf.caseTypes).map(([k, x]) => `<option value="${esc(k)}">${esc(L(x.name))}</option>`).join('')}</select></label>
        <label>${esc(t('l2'))}<select id="fL2"><option value="">${esc(t('allTags'))}</option>${Object.entries(cf.tags).map(([k, x]) => `<option value="${esc(k)}">${esc(k)} ${esc(L(x))}</option>`).join('')}</select></label>
        <label>${esc(t('source'))}<select id="fSrc"><option value="">${esc(t('allSrc'))}</option><option value="online">${esc(t('src_online'))}</option><option value="offline">${esc(t('src_offline'))}</option></select></label>
      </div>
      <div class="tbox" id="box">${spinBox()}</div>`);
    let rows = [], tab = startTab || 'mine';
    const TABS = { mine: (s) => isMine(s), open: (s) => s.status === 'open', done: (s) => s.status !== 'open' };
    const draw = () => {
      const q = $('#q', main).value.trim().toLowerCase(), ty = $('#fType', main).value, l2 = $('#fL2', main).value, src = $('#fSrc', main).value;
      const n = (k) => rows.filter(TABS[k]).length;
      $('#tabs', main).innerHTML = ['mine', 'open', 'done'].map((k) => `<button type="button" data-tab="${k}" class="${tab === k ? 'on' : ''}">${esc(t('tab_' + k))}${k === 'done' ? '' : ` (${n(k)})`}</button>`).join('');
      $$('#tabs button', main).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; draw(); }));
      const list = rows.filter(TABS[tab]).filter((s) => (!ty || s.type === ty) && (!l2 || (s.l2 || []).includes(l2)) && (!src || s.source === src))
        .filter((s) => !q || [s.id, s.title].concat(s.memberNames, s.members, s.rids || []).join(' ').toLowerCase().includes(q));
      if (tab === 'mine') list.sort((a, b) => (a.due || 9e15) - (b.due || 9e15));
      $('#box', main).innerHTML = tab === 'mine' && !list.length && !q ? `<div class="empty-state">${esc(t('todoEmpty'))}</div>` : caseRows(list);
      bindRows(main);
    };
    ['#q', '#fType', '#fL2', '#fSrc'].forEach((id) => $(id, main).addEventListener('input', draw));
    try {
      rows = await api('c_list');
      const mine = rows.filter(isMine), late = rows.filter(isOverdue), open = rows.filter((s) => s.status === 'open');
      const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
      const closedM = rows.filter((s) => s.status === 'closed' && s.closedAt >= m0.getTime());
      const tile = (k, v, sub, cls) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v ${cls || ''}">${v}</div><div class="s">${esc(sub)}</div></div>`;
      $('#stats', main).innerHTML = tile(t('stMine'), mine.length, t('stMineSub', { n: mine.filter(isOverdue).length }))
        + tile(t('stLate'), late.length, t('stLateSub'), late.length ? 'late-text' : '')
        + tile(t('stOpen'), open.length, t('stOpenSub', { n: open.reduce((a, s) => a + s.members.length, 0) }))
        + tile(t('stClosed'), closedM.length, t('stClosedSub', { n: closedM.filter((s) => s.result === 'improved').length }));
      if (tab === 'mine' && !mine.length && open.length) tab = 'open';
      draw();
    } catch (e) { showError(e, $('#box', main)); }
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
    const replyStep = ['reply', 'monitor'].includes(step.action);
    const editMid = (mid) => myTurn && (replyStep ? (mineAll || d.mine.includes(mid)) && !(c.done || {})[mid] : step.action === 'check' && mineAll);
    const editCase = myTurn && replyStep && mineAll && !(c.done || {}).case;
    // 顯示到目前為止走過的步驟的欄位組
    const shownGroups = uniqGroups(c.snap.steps.filter((s) => s.no <= c.step || !open));
    const stepGroups = new Set(step.groups || []);
    const members = c.members.filter((m) => m.status !== 'removed');
    const memberCount = (k) => members.filter((m) => (c.done || {})[m.id]).length;
    const s0 = Object.assign({}, c, { assignees: (c.assignees || []).map((a) => a.email) });
    const lastReturn = [...d.log].reverse().find((l) => l.act === 'return' || l.act === 'correction');

    const caseVals = c.fields.case || {};
    const caseBlock = shownGroups.map((g) => groupBlock(g, 'case', caseVals[g] || {}, editCase && stepGroups.has(g), 'case')).join('');
    const tagPills = (c.l2 || []).map((x) => `<span class="pill mine">${esc(tagName(x))}</span>`).join('')
      + uniq((c.l2 || []).map((x) => (CF.conf.tags[x] || {}).l1)).map((l1) => `<span class="pill">L1 ${esc(L(CF.conf.l1[l1]))}</span>`).join('');

    const memberCards = members.map((m) => {
      const mv = (c.fields.m || {})[m.id] || {};
      const ed = editMid(m.id);
      const u = CF.users[m.email] || {};
      const done = (c.done || {})[m.id];
      const pill = !open || !replyStep ? '' : done ? `<span class="pill done">${esc(t('replyDone'))}</span>` : ed ? `<span class="pill mine">${esc(t('yourReply'))}</span>` : `<span class="pill">${esc(t('waiting'))}</span>`;
      return `<div class="mcard"><div class="mhead"><div><span class="mname">${esc(u.name || m.email)}</span><span class="sub"> · ${esc(t('sup'))} ${esc(uName(u.sup))}</span></div>${pill}</div>
        <div class="rids">${m.rids.map((r) => `<span class="rid">RID ${esc(r.rid)}</span>`).join('') || '<span class="soft small">—</span>'}</div>
        ${shownGroups.map((g) => groupBlock(g, 'member', mv[g] || {}, ed && stepGroups.has(g), m.id)).join('')}</div>`;
    }).join('');

    main.innerHTML = `<div><a href="#/cases" class="small">${esc(t('back'))}</a>
        <div class="dhead2"><h1>${esc(c.id)} · ${esc(c.title)}</h1>${statusPill(s0)}</div>
        <div class="meta">${esc(L(CF.conf.caseTypes[c.type] && CF.conf.caseTypes[c.type].name))} · ${esc(t('src_' + c.source))} · ${esc(t('severity'))} ${esc(t('sev_' + c.severity))} · ${esc(t('opened', { d: fmtD(c.createdAt), who: uName(c.initiator) }))} · ${esc(t('routeLocked', { v: c.snap.version || 1 }))}${open && c.due ? ` · ${esc(t('colDue'))} <span class="${isOverdue(s0) ? 'late-text' : ''}">${fmtD(c.due)}</span>` : ''}</div></div>
      <section class="box stepbar-wrap">${stepBar(c, d.log, memberCount())}</section>
      <div class="cols">
        <div class="maincol">
          ${myTurn ? yourStep(c, step, lastReturn) : open ? `<div class="waitbox">${esc(t('waitFor', { who: (c.assignees || []).map((a) => uName(a.email)).join('、') }))}</div>` : ''}
          <section class="box"><h2>${esc(t('facts'))} <span class="h-sub">${esc(t('factsSub'))}</span></h2>
            <p class="scen">${esc(c.scenario).replace(/\n/g, '<br>')}</p>
            <div class="pills">${tagPills}</div>
            ${c.sopNode ? `<div class="sub">${esc(t('sopNode'))}：${esc(c.sopNode)}</div>` : ''}
            ${caseBlock ? `<div class="case-fields">${caseBlock}</div>` : ''}</section>
          <section class="msec"><h2>${esc(t('members'))} <span class="h-sub">${esc(t('membersSub'))}</span></h2><form id="ff">${memberCards}</form></section>
        </div>
        <aside class="sidecol">
          ${open ? sideActions(c, step) : ''}
          <section class="box"><h2>${esc(t('log'))}</h2>${logList(d.log)}</section>
        </aside>
      </div>`;
    bindCaseActions(main, c, step);
  }
  function uniqGroups(steps) { const out = []; steps.forEach((s) => (s.groups || []).forEach((g) => { if (!out.includes(g)) out.push(g); })); return out; }
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  /** 橫向流程列（原型）：完成・日期 / 現在・期限 / 下一步 / 之後 */
  function stepBar(c, log, doneN) {
    const open = c.status === 'open';
    const members = c.members.filter((m) => m.status !== 'removed').length;
    const doneAt = (no) => { const l = [...log].reverse().find((x) => x.step === no && ['create', 'approve', 'submit', 'close', 'resubmit'].includes(x.act)); return l ? fmtD(l.at) : ''; };
    return `<div class="stepbar" style="grid-template-columns:repeat(${c.snap.steps.length},minmax(130px,1fr))">${c.snap.steps.map((s) => {
      let cls = 'later', k = t('sbLater'), sub = s.due ? t('days', { n: s.due }) : rulePlain(s.assignee);
      if (!open || s.no < c.step) { cls = 'done'; k = `${t('sbDone')}${doneAt(s.no) ? ' · ' + doneAt(s.no) : ''}`; sub = rulePlain(s.assignee); }
      else if (s.no === c.step) {
        cls = 'now'; k = `${t('sbNow')}${c.due ? ' · ' + t('dueOn', { d: fmtD(c.due) }) : ''}`;
        sub = ['reply', 'monitor'].includes(s.action) && members > 1 ? t('mDone', { a: doneN, b: members }) : (c.assignees || []).map((a) => uName(a.email)).join('、');
      } else if (s.no === c.step + 1) { cls = 'next'; k = t('sbNext'); }
      return `<div class="sb ${cls}"><div class="k">${esc(k)}</div><div class="n">${esc(L(s.name))}</div><div class="s">${esc(sub)}</div></div>`;
    }).join('')}</div>`;
  }
  function rulePlain(r) {
    r = String(r || '');
    if (r.startsWith('unit:')) return L(CF.conf.units[r.slice(5)]) || r.slice(5);
    return t('rule_' + r);
  }
  function logList(log) {
    if (!log.length) return '<div class="soft small">—</div>';
    return `<div class="logl">${[...log].reverse().map((l) => `<div class="li"><div class="t2">${esc(fmtDT(l.at))} · ${esc(t('stepNo'))} ${l.step}</div>
      <div><b>${esc(t('act_' + l.act))}</b> · ${esc(uName(l.by))}${l.actingFor ? `（${esc(t('actingFor', { who: uName(l.actingFor) }))}）` : ''}${l.note ? `：${esc(l.note)}` : ''}</div></div>`).join('')}</div>`;
  }
  /** 輪到我：放在左欄最上面，主要動作都在這裡 */
  function yourStep(c, step, lastReturn) {
    const retOpts = (step.returnTo || []).map((n) => { const s = c.snap.steps.find((x) => x.no === n); return `<option value="${n}">${n}. ${esc(L(s && s.name))}</option>`; }).join('');
    const parts = [];
    if (c.step === 1) parts.push(`<button class="btn primary" type="button" data-a="resubmit">${esc(t('resubmit'))}</button>`);
    if (['reply', 'monitor'].includes(step.action)) parts.push(`<button class="btn" type="button" data-a="save">${esc(t('saveDraft'))}</button><button class="btn primary" type="button" data-a="submit">${esc(t('submit'))}</button>`);
    if (['review', 'check'].includes(step.action)) parts.push(`${(step.groups || []).length ? `<button class="btn" type="button" data-a="save">${esc(t('saveDraft'))}</button>` : ''}<button class="btn primary" type="button" data-a="approve">${esc(t('approve'))}</button>`);
    if (step.action === 'close') parts.push(`<select id="res"><option value="improved">${esc(t('res_improved'))}</option><option value="not_improved">${esc(t('res_not_improved'))}</option></select><button class="btn primary" type="button" data-a="close">${esc(t('closeBtn'))}</button>`);
    return `<section class="box yourstep"><h2>${esc(t('yourTurn'))} <span class="h-sub">${c.step}. ${esc(L(step.name))}</span></h2>
      ${c.step === 1 && lastReturn ? `<div class="banner warn">${esc(t('returnedNote'))}${esc(lastReturn.note)}</div>` : ''}
      ${step.action === 'monitor' ? `<div class="sub">${esc(t('monitorSoon'))}</div>` : ''}
      ${['reply', 'monitor'].includes(step.action) ? `<div class="sub">${esc(t('replyHint'))}</div>` : ''}
      <textarea id="actNote" rows="2" placeholder="${esc(t('note'))}"></textarea>
      <div class="row">${parts.join('')}${retOpts ? `<span class="spacer"></span><select id="retTo">${retOpts}</select><button class="btn" type="button" data-a="return">${esc(t('returnBtn'))}</button>` : ''}</div>
      <div id="aerr" class="small err-text"></div></section>`;
  }
  /** 右欄「動作」：要求更正、改派、撤銷（原型 Actions） */
  function sideActions(c, step) {
    const items = [];
    if (c.step !== 1 && (myAssigned(c) || me.isAdmin)) items.push(`<button class="act" type="button" data-a="correction">${esc(t('correction'))}<div>${esc(t('correctionHint'))}</div></button>`);
    if (me.isAdmin) items.push(`<div class="act"><span>${esc(t('reassign'))}</span><div class="row"><select id="rsTo">${Object.entries(CF.users).filter(([, u]) => u.active).map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}</option>`).join('')}</select><button class="btn sm" type="button" data-a="reassign">${esc(t('reassign'))}</button></div></div>`);
    if (c.initiator === me.email || me.isAdmin) items.push(`<button class="act danger" type="button" data-a="cancel">${esc(t('cancelCase'))}<div>${esc(t('cancelHint'))}</div></button>`);
    if (!items.length) return '';
    return `<section class="box"><h2>${esc(t('actions'))}</h2><textarea id="sideNote" rows="2" placeholder="${esc(t('reasonReq'))}"></textarea><div class="acts">${items.join('')}</div><div id="aerr2" class="small err-text"></div></section>`;
  }
  const myAssigned = (c) => (c.assignees || []).some((a) => a.email === me.email);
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
      const a = b.dataset.a, note = ((b.closest('.sidecol') ? $('#sideNote', main) : $('#actNote', main)) || {}).value || '';
      const err = (m) => { const e = b.closest('.sidecol') ? $('#aerr2', main) : $('#aerr', main); if (e) e.textContent = m; else toast(m); };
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
