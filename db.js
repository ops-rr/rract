/* RRACT — 資料層（直接讀寫 Firestore）
 * 對外提供 window.RRACT_DB = { api(action, payload), signIn(email), signOut(), onAuth(cb), preview, FIELDS }
 * 預覽模式（網址加 ?preview=1）改用瀏覽器記憶體，不連 Firebase；登入畫面可以選要扮演哪位示範使用者。
 * 架構沿用 RRTP V2 的 db.js：畫面只呼叫 api('動作', 資料)，Firestore 的讀寫都在 ACTIONS 裡。
 *
 * 資料放哪裡（2026-12-13）
 *   config/main          案件類型、路徑（含步驟）、L1/L2、單位、設定：一份文件，登入時讀一次
 *   config/users         使用者名單（畫面顯示姓名用）：一份文件，登入時讀一次
 *   users/{email}        每人一份人員文件（單位、角色、主管、在職）：安全規則直接讀它判斷權限，改了立即生效（不用 custom claims）
 *   cases/{id}           單張案件：成員、RID、回覆欄位、路徑快照都在同一份文件（打開一張單只讀 1 次＋紀錄）
 *   cases/{id}/log/{x}   動作紀錄（只新增、不修改）
 *   caseSummaries/{id}   清單用的摘要；viewers 欄位決定誰看得到（BPO 用 array-contains 查自己的）
 *   meta/counters        流水號
 */
const CFG = window.RRACT_CONFIG || {};
const PREVIEW = /[?&]preview=[12](&|$)/.test(location.search);
// preview=2（12/17）：站別測試——只開「測驗成績改善」，每一站都先放好等著處理的單，分享給各站的人自己測
const PV2 = /[?&]preview=2(&|$)/.test(location.search);
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

// ───────── 儲存層：Firestore 或記憶體，介面相同（和 RRTP 一樣） ─────────
async function firestoreStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(CFG.firebase);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (_) { db = F.getFirestore(app); }          // 無痕視窗等不支援本機快取時
  const ref = (path) => F.doc(db, path);
  /** Firestore 的 Timestamp 一律轉成毫秒數字，畫面程式不用處理 */
  const norm = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)])) : v);
  const toOps = (b, ops) => ops.forEach((o) => {
    if (o.op === 'set') b.set(ref(o.path), o.data, o.merge ? { merge: true } : {});
    else if (o.op === 'update') b.update(ref(o.path), o.data);
    else if (o.op === 'del') b.delete(ref(o.path));
    else if (o.op === 'union') b.update(ref(o.path), { [o.field]: F.arrayUnion(o.value) });   // 名單加一個人：兩個人同時按也不會少算
  });
  let drv = null;   // 上傳用的 Google 授權（約 1 小時有效，只留在記憶體）
  return {
    async get(path) { const s = await F.getDoc(ref(path)); return s.exists() ? norm(s.data()) : null; },
    async list(coll) { const s = await F.getDocs(F.collection(db, coll)); return s.docs.map((d) => Object.assign({ id: d.id }, norm(d.data()))); },
    async query(coll, field, op, value, eq) { const s = await F.getDocs(F.query(F.collection(db, coll), F.where(field, op, value), ...Object.entries(eq || {}).map(([k, v]) => F.where(k, '==', v)))); return s.docs.map((d) => Object.assign({ id: d.id }, norm(d.data()))); },
    async batch(ops) { for (let i = 0; i < ops.length; i += 450) { const b = F.writeBatch(db); toOps(b, ops.slice(i, i + 450)); await b.commit(); } },
    deleteField: () => F.deleteField(),
    /** 流水號：用交易保證兩個人同時建單也不會拿到同一個號碼 */
    async nextIds(kind, count) {
      return F.runTransaction(db, async (tx) => {
        const r = ref('meta/counters'), s = await tx.get(r);
        const cur = s.exists() ? Number(s.data()[kind] || 0) : 0;
        tx.set(r, { [kind]: cur + count }, { merge: true });
        return cur + 1;
      });
    },
    auth: {
      signIn: () => { const g = new A.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); return A.signInWithPopup(auth, g); },     // 每次都先選帳號，不會直接用瀏覽器現有的那個
      signOut: () => { drv = null; return A.signOut(auth); },
      /** 上傳到 Google Drive 的授權（drive.file：只能動 RRACT 自己上傳的檔案）；用目前登入的人的身分 */
      driveToken: async () => {
        const u = auth.currentUser; if (!u) fail('請重新登入 / Please sign in again');
        if (drv && drv.uid === u.uid && drv.exp > Date.now()) return drv.token;
        const p = new A.GoogleAuthProvider(); p.addScope(DRIVE_SCOPE); p.setCustomParameters({ login_hint: u.email });
        let r;
        try { r = await A.reauthenticateWithPopup(u, p); } catch (e) {
          if (e.code === 'auth/user-mismatch') fail(`請選登入 RRACT 的帳號（${u.email}） / Choose the account you signed in with (${u.email})`);
          const x = new Error('要先允許 RRACT 上傳檔案 / Allow RRACT to upload files first'); x.needAllow = true; throw x;
        }
        const token = (A.GoogleAuthProvider.credentialFromResult(r) || {}).accessToken || '';
        const info = token ? await (await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + token)).json() : {};
        if (!String(info.scope || '').split(' ').includes(DRIVE_SCOPE)) { const x = new Error('沒有允許上傳檔案，請再按一次並勾選 Google Drive 權限 / Drive access was not granted, please try again'); x.needAllow = true; throw x; }
        drv = { uid: u.uid, token, exp: Date.now() + Math.max(60, Number(info.expires_in || 3600) - 300) * 1000 };
        return token;
      },
      onAuth: (cb) => A.onAuthStateChanged(auth, (u) => cb(u ? { email: String(u.email || '').toLowerCase(), name: u.displayName || '' } : null)),
    },
  };
}

function memoryStore() {
  const KEY = PV2 ? 'rract:preview2-db' : 'rract:preview-db', UKEY = PV2 ? 'rract:preview2-user' : 'rract:preview-user';
  let data = {};
  try { data = JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (_) { /* */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (_) { /* */ } };
  const DEL = { __del: true };
  const setPath = (obj, dotted, v) => {
    const ks = dotted.split('.'); let o = obj;
    ks.slice(0, -1).forEach((k) => { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; });
    if (v === DEL) delete o[ks.at(-1)]; else o[ks.at(-1)] = v;
  };
  const clone = (o) => (o == null ? null : JSON.parse(JSON.stringify(o)));
  const deep = (a, b) => { Object.entries(b).forEach(([k, v]) => { if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deep(a[k], v); else a[k] = v; }); return a; };
  // 和 Firestore 一樣不收 undefined、巢狀陣列（本機預覽就能抓到這類錯誤）
  const noUndef = (v, path) => {
    if (v === undefined) throw new Error('Unsupported field value: undefined (found in document ' + path + ')');
    if (Array.isArray(v) && v.some((x) => Array.isArray(x))) throw new Error('Nested arrays are not supported (found in document ' + path + ')');
    if (v && typeof v === 'object' && v !== DEL) Object.values(v).forEach((x) => noUndef(x, path));
  };
  const apply = (o) => {
    if (o.op === 'union') { const l = data[o.path][o.field] || []; if (!l.includes(o.value)) data[o.path][o.field] = l.concat(o.value); return; }
    if (o.op !== 'del') noUndef(o.data, o.path);
    if (o.op === 'set') data[o.path] = o.merge ? deep(clone(data[o.path] || {}), clone(o.data)) : clone(o.data);
    else if (o.op === 'update') { if (!data[o.path]) throw new Error('No document to update: ' + o.path); Object.entries(o.data).forEach(([k, v]) => setPath(data[o.path], k, v === DEL ? DEL : clone(v))); }
    else if (o.op === 'del') delete data[o.path];
  };
  let user = null; const subs = [];
  try { user = JSON.parse(sessionStorage.getItem(UKEY) || 'null'); } catch (_) { /* */ }
  const setUser = (u) => { user = u; try { sessionStorage.setItem(UKEY, JSON.stringify(u)); } catch (_) { /* */ } subs.forEach((cb) => cb(user)); };
  return {
    async get(path) { return clone(data[path] || null); },
    async list(coll) {
      const pre = coll + '/';
      return Object.keys(data).filter((p) => p.startsWith(pre) && !p.slice(pre.length).includes('/')).map((p) => Object.assign({ id: p.slice(pre.length) }, clone(data[p])));
    },
    async query(coll, field, op, value, eq) {
      return (await this.list(coll)).filter((d) => Object.entries(eq || {}).every(([k, v]) => d[k] === v)).filter((d) => (op === 'array-contains' ? (d[field] || []).includes(value) : op === '==' ? field.split('.').reduce((v, k) => (v || {})[k], d) === value : true));
    },
    async batch(ops) {
      // 和 firestore.rules 一樣：開單的人要是啟案人，開單後不能改啟案人
      if (user) ops.filter((o) => /^cases\/[^/]+$/.test(o.path) && ['set', 'update'].includes(o.op) && 'initiator' in o.data).forEach((o) => { const was = data[o.path]; if (o.data.initiator !== (was ? was.initiator : user.email)) throw Object.assign(new Error('initiator'), { code: 'permission-denied' }); });
      ops.forEach(apply); save();
    },
    deleteField: () => DEL,
    async nextIds(kind, count) { const c = data['meta/counters'] || (data['meta/counters'] = {}); const first = Number(c[kind] || 0) + 1; c[kind] = first + count - 1; save(); return first; },
    auth: {
      // 預覽：登入畫面選一位示範使用者
      signIn: async (email) => setUser({ email: String(email || CFG.OWNER || '').toLowerCase(), name: '' }),
      signOut: async () => setUser(null),
      driveToken: async () => 'preview',
      onAuth: (cb) => { subs.push(cb); cb(user); },
    },
    reset: () => { data = {}; save(); },
    has: (path) => !!data[path],
  };
}

// ───────── 共用 ─────────
const VERSION = 'RRACT-dev-2026-12-31b';
// 2026-12-25d：案件權限照路徑設定（看全部、可以開單），功能權限照功能設定；存 config/perms
// 2026-12-21b：RRTP 按「確認立案」直接開單（12/31 起 RRTP 的 rractcore.js 由這個檔產生：規則改了就用 make.mjs 重產，兩邊一起上傳）；QUIZ_STD 範本第 5、6、8 站改 TW BPO 管理
// 2026-12-13r：公告（編輯、發布、版本、讀後確認題、閱讀狀況、SeaTalk 待發送）
// 2026-12-13q：案件類型分錯誤改善／績效輔導；觀察項目可取消、觀察期與額外條件可調；達標方向；爭議與上訴
// 2026-12-13e：Monitor 觀察項目（6 種類型、多次儲存、TW 唯讀與留言、樣本不足、延長觀察）
// 2026-12-13d：設定頁可以直接改路徑、L1/L2、使用者的 RRACT 欄位（不用 Config Sheet）
// 2026-12-13c：接上正式 Firebase；身分改讀 users/{email}；管理員第一次登入可以初始化設定
// 2026-12-13b：成員記下起單當時的主管（tlAtCreate），Dashboard「錯誤發生在哪組」用它；待辦跟著現任主管
let S = null, ME = null, currentEmail = null, CONF = null, USERS = null;
let PERMS = null;     // config/perms，見「權限」
const now = () => Date.now();
const DAY = 86400e3;
const fail = (msg) => { throw new Error(msg); };
const friendly = (e) => {
  const code = e && e.code ? String(e.code) : '';
  if (/permission-denied/.test(code)) return '沒有權限執行這個動作 / Permission denied';
  if (/unavailable|network/.test(code)) return '連線不穩定，請稍後再試 / Network unavailable';
  if (/popup-closed|cancelled-popup/.test(code)) return '已取消登入 / Sign-in cancelled';
  if (/popup-blocked/.test(code)) return '瀏覽器擋住了登入視窗，請允許彈出視窗 / Allow pop-ups to sign in';
  if (/unauthorized-domain/.test(code)) return '這個網址尚未加入 Firebase 已授權網域 / This domain is not authorized';
  return e && e.message ? e.message : String(e);
};
const uniq = (a) => [...new Set(a.filter(Boolean))];
const logId = () => now() + '-' + Math.random().toString(36).slice(2, 7);

// ───────── 欄位組（寫在程式裡，Spec 4.3）─────────
// lv：case＝整張單填一次；member＝每位成員各填一次。req＝必填（完成率依必填欄位計算，Spec 4.8）
// type：text（多行）、line（單行）、select、date、link
const FIELDS = {
  RCA: { name: { zh: 'RCA 原因分析', en: 'RCA' }, fields: [
    { key: 'cause', lv: 'member', type: 'text', req: true, name: { zh: '實際犯錯原因', en: 'Actual cause' } },
    { key: 'feedback', lv: 'member', type: 'text', req: true, name: { zh: '專員回饋（確認依據）', en: 'Agent feedback (basis)' } },
    { key: 'agree', lv: 'member', type: 'select', req: true, opts: ['agree', 'partly', 'disagree'], name: { zh: '是否同意 QA 判斷', en: 'Agree with QA judgement' } },
  ] },
  ACTION: { name: { zh: '改善措施', en: 'Action plan' }, fields: [
    { key: 'team', lv: 'case', type: 'text', req: true, name: { zh: '團隊措施（不適用請寫理由）', en: 'Team action (or why not applicable)' } },
    { key: 'personal', lv: 'member', type: 'text', req: true, name: { zh: '個人措施', en: 'Personal action' } },
    { key: 'how', lv: 'member', type: 'text', req: false, name: { zh: '具體執行方式', en: 'How it will be done' } },
  ] },
  EXEC: { name: { zh: '執行追蹤', en: 'Execution' }, fields: [
    { key: 'pic', lv: 'member', type: 'line', req: true, name: { zh: 'PIC', en: 'PIC' } },
    { key: 'doneDate', lv: 'member', type: 'date', req: true, name: { zh: '完成日', en: 'Completed on' } },
    { key: 'evidence', lv: 'member', type: 'link', req: true, name: { zh: '完成證據（連結）', en: 'Evidence (link)' } },
  ] },
  VERIFY: { name: { zh: '驗證', en: 'Verification' }, fields: [
    { key: 'kc', lv: 'member', type: 'line', req: true, name: { zh: 'Knowledge Check 結果', en: 'Knowledge Check result' } },
    { key: 'recur', lv: 'member', type: 'select', req: true, opts: ['none', 'recurred'], name: { zh: '同類再犯', en: 'Recurrence' } },
    { key: 'note', lv: 'member', type: 'text', req: false, name: { zh: '驗證備註', en: 'Verification note' } },
  ] },
  // 績效輔導用（沒有 QA 判斷可以同意或不同意）
  PLAN: { name: { zh: '原因與改善計畫', en: 'Cause and plan' }, fields: [
    { key: 'cause', lv: 'member', type: 'text', req: true, name: { zh: '表現不佳的原因', en: 'Cause of the gap' } },
    { key: 'plan', lv: 'member', type: 'text', req: true, name: { zh: '改善計畫', en: 'Improvement plan' } },
  ] },
  // Monitor 第一版先用文字回報；觀察項目（6 種類型）下一輪做（Spec 4.6）
  MONITOR: { name: { zh: '持續追蹤', en: 'Monitor' }, fields: [
    { key: 'update', lv: 'member', type: 'text', req: true, name: { zh: '追蹤結果', en: 'Monitoring result' } },
  ] },
};
const CONTENT_CAUSES = ['rq_handout', 'rq_text', 'rq_trans'];   // 講義、案件文字、翻譯：教材內容的問題
// 測驗成績改善（12/15，照「測驗成績改善追蹤_路線_建議版」）：起案資料在第 1 步填，一次給齊
Object.assign(FIELDS, {
  QINFO: { name: { zh: '測驗未達標資料', en: 'Quiz gap details' }, fields: [
    { key: 'trigger', lv: 'member', type: 'text', req: true, name: { zh: '觸發原因（未達標原因）', en: 'Trigger (why flagged)' } },
    { key: 'recent', lv: 'member', type: 'line', req: true, name: { zh: '近期正確率', en: 'Recent accuracy' } },
    { key: 'q1', lv: 'member', type: 'line', req: false, name: { zh: 'Q1 真實退貨原因正確率', en: 'Q1 real return reason accuracy' } },
    { key: 'q2', lv: 'member', type: 'line', req: false, name: { zh: 'Q2 協議判定正確率', en: 'Q2 agreement accuracy' } },
    { key: 'std', lv: 'member', type: 'line', req: true, name: { zh: '達標標準', en: 'Pass standard' } },
    { key: 'wj', lv: 'member', type: 'line', req: false, name: { zh: '關聯 WJ 案件（選填）', en: 'Related WJ case (optional)' } },
  ] },
  // 12/16：主因是講義、文字、翻譯問題時，要寫清楚位置和哪裡不清楚，並回報 Training（showIf：依主因才出現、才必填）
  QRCA: { name: { zh: 'RCA（測驗）', en: 'RCA (quiz)' }, fields: [
    { key: 'cause', lv: 'member', type: 'select', req: true, opts: ['rq_handout', 'rq_text', 'rq_careless', 'rq_trans', 'rq_rule', 'rq_sys', 'rq_other'], name: { zh: '主因', en: 'Main cause' } },
    { key: 'loc', lv: 'member', type: 'line', req: true, showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '位置（題號、講義頁碼或段落）', en: 'Where (question no., handout page or section)' } },
    { key: 'unclear', lv: 'member', type: 'text', req: true, showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '哪裡不清楚（專員怎麼理解、和正確答案差在哪）', en: 'What is unclear (how the agent read it vs the right answer)' } },
    { key: 'suggest', lv: 'member', type: 'text', req: false, showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '建議怎麼改（選填）', en: 'Suggested fix (optional)' } },
    { key: 'training', lv: 'member', type: 'select', req: true, opts: ['tr_yes'], showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '已回報 Training', en: 'Reported to Training' } },
    { key: 'detail', lv: 'member', type: 'text', req: true, name: { zh: '說明', en: 'Explanation' } },
    { key: 'basis', lv: 'member', type: 'text', req: true, name: { zh: '依據（專員說法、作答紀錄）', en: 'Basis (agent statement, answer record)' } },
  ] },
  QREV: { name: { zh: 'TW 審核確認', en: 'TW review check' }, fields: [
    { key: 'trainingAck', lv: 'member', type: 'select', req: true, opts: ['ack_yes'], showIf: { g: 'QRCA', key: 'cause', in: CONTENT_CAUSES }, name: { zh: '已確認 Training 收到', en: 'Confirmed Training received it' } },
  ] },
  // 12/16：第 2 步就要完成訪談和複習（專員不在用延期），填的是做完的紀錄；完成日＝這一站送出的日期，不另外填
  QPLAN: { name: { zh: '訪談與複習紀錄', en: 'Interview and review record' }, fields: [
    { key: 'topic', lv: 'member', type: 'text', req: true, name: { zh: '複習主題（Q1／Q2 哪些選項）', en: 'Topics (which Q1/Q2 options)' } },
    { key: 'method', lv: 'member', type: 'text', req: true, name: { zh: '方式（重讀講義、案例練習、陪同審件）', en: 'Method (handout, practice, shadowing)' } },
    { key: 'times', lv: 'member', type: 'line', req: true, name: { zh: '次數', en: 'Sessions' } },
    { key: 'pic', lv: 'member', type: 'line', req: true, name: { zh: 'PIC', en: 'PIC' } },
    { key: 'evidence', lv: 'member', type: 'link', req: true, name: { zh: '紀錄連結（訪談、練習紀錄）', en: 'Record link (interview, practice)' } },
  ] },
  DISP: { name: { zh: '專員處置', en: 'Agent disposition' }, fields: [
    { key: 'dtype', lv: 'member', type: 'select', req: true, opts: ['dp_retrain', 'dp_review', 'dp_nesting', 'dp_other'], name: { zh: '處置類型', en: 'Disposition' } },
    { key: 'ddue', lv: 'member', type: 'date', req: true, name: { zh: '完成期限', en: 'Due date' } },
    { key: 'exit', lv: 'member', type: 'text', req: true, name: { zh: '退出條件', en: 'Exit condition' } },
    { key: 'note', lv: 'member', type: 'text', req: false, name: { zh: '補充說明', en: 'Notes' } },
  ] },
  // 平反成立後改成績的紀錄（12/22 畫布版：平反是一般的站）
  APFIX: { name: { zh: '改成績紀錄', en: 'Score fix record' }, fields: [
    { key: 'what', lv: 'member', type: 'text', req: true, name: { zh: '改了什麼', en: 'What was changed' } },
    { key: 'ann', lv: 'member', type: 'link', req: false, name: { zh: '公告連結（選填）', en: 'Announcement link (optional)' } },
  ] },
  DISP_DONE: { name: { zh: '處置完成', en: 'Disposition done' }, fields: [
    { key: 'evidence', lv: 'member', type: 'link', req: true, name: { zh: '處置證據（連結）', en: 'Evidence (link)' } },
    { key: 'doneDate', lv: 'member', type: 'date', req: true, name: { zh: '完成日', en: 'Completed on' } },
    { key: 'note', lv: 'member', type: 'text', req: false, name: { zh: '說明', en: 'Notes' } },
  ] },
});
const OPT_NAME = {
  agree: { zh: '同意', en: 'Agree' }, partly: { zh: '部分同意', en: 'Partly' }, disagree: { zh: '不同意', en: 'Disagree' },
  none: { zh: '未再犯', en: 'None' }, recurred: { zh: '再犯', en: 'Recurred' },
  rq_handout: { zh: '講義說明不清', en: 'Handout unclear' }, rq_text: { zh: '案件文字誤導', en: 'Misleading case text' }, rq_careless: { zh: '專員疏漏', en: 'Agent oversight' },
  rq_trans: { zh: '翻譯問題', en: 'Translation issue' }, rq_rule: { zh: '規則記錯／觀念不熟', en: 'Rule misremembered / concept unclear' }, rq_sys: { zh: '系統資訊不足', en: 'Insufficient system info' }, rq_other: { zh: '其他', en: 'Other' },
  tr_no: { zh: '不適用（主因不是講義、文字或翻譯）', en: 'Not applicable' }, tr_yes: { zh: '已回報 Training', en: 'Reported to Training' }, ack_yes: { zh: '已確認 Training 收到', en: 'Confirmed' },
  dp_retrain: { zh: '複訓', en: 'Retraining' }, dp_review: { zh: '指定案件 100% 覆核', en: '100% review of set case types' }, dp_nesting: { zh: '延長 Nesting', en: 'Extended nesting' }, dp_other: { zh: '其他', en: 'Other' },
};

// ───────── 案件類型：決定建立頁要顯示哪些欄位（12/13）─────────
// kind：item＝事項（12/24）：單子講的是一份文件或一件事（例如 SOP 講義），沒有要改善的專員，由 PIC 負責處理
// kind：error＝錯誤改善（有來源、SOP 節點、L2、RID）；perf＝績效輔導（WJ 過高、產能太低等，沒有特定的錯誤案件）
// show：各欄位是否顯示，可在設定頁調整
const KIND_DEFAULT = { error: { source: true, sopNode: true, l2: true, rids: true }, perf: { source: false, sopNode: false, l2: false, rids: false }, item: { source: false, sopNode: false, l2: false, rids: false } };
const isItem = (c) => (c || {}).kind === 'item';
const typeShow = (ct) => Object.assign({}, KIND_DEFAULT[(ct && ct.kind) || 'error'], (ct && ct.show) || {});

// ───────── 案件清單要顯示什麼（12/26）：每條路徑自己選「標題」「對象」兩欄各兩行 ─────────
// 路徑設定 list：[標題第一行, 標題第二行, 對象第一行, 對象第二行]；''＝不顯示；沒設＝用預設。清單讀最新的路徑設定，不看案件鎖住的那一份
const LIST_F = { title: ['標題', 'Title'], name: ['人名', 'Name'], rid: ['RID', 'RID'], cnt: ['人數／RID 筆數', 'Agents / RIDs'], unit: ['單位', 'Unit'], sup: ['直屬主管', 'Supervisor'], src: ['來源', 'Source'],
  cls: ['分類', 'Category'], doc: ['文件名稱', 'File name'], loc: ['頁碼 · PIC', 'Page · PIC'], route: ['路徑名稱', 'Route'] };
/** 這種案件類型可以選哪些 */
const listOpts = (ct) => { const w = typeShow(ct); return isItem(ct) ? ['title', 'cls', 'doc', 'loc', 'route'] : ['title', 'name'].concat(w.rids ? ['rid', 'cnt'] : [], ['unit', 'sup'], w.source ? ['src'] : [], ['route']); };
/** 預設：QASA 自動開的單標題是系統組的，用 RID 比較好認；人自己寫標題的留著標題 */
const listDef = (r, ct) => (isItem(ct) ? ['title', 'cls', 'doc', 'loc'] : (r || {}).auto === 'qasa' && typeShow(ct).rids ? ['rid', 'name', 'unit', 'sup'] : (r || {}).type === 'QUIZ' ? ['name', 'title', 'unit', 'sup'] : ['title', 'name', 'unit', 'sup']);
const listCfg = (r, ct) => { const d = listDef(r, ct), ok = listOpts(ct), l = (r || {}).list; return Array.isArray(l) && l.length === 4 ? l.map((k, i) => (!k || ok.includes(k) ? k : d[i])) : d; };
/** 一格的文字；s＝案件摘要，us＝使用者，pick＝這條路徑選了哪些 */
function listVal(s, k, us, cf, en, pick) {
  const l = (n) => (n && typeof n === 'object' ? (en ? n.en || n.zh : n.zh || n.en) || '' : String(n || '')), un = (f) => uniq((s.members || []).map(f).filter(Boolean)).join('、');
  const few = (a, zh, e) => (a.length > 2 ? (en ? `${a[0]} +${a.length - 1} ${e}` : `${a[0]} 等 ${a.length} ${zh}`) : a.join('、')), u = (e) => (us || {})[e] || {}, nR = (s.rids || []).length, nM = (s.members || []).length;
  if (k === 'title') {     // 人名已經放在別格，就從標題拿掉（系統組的標題用 · 隔開）
    const p = String(s.title || '').split(' · '), q = p.filter((x) => !(s.memberNames || []).includes(x));
    const v = (pick || []).includes('name') && q.length ? q.join(' · ') : s.title || '';
    return en ? quizEn(v) : v;
  }
  if (k === 'name') return few(s.memberNames || [], '人', 'more');
  if (k === 'rid') return few(s.rids || [], '筆', 'more');
  if (k === 'cnt') return en ? `${nM} agent(s) / ${nR} RID(s)` : `${nM} 人 / ${nR} 筆 RID`;
  if (k === 'unit') return un((e) => l((cf.units || {})[u(e).unit]) || u(e).unit);
  if (k === 'sup') return un((e) => (u(e).sup ? u(u(e).sup).name || u(e).sup : ''));
  if (k === 'src') return s.source ? (en ? { online: 'Online', offline: 'Offline' } : { online: '線上', offline: '線下' })[s.source] || s.source : '';
  if (k === 'cls') { const c = s.cls || {}; return [c.flow, c.scope, c.type].filter(Boolean).join(' · '); }
  if (k === 'doc') return (s.subj || {}).name || '';
  if (k === 'loc') return [(s.subj || {}).loc, s.picName ? 'PIC ' + s.picName : ''].filter(Boolean).join(' · ');
  if (k === 'route') return l(((cf.routes || {})[s.route] || {}).name || s.routeName);
  return '';
}
/** 清單的「標題」「對象」：各回傳要顯示的行（空的不留）；標題整格都空時放標題，才認得出是哪張單 */
function listCells(s, r, us, cf, en) {
  const ct = Object.assign({}, (cf.caseTypes || {})[s.type], s.kind === 'item' ? { kind: 'item' } : {}), p = listCfg(r, ct), v = p.map((k) => listVal(s, k, us, cf, en, p));
  const a = v.slice(0, 2).filter(Boolean), b = v.slice(2).filter(Boolean);
  return [a.length ? a : [(en ? quizEn(s.title) : s.title) || s.id || ''], b];
}

// ───────── Monitor 觀察項目（Spec 4.6）─────────
// 類型寫在程式裡；每條路徑在設定頁選要哪些項目、目標值、起案人可以調整的範圍
// 每筆填寫存在 cases/{id}/mon/{x}（只新增不修改，畫面取最新一筆），完成判斷由下面 monStatus 計算，前端和資料層共用
const MON_TYPES = {
  caselog: { zh: '案件監控', en: 'Case log', unit: { zh: '筆', en: 'cases' } },     // 逐筆登記 RID、正確或 WJ；達到 N 筆
  wjcount: { zh: 'QA 評分的 WJ 次數', en: 'WJ count from QA', unit: { zh: '次', en: 'time(s)' } },   // 12/24：系統從 QASA 帶入，最多幾次算達標
  score: { zh: '測驗成績', en: 'Score', unit: { zh: '%', en: '%' } },               // 12/15：填滿 X 格（每格一次測驗，照實填），達標幾格給結案時判定
  evidence: { zh: '完成證據', en: 'Evidence', unit: { zh: '', en: '' } },           // 有連結或說明
  report: { zh: '定期回報', en: 'Periodic report', unit: { zh: '次', en: 'times' } }, // 回報次數達標
  daily: { zh: '每日指標', en: 'Daily metric', unit: { zh: '', en: '' } },         // N 天中至少 M 天達標（minDays）
  rate: { zh: '比率', en: 'Rate', unit: { zh: '%', en: '%' } },                    // 最新比率達門檻，且樣本數 ≥ minSample
};
// 達標方向：ge＝越高越好（≥ 目標，例如產能、正確率）；le＝越低越好（≤ 目標，例如每天 WJ 筆數、錯誤率）
const passes = (v, it) => (it.dir === 'le' ? v <= it.target : v >= it.target);
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// WJ 次數什麼時候判定：追蹤期（站別的期限，每條路徑自己設）最後一天結束後，不再多等 QA（12/27）
const wjReadyAt = (mon) => day0(mon.endAt - 1) + DAY;
/** 觀察期滿、可以送出的時間 */
const monGate = (mon) => ((mon.items || []).some((it) => it.type === 'wjcount') ? wjReadyAt(mon) : mon.endAt);
/** 一位成員一個項目的狀態：{ met, value, label, wj, missed } */
function monItemStatus(it, entries, mon, t0) {
  const from0 = it.dep || it.needIf ? (mon && mon.roundAt) || 0 : 0;   // 有依賴的項目：延長觀察後要填新的一份
  const es = entries.filter((e) => e.item === it.id && (e.at || 0) >= from0).sort((a, b) => a.at - b.at);
  const last = es.at(-1);
  if (it.type === 'caselog') {
    // rec＝'rid'（12/24）：BPO Support 看過就登記 RID，不判斷對錯；延長觀察後重新登記一輪。hits＝登記過、之後卻被 QA 評為 WJ 的（系統從 QASA 帶入，item '_hit'）
    if (it.rec === 'rid') {
      const ls = mon && mon.roundAt ? es.filter((e) => (e.at || 0) >= mon.roundAt) : es, n = new Set(ls.map((e) => e.rid)).size, all = new Set(es.map((e) => e.rid)), by = {};
      entries.forEach((e) => { if (e.item === '_hit' && (!e.mid || !es.length || e.mid === es[0].mid) && all.has(e.rid)) by[e.rid] = e; });
      return { met: n >= it.target, value: n, wj: 0, hits: Object.values(by).filter((e) => !e.off), label: `${n} / ${it.target}` };
    }
    const wj = es.filter((e) => e.result === 'wj').length;
    return { met: es.length >= it.target, value: es.length, wj, label: `${es.length} / ${it.target}` };
  }
  if (it.type === 'wjcount') {
    // 一筆＝一個 RID 的 QA 評分：date 專員處理案件的日期、result＝ok／wj／void（平反成立，不算）；同一個 RID 以最後一筆為準
    // 只算追蹤期內處理的案件，改善前處理、後來才評到的不算；期滿判定，超過次數可以提早判定；一件都沒抽到＝0 次
    const by = {}; es.forEach((e) => { by[e.rid] = e; });
    const from = mon && mon.roundAt ? dayKey(mon.roundAt + DAY) : mon && mon.startAt ? dayKey(mon.startAt) : '', to = mon && mon.endAt ? dayKey(mon.endAt - 1) : '9999';
    const ls = Object.values(by).filter((e) => e.result !== 'void' && e.date >= from && e.date <= to), rows = ls.filter((e) => e.result === 'wj');
    // sure（12/30）＝等平反確定才算：新的 WJ 單走到第 sure 站，排程才補一筆 sure:true；還沒確定、又會影響結果的先等（pend）
    const wait = it.sure ? rows.filter((e) => !e.sure) : [], over = rows.length - wait.length > it.target, pend = !over && rows.length > it.target, end = !!(mon && mon.endAt) && t0 >= wjReadyAt(mon);
    return { met: over || (end && !pend), ok: end && !over && !pend, over, pend, wait, value: rows.length, sample: ls.length, wj: rows.length, rows, label: `${rows.length}` };
  }
  if (it.type === 'report') return { met: es.length >= it.target, value: es.length, label: `${es.length} / ${it.target}` };
  if (it.type === 'evidence') return { met: !!(last && (last.link || last.note)), value: last ? 1 : 0, label: last ? 'done' : '', links: last ? linksOf(last.links || last.link) : [], note: (last && last.note) || '' };
  if (it.type === 'score') {
    // 12/15：X 格，每格一次測驗；同一格以最後一筆為準（舊資料沒有 slot 當第 1 格）。沒達標也照實填，填滿就能送出，結案時再判定
    const n = it.times || 1, slots = [];
    es.forEach((e) => { const k = Math.min(Math.max(Number(e.slot) || 1, 1), n); slots[k - 1] = e; });
    // 12/16：達標次數夠（need，預設＝原本的格數；延長觀察追加的格子只是多給機會）就算達標，不用每格都過；達標次數夠了剩下的格子也不用再填
    const got = slots.filter(Boolean), pass = got.filter((e) => Number(e.value) >= it.target).length;
    if (it.judge === 'avg') {
      // 12/18：近 N 次平均（延長觀察後從延長那一格開始重新累計，it.from）
      const nn = it.n || 3, from = Math.min(it.from || 0, n), cand = slots.slice(from).filter(Boolean), lastN = cand.slice(-nn);
      const avg = lastN.length ? Math.round((lastN.reduce((a, e) => a + Number(e.value), 0) / lastN.length) * 10) / 10 : null;
      const ok = lastN.length >= nn && avg >= it.target;
      return { met: cand.length >= n - from || ok, ok, need: nn, avg, avgN: lastN.length, value: got.length, pass, slots, label: avg == null ? '' : `${avg}` };
    }
    const label = n > 1 ? `${got.length} / ${n}` : got.length ? `${got[0].value}%` : '';
    if (it.judge === 'each') {
      // 12/21：每次都要達標，有一格沒過也照樣考完 X 次（met＝填滿）；延長觀察後從延長那一格開始重新看（it.from），前一輪沒過的格子不算進新的一輪
      const from = Math.min(it.from || 0, n), passE = slots.slice(from).filter((e) => e && Number(e.value) >= it.target).length, ok = n > from && passE >= n - from;
      return { met: got.length >= n || ok, ok, need: n - from, value: got.length, pass: passE, slots, label };
    }
    const need = Math.min(it.need || n, n), ok = pass >= need;
    return { met: got.length >= n || ok, ok, need, value: got.length, pass, slots, label };
  }
  if (it.type === 'rate') {
    const ok = !!last && passes(Number(last.value), it) && Number(last.sample || 0) >= (it.minSample || 0);
    return { met: ok, value: last ? Number(last.value) : null, sample: last ? Number(last.sample || 0) : 0, label: last ? `${last.value}%（n=${last.sample || 0}）` : '' };
  }
  if (it.type === 'daily') {
    const byDay = {}; es.forEach((e) => { byDay[e.date] = Number(e.value); });   // 同一天以最後一筆為準
    const hit = Object.values(byDay).filter((v) => passes(v, it)).length;
    const missed = [];
    if (mon && mon.startAt) {
      const end = Math.min(t0, mon.endAt || t0) - DAY;   // 今天還沒結束，不算漏填
      for (let x = mon.startAt; x <= end; x += DAY) { const k = dayKey(x); if (!(k in byDay)) missed.push(k); }
    }
    return { met: hit >= (it.minDays || 1), value: hit, missed, label: `${hit} / ${it.minDays || 1}` };
  }
  return { met: false, value: null, label: '' };
}
/**
 * 觀察項目的依賴（12/22）：it.dep = { item: 前面項目的代碼, when: 'ok' 達標時／'miss' 沒達標時, days: 幾天內補完 }；沒有 dep＝一直要填
 * 限制：一個項目只依賴一個項目，而且只能是排在前面的；前面的項目不用填，依賴它的也不用填
 * 需要持續觀察的類型（測驗、每日指標、比率）不能當「有條件才填」的項目，但可以被依賴
 */
const DEP_TYPES = ['caselog', 'evidence', 'report'];
const depOf = (it, items) => (it.dep && it.dep.item ? it.dep : it.needIf === 'miss' ? { item: ((items || []).find((x) => x.type === 'score') || {}).id, when: 'miss', days: 2 } : null);
/**
 * 一位成員的所有項目：{ items: [{ it, st, dep, up, res, skip, wait }], met, metN, ok, okN, total }
 * res＝這個項目的結果：ok 達標、miss 沒達標、skip 不用填、'' 還沒有結果；wait＝要等前面的項目有結果
 * stop（12/30）＝「沒達標時直接往下，不等其他項目」的那一項；有值時這位成員就算填完了（met），但沒有達標（ok 一定是 false）
 * 沒達標什麼時候算：測驗＝考滿次數；其他＝觀察期滿；有依賴的項目沒有「沒達標」，填完才能往下
 */
function monStatus(mon, entries, mid, t0) {
  const t = t0 || Date.now(), all = (mon && mon.items) || [], mine = entries.filter((e) => e.mid === mid), end = !!(mon && mon.endAt && t >= mon.endAt), items = [];
  all.forEach((it) => {
    const x = { it, st: monItemStatus(it, mine, mon, t), dep: depOf(it, all) }, st = x.st;
    if (x.dep) {
      const u = items.find((y) => y.it.id === x.dep.item);
      if (!u && all.some((y) => y.id === x.dep.item)) x.dep = null;      // 設定錯誤（排在後面）：當一直要填
      else if (!u || u.skip) x.skip = true;                              // 前面的項目不用填
      else { x.up = u; if (!u.res) x.wait = true; else if (u.res !== x.dep.when) x.skip = true; }
    }
    x.res = x.skip ? 'skip' : x.wait ? '' : it.type === 'score' ? (st.ok ? 'ok' : st.met ? 'miss' : '') : it.type === 'rate' ? (!end ? '' : st.met ? 'ok' : 'miss') : it.type === 'wjcount' ? (st.ok ? 'ok' : st.met ? 'miss' : '') : st.met ? (st.ok === false ? 'miss' : 'ok') : end && !x.dep ? 'miss' : '';
    items.push(x);
  });
  const req = items.filter((x) => x.it.required !== false && !x.skip);
  // 12/17：metN／met＝填完了沒（能不能送出）；okN／ok＝真的達標了沒（測驗成績要看達標次數，其他項目填完就算）
  const metOf = (x) => !x.wait && x.st.met, okOf = (x) => !x.wait && (x.st.ok != null || x.it.type === 'score' ? !!x.st.ok : x.st.met);
  const stop = items.find((x) => x.it.stop && !x.skip && !x.wait && x.res === 'miss') || null;
  return { items, metN: req.filter(metOf).length, okN: req.filter(okOf).length, ok: !stop && req.every(okOf), total: req.length, met: !!stop || req.every(metOf), stop, left: req.filter((x) => !metOf(x)) };
}
/** 測驗成績還有空格的成員（空格一律不能送出）；已經確定沒達標、直接往下的不用填 */
const scoreBlank = (mon, entries, mid, t0) => { const s = monStatus(mon, entries, mid, t0); return !s.stop && s.items.some((x) => x.it.type === 'score' && !x.st.met); };
/** 只差新的 WJ 平反結果（其他都填完了）：等待期間不算逾期 */
const monHold = (c, ents, t) => { const l = activeMembers(c).map((m) => monStatus(c.monitor, ents, m.id, t)), p = (x) => !!x.st.pend; return l.some((s) => !s.stop && s.items.some(p)) && l.every((s) => s.met || s.left.every(p)); };
/** 追蹤期內新的 WJ，它自己的單 c2 走到哪了：sure 確定是 WJ／void 平反成立／wait 還在平反。沒有單就沒有平反可以等，直接算 */
const wjState = (c2, no) => (!c2 ? 'sure' : c2.result === 'withdrawn' ? 'void' : c2.status !== 'open' || c2.step === no || (c2.been || []).includes(no) || (c2.stepsAt || {})[no] ? 'sure' : 'wait');
/** 條件成立、還沒補的項目（例如沒達標要補的複習證明）：補完才能送出 */
const monOwe = (mon, entries, mid, t0) => { const s = monStatus(mon, entries, mid, t0); return s.stop ? [] : s.items.filter((x) => x.up && !x.skip && !x.wait && !x.st.met); };
/** 依賴條件的說法：有標準的寫達標，補件類的寫填好 */
const depWord = (x) => { const u = x.up.it, miss = x.dep.when === 'miss', f = DEP_TYPES.includes(u.type);
  return { zh: `「${u.name.zh}」${f ? (miss ? '期滿沒填好' : '填好') : miss ? '沒達標' : '達標'}`, en: `"${u.name.en}" ${f ? (miss ? 'not completed in time' : 'completed') : miss ? 'missed the target' : 'met the target'}` }; };
const checkOwe = (c, ents) => { const x = activeMembers(c).flatMap((m) => monOwe(c.monitor, ents, m.id))[0]; if (x) fail(`${depWord(x).zh}，要先補「${x.it.name.zh}」才能送出 / ${depWord(x).en}: add "${x.it.name.en}" before submitting`); };
const checkPend = (c, ents) => { if (activeMembers(c).some((m) => { const s = monStatus(c.monitor, ents, m.id, now()); return !s.stop && s.items.some((x) => x.st.pend); })) fail('追蹤期內有新的 WJ 還在等平反結果，確定後才能送出 / A new WJ is still waiting for its appeal result'); };
/** 觀察期的最後期限：測驗多一天補登；要等期滿才知道沒達標的依賴，再加上補件天數 */
function monBase(mon) {
  const all = mon.items || [], d = (it) => { const x = depOf(it, all), u = x && all.find((y) => y.id === x.item); return u && u.type !== 'score' && x.when === 'miss' ? Number(x.days ?? 2) : 0; };
  return mon.endAt + (all.some((it) => it.type === 'score' || it.type === 'wjcount') ? DAY - 1 : 0) + Math.max(0, ...all.map(d)) * DAY;
}
/**
 * 測驗成績格子沒填滿時的自動展延（12/15）
 * 觀察期滿後，每一天都要有「那天的測驗分數」或「勾選原因（休假／沒排班）」才往後延 1 天，不算逾期；
 * 有一天沒填也沒勾，就停在那一天，過了那天算逾期。今天還沒結束，不用先勾。
 * 回傳 { wait（還有空格且觀察期已過）, ext（已展延天數）, due（目前期限）, todo（還沒說明的日期，含今天）}
 */
const day0 = (ms) => new Date(new Date(ms).setHours(0, 0, 0, 0)).getTime();
function monWait(mon, entries, mid, t0) {
  const sc = ((mon && mon.items) || []).filter((it) => it.type === 'score');
  const es = entries.filter((e) => e.mid === mid);
  const res = { wait: false, ext: 0, due: (mon && mon.endAt) || 0, todo: [] };
  if (!sc.length || !mon.endAt || t0 < mon.endAt) return res;
  if (!scoreBlank(mon, entries, mid, t0)) return res;
  const ok = new Set(es.filter((e) => e.item === '_skip' || sc.some((it) => it.id === e.item)).map((e) => e.date));
  const first = day0(mon.endAt - 1) + DAY, today = day0(t0);
  let d = first;
  while (d < today && ok.has(dayKey(d))) d += DAY;
  for (let x = d; x <= today; x += DAY) if (!ok.has(dayKey(x))) res.todo.push(dayKey(x));
  return Object.assign(res, { wait: true, ext: Math.round((d - first) / DAY), due: d + DAY - 1 });
}
/** 測驗成績全部由系統從 RRTP 帶入（12/21，觀察項目勾「系統帶入」）：人不能填分數、不用勾休假、沒有「無法補齊」按鈕 */
const monAuto = (mon) => { const sc = ((mon && mon.items) || []).filter((it) => it.type === 'score'); return sc.length > 0 && sc.every((it) => it.auto); };
/** 錯誤註記（12/22）：排程從 RRTP 帶入，存在 mon 的 item '_note'；同一場（sid）以最後一筆為準。回傳 null＝還沒帶過 */
const monNotes = (entries, mid, sid) => { const e = sid ? entries.filter((x) => x.item === '_note' && x.mid === mid && x.sid === sid).at(-1) : null; return e ? e.notes || [] : null; };
/** 退回追蹤站（12/23）：觀察期多半已經過了，至少給 2 天補件，不要一退回就逾期 */
const RET_DAYS = 2;
function retMon(c, to) {
  const s = stepOf(c, to);
  if (!s || s.action !== 'monitor' || !c.monitor || c.status !== 'open') return;
  c.monitor.retDue = day0(addDue(now(), RET_DAYS, s)) + DAY - 1;
  c.due = Math.max(c.due || 0, c.monitor.retDue);
}
/** 整張單的期限：等待測驗的成員裡最早的那一天；條件成立要補件時，從有結果那天起再給補件天數 */
function monCaseDue(c, entries, t0) {
  const ms = activeMembers(c), ws = ms.map((m) => monWait(c.monitor, entries, m.id, t0)).filter((w) => w.wait);
  c.monitor.ext = ws.length ? Math.max(...ws.map((w) => w.ext)) : 0;
  if (ws.length) return Math.max(c.monitor.retDue || 0, Math.min(...ws.map((w) => w.due)));
  const owe = ms.flatMap((m) => monOwe(c.monitor, entries, m.id, t0).map((x) => {
    const at = x.up.res === 'miss' && x.up.it.type !== 'score' ? c.monitor.endAt : Math.max(0, ...entries.filter((e) => e.mid === m.id && e.item === x.up.it.id).map((e) => e.at || 0));
    return day0(at) + (Number(x.dep.days ?? 2) + 1) * DAY - 1;
  }));
  return Math.max(monBase(c.monitor), c.monitor.retDue || 0, ...owe);
}

/** 起案時把路徑的觀察項目複製到案件上，目標值可在允許範圍內調整 */
// 12/13：除了目標，觀察期天數、每日指標的「至少幾天達標」、比率的「最少樣本數」也可以在範圍內調整，避免為了數字不同開很多路徑
const clampR = (v, def, min, max) => { let x = v == null || v === '' ? NaN : Number(v); if (!Number.isFinite(x)) x = def;   // 沒填（null）要用預設值，Number(null) 會變成 0
  return min != null && max != null ? Math.min(Math.max(x, min), max) : def; };
const extraKey = (it) => (it.type === 'daily' ? 'minDays' : it.type === 'rate' ? 'minSample' : it.type === 'score' ? 'times' : '');
// required＝這個項目一定要觀察；false＝起案人開單時可以取消（例如路徑有產能和 WJ 兩項，這位專員只需要觀察其中一項）
function monSnapshot(route, targets, extras, days, off) {
  const ms = (route.steps || []).find((s) => s.action === 'monitor');
  const period = clampR(days, (ms && ms.due) || 14, route.monDaysMin, route.monDaysMax);
  const skip = new Set((off || []).filter((id) => (route.monitorItems || []).some((it) => it.id === id && it.required === false)));
  (route.monitorItems || []).forEach((it) => { const d = depOf(it, route.monitorItems); if (d && skip.has(d.item)) skip.add(it.id); });   // 取消觀察的項目，依賴它的也一起取消
  const items = (route.monitorItems || []).filter((it) => !skip.has(it.id)).map((it) => {
    const x = Object.assign({}, it, { required: true, target: clampR((targets || {})[it.id], it.target, it.min, it.max) });
    const k = extraKey(it);
    if (k) x[k] = clampR((extras || {})[it.id], it[k] != null ? it[k] : (k === 'times' ? 1 : 0), it.extraMin, it.extraMax);   // 舊的測驗成績項目沒有 times，當 1 格
    if (it.type === 'daily' && x.minDays > period) fail(`${it.name.zh}：至少達標天數（${x.minDays}）不能超過觀察期（${period} 天） / days to meet exceed the period`);
    return x;
  });
  if (!items.length && (route.monitorItems || []).length) fail('至少要觀察一個項目 / Keep at least one monitor item');
  // autoItems（12/21）：系統帶入的項目代碼，Firestore 規則用它擋人手動寫分數
  return items.length ? { items, days: period, startAt: 0, endAt: 0, small: false, autoItems: items.filter((it) => it.auto).map((it) => it.id) } : null;
}

// ───────── 預覽用的示範資料（路徑、L1/L2 都是草案；正式版放 config/main，由 Config Sheet 同步）─────────
// L1/L2：取自 BPO WJ 改善計畫 v2 的分類（只有前 10 大 L2，其餘 13 項待 QA 提供；L1 04、07 的對應待確認）
function demoConfig() {
  const st = (no, zh, en, action, assignee, groups, due, ret) => ({ no, name: { zh, en }, action, assignee, groups: groups || [], due: due || 0, returnTo: ret || [] });
  return {
    caseTypes: {
      BPO_WJ: { name: { zh: 'BPO WJ', en: 'BPO WJ' }, active: true, kind: 'error', show: KIND_DEFAULT.error },
      TW_COACH: { name: { zh: 'TW 輔導', en: 'TW Coaching' }, active: true, kind: 'error', show: KIND_DEFAULT.error },
      PERF: { name: { zh: '績效輔導', en: 'Performance coaching' }, active: true, kind: 'perf', show: KIND_DEFAULT.perf },
      QUIZ: { name: { zh: '測驗成績改善', en: 'Quiz improvement' }, active: true, kind: 'perf', show: KIND_DEFAULT.perf, split: true },
    },
    routes: {
      WJ_STD: { type: 'BPO_WJ', name: { zh: '標準', en: 'Standard' }, version: 1, active: true,
        disputeDecider: 'unit:TWQA', appealArbiter: '', correctionOwner: 'unit:TWQA', monDaysMin: 10, monDaysMax: 21,
        monitorItems: [
          { id: 'cases', type: 'caselog', name: { zh: '案件監控', en: 'Case monitoring' }, target: 10, min: 8, max: 15, required: true },
          { id: 'kc', type: 'score', name: { zh: 'Knowledge Check', en: 'Knowledge check' }, target: 80, min: null, max: null, required: true },
          { id: 'coach', type: 'evidence', name: { zh: '輔導紀錄', en: 'Coaching evidence' }, target: 1, min: null, max: null, required: true, evidenceReq: true },
        ],
        steps: [
          st(1, '建立', 'Create', 'create', 'initiator'),
          st(2, 'SOP 審核', 'SOP Review', 'review', 'unit:SOP', [], 2, [1]),
          st(3, 'BPO TL 回覆', 'BPO TL Reply', 'reply', 'member_tl', ['RCA'], 3),
          st(4, 'BPO 管理層改善措施', 'BPO Mgmt Action Plan', 'reply', 'unit:BPO_MGMT', ['ACTION', 'EXEC'], 3),
          st(5, 'QA 驗證', 'QA Verification', 'check', 'unit:TWQA', ['VERIFY'], 2, [3, 4]),
          st(6, '持續追蹤', 'Monitor', 'monitor', 'unit:BPO_MGMT', [], 14),
          st(7, 'TW 結案', 'TW Close', 'close', 'initiator', [], 2, [3, 4, 6]),
        ] },
      PERF_STD: { type: 'PERF', name: { zh: '標準', en: 'Standard' }, version: 1, active: true,
        disputeDecider: 'initiator_sup', appealArbiter: '', correctionOwner: '', monDaysMin: 5, monDaysMax: 20,
        monitorItems: [
          { id: 'output', type: 'daily', dir: 'ge', name: { zh: '產能', en: 'Productivity' }, target: 100, min: 80, max: 150, minDays: 8, extraMin: 3, extraMax: 20, required: false },
          { id: 'wj', type: 'daily', dir: 'le', name: { zh: '每日 WJ 筆數', en: 'WJ per day' }, target: 0, min: 0, max: 2, minDays: 8, extraMin: 3, extraMax: 20, required: false },
        ],
        steps: [
          st(1, '建立', 'Create', 'create', 'initiator'),
          st(2, '組長回覆', 'TL Reply', 'reply', 'member_tl', ['PLAN'], 3),
          st(3, '持續追蹤', 'Monitor', 'monitor', 'member_tl', [], 10),
          st(4, '結案', 'Close', 'close', 'initiator', [], 2, [2, 3]),
        ] },
      TW_STD: { type: 'TW_COACH', name: { zh: '標準', en: 'Standard' }, version: 1, active: true,
        disputeDecider: 'initiator_sup', appealArbiter: '', correctionOwner: '', monDaysMin: 7, monDaysMax: 14,
        monitorItems: [
          { id: 'cases', type: 'caselog', name: { zh: '案件監控', en: 'Case monitoring' }, target: 5, min: 3, max: 10, required: true },
          { id: 'report', type: 'report', name: { zh: '每日回報', en: 'Daily report' }, target: 3, min: 2, max: 10, required: true },
        ],
        steps: [
          st(1, '建立', 'Create', 'create', 'initiator'),
          st(2, '專員回覆', 'Agent Reply', 'reply', 'member', ['RCA', 'ACTION'], 3),
          st(3, '組長審核', 'Team Lead Review', 'review', 'member_tl', [], 2, [2]),   // 組長看自己組員的回覆用「審核」；「複核」留給獨立的人（職責分離）
          st(4, '持續追蹤', 'Monitor', 'monitor', 'member_tl', [], 10),
          st(5, '結案', 'Close', 'close', 'initiator', [], 2, [2, 4]),
        ] },
      // 12/22 Chris：WJ 標準路線＋平反旁支（一張單一位專員、一筆 RID）
      WJ_APPEAL: { type: 'BPO_WJ', name: { zh: '標準（含平反）', en: 'Standard (with appeal)' }, version: 1, active: true,
        disputeDecider: '', appealArbiter: '', correctionOwner: '', monDaysMin: 10, monDaysMax: 21, noDispute: true,
        monitorItems: [
          { id: 'cases', type: 'caselog', name: { zh: '案件監控', en: 'Case monitoring' }, target: 10, min: 8, max: 15, required: true },
          { id: 'kc', type: 'score', name: { zh: 'Knowledge Check', en: 'Knowledge check' }, target: 80, min: null, max: null, required: true },
          { id: 'coach', type: 'evidence', name: { zh: '輔導紀錄', en: 'Coaching evidence' }, target: 1, min: null, max: null, required: true, evidenceReq: true },
        ],
        steps: [
          st(1, '建立案件', 'Create', 'create', 'initiator'),
          Object.assign(st(2, 'BPO TL 回覆 RCA', 'BPO TL RCA', 'reply', 'member_tl', ['RCA', 'ACTION'], 3), { appeal: { on: true, decider: 'unit:TWQA', decideDays: 2, correct: 'unit:TWQA', correctDays: 2 } }),
          st(3, 'TW 管理單位審核', 'TW Review', 'review', 'unit:TWQA', [], 2, [2]),
          st(4, '持續追蹤', 'Monitor', 'monitor', 'unit:BPO_MGMT', [], 14),
          st(5, 'WJ 管理單位結案', 'WJ Close', 'close', 'initiator', [], 2),
          Object.assign(st(6, '專員處置指示', 'Disposition order', 'reply', 'initiator', ['DISP'], 2), { branch: 'disp' }),
          Object.assign(st(7, 'TL 回覆處置完成', 'TL confirms disposition', 'reply', 'member_tl', ['DISP_DONE'], 3), { branch: 'disp' }),
          Object.assign(st(8, '確認處置並結案', 'Confirm and close', 'close', 'initiator', [], 1, [7]), { branch: 'disp' }),
        ] },
      // 12/15 草案：測驗成績改善追蹤（BPO、無 RID）；審核單位待確認，天數照 PDF 黃框的初期設定
      QUIZ_STD: { type: 'QUIZ', name: { zh: '標準', en: 'Standard' }, version: 1, active: true,
        disputeDecider: '', appealArbiter: '', correctionOwner: '', monDaysMin: 5, monDaysMax: 14, noDispute: true, noCorrection: true, extendMax: 1, postponeDays: 0,
        monitorItems: [
          { id: 'quiz', type: 'score', name: { zh: '後續每日測驗', en: 'Daily quiz' }, target: 75, min: 70, max: 100, times: 3, extraMin: 2, extraMax: 5, required: true, judge: 'each', auto: true },   // 12/20 Chris：每次都要達標（Kevin 定案版是近 3 次平均 ≥ 75，待對齊）；分數由 RRTP 帶入
        ],
        steps: [
          st(1, '建立測驗改善單', 'Create', 'create', 'initiator', ['QINFO']),
          Object.assign(st(2, 'BPO TL 回覆 RCA 與複習計畫', 'BPO TL RCA & Plan', 'reply', 'member_tl', ['QRCA', 'QPLAN'], 1, [1]), {   // 開錯單可退回啟案人
            postpone: { on: true, max: 2, days: 1, noOnReturn: true, reasons: PP_DEFAULT.map((o) => Object.assign({}, o)) } }),   // Kevin 定案版：最多 2 次、每次 1 天，退回重寫不能延期
          Object.assign(st(3, 'TW 管理單位審核', 'TW Review', 'review', 'unit:TWQA', ['QREV'], 1, [2]), { retReasons: [   // Kevin 12/17 定案版的 6 種退回原因
            ['r_rcamatch', 'RCA 與錯題對不上', 'RCA does not match the wrong answers'], ['r_vague', '專員本人說法不具體', "Agent's own explanation is not specific"],
            ['r_plancause', '計畫方式無法解決原因', 'Plan does not address the cause'], ['r_planinc', '計畫欄位不完整或不合理', 'Plan details incomplete or unreasonable'],
            ['r_material', '教材問題未處理', 'Material issue not addressed'], ['r_other', '其他', 'Other']].map(([k, zh, en]) => ({ k, zh, en })),
            fwdOpts: [{ k: 'f_ok', zh: '通過', en: 'Approved' }, { k: 'f_minor', zh: '通過（有小瑕疵，已在 Remark 提醒）', en: 'Approved with minor issues noted' }] }),
          st(4, '追蹤後續 X 次成績', 'Track next X scores', 'monitor', 'unit:BPO_MGMT', [], 7),
          Object.assign(st(5, 'TW 管理單位結案', 'TW Close', 'close', 'unit:TWBPO', [], 1, [4]), { closeOpts: {   // 12/21 Chris：第 5、6、8 站由 TW BPO 管理處理（啟案人是 RRTP 講師）
            improved: { on: true, zh: '結案（已改善）', en: 'Close (improved)' }, extend: { on: true, zh: '有進步，延長觀察', en: 'Progress, extend tracking', max: 1, days: 7, avgMin: 50, gainMin: 15, base: 'QINFO|recent' },
            dispose: { on: true, zh: '明顯未達標，轉處置', en: 'Not met, refer for action' }, cancel: { on: true, zh: '終止', en: 'Terminate' } } }),
          Object.assign(st(6, '專員處置指示', 'Disposition order', 'reply', 'unit:TWBPO', ['DISP'], 2), { branch: 'disp' }),
          Object.assign(st(7, 'TL 回覆處置完成', 'TL confirms disposition', 'reply', 'member_tl', ['DISP_DONE'], 3), { branch: 'disp' }),
          Object.assign(st(8, '確認處置並結案', 'Confirm and close', 'close', 'unit:TWBPO', [], 1, [7]), { branch: 'disp' }),
        ] },
    },
    l1: {
      '01': { zh: '商品品項、數量及組合', en: 'Items, quantity and bundles' },
      '02': { zh: '雙方協議及補寄', en: 'Agreements and resend' },
      '03': { zh: '真實退貨原因', en: 'Real return reason' },
      '04': { zh: '案件分流（待確認）', en: 'Case routing (TBC)' },
      '05': { zh: '證據效力及判決條件', en: 'Evidence and judgement conditions' },
      '06': { zh: '物流資訊', en: 'Logistics' },
      '07': { zh: '工單資訊（待確認）', en: 'Ticket info (TBC)' },
      '08': { zh: '退款金額計算及執行', en: 'Refund amount' },
    },
    tags: {
      '0101': { l1: '01', zh: '品項、規格及數量比對錯誤', en: 'Item, spec or quantity mismatch', active: true },
      '0102': { l1: '01', zh: '商品組合及促銷條件錯誤', en: 'Bundle or promotion condition error', active: true },
      '0103': { l1: '01', zh: '缺件金額可計算性判斷錯誤', en: 'Missing-item amount calculability error', active: true },
      '0201': { l1: '02', zh: '已成立協議未識別或流程誤用', en: 'Agreement missed or wrong flow', active: true },
      '0202': { l1: '02', zh: '協議適用範圍判斷錯誤', en: 'Agreement scope error', active: true },
      '0203': { l1: '02', zh: '協議成立條件內容判斷錯誤', en: 'Agreement condition error', active: true },
      '0301': { l1: '03', zh: '單一真實退貨原因辨識錯誤', en: 'Real return reason misidentified', active: true },
      '0501': { l1: '05', zh: '證據效力及充分性判斷錯誤', en: 'Evidence validity or sufficiency error', active: true },
      '0602': { l1: '06', zh: '物流貨態與取件跡象錯誤', en: 'Logistics status or pickup sign error', active: true },
      '0801': { l1: '08', zh: '退款金額計算或輸入錯誤', en: 'Refund amount calculation or input error', active: true },
    },
    units: {
      TWQA: { zh: 'TW QA', en: 'TW QA', ext: false }, TWOPS: { zh: 'TW OPS', en: 'TW OPS', ext: false }, SOP: { zh: 'SOP', en: 'SOP', ext: false }, TRAINING: { zh: 'Training', en: 'Training', ext: false },
      BPO: { zh: 'BPO', en: 'BPO', ext: true }, BPO_MGMT: { zh: 'BPO 管理層', en: 'BPO Management', ext: true },
      TWBPO: { zh: 'TW BPO 管理', en: 'TW BPO Manager', ext: false },   // 12/21：示範用代碼，正式站的單位代碼以設定頁為準
    },
    settings: { remindHour: 10, monitorStaleDays: 3 },
    // SeaTalk 群組：這裡只存名稱和代碼；webhook 另存 hooks/seatalk（只有 TW 讀得到）
    seatalkGroups: {
      BPO_ALL: { zh: 'RR BPO · 全體專員', en: 'RR BPO · All agents', lang: 'en' },
      BPO_TL: { zh: 'RR BPO · TL', en: 'RR BPO · Team leads', lang: 'en' },
      TW_OPS: { zh: 'RR TW · OPS', en: 'RR TW · OPS', lang: 'zh' },
    },
  };
}
// 示範使用者：預覽登入畫面依這份名單讓你選身分
function demoUsers() {
  const u = (name, unit, role, sup, lang, extra) => Object.assign({ name, unit, role, sup: sup || '', lang, delegates: [], leave: null, active: true, src: /^BPO/.test(unit) ? 'BPO' : 'TW', ext: /^BPO/.test(unit) }, extra || {});
  return {
    'rr.admin@shopee.com': u('系統管理員', 'SOP', 'admin', '', 'zh'),
    'amy.qa@shopee.com': u('Amy（TW QA）', 'TWQA', 'staff', 'qa.lead@shopee.com', 'zh', { delegates: ['ben.qa@shopee.com'] }),
    'ben.qa@shopee.com': u('Ben（TW QA）', 'TWQA', 'staff', 'qa.lead@shopee.com', 'zh'),
    'qa.lead@shopee.com': u('QA Lead', 'TWQA', 'staff', '', 'zh'),
    'sop.ivy@shopee.com': u('Ivy（SOP）', 'SOP', 'staff', '', 'zh'),
    'tw.bpo@shopee.com': u('Tina（TW BPO 管理）', 'TWBPO', 'staff', '', 'zh'),
    'tw.agent@shopee.com': u('Wei（TW 專員）', 'TWOPS', 'agent', 'qa.lead@shopee.com', 'zh'),
    'rep.wu@shopee.com': u('Wu（TW OPS）', 'TWOPS', 'staff', 'qa.lead@shopee.com', 'zh'),
    'rommel.tl@shopeemobile-external.com': u('Rommel（BPO TL）', 'BPO', 'staff', 'bpo.mgr@shopeemobile-external.com', 'en'),
    'jane.tl@shopeemobile-external.com': u('Jane（BPO TL）', 'BPO', 'staff', 'bpo.mgr@shopeemobile-external.com', 'en'),
    'bpo.mgr@shopeemobile-external.com': u('Mark（BPO Mgmt）', 'BPO_MGMT', 'staff', '', 'en'),
    'agent.a@shopeemobile-external.com': u('Agent A', 'BPO', 'agent', 'rommel.tl@shopeemobile-external.com', 'en'),
    'agent.b@shopeemobile-external.com': u('Agent B', 'BPO', 'agent', 'rommel.tl@shopeemobile-external.com', 'en'),
    'agent.c@shopeemobile-external.com': u('Agent C', 'BPO', 'agent', 'jane.tl@shopeemobile-external.com', 'en'),
  };
}
async function seedPreview() {
  if (!PREVIEW || S.has('config/main')) return;
  const du = demoUsers();
  const demoHook = (k) => 'https://openapi.seatalk.io/webhook/group/DEMO-' + k;
  const dc = demoConfig();
  if (PV2) {   // 站別測試：只留測驗成績改善
    Object.entries(dc.caseTypes).forEach(([k, x]) => { if (k !== 'QUIZ') x.active = false; });
    Object.values(dc.routes).forEach((r) => { if (r.type !== 'QUIZ') r.active = false; });
  }
  await S.batch([{ op: 'set', path: 'config/main', data: dc }, { op: 'set', path: 'config/users', data: { items: du } }, { op: 'set', path: 'hooks/seatalk', data: { groups: Object.fromEntries(Object.keys(demoConfig().seatalkGroups).map((k) => [k, demoHook(k)])) } }]
    .concat(Object.entries(du).map(([e, u]) => ({ op: 'set', path: 'users/' + e, data: u }))));
  CONF = null; USERS = null;
  if (PV2) { await seedStations(); currentEmail = null; ME = null; return; }
  // 幾張不同進度的示範案件
  const A = 'amy.qa@shopee.com';
  const mk = async (as, p) => { currentEmail = as; ME = null; return ACTIONS.c_create(p); };
  const c1 = await mk(A, { type: 'BPO_WJ', route: 'WJ_STD', title: '買多退少未比對退貨數量', scenario: '買家買 5 件退 1 件，專員以整筆金額退款。正確做法：依退貨數量比例退款。', l2: ['0101', '0801'], severity: 'high', source: 'online', sopNode: 'SOP2-14',
    members: [{ email: 'agent.a@shopeemobile-external.com', rids: ['260812345678901'] }, { email: 'agent.c@shopeemobile-external.com', rids: ['260812345678902', '260812345678903'] }] });
  currentEmail = 'sop.ivy@shopee.com'; ME = null; await ACTIONS.c_act({ id: c1.id, act: 'approve', note: 'SOP 已確認判斷正確' });
  const c2 = await mk(A, { type: 'BPO_WJ', route: 'WJ_STD', title: '聊聊已達成退貨協議未識別', scenario: '買賣雙方在聊聊同意退貨退款，專員仍走仲裁。正確做法：依已成立協議處理。', l2: ['0201'], severity: 'medium', source: 'offline', sopNode: 'SOP1-03',
    members: [{ email: 'agent.b@shopeemobile-external.com', rids: ['260812345670001'] }] });
  await mk(A, { type: 'BPO_WJ', route: 'WJ_STD', title: '證據照片不足仍判退款', scenario: '買家只提供外箱照片，專員即判退款。正確做法：要求補充商品照片。', l2: ['0501'], severity: 'low', source: 'online', sopNode: '',
    members: [{ email: 'agent.b@shopeemobile-external.com', rids: ['260812345670077'] }] });
  void c2;
  // 示範公告（提醒性質，發給 BPO 專員）
  currentEmail = A; ME = null;
  const an = await ACTIONS.a_save({ ann: { nature: 'reminder', l2: ['0801'], related: [c1.id], audience: { units: ['BPO'], roles: ['agent'] }, effective: '2026-12-15', due: '2026-12-20',
    title: { zh: '每次判決前都要再確認退款金額', en: 'Double-check the refund amount before every judgement' },
    html: {
      zh: '<p>最近的錯誤判決顯示：BI 算出的退款金額正確，但送出前 DMS 的金額沒有更新。</p><h2>要檢查什麼</h2><p>比對 BI 的最終退款金額和 DMS 的退款金額欄位，兩者必須相同。</p><h2>重點</h2><p>每一筆會改變退款金額的判決，送出前都要比對。金額不同就先更新 DMS；不確定哪個金額正確，先問 Support Agent。</p>',
      en: '<p>Recent wrong judgements show that BI calculated the correct refund amount, but the amount in DMS was not updated before submitting.</p><h2>What to check</h2><p>Compare the final refund amount in BI with the refund amount field in DMS. They must be the same.</p><h2>Key point</h2><p>Do this check for every judgement that changes the refund amount. If the amounts differ, update DMS first. If you are not sure which amount is correct, ask your Support Agent before submitting.</p>',
    },
    atts: [],
    qs: {
      zh: [{ text: 'BI 顯示部分退款 NT$320，送出前 DMS 的退款欄位是 NT$450，你該怎麼做？', opts: ['直接送出，DMS 之後會自動重算', '把 DMS 改成 NT$320 再送出，不確定就先問 Support Agent', '保留 NT$450 保障買家', '取消退貨並轉給 TW'], ans: 1 }],
      en: [{ text: 'BI shows a partial refund of NT$320. When you are about to submit, the DMS refund field shows NT$450. What should you do?', opts: ['Submit. DMS will recalculate the amount later.', 'Update DMS to NT$320 so it matches BI, then submit. Ask your Support Agent if unsure.', 'Keep NT$450 to protect the buyer.', 'Cancel the RR and escalate to TW.'], ans: 1 },
        { text: 'When do you need to do this check?', opts: ['Only for partial refunds over NT$1,000.', 'Before every judgement that changes the refund amount.', 'Only when QA asks for it.', 'Once at the start of each shift.'], ans: 1 }],
    } } });
  await ACTIONS.a_publish({ id: an.id, groups: ['BPO_ALL'] });
  await seedItem();
  currentEmail = null; ME = null;
}

// 預覽用：事項類型的示範路徑（12/24，SOP 講義調整）。正式站不會自動建立
async function seedItem() {
  currentEmail = 'rr.admin@shopee.com'; ME = null;
  const T = (zh, en) => ({ zh, en }), step = (no, zh, en, action, assignee, groups, due, btns, x) => Object.assign({ no, name: T(zh, en), action, assignee, groups, due, dueUnit: due ? 'work' : '', btns, pos: { x: 40 + (no - 1) * 290, y: 160 } }, x || {});
  const btn = (id, kind, zh, en, to, remark) => ({ id, kind, label: T(zh, en), to, remark: remark || 'none' });
  const od = (key, zh, en) => ({ key, lv: 'case', type: 'select', req: true, name: T(zh, en), opts: [{ k: 'it_done', zh: '完成', en: 'Done' }, { k: 'it_na', zh: '不需要', en: 'Not needed' }] });
  await ACTIONS.cfg_type_save({ key: 'SOP', type: { name: T('SOP 講義調整', 'SOP handout change'), active: true, kind: 'item' } });
  await ACTIONS.cfg_route_save({ key: 'SOP_STD', isNew: true, fields: { SOPDO: { name: T('處理進度', 'Progress'), fields: [od('doc', '講義', 'Handout'), od('tool', 'SOP Tool', 'SOP Tool'), od('ann', '公告專員', 'Announcement'),
    { key: 'what', lv: 'case', type: 'text', req: true, name: T('改了什麼', 'What was changed') }] } },
    route: { type: 'SOP', name: T('SOP 講義調整', 'SOP handout change'), active: true, noDispute: true, ends: [{ id: 'e1', out: 'improved', pos: { x: 1220, y: 230 } }, { id: 'e2', out: 'disp', pos: { x: 640, y: 420 } }], monitorItems: [], steps: [
      step(1, '提出問題', 'Submit', 'create', 'initiator', [], 0, [btn('b1', 'fwd', '送出', 'Submit', 2)]),
      step(2, 'PIC 確認', 'PIC confirms', 'review', 'pic', [], 2, [btn('b2', 'fwd', '接手處理', 'Take it', 3), btn('b3', 'oth', '不需要改', 'No change needed', 'e2', 'req')]),
      step(3, 'PIC 處理', 'PIC works on it', 'reply', 'pic', ['SOPDO'], 5, [btn('b4', 'fwd', '處理完成', 'Done', 4)]),
      step(4, '另一人審核', 'Second review', 'check', 'unit:SOP', [], 2, [btn('b5', 'fwd', '審核通過', 'Approve', 'e1'), btn('b6', 'ret', '退回 PIC', 'Return to PIC', 3, 'req')])] } });
  await S.batch([{ op: 'del', path: 'config/perms' }]); PERMS = null;     // 示範資料當成還沒設定過權限，和正式站剛上線時一樣
}

// 站別測試（preview=2）的示範案件：每一站都有等著處理的單，各站的人登入後待辦裡就有東西可以測
async function seedStations() {
  const IVY = 'sop.ivy@shopee.com', ROM = 'rommel.tl@shopeemobile-external.com', JANE = 'jane.tl@shopeemobile-external.com',
    BEN = 'ben.qa@shopee.com', MARK = 'bpo.mgr@shopeemobile-external.com', TWB = 'tw.bpo@shopee.com';
  const AA = 'agent.a@shopeemobile-external.com', AB = 'agent.b@shopeemobile-external.com', AC = 'agent.c@shopeemobile-external.com';
  const as = (e) => { currentEmail = e; ME = null; };
  const today = dayKey(now());
  // 依欄位定義填示範值；有 showIf 的欄位只在條件成立時才填
  const fill = (g, over) => {
    const o = Object.assign({}, over || {});
    FIELDS[g].fields.forEach((f) => {
      if (o[f.key] != null) return;
      if (f.showIf && !f.showIf.g && !(f.showIf.in || []).includes(o[f.showIf.key])) return;
      if (f.showIf && f.showIf.g) return;
      o[f.key] = f.type === 'multi' ? [f.opts[0]] : f.type === 'select' ? f.opts[0] : f.type === 'link' ? 'https://example.com/demo' : f.type === 'date' ? today : '（示範）' + f.name.zh;
    });
    return o;
  };
  const QI = (pct) => ({ QINFO: fill('QINFO', { trigger: `近兩週每日測驗正確率 ${pct}，低於 85%`, recent: pct, q1: pct, q2: '80%', std: '每日測驗 ≥ 85%，連續 3 次' }) });
  const create = async (title, emails, pcts) => {
    as(IVY);
    const r = await ACTIONS.c_create({ type: 'QUIZ', route: 'QUIZ_STD', title, scenario: '每日測驗正確率連續兩週低於 85%，需要訪談、複習並追蹤後續成績。',
      members: emails.map((email) => ({ email })), vals: { m: Object.fromEntries(emails.map((e, i) => [e, QI(pcts[i] || '70%')])) } });
    return r.ids || [r.id];
  };
  const mid = async (id) => (await ACTIONS.c_get({ id })).c.members[0].id;
  const reply = async (id, tl, cause) => {
    as(tl); const m = await mid(id);
    const rca = cause === 'rq_handout'
      ? fill('QRCA', { cause, loc: '講義 p.12「協議成立的條件」', unclear: '講義只寫「雙方同意」，沒說明買家只回「好」算不算同意，專員因此判成協議成立。', suggest: '補一個買家只回「好」的例子', training: 'tr_yes', detail: '專員依講義字面判斷，講義沒有涵蓋這種情況。', basis: '專員訪談：以為買家回「好」就算同意。作答紀錄 12/10 Q2。' })
      : fill('QRCA', { cause: 'rq_careless', detail: '專員作答時沒有看完聊聊紀錄就選答案。', basis: '專員訪談與作答紀錄 12/10、12/11。' });
    await ACTIONS.c_save({ id, vals: { m: { [m]: { QRCA: rca, QPLAN: fill('QPLAN', { topic: 'Q2 協議判定：買家回覆是否構成同意', method: '重讀講義第 3 章、做 10 題案例練習', times: '2', pic: tl === ROM ? 'Rommel' : 'Jane' }) } } } });
    await ACTIONS.c_act({ id, act: 'submit', note: '' });
  };
  const approve = async (id) => { as(BEN); await ACTIONS.c_act({ id, act: 'approve', note: '', outcome: 'f_ok' }); };
  const scores = async (id, vs) => {
    as(MARK); const m = await mid(id);
    await ACTIONS.c_mon_save({ id, entries: vs.map((v, i) => ({ mid: m, item: 'quiz', slot: i + 1, value: v })) });
    await ACTIONS.c_act({ id, act: 'submit', note: '' });
  };
  // 12/22：模擬排程帶入——補上場次代碼和錯誤註記（nts＝每次的註記，null＝講師還沒註記）
  const marks = async (id, vs, nts) => {
    const m = await mid(id), R = { miss: ['漏看案件資訊', 'Missed case info'], logic: ['判斷邏輯錯誤', 'Wrong judgment'], rule: ['SOP 規則不熟', 'Unfamiliar with SOP'] }, QN = ['真實退貨原因判斷', '協議判斷'];
    const base = { mid: m, date: today, by: 'rr-scheduler', src: 'rrtp' }, ops = [];
    vs.forEach((v, i) => {
      const sid = 'X90' + (i + 1);
      ops.push({ op: 'set', path: `cases/${id}/mon/${logId()}`, data: Object.assign({ item: 'quiz', slot: i + 1, value: v, sid, at: now() }, base) });
      if (nts[i]) ops.push({ op: 'set', path: `cases/${id}/mon/${logId()}`, data: Object.assign({ item: '_note', sid, at: now(), notesAt: now(), notes: nts[i].map(([c, q, r, tx]) => ({ c, q, qn: QN[q - 1], r, zh: R[r][0], en: R[r][1], t: tx })) }, base) });
    });
    await S.batch(ops);
  };
  // 第 2 站：BPO TL 回覆（Rommel 2 張同批、Jane 1 張）
  await create('【第 2 站】請回覆 RCA 與訪談複習紀錄', [AA, AB], ['72%', '68%']);
  await create('【第 2 站】請回覆 RCA 與訪談複習紀錄', [AC], ['65%']);
  // 第 3 站：TW 審核（一張一般、一張講義問題要確認 Training 收到）
  const [s3a] = await create('【第 3 站】請審核 BPO 回覆', [AA], ['70%']); await reply(s3a, ROM, 'rq_careless');
  const [s3b] = await create('【第 3 站】請審核 BPO 回覆（講義問題）', [AB], ['66%']); await reply(s3b, ROM, 'rq_handout');
  // 第 4 站：追蹤成績（還沒填）
  const [s4] = await create('【第 4 站】請填追蹤期間的測驗成績', [AA], ['74%']); await reply(s4, ROM, 'rq_careless'); await approve(s4);
  await marks(s4, [50], [[[1, 2, 'rule', '（示範）不熟協議成立的條件'], [2, 1, 'miss', '']]]);
  // 第 5 站：結案（一張全部達標、一張沒達標可延長觀察或轉處置）
  const [s5a] = await create('【第 5 站】請結案（已達標）', [AB], ['69%']); await reply(s5a, ROM, 'rq_careless'); await approve(s5a); await scores(s5a, [90, 88, 92]);
  const [s5b] = await create('【第 5 站】請結案（未達標）', [AC], ['63%']); await reply(s5b, JANE, 'rq_careless'); await approve(s5b); await scores(s5b, [50, 75, 50]);
  await marks(s5b, [50, 75, 50], [[[1, 2, 'logic', '（示範）買家只說再看看，不算同意賣家方案'], [2, 1, 'miss', '（示範）沒看到第二張照片的外箱破損']], [[1, 2, 'logic', '（示範）金額還沒談定就判成達成協議']], null]);
  // 處置分支：第 5、6 站交給 TW BPO 管理（Tina）、第 7 站交給 Jane
  const [s6] = await create('【第 6 站】請填專員處置', [AC], ['60%']); await reply(s6, JANE, 'rq_careless'); await approve(s6); await scores(s6, [62, 70, 75]);
  as(TWB); await ACTIONS.c_act({ id: s6, act: 'dispose', note: '' });
  const [s7] = await create('【第 7 站】請回填處置證據', [AC], ['58%']); await reply(s7, JANE, 'rq_careless'); await approve(s7); await scores(s7, [55, 68, 72]);
  as(TWB); await ACTIONS.c_act({ id: s7, act: 'dispose', note: '' });
  const m7 = await mid(s7);
  await ACTIONS.c_save({ id: s7, vals: { m: { [m7]: { DISP: fill('DISP', { dtype: 'dp_retrain', ddue: dayKey(now() + 7 * 86400000), exit: '再訓後每日測驗連續 3 次 ≥ 85%' }) } } } });
  await ACTIONS.c_act({ id: s7, act: 'submit', note: '' });
}

// 終止原因與結果、標籤的顯示名稱（12/18）：程式裡是預設值，設定頁改過的存在 config/main.termReasons、labels
const TERM_DEFAULT = [
  { k: 't_leave', zh: '專員離職或異動', en: 'Agent resigned or transferred' },
  { k: 't_error', zh: '立案誤判', en: 'Filed in error' },
  { k: 't_other', zh: '其他', en: 'Other' },
];
const LABEL_DEFAULT = {
  res_improved: { zh: '已改善', en: 'Improved' },
  res_disposed: { zh: '已處置', en: 'Action taken' },
  res_cancelled: { zh: '終止', en: 'Terminated' },
  res_not_improved: { zh: '未改善', en: 'Not improved' },
  res_withdrawn: { zh: '平反成立', en: 'Appeal upheld' },
  tag_returned: { zh: '退回重寫', en: 'Returned for rewrite' },
  tag_extended: { zh: '延長觀察中', en: 'In extended tracking' },
  tag_disp: { zh: '處置分支', en: 'Disposition' },
};
const termReasons = (cf) => ((cf && cf.termReasons) || TERM_DEFAULT);
// 可以終止案件的人（12/18）：管理員一律可以；啟案人（預設可以）；勾選的單位
const termWhoOf = (cf) => Object.assign({ initiator: true, units: [] }, (cf && cf.termWho) || {});
// 每站設定（12/18）：延期原因預設（Kevin 定案版）、結案選項預設
const PP_DEFAULT = [
  { k: 'p_leave', zh: '專員休假或請假', en: 'Agent on leave' }, { k: 'p_shift', zh: '排班異動', en: 'Schedule change' },
  { k: 'p_reach', zh: '暫時聯絡不到專員確認', en: 'Agent not reachable for confirmation' }, { k: 'p_sys', zh: '系統或工具問題', en: 'System or tool issue' },
  { k: 'p_other', zh: '其他', en: 'Other' },
];
const NOFILL_DEFAULT = [
  { k: 'n_left', zh: '專員離職或異動', en: 'Agent resigned or transferred' }, { k: 'n_leave', zh: '長期請假或停職', en: 'Long leave or suspension' }, { k: 'n_other', zh: '其他', en: 'Other' },
];
const isOtherOpt = (o) => !!o && (o.zh === '其他' || /^other$/i.test(String(o.en || '').trim()));
/** 結案選項：路徑沒設定時用預設（四個動作固定：已改善、延長觀察、轉處置、終止） */
function closeOptsOf(snap, step) {
  const hasBr = (snap.steps || []).some((x) => x.branch);
  const d = {
    improved: { on: true, zh: '已改善', en: 'Improved' },
    extend: { on: true, zh: '延長觀察', en: 'Extend tracking', max: snap.extendMax != null ? snap.extendMax : null, days: null },
    dispose: { on: hasBr, zh: '未達標，轉處置', en: 'Not met, refer for action' },
    cancel: { on: false, zh: '終止', en: 'Terminate' },
  };
  const o = (step && step.closeOpts) || {};
  Object.keys(d).forEach((k) => { d[k] = Object.assign(d[k], o[k] || {}); });
  if (!hasBr) d.dispose.on = false;
  return d;
}
const labelsOf = (cf) => Object.fromEntries(Object.entries(LABEL_DEFAULT).map(([k, v]) => [k, Object.assign({}, v, ((cf && cf.labels) || {})[k] || {})]));

// ───────── 設定與使用者（登入時各讀一次）─────────
// ───────── 欄位組：程式裡的是預設值，設定頁改過的存在 config/main.fields、optNames，以設定為準（12/16）─────────
const BASE_FIELDS = JSON.parse(JSON.stringify(FIELDS));
const BASE_OPTS = Object.assign({}, OPT_NAME);
function applyFieldConf(cf) {
  Object.keys(FIELDS).forEach((k) => { delete FIELDS[k]; });
  Object.assign(FIELDS, JSON.parse(JSON.stringify(BASE_FIELDS)), JSON.parse(JSON.stringify((cf && cf.fields) || {})));
  Object.keys(FIELDS).forEach((k) => { if (FIELDS[k] && FIELDS[k].deleted) delete FIELDS[k]; });
  Object.keys(OPT_NAME).forEach((k) => { delete OPT_NAME[k]; });
  Object.assign(OPT_NAME, BASE_OPTS, (cf && cf.optNames) || {});
  optSync(FIELDS);
}
/** 選項來源（12/24）：f.optFrom＝「欄位組|欄位」的下拉欄位，選項和停用跟著來源走；來源不在了就沿用最後一次的選項。只會連一層 */
function optSync(fs) {
  Object.values(fs).forEach((g) => (g.fields || []).forEach((f) => {
    if (!f.optFrom) return;
    const [sg, sk] = f.optFrom.split('|'), s = ((fs[sg] || {}).fields || []).find((x) => x.key === sk);
    if (!s || s === f || s.optFrom || !s.opts) return;
    f.opts = s.opts.slice(); if ((s.optOff || []).length) f.optOff = s.optOff.slice(); else delete f.optOff;
  }));
}
async function conf() {
  if (!CONF) { CONF = (await S.get('config/main')) || fail('尚未設定 config/main / Config not found'); applyFieldConf(CONF); Object.keys(CONF.routes || {}).forEach((k) => { CONF.routes[k] = toBtns(CONF.routes[k]); }); }
  return CONF;
}
/** 開單前重讀設定和名單：分頁、側邊欄可能開了很久，不能用打開時記住的舊路徑開單（12/26） */
const fresh = () => { CONF = null; USERS = null; PERMS = null; ME = null; };
async function users() { if (!USERS) USERS = ((await S.get('config/users')) || {}).items || {}; return USERS; }

// ───────── 角色與單位（12/15）─────────
// 角色只分三類：專員、非專員（TL、主管、TW 人員）、管理員；誰處理哪一步看「單位」和「直屬主管」
// 舊資料的 tl / mgmt / staff / lead 一律當「非專員」
const ROLES = ['agent', 'staff', 'admin'];
const roleOf = (r) => (r === 'admin' || r === 'agent' ? r : 'staff');
// 外部單位（BPO）：只看得到跟自己有關的單。單位設定沒有 ext 的舊資料，代碼 BPO 開頭當外部
const extOf = (u) => (u.isExt != null ? u.isExt : u.ext != null ? !!u.ext : /^BPO/.test(u.unit || ''));

// ───────── 權限（12/25）：同一個人在不同路徑可以不一樣 ─────────
// 名單：每條路徑「看全部」see:路徑、「可以開單」open:路徑，再加跟案件無關的功能。每一項是「單位|角色」（* 是不限）或 email，符合一項就算
// 不在「看全部」的人，只看得到 viewers 有自己的單；誰處理哪一站照舊看路徑設定。管理員一律可以；外部（BPO）單位不開放
// config/perms＝{ items 名單, idx／see／ty 反過來的索引 }。索引給 firestore.rules 用：規則不能跑迴圈，只能查「這個單位有哪些權限」
// 還沒存過 config/perms 時照以前的規則（TW 非專員全部可以）；第一次改權限、加單位或加路徑時，會先把當時的內部單位填進去，之後新增的單位和路徑預設都沒有
const FEATS = [
  { k: 'ann_edit', name: { zh: '編輯公告', en: 'Edit announcements' }, desc: { zh: '新增、修改、發布、下架', en: 'Create, edit, publish, unpublish' } },
  { k: 'cfg_view', name: { zh: '看設定頁', en: 'View settings' }, desc: { zh: '只能看，要改還是管理員才可以', en: 'View only; changes need an admin' } },
  { k: 'qa_tag', name: { zh: 'QA 標籤', en: 'QA tags' }, desc: { zh: '選 L1／L2 標籤、組成評語', en: 'Pick L1/L2 tags and build the comment' } },
];
// 選單顯示（12/26）：名單上的人一直看得到這個選單，其他人有相關內容才顯示。只影響選單，不影響權限，所以可以選外部單位；規則用不到
const MENUS = [
  { k: 'menu_cases', name: { zh: '案件', en: 'Cases' }, desc: { zh: '不在名單的人：有路徑權限或相關案件才顯示', en: 'Others: shown when they have route access or a related case' } },
  { k: 'menu_ann', name: { zh: '公告', en: 'Announcements' }, desc: { zh: '不在名單的人：有路徑權限、能編輯公告，或有發給他的公告才顯示', en: 'Others: shown when they have route access, can edit announcements, or have one addressed to them' } },
  { k: 'menu_dash', name: { zh: 'Dashboard', en: 'Dashboard' }, desc: { zh: '不在名單的人：不顯示', en: 'Others: not shown' } },
];
const isMenu = (k) => k.startsWith('menu_');
function menuDefaults(cf) {
  const us = Object.keys(cf.units || {}), ext = us.filter((u) => unitExt(cf, u));
  return { menu_cases: ext.map((u) => u + '|staff'), menu_ann: ext.map((u) => u + '|agent'), menu_dash: us.filter((u) => !unitExt(cf, u) && u !== 'QA_TAG').map((u) => u + '|staff') };
}
const NO_ACCESS = '沒有權限，請聯絡管理員 / You do not have access, please contact the admin';
const permKeys = (cf) => Object.keys(cf.routes || {}).flatMap((k) => ['see:' + k, 'open:' + k]).concat(FEATS.map((f) => f.k), MENUS.map((f) => f.k));
function legacyPerms(cf) {
  const tw = Object.keys(cf.units || {}).filter((u) => !unitExt(cf, u)).map((u) => u + '|staff');
  return Object.fromEntries(permKeys(cf).filter((k) => !isMenu(k)).map((k) => [k, k === 'qa_tag' ? ['TWQA|staff', 'QA_TAG|*'] : tw]));
}
async function perms() {
  if (!PERMS) { const d = await S.get('config/perms'); const cf = await conf(); PERMS = { saved: !!d, items: Object.assign(menuDefaults(cf), (d && d.items) || legacyPerms(cf)) }; }
  return PERMS;
}
/** 這個人符合名單的哪一項；沒有就是空字串 */
function permHit(list, email, u, ext) {     // ext＝外部單位也算（只有選單顯示用）
  const r = roleOf(u.role), n = u.unit || '-';
  if (r === 'admin') return 'admin';
  if (u.active === false || (extOf(u) && !ext)) return '';
  return [email, `${n}|${r}`, `${n}|*`, `*|${r}`, '*|*'].find((x) => (list || []).includes(x)) || '';
}
/** 存整份名單：沒有的路徑拿掉，順便重算索引。整份取代，不用 merge，拿掉的人才會真的不見 */
function permOp(items, cf, by) {
  const keep = {}, idx = {}, see = {}, ty = {}, put = (o, w, v) => { o[w] = o[w] || []; if (!o[w].includes(v)) o[w].push(v); };
  permKeys(cf).forEach((k) => { keep[k] = uniq(items[k] || []); if (!isMenu(k)) keep[k].forEach((w) => {
    put(idx, w, k);
    if (k.startsWith('see:')) put(see, w, k.slice(4));
    if (k.startsWith('open:')) put(ty, w, cf.routes[k.slice(5)].type);     // 能開單的人讀得到同類型的摘要，才能檢查重複（RRTP 立案也靠這個）
  }); });
  return { op: 'set', path: 'config/perms', data: { items: keep, idx, see, ty, by, at: now() } };
}
/** 路徑、單位有變動時，名單要一起存的動作。cf＝改完的設定；edit＝再改名單；force＝還沒存過也要存（新增單位、路徑時，先把現有的固定下來） */
async function permSync(cf, by, edit, force) {
  PERMS = null; const p = await perms();
  if (!p.saved && !force) return [];
  const items = JSON.parse(JSON.stringify(p.items)); if (edit) edit(items);
  return [permOp(items, cf, by)];
}
const unitExt = (cf, code) => { const x = ((cf && cf.units) || {})[code]; return x && x.ext != null ? !!x.ext : /^BPO/.test(code || ''); };

async function whoAmI() {
  if (ME && ME.email === currentEmail) return ME;
  const email = currentEmail;
  if (!email) fail('Not signed in');
  const u = await S.get('users/' + email);
  const isOwner = email === String(CFG.OWNER || '').toLowerCase();
  if ((!u || u.active === false) && !isOwner) fail('你不在 RRACT 使用者名單裡，請聯絡管理員 / You are not on the RRACT user list (' + email + ')');
  const x = u || { name: email, unit: '', role: 'admin', lang: 'zh' };
  const role = isOwner ? 'admin' : roleOf(x.role);
  // 內部＝TW 各單位（看得到全部案件清單）；BPO 只看得到跟自己有關的。users/{email} 的 ext 由管理員存檔時依單位設定寫入（安全規則也看這個）
  // 12/22：專員不管在哪個單位都不算內部，只看得到輪到自己處理的單（安全規則 internal() 也一樣）
  const internal = role === 'admin' || (role !== 'agent' && !(x.ext != null ? x.ext : /^BPO/.test(x.unit || '')));
  ME = { email, isOwner, name: x.name || email, unit: x.unit || '', role, lang: x.lang || 'zh', isAdmin: role === 'admin', internal, version: VERSION };
  // 權限：seeAll＝看得到全部；see、open＝路徑代碼；can＝功能
  const cf = await conf().catch(() => null) || { routes: {}, units: {} }, ps = CONF ? await perms() : { saved: false, items: {} }, w = { unit: ME.unit, role, ext: x.ext, active: true }, hit = (k) => !!permHit(ps.items[k], email, w), rs = Object.keys(cf.routes || {});
  const old = !ps.saved && internal, sop = (cf.sop || {}).type;
  ME.seeAll = ME.isAdmin || old;
  ME.see = rs.filter((k) => ME.seeAll || hit('see:' + k)); ME.open = rs.filter((k) => ME.isAdmin || old || hit('open:' + k));
  ME.can = Object.fromEntries(FEATS.map((f) => [f.k, hit(f.k)]));
  ME.menu = Object.fromEntries(MENUS.map((f) => [f.k, !!permHit(ps.items[f.k], email, w, true)]));
  ME.can.sop_report = !sop ? internal && ME.open.length > 0 : ME.open.some((k) => cf.routes[k].type === sop && cf.routes[k].active);
  return ME;
}
/** 看得到這張單：看全部、跟自己有關，或是可以開這種事項的單（SOP 回報，避免重複回報） */
const canSeeCase = (me, c, cf) => me.seeAll || me.see.includes(c.route) || (c.viewers || []).includes(me.email) || (isItem(c) && openType(me, cf, c.type));
const openType = (me, cf, type) => me.isAdmin || me.open.some((k) => cf.routes[k].type === type);
/** 看得到的案件摘要。一條路徑查一次：資料庫規則要看得懂查詢條件才會放行，不能一次讀全部再過濾 */
async function mySums(me) {
  if (me.seeAll) return S.list('caseSummaries');
  const l = await Promise.all(me.see.map((k) => S.query('caseSummaries', 'route', '==', k)).concat(S.query('caseSummaries', 'viewers', 'array-contains', me.email)));
  return Object.values(Object.fromEntries(l.flat().map((r) => [r.id, r])));
}
/** 檢查重複用：看得到的，加上同類型的全部。沒有開單權限的類型讀不到，直接擋下，不能當成沒有重複 */
async function sumsOf(me, cf, types) {
  if (me.seeAll) return S.list('caseSummaries');
  if (types.some((x) => !openType(me, cf, x))) fail(NO_ACCESS);
  const l = await Promise.all(types.map((x) => S.query('caseSummaries', 'type', '==', x)).concat(mySums(me)));
  return Object.values(Object.fromEntries(l.flat().map((r) => [r.id, r])));
}
const lineTypes = (cf, route) => uniq(ridLine(cf, route).map((k) => cf.routes[k].type));

// ───────── 執行者規則 → 實際的人（Spec 4.4）─────────
// initiator＝啟案人；initiator_sup＝啟案人的主管；member＝成員本人；member_tl＝成員的主管；unit:XXX＝該單位所有人
const onLeave = (u, t) => !!(u && u.leave && u.leave.from && t >= u.leave.from && t <= (u.leave.to || u.leave.from) + DAY - 1);
/** 代理（Spec 3.1）：休假就依序找第一、二、三代理人；都不在找單位主管。avoid＝不能接手的人（成員、成員直屬主管） */
function delegateOf(email, us, avoid, t) {
  const u = us[email];
  if (!u || !onLeave(u, t)) return { email, actingFor: '' };
  for (const d of u.delegates || []) if (us[d] && us[d].active !== false && !onLeave(us[d], t) && !avoid.includes(d)) return { email: d, actingFor: email };
  if (u.sup && !avoid.includes(u.sup)) return { email: u.sup, actingFor: email };
  return { email, actingFor: '' };
}
/**
 * 代理人（12/23）：處理人的代理人隨時可以代為處理，不用等處理人設休假；單還是掛在處理人名下，誰先送出就算完成。
 * 不算代理人：這張單的成員、這一站因職責分離不能處理的人、本來就是處理人的。回傳 [{ email, for（代理誰）, mid }]，存在 c.dlg
 */
function deputiesOf(c, us) {
  const as = c.assignees || [], out = [];
  if (c.status !== 'open') return out;
  const avoid = activeMembers(c).map((m) => m.email).concat(apLive(c) ? conflictSet(c, us).concat([c.initiator, c.ap.by]) : avoidOf(stepOf(c, c.step) || {}, c, us));
  as.forEach((a) => {
    const p = a.actingFor || a.email, mid = a.mid || '';
    ((us[p] || {}).delegates || []).forEach((d) => {
      if (!us[d] || us[d].active === false || avoid.includes(d) || as.some((x) => x.email === d && (!x.mid || x.mid === mid)) || out.some((x) => x.email === d && x.mid === mid)) return;
      out.push({ email: d, for: p, mid });
    });
  });
  // 副 PIC（12/24）：輪到 PIC 的站，副 PIC 隨時可以代為處理
  if (isItem(c) && c.pic2 && us[c.pic2] && us[c.pic2].active !== false && !avoid.includes(c.pic2)) as.filter((a) => (a.actingFor || a.email) === c.pic && a.email !== c.pic2 && !out.some((x) => x.email === c.pic2)).forEach((a) => out.push({ email: c.pic2, for: c.pic, mid: a.mid || '' }));
  return out;
}
function conflictSet(c, us) {
  if (isItem(c)) return uniq([c.pic, c.pic2]);   // 事項的單：PIC、副 PIC 不能審自己改的東西
  const ms = activeMembers(c).map((m) => m.email);
  return uniq(ms.concat(ms.map((e) => (us[e] || {}).sup)));
}
// ───────── 啟案人（12/25）─────────
// 手動開的單是開單的人（email）；排程開的單，路徑的「誰補分類並送出」設成單位時，啟案人就是那個單位（'unit:TWQA'），原評分 QA 另外留在 c.src.qa
const iniUnit = (c) => (String(c.initiator || '').startsWith('unit:') ? c.initiator.slice(5) : '');
/** 這個人是不是啟案人：本人，或啟案人是他的單位 */
const isIni = (c, u) => !!u && (iniUnit(c) ? iniUnit(c) === u.unit : c.initiator === u.email);
const iniName = (c, us) => (iniUnit(c) ? (((CONF && CONF.units) || {})[iniUnit(c)] || {}).zh || iniUnit(c) : (us[c.initiator] || {}).name || c.initiator);
const sodOf = (step) => (step.sod != null ? step.sod : ['check', 'close'].includes(step.action) ? 'member' : '');
/** 回傳 [{ email, actingFor, mid }]；mid＝負責哪位成員（member、member_tl 才有） */
/** 規則 → 目前符合的人（還沒看休假、職責分離） */
function ruleRaw(rule, c, us) {
  rule = String(rule || '');
  if (rule === 'initiator') return iniUnit(c) ? ruleRaw(c.initiator, c, us) : [{ email: c.initiator }];
  if (rule === 'initiator_sup') return uniq(ruleRaw('initiator', c, us).map((x) => (us[x.email] || {}).sup)).map((e) => ({ email: e }));
  if (rule === 'pic') return [{ email: c.pic }];
  if (rule === 'member') return activeMembers(c).map((m) => ({ email: m.email, mid: m.id }));
  if (rule === 'member_tl') return activeMembers(c).map((m) => ({ email: (us[m.email] || {}).sup, mid: m.id }));
  if (rule === 'tl_sup') return activeMembers(c).map((m) => ({ email: (us[(us[m.email] || {}).sup] || {}).sup, mid: m.id }));   // 只給關注人用
  if (rule.startsWith('unit:')) return Object.entries(us).filter(([, u]) => u.unit === rule.slice(5) && u.active !== false).map(([e]) => ({ email: e }));
  return [];
}
/** 退回第 1 站時由誰處理：啟案人；自動立案設成「單位」的，單位裡的人都可以（12/24）。啟案人開單後不能改（firestore.rules） */
function step1Who(c, us) {
  const by = (c.snap || {}).autoBy || '';
  if (c.src && c.src.from === 'qasa' && by.startsWith('unit:')) { const l = ruleRaw(by, c, us); if (l.length) return l.map((x) => ({ email: x.email, actingFor: '', mid: '' })); }
  return ruleRaw('initiator', c, us).map((x) => ({ email: x.email, actingFor: '', mid: '' }));
}
/** 這一站因為職責分離不能處理的人：member＝成員和成員的主管；init＝再加上啟案人（啟案人是單位時不擋人）；appeal＝再加上把單送來這站的人 */
function avoidOf(step, c, us) {
  const sod = sodOf(step);
  return sod ? conflictSet(c, us).concat(sod === 'member' ? [] : [c.initiator], sod === 'appeal' ? [c.from] : []).filter(Boolean) : [];
}
function resolveStep(step, c, us, t) {
  const rule = String(step.assignee || ''), avoid = avoidOf(step, c, us);
  let raw = ruleRaw(rule, c, us);
  raw = raw.filter((r) => r.email);
  const out = [];
  raw.forEach((r) => {
    const d = delegateOf(r.email, us, avoid, t);
    if (avoid.includes(d.email)) return;          // 單位規則：衝突的人跳過，剩下的人接手
    out.push(Object.assign({ mid: r.mid || '' }, d));
  });
  if (!out.length) {
    // 12/18：直接寫出找不到人的實際原因
    const nm = (e) => ((us[e] || {}).name) || e;
    const why = [], whyEn = [];
    if (rule === 'initiator_sup') {
      if (!raw.length) { why.push(`啟案人 ${iniName(c, us)} 沒有設定直屬主管`); whyEn.push(`initiator ${iniName(c, us)} has no supervisor`); }
    } else if (rule === 'member' || rule === 'member_tl') {
      if (!activeMembers(c).length) { why.push('還沒有加入成員'); whyEn.push('no members yet'); }
      if (rule === 'member_tl') activeMembers(c).forEach((m) => {
        const sup = (us[m.email] || {}).sup;
        if (!sup) { why.push(`${nm(m.email)} 沒有設定直屬主管`); whyEn.push(`${nm(m.email)} has no supervisor`); }
        else if (!us[sup] || us[sup].active === false) { why.push(`${nm(m.email)} 的直屬主管 ${sup} 不在名單或已停用`); whyEn.push(`supervisor ${sup} of ${nm(m.email)} is not in the list or inactive`); }
      });
    } else if (rule === 'pic' && !c.pic) { why.push('還沒有指定 PIC'); whyEn.push('no PIC chosen');
    } else if (rule.startsWith('unit:')) {
      const code = rule.slice(5), un = ((CONF && CONF.units) || {})[code] || {};
      if (!raw.length) { why.push(`執行人是「${un.zh || code}」單位，但這個單位目前沒有在職的人`); whyEn.push(`unit "${un.en || code}" has no active people`); }
    }
    if (!why.length && raw.length) { why.push(isItem(c) ? '可以處理的人只有 PIC 自己，要由另一個人審核（職責分離）' : sodOf(step) === 'appeal' ? '可以處理的人都是啟案人、送單的人、成員或成員的直屬主管（職責分離），這個單位要再加一個人' : sodOf(step) === 'init' ? '可以處理的人都是啟案人、成員或成員的直屬主管（職責分離），這個單位要再加一個人' : '可以處理的人都是成員或成員的直屬主管（職責分離）'); whyEn.push('everyone eligible is excluded by separation of duties'); }
    if (!why.length) { why.push('執行人沒有設定'); whyEn.push('no assignee rule'); }
    fail(`第 ${step.no} 站「${step.name.zh}」找不到處理的人：${why.join('；')} / Step ${step.no} "${step.name.en}": ${whyEn.join('; ')}`);
  }
  return out;
}
const activeMembers = (c) => (c.members || []).filter((m) => m.status !== 'removed');
const stepOf = (c, no) => c.snap.steps.find((s) => s.no === no);

// ───────── 平反（12/22）─────────
// 每一站自己的設定（steps[].appeal）：哪個「回覆」站勾了，那一站的處理人就可以改成「提出平反」；單子停在那一站，換成審核人處理
//   appeal = { on, decider, decideDays, correct, correctDays }；correct 空白＝不用改成績，成立就直接撤案
//   c.ap = { st, reason, link, by, at, decNote, decBy, decAt, corNote, ann, corBy, corAt }
//   st：open 審核中 → rejected 駁回（回到那一站照常填寫）／ fix 成立、待改成績 → done 撤案。一張單只能提一次
// 沒有任何一站開 appeal 的路徑（例如測驗成績改善）完全不會走到這裡
/** 12-22b 把平反存在路徑上、固定第 2 站：讀進來時搬到第 2 站的設定 */
function apNorm(r) {
  if (!r || !r.appeal) return r;
  const s = (r.steps || [])[1];
  if (r.appeal.on && s && !r.steps.some((x) => x.appeal && x.appeal.on)) s.appeal = Object.assign({}, r.appeal);
  delete r.appeal;
  return r;
}
/** 這條路徑（或案件的路徑快照）開平反的那一站：{ no, decider, … }，沒開就是 null */
function apCfg(r) {
  const i = ((r && r.steps) || []).findIndex((s) => s.appeal && s.appeal.on && s.action === 'reply' && !s.branch);
  return i < 0 ? null : Object.assign({}, r.steps[i].appeal, { no: i + 1 });
}
/** 路徑用到的執行者規則（步驟、爭議、平反），查單位有沒有被用到 */
const routeRules = (r) => (r.steps || []).flatMap((s) => [s.assignee].concat(s.appeal && s.appeal.on ? [s.appeal.decider, s.appeal.correct] : []))
  .concat([r.disputeDecider, r.appealArbiter, r.correctionOwner], r.appeal && r.appeal.on ? [r.appeal.decider, r.appeal.correct] : []).filter(Boolean);
const apLive = (c) => c.status === 'open' && !!c.ap && ['open', 'fix'].includes(c.ap.st);
/** 還能不能提平反：正在開平反的那一站、沒提過、這一站也還沒送出過（送出後又被退回重寫，代表已經回覆過） */
const apCan = (c) => { const a = c.status === 'open' && !c.ap && !c.apPast ? apCfg(c.snap) : null; return !!a && c.step === a.no && !(c.retN || {})[a.no]; };
const AP_NAME = { open: { zh: '平反審核', en: 'Appeal review' }, fix: { zh: '平反成立，待改成績', en: 'Appeal upheld, score to be fixed' } };
/** 換成平反的處理人和期限 */
function apAssign(c, rule, days, us, what, not) {
  const list = resolveRole(rule, c, us, what).filter((e) => e !== not);   // 提出的人不能審自己的平反
  if (!list.length) fail(`找不到可以${what}的人（不能是提出的人自己） / No eligible reviewer other than the person appealing`);
  c.assignees = list.map((e) => ({ email: e, actingFor: '', mid: '' }));
  c.stepAt = now(); c.done = {}; c.due = days ? now() + days * DAY : 0;
}
/** 開了平反的路徑不問「是否同意 QA 判斷」：選回覆 RCA 就是接受 */
const fieldOff = (snap, g, f) => !!f.off || (g === 'RCA' && f.key === 'agree' && !!(snap && (snap.noAgree || apCfg(snap))));

// ───────── 按鈕流程（12/22 畫布版）─────────
// 每一站自己的按鈕（steps[].btns），按了就照按鈕的 to 走：
//   btn = { id, kind: fwd 藍框送出／ret 紅框退回／oth 橘框其他, label, to（站號，或結束點代碼 e1、e2…）, remark: none／opt／req, opts（送出的結果選項）, reasons（原因選項）,
//           max（一張單最多按幾次）, cond: allMet／extend／first, thr（extend 的門檻）, days（回到追蹤時延幾天）, link, auto（系統自動按）, noRewrite（不算退回重寫）, remarkLabel }
//   route.ends = [{ id, out: improved／notimp／disp／cancel／withdraw, pos }]
// 案件上：c.bN＝每顆按鈕按過幾次、c.sent＝哪幾站送出過、c.from＝把單送來這站的人、c.last＝上一個動作（案件頁顯示）、c.pend＝分開送出時第一位選的按鈕
// 換版前開的單（snap 沒有 btns）照原本的程式走，不轉換
const isBtn = (snap) => !!(snap && (snap.steps || []).some((s) => s.btns));
const END_RESULT = { improved: 'improved', notimp: 'not_improved', disp: 'disposed', withdraw: 'withdrawn', cancel: '' };
const endOf = (snap, to) => (snap.ends || []).find((e) => e.id === to);
const isStep = (to) => typeof to === 'number';
const fwdBtn = (s) => { const l = (s.btns || []).filter((b) => b.kind === 'fwd'); return l.find((b) => b.cond !== 'allMet' || !b.auto) || l[0]; };
/** 主線：從開單沿著每站第一顆送出按鈕走，回傳站號 */
function mainLine(snap, from) {
  const out = [], st = snap.steps || [];
  if (!isBtn(snap)) return st.filter((s) => !s.branch && s.no >= (from || 1)).map((s) => s.no);
  let s = st.find((x) => x.no === (from || 1));
  while (s && !out.includes(s.no)) { out.push(s.no); const b = fwdBtn(s); s = b && isStep(b.to) ? st.find((x) => x.no === b.to) : null; }
  return out;
}
/** 舊格式路徑 → 按鈕。去向和限制跟原本的程式一樣（處置分支、結案選項、平反都變成按鈕和一般的站） */
function toBtns(r0) {
  if (!r0 || isBtn(r0)) return r0;
  const r = apNorm(JSON.parse(JSON.stringify(r0))), old = r.steps || [], ap = apCfg(r), br = old.filter((s) => s.branch), ms = old.find((s) => s.action === 'monitor' && !s.branch);
  const ends = [], E = (out) => { let e = ends.find((x) => x.out === out); if (!e) { e = { id: 'e' + (ends.length + 1), out }; ends.push(e); } return e.id; };
  const T = (zh, en) => ({ zh, en });
  const steps = old.map((s) => {
    const L = old.filter((x) => !!x.branch === !!s.branch), nx = L[L.indexOf(s) + 1], btns = [];
    const add = (kind, label, to, x) => btns.push(Object.assign({ id: `b${s.no}_${btns.length + 1}`, kind, label, to }, x || {}));
    const opts = (s.fwdOpts || []).length ? { opts: s.fwdOpts } : {};
    if (s.action === 'create') add('fwd', T('送出', 'Submit'), nx && nx.no);
    if (s.action === 'reply') add('fwd', T('送出', 'Submit'), nx && nx.no, Object.assign({ remark: 'opt' }, opts));
    if (['review', 'check'].includes(s.action)) add('fwd', T('通過', 'Approve'), nx && nx.no, Object.assign({ remark: 'opt' }, opts));
    if (s.action === 'monitor') {
      if (s.autoClose) add('fwd', T('達標結案', 'Close (target met)'), E('improved'), { cond: 'allMet', auto: true, remark: 'opt' });
      add('fwd', T('送出', 'Submit'), nx && nx.no, Object.assign({ remark: 'opt' }, opts, (r.monitorItems || []).some((it) => it.auto) ? { auto: true } : {}));
    }
    if (s.action === 'close' && s.branch) add('fwd', T('處置完成，結案', 'Close (disposition done)'), E('disp'), { remark: 'opt' });
    if (s.action === 'close' && !s.branch) {
      const co = closeOptsOf(r, s), nm = (o) => T(o.zh, o.en);
      if (co.improved.on) add('fwd', nm(co.improved), E('improved'), Object.assign({ remark: 'opt' }, br.length ? { cond: 'allMet' } : {}));
      if (!br.length) add('oth', T('未改善', 'Not improved'), E('notimp'), { remark: 'opt' });
      const x = co.extend, thr = x.avgMin != null || x.gainMin != null;
      if (x.on && ms) add('oth', nm(x), ms.no, Object.assign({ remark: 'opt', max: x.max != null ? x.max : null, days: x.days || null }, thr ? { cond: 'extend', thr: { avgMin: x.avgMin ?? null, gainMin: x.gainMin ?? null, base: x.base || '' } } : {}));
      if (co.dispose.on) add('oth', nm(co.dispose), br[0].no, { remark: 'opt' });
      if (co.cancel.on) add('oth', nm(co.cancel), E('cancel'), { remark: 'req' });
    }
    (s.returnTo || []).forEach((n) => { const t2 = old.find((y) => y.no === n); add('ret', T(`退回：${t2 ? t2.name.zh : n}`, `Return: ${t2 ? t2.name.en : n}`), n, { remark: 'req', reasons: s.retReasons || [] }); });
    if (ap && ap.no === s.no) add('oth', T('提出平反', 'Appeal'), old.length + 1, { max: 1, cond: 'first', remark: 'req', remarkLabel: T('平反理由', 'Reason for appeal'), link: true });
    const pp = s.postpone || (s.action === 'reply' && r.postponeDays > 0 ? { on: true, max: r.postponeDays, days: 1, noOnReturn: false, reasons: PP_DEFAULT } : null);
    return Object.assign({ no: s.no, name: s.name, action: s.action, assignee: s.assignee, groups: s.groups || [], due: s.due || 0, dueUnit: s.dueUnit || '', sod: ['check', 'close'].includes(s.action) ? 'member' : '',
      postpone: pp, noFill: s.noFill || [], btns }, s.branch ? { tag: 'disp' } : {});
  });
  if (ap) {
    const n = old.length, mk = (no, zh, en, action, assignee, groups, due, btns, sod) => steps.push({ no, name: T(zh, en), action, assignee, groups, due, dueUnit: '', sod, postpone: null, noFill: [], btns });
    mk(n + 1, '審核平反', 'Appeal review', 'review', ap.decider, [], ap.decideDays || 0, [
      { id: `b${n + 1}_1`, kind: 'fwd', label: T('平反成立', 'Uphold'), to: ap.correct ? n + 2 : E('withdraw'), remark: 'req' },
      { id: `b${n + 1}_2`, kind: 'ret', label: T('駁回', 'Reject'), to: ap.no, remark: 'req', reasons: [], noRewrite: true }], 'appeal');
    if (ap.correct) mk(n + 2, '平反成立，改成績', 'Upheld, fix the score', 'reply', ap.correct, ['APFIX'], ap.correctDays || 0, [{ id: `b${n + 2}_1`, kind: 'fwd', label: T('成績已更新', 'Score updated'), to: E('withdraw'), remark: 'opt' }], 'init');
  }
  const out = Object.assign({}, r, { steps, ends, noAgree: !!ap, oneRid: !!ap });
  if (ap) out.noDispute = true;
  ['extendMax', 'postponeDays'].forEach((k) => delete out[k]);
  return out;
}
/** 觀察項目的依賴設定有沒有問題 */
function depProblems(items) {
  const out = [];
  items.forEach((it, i) => {
    const d = depOf(it, items); if (!d) return;
    const j = items.findIndex((y) => y.id === d.item), u = items[j], nm = `觀察項目「${it.name.zh || i + 1}」`, ne = `item "${it.name.en || i + 1}"`;
    if (!DEP_TYPES.includes(it.type)) out.push({ zh: `${nm}要持續觀察，只能「一直要填」`, en: `${ne} must always be tracked` });
    else if (j < 0 || j >= i) out.push({ zh: `${nm}依賴的項目要排在它前面，請重選或調整順序`, en: `${ne} must depend on an earlier item` });
    else if (d.when === 'miss' && depOf(u, items)) out.push({ zh: `${nm}依賴的「${u.name.zh}」本身有條件、填完才會往下，請改選「達標時」`, en: `${ne}: "${u.name.en}" is conditional, choose "met"` });
  });
  return out;
}
/** 路徑設定有哪些問題（畫布即時提醒和存檔時共用）：[{ no, btn, zh, en }]；fields＝欄位組（畫布上可能還沒存） */
function routeProblems(r, fields, cf) {
  const out = [], st = r.steps || [], P = (s, zh, en, btn) => out.push({ no: s ? s.no : 0, btn: btn || '', zh: s ? `第 ${s.no} 站${s.name.zh ? `「${s.name.zh}」` : ''}：${zh}` : zh, en: s ? `Step ${s.no}: ${en}` : en });
  const item = ((cf.caseTypes || {})[r.type] || {}).kind === 'item';
  const rules = ['initiator', 'initiator_sup'].concat(item ? ['pic'] : ['member', 'member_tl'], Object.keys(cf.units).map((u) => 'unit:' + u));
  const cr = st.filter((s) => s.action === 'create');
  if (cr.length !== 1) P(null, '要有一站（只能一站）是「建立」，案件從那裡開始', 'Exactly one Create step is required');
  if (st.filter((s) => s.action === 'monitor').length > 1) P(null, '一條路徑只能有一個「追蹤」站', 'Only one Monitor step per route');
  if (!(r.ends || []).length) P(null, '還沒有結束點，單會結束不了', 'No end point');
  const next = (no) => { const s = st.find((x) => x.no === no); return s ? (s.btns || []).map((b) => b.to) : []; };
  const reach = (from) => { const seen = new Set([from]), q = [from]; while (q.length) next(q.shift()).forEach((t) => { if (t != null && t !== '' && !seen.has(t)) { seen.add(t); q.push(t); } }); return seen; };
  const from1 = cr[0] ? reach(cr[0].no) : new Set();
  st.forEach((s) => {
    if (!s.name.zh || !s.name.en) P(s, '請填中英文站名', 'name (zh/en) required');
    if (s.action !== 'create' && !rules.includes(s.assignee)) P(s, '請選處理人', 'choose who handles it');
    if (item && s.action === 'monitor') P(s, '這個案件類型沒有要追蹤的專員，不能用「追蹤」站', 'this case type has no agents to monitor');
    if (item && sodOf(s) && s.assignee === 'pic') P(s, '這一站要由 PIC 以外的人處理，請改選單位或其他人', 'choose someone other than the PIC');
    if (item) (s.groups || []).filter((g) => fields[g] && fields[g].fields.some((f) => !f.off && f.lv !== 'case')).forEach((g) => P(s, `欄位組「${fields[g].name.zh}」有「每位成員各填一次」的欄位，這個案件類型沒有成員，請改成「整張單填一次」`, `field group "${fields[g].name.en}" has per-member fields; set them to once per case`));
    if (['check', 'close'].includes(s.action) && ['member', 'member_tl'].includes(s.assignee)) P(s, '複核和結案判定不能交給成員本人或成員的 TL（職責分離）；組長看自己組員的回覆請用「審核」', 'Check and Close need someone independent of the members');
    if (sodOf(s) !== '' && sodOf(s) !== 'member' && s.assignee === 'initiator') P(s, '職責分離設成啟案人不能處理，但處理人選了啟案人', 'the initiator is excluded by separation of duties');
    const gs = (s.groups || []).filter((g) => fields[g]);
    if (s.action === 'reply' && !gs.length) P(s, '回覆站要有欄位可以填', 'choose a field group');
    gs.forEach((g) => { if (!fields[g].fields.some((f) => !f.off)) P(s, `欄位組「${fields[g].name.zh}」沒有欄位`, `field group "${fields[g].name.en}" is empty`); });
    if (s.action === 'monitor' && !(r.monitorItems || []).length) P(s, '還沒有觀察項目', 'add monitor items');
    if (s.action === 'monitor') (r.monitorItems || []).forEach((it, i) => { if (!((it.name || {}).zh || '').trim() || !((it.name || {}).en || '').trim()) P(s, `觀察項目 ${i + 1} 請填中英文名稱`, `monitor item ${i + 1}: name (zh/en) required`); });
    if (s.action === 'monitor') (r.monitorItems || []).forEach((it) => { if (it.type === 'wjcount' && it.sure && !(it.sure > 1 && st.some((x) => x.no === it.sure))) P(s, `觀察項目「${it.name.zh}」的「新的 WJ 何時算」請重選一站`, `monitor item "${it.name.en}": choose the step again`); });
    if (s.action === 'monitor') depProblems(r.monitorItems || []).forEach((x) => P(s, x.zh, x.en));
    const bs = s.btns || [];
    if (!bs.length) P(s, '沒有按鈕，單會卡在這裡', 'no buttons');
    else if (s.action === 'monitor' && !bs.some((b) => b.kind === 'fwd' && !b.cond)) P(s, '沒達標時單會卡在這裡，請留一顆「一直可以按」的送出按鈕', 'add a submit button without a condition, or cases that miss the target will be stuck');
    if (s.action === 'create' && (bs.length !== 1 || bs[0].kind !== 'fwd' || typeof bs[0].to !== 'number')) P(s, '建立站只能有一顆送出按鈕，而且要連到一站', 'Create needs exactly one submit button leading to a step');
    bs.forEach((b) => {
      const nm = `按鈕「${b.label.zh || '沒有名稱'}」`, ne = `button "${b.label.en || '-'}"`;
      if (!b.label.zh || !b.label.en) P(s, `${nm}請填中英文字`, `${ne}: label (zh/en) required`, b.id);
      const ok = typeof b.to === 'number' ? st.some((x) => x.no === b.to) : !!b.to && (r.ends || []).some((e) => e.id === b.to);
      if (!ok) P(s, `${nm}還沒連線`, `${ne} is not connected`, b.id);
      else if (b.to === s.no) P(s, `${nm}連回自己這一站`, `${ne} leads back to the same step`, b.id);
      else if (b.kind === 'ret' && typeof b.to !== 'number') P(s, `${nm}是退回，要連到一站`, `${ne}: a return button must lead to a step`, b.id);
      if (b.cond === 'extend' && !(b.thr && (b.thr.avgMin != null || b.thr.gainMin != null))) P(s, `${nm}的條件還沒填門檻`, `${ne}: set the threshold`, b.id);
      if (b.cond === 'extend' && b.thr && b.thr.gainMin != null && !b.thr.base) P(s, `${nm}要選「立案時的分數」是哪個欄位`, `${ne}: choose the baseline field`, b.id);
      [['opts', '結果選項'], ['reasons', '原因選項']].forEach(([k, n]) => { if ((b[k] || []).some((o) => (o.zh || o.en) && !(o.zh && o.en))) P(s, `${nm}的${n}請填中英文字`, `${ne}: option names (zh/en) required`, b.id); });
    });
    if (cr[0] && !from1.has(s.no)) P(s, '沒有線連進來，單走不到這裡', 'cannot be reached');
    else if (!(r.ends || []).some((e) => reach(s.no).has(e.id))) P(s, '之後走不到任何結束點', 'cannot reach an end point');
  });
  st.forEach((s) => (s.notify || []).forEach((n, i) => {   // 通知（12/23）
    const Q = (zh, en) => P(s, `通知 ${i + 1}：${zh}`, `Notification ${i + 1}: ${en}`, 'n:' + n.id);
    if (!NT_WHEN[n.when] || (s.action === 'create' && !['return', 'close'].concat(r.auto === 'qasa' ? ['enter', 'before', 'overdue'] : []).includes(n.when)) || (NT_MON.includes(n.when) && s.action !== 'monitor')) Q('請選什麼時候發', 'choose when to send');
    if (n.when === 'enter' && n.via && !st.some((x) => (x.btns || []).some((b) => b.id === n.via && b.kind !== 'ret' && b.to === s.no))) Q('「從哪裡進來」選的按鈕已經刪除，或不再通到這一站，請重新選', 'the chosen button no longer leads to this step');
    if (!(cf.seatalkGroups || {})[n.grp]) Q('請選 SeaTalk 群組', 'choose a SeaTalk group');
    const badTk = [...`${n.title || ''} ${n.text || ''}`.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).find((k) => { const m = k.match(NT_REF); return m ? !(((fields[m[1]] || {}).fields || []).some((f) => f.key === m[2] && !f.off) && st.some((x) => (x.groups || []).includes(m[1]))) : !NT_TOKENS.some((x) => x.includes(k.trim().toLowerCase())); }); if (badTk != null) Q(`「{${badTk}}」不是這條路徑的案件資料或欄位（可能已刪除），請重新插入`, `unknown field {${badTk}}`);
    const badMail = (n.mails || []).find((e) => !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e)); if (badMail) Q(`Email 不正確：${badMail}`, `invalid email: ${badMail}`);
    if (['before', 'overdue'].includes(n.when) && s.action !== 'monitor' && !(Number(s.due) > 0) && !(s.dueDay && n.when === 'overdue')) Q(...(s.dueDay ? ['這一站是當天到期，不能設期限前', 'same-day due date, so no reminder before it'] : ['這一站沒有設期限，不會發', 'this step has no due date']));
    if (n.when === 'owe' && !(r.monitorItems || []).some((it) => depOf(it, r.monitorItems))) Q('沒有「有條件才要填」的觀察項目，不會發', 'no conditional monitor item, so this never sends');
    if (n.when === 'before' && s.action !== 'monitor' && Number(s.due) > 0 && Number(n.days || 1) >= Number(s.due)) Q(`這一站期限只有 ${s.due} 天，提前天數要比它小`, `must be less than the ${s.due}-day due date`);
  }));
  return out;
}
/** 站號照流向重排：主線在前，其他站照原本順序；按鈕的去向一起換 */
function orderSteps(r) {
  const st = r.steps || [], one = st.findIndex((s) => s.action === 'create');
  if (one < 0) return r;
  const line = mainLine(r, st[one].no), list = line.map((n) => st.find((s) => s.no === n)).concat(st.filter((s) => !line.includes(s.no)));
  const map = new Map(list.map((s, i) => [s.no, i + 1]));
  r.steps = list.map((s, i) => Object.assign({}, s, { no: i + 1, btns: (s.btns || []).map((b) => Object.assign({}, b, { to: typeof b.to === 'number' ? map.get(b.to) || '' : b.to })) }));
  return r;
}
/** 系統或「無法補齊」代送時按哪顆：沒有條件的送出按鈕優先，避免按到「達標」那顆 */
const sendBtn = (s) => (s.btns || []).find((b) => b.kind === 'fwd' && !b.cond) || fwdBtn(s);
/** 這顆按鈕現在能不能按；可以就回傳 ''，不行回傳原因（案件頁和送出時共用同一套） */
function btnWhy(c, step, b, ents, us) {
  const nm = (m) => ((us || {})[m.email] || {}).name || m.email;
  if (!b || (!isStep(b.to) && !endOf(c.snap, b.to))) return '這顆按鈕還沒設定去哪裡 / This button has no destination';
  const n = (c.bN || {})[b.id] || 0;
  if (b.max && n >= b.max) return `這張單已經按過 ${n} 次，最多 ${b.max} 次 / Used ${n} of ${b.max} time(s)`;
  if (b.cond === 'first' && (c.sent || {})[c.step]) return '這一站已經送出過，被退回重寫時不能再按 / Not available after this step has been submitted';
  if (b.kind === 'fwd' && c.pend && c.pend !== b.id && Object.keys(c.done || {}).length) { const p = (step.btns || []).find((x) => x.id === c.pend); if (p) return `已經有人選「${p.label.zh}」送出，要選同一個 / Someone already submitted with "${p.label.en}"`; }
  const closing = !isStep(b.to) || (step.action === 'close' && b.kind !== 'ret' && (stepOf(c, b.to) || {}).action !== 'monitor');
  if (closing && (c.disputes || []).some((d) => D_OPEN.includes(d.status))) return '還有爭議沒處理完 / Open disputes';
  if (b.cond === 'allMet' && c.monitor) {
    const short = activeMembers(c).filter((m) => !monStatus(c.monitor, ents, m.id).ok);
    if (short.length) return `還有 ${short.length} 位成員沒達標 / ${short.length} member(s) not on target`;
  }
  const sit = b.cond === 'extend' && b.thr && c.monitor ? c.monitor.items.find((it) => it.type === 'score') : null;
  if (sit) {
    const [bg, bk] = String(b.thr.base || '').split('|');
    for (const m of activeMembers(c)) {
      const st = monItemStatus(Object.assign({}, sit, { judge: 'avg', n: sit.n || 3 }), ents.filter((e) => e.mid === m.id && e.item === sit.id), c.monitor, now());
      if (b.thr.avgMin != null && !(st.avg >= b.thr.avgMin)) return `${nm(m)}：近 ${sit.n || 3} 次平均 ${st.avg ?? '—'}，沒到 ${b.thr.avgMin} / average below ${b.thr.avgMin}`;
      if (b.thr.gainMin != null && bg && bk) {
        const base = Number(String((((c.fields.m || {})[m.id] || {})[bg] || {})[bk] ?? '').replace(/[^\d.\-]/g, '') || NaN);
        if (!Number.isFinite(base)) return `${nm(m)}：立案時分數不是數字，無法判斷 / baseline is not a number`;
        if (!(st.avg - base >= b.thr.gainMin)) return `${nm(m)}：比立案時（${base}）只進步 ${st.avg == null ? '—' : Math.round((st.avg - base) * 10) / 10} 分，沒到 ${b.thr.gainMin} 分 / progress below ${b.thr.gainMin}`;
      }
    }
  }
  return '';
}
// ───────── 批次處理（12/26）：每一站自己設定能不能批次、展開時顯示什麼 ─────────
// steps[].batch = { show: [代碼] }；沒有 batch＝不能批次。show 空的＝用預設。代碼：BT_F 的案件資料、{欄位組.欄位}、mon（觀察結果）。改這個不升版
const BT_F = { scen: ['問題說明', 'Details'], suggest: ['建議更改作法', 'Suggested change'], subj: ['文件名稱', 'Document'], cls: ['分類', 'Category'], l2: ['L1／L2', 'L1 / L2'], rid: ['RID', 'RID'], sup: ['直屬主管', 'Supervisor'] };
/** 這條路徑有哪些案件資料可以顯示：[[代碼, [中文, 英文]]] */
function batchFields(r, ct) {
  const item = (ct || {}).kind === 'item', sh = typeShow(ct);
  return Object.entries(BT_F).filter(([k]) => (item ? ['scen', 'suggest', 'subj', 'cls'].includes(k) : k === 'scen' || k === 'sup' || (k === 'l2' && sh.l2) || (k === 'rid' && sh.rids)))
    .map(([k, n]) => [k, k !== 'scen' || item ? n : r.auto === 'qasa' ? ['扣分內容', 'QA comment'] : (ct || {}).kind === 'perf' ? ['輔導原因與期望', 'Reason and expectation'] : ['錯誤情境', 'Scenario']]);
}
/** 批次時按哪一顆：結案判定站＝「已改善」那顆，其他＝主要的送出按鈕 */
const batchBtn = (r, s) => { const l = (s.btns || []).filter((b) => b.kind === 'fwd'); return (s.action === 'close' ? l.find((b) => (endOf(r, b.to) || {}).out === 'improved') : fwdBtn(s)) || null; };
/** 這一站能不能開放批次；不行就回傳原因 */
const batchNo = (r, s) => (!['review', 'check', 'close'].includes(s.action) ? '只有審核、複核、結案判定站可以批次處理' : (s.groups || []).length ? '這一站要填欄位，每張單內容不同，不能批次處理' : !batchBtn(r, s) ? '這一站沒有可以批次的送出按鈕' : '');
/** 這張單現在這一站的批次設定：路徑版本沒變就用現在的設定，變了用開單時的；沒開放回傳 null */
function batchCfg(cf, c) {
  const r = ((cf || {}).routes || {})[c.route], src = r && r.version === (c.snap || {}).version ? r : c.snap, s = ((src || {}).steps || []).find((x) => x.no === c.step), st = stepOf(c, c.step);
  return s && s.batch && st && isBtn(c.snap) && !apLive(c) && !batchNo(c.snap, st) ? { show: s.batch.show || [], btn: batchBtn(c.snap, st) } : null;
}
/**
 * 追蹤站現在該由系統按哪一顆（12/27，所有路徑通用；排程用）；還不能按回傳 null
 * 全部達標 → 勾了自動、條件是「都達標」的那顆；該填的都填完（包含沒達標）→ 勾了自動的送出；還有沒填的、還沒期滿的 → 等
 */
function monPress(c, ents, t) {
  const step = stepOf(c, c.step);
  if (c.status !== 'open' || !step || step.action !== 'monitor' || !c.monitor || !c.monitor.startAt || !isBtn(c.snap) || missingOf(c, step).length) return null;
  if (c.ridAsk || (c.disputes || []).some((d) => D_OPEN.includes(d.status))) return null;
  const sts = activeMembers(c).map((m) => monStatus(c.monitor, ents, m.id, t)), au = (step.btns || []).filter((b) => b.kind === 'fwd' && b.auto);
  if (!sts.length || !sts.every((s) => s.met)) return null;
  const ok = sts.every((s) => s.ok), b = (ok && au.find((x) => x.cond === 'allMet')) || au.find((x) => !x.cond);
  return b ? { btn: b, ok, stop: sts.some((s) => s.stop) } : null;
}
/** 是不是「延長觀察」：從橘框按鈕或結案站回到追蹤站。退回重寫後照順序再走到追蹤站不算 */
const isExtend = (c, step, b) => isStep(b.to) && b.kind !== 'ret' && (b.kind === 'oth' || step.action === 'close') && (stepOf(c, b.to) || {}).action === 'monitor' && !!(c.monitor && c.monitor.startAt);
/** 又回到追蹤站（延長觀察）：設定新的結束日，測驗成績重新看一輪 */
function extendMon(c, days, add) {
  c.extN = (c.extN || 0) + 1;
  const end = new Date(dayKey(now() + days * DAY) + 'T00:00:00').getTime();
  c.monitor.endAt = end + DAY - 1; c.monitor.small = false; c.monitor.ext = 0; delete c.monitor.noFill; c.monitor.roundAt = now();
  c.monitor.items.forEach((it) => {
    if (it.type !== 'score') return;
    const n = it.times || 1;
    if (it.judge === 'avg') { it.from = n; it.times = n + Math.max(add, it.n || 3); return; }
    if (it.judge === 'each') { const round = n - (it.from || 0); it.from = n; it.times = n + Math.max(add, round); return; }
    if (it.need == null) it.need = n;
    it.times = n + (add || it.need);   // 達標次數：多給一輪的格子
  });
  return dayKey(end);
}
/** 記下這一站是從哪顆按鈕進來的（12/29）：通知可以指定。at 對不上目前的進站時間就不算，例如平反退回、換過站 */
const viaSet = (c, b) => { if (b && b.id) c.via = { b: b.id, at: c.stepAt }; };
/** 照按鈕走：進到下一站或結案 */
function goTo(c, b, us, add) {
  const from = c.step, e = isStep(b.to) ? null : endOf(c.snap, b.to);
  c.bN = Object.assign({}, c.bN, { [b.id]: ((c.bN || {})[b.id] || 0) + 1 });
  if (b.kind === 'fwd') c.sent = Object.assign({}, c.sent, { [from]: true });
  c.from = ME.email; delete c.pend;
  if (e) {
    c.status = e.out === 'cancel' ? 'cancelled' : 'closed'; c.result = END_RESULT[e.out]; c.closedAt = now(); c.assignees = []; c.due = 0; delete c.retFlag;
    return '';
  }
  if (b.kind === 'ret' && !b.noRewrite) c.retN = Object.assign({}, c.retN, { [b.to]: (((c.retN || {})[b.to]) || 0) + 1 });
  if (b.to === 1) { delete c.retFlag; c.step = 1; c.stepAt = now(); c.done = {}; c.due = 0; c.returnedFrom = from; c.assignees = step1Who(c, us); }
  else {
    const st = stepOf(c, b.to) || fail('路徑設定有問題：找不到要去的站 / Target step not found');
    let till = '';
    if (isExtend(c, stepOf(c, from), b)) till = extendMon(c, b.days || c.monitor.days || st.due || 7, add || 0);
    enterStep(c, b.to, us);
    if (till) { viaSet(c, b); return till; }
  }
  viaSet(c, b);
  if (b.kind === 'ret') retMon(c, b.to);
  if (b.kind === 'ret' && !b.noRewrite) c.retFlag = b.to;   // 清單上顯示「退回重寫」
  return '';
}
/** 舊的動作名稱對應到按鈕（批次處理、示範資料用） */
function actToBtn(c, step, b) {
  const bs = step.btns || [], out = (x) => (endOf(c.snap, x.to) || {}).out, act = (x) => (isStep(x.to) ? (stepOf(c, x.to) || {}).action : '');
  if (b.act === 'press') return bs.find((x) => x.id === b.btn);
  if (['submit', 'ap_fix'].includes(b.act)) return ['reply', 'monitor'].includes(step.action) ? fwdBtn(step) : null;
  if (['approve', 'ap_ok'].includes(b.act)) return ['review', 'check'].includes(step.action) ? fwdBtn(step) : null;
  if (b.act === 'return') return bs.find((x) => x.kind === 'ret' && x.to === Number(b.to));
  if (b.act === 'ap_no') return bs.find((x) => x.kind === 'ret');
  if (b.act === 'ap_raise') return bs.find((x) => x.cond === 'first');
  if (b.act === 'extend') return bs.find((x) => x.kind !== 'ret' && act(x) === 'monitor');
  if (b.act === 'dispose') return bs.find((x) => x.kind === 'oth' && isStep(x.to) && act(x) !== 'monitor');
  if (b.act === 'close') { const w = { improved: 'improved', not_improved: 'notimp', disposed: 'disp' }[b.result] || 'disp'; return bs.find((x) => out(x) === w) || bs.find((x) => out(x) === 'disp'); }
  return null;
}
/** 按按鈕（取代送出、通過、退回、延長觀察、轉處置、結案、平反） */
async function pressBtn(c, step, b0, us, cf) {
  const b = actToBtn(c, step, b0) || fail('這一站沒有這個動作，請重新整理 / Not available at this step, please refresh');
  const me = ME, note = String(b0.note || '').trim(), acting = (myAssign(c)[0] || {}).actingFor || '', from = c.step;
  const ents = c.monitor ? await S.list(`cases/${c.id}/mon`) : [];
  const why = btnWhy(c, step, b, ents, us);
  if (why) fail(why);
  const e = isStep(b.to) ? null : endOf(c.snap, b.to);
  // 選項、Remark、連結
  const isFwd = b.kind === 'fwd', live = (l) => (l || []).filter((o) => !o.off);
  const list = isFwd ? live(b.opts) : live(b.reasons).length ? live(b.reasons) : e && e.out === 'cancel' ? live(termReasons(cf)) : [];
  const pick = list.find((o) => o.k === (isFwd ? b0.outcome || b0.reason : b0.reason));
  if (list.length && !pick) fail(isFwd ? '請選結果 / Choose an outcome' : '請選原因 / Choose a reason');
  if (b.remark === 'req' && !note) fail(`請填${b.remarkLabel ? b.remarkLabel.zh : ' Remark'} / ${b.remarkLabel ? b.remarkLabel.en : 'Remark'} required`);
  const links = b.link ? linksOf(b0.links || b0.link) : [], lw = linkBad(b.label.zh, links), link = links.length ? links[0].url : '';
  if (lw) fail(`${lw} / Please check the links`);
  const shots = b.shot ? shotsOf(b0.shots) : [], sh = shots.length ? { shots } : {};
  // 送出：欄位要填完；多位成員各自送出，全部送完才往下
  let part = '', mids = activeMembers(c).map((m) => m.id);
  const need = (miss) => { if (miss.length) fail(`還有 ${miss.length} 個必填欄位沒填 / ${miss.length} required field(s) missing`); };
  const good = (ms) => { const bad = badOf(c, step, ms); if (bad.length) fail(`${bad.join('；')} / Please check the field values`); const fut = futureOf(c, step, ms); if (fut.length) fail(`${fut.join('、')}不能是未來的日期 / Dates cannot be in the future`); };
  if (isFwd && step.action === 'monitor' && c.monitor) {
    need(missingOf(c, step)); good(mids);
    if (b.cond !== 'allMet') {
      const blank = activeMembers(c).filter((m) => scoreBlank(c.monitor, ents, m.id, now()));
      if (blank.length) fail(`還有 ${blank.length} 位成員的測驗成績沒填滿，不能送出 / ${blank.length} member(s) still have empty score slots`);
      checkOwe(c, ents); checkPend(c, ents);
      const short = activeMembers(c).filter((m) => !monStatus(c.monitor, ents, m.id).met);
      if (short.length && now() < monGate(c.monitor)) fail(`還有 ${short.length} 位成員未達標，期滿（${dayKey(monGate(c.monitor))}）前不能送出 / ${short.length} member(s) not on target yet`);
      c.monitor.small = short.length > 0;
    }
  } else if (isFwd && step.action === 'reply') {
    const mine = myAssign(c).map((a) => a.mid);
    mids = mids.filter((mid) => adm() || mine.includes('') || mine.includes(mid));
    const caseMine = adm() || mine.includes('') || activeMembers(c).every((m) => c.done[m.id] || mids.includes(m.id));   // 整張單共用的欄位由最後送出的人負責
    need(mids.flatMap((mid) => missingOf(c, step, mid)).concat(hasCaseLevel(step) && caseMine ? missingOf(c, step, 'case') : []));
    good(mids);
    mids.forEach((mid) => { c.done[mid] = true; });
    if (hasCaseLevel(step) && caseMine) c.done.case = true;
    if (!(activeMembers(c).every((m) => c.done[m.id]) && (!hasCaseLevel(step) || c.done.case))) part = `（${mids.length} / ${activeMembers(c).length}）`;
  } else if (isFwd) { need(missingOf(c, step)); good(mids); }
  const toMon = isExtend(c, step, b);
  const act = b.kind === 'ret' ? 'return' : e ? (e.out === 'cancel' ? 'cancel' : 'close') : toMon ? 'extend' : b.kind === 'oth' ? 'press' : step.action === 'reply' || step.action === 'monitor' ? 'submit' : 'approve';
  const pk = pick ? { reason: pick.k, reasonName: { zh: pick.zh, en: pick.en } } : {};
  const log = Object.assign({ act, step: from, actingFor: acting, note: note + (part ? (note ? ' ' : '') + part : ''), btn: b.id, label: b.label, to: b.to }, pk, links.length ? { link, links } : {}, sh, b0._auto ? { auto: true } : {});
  if (b0.check) return { ok: true };     // 只檢查：有附截圖時，先確定可以送出才上傳
  if (part) {
    c.pend = b.id;
    c.assignees = c.assignees.filter((x) => !x.mid || !c.done[x.mid]);
    return commit(c, [log], us).then(() => ({ ok: true, advanced: false }));
  }
  // 追蹤站的橘框按鈕（例如「無法完成追蹤」）送到下一站：記下原因，下一站看得到（12/28）；正常送出就清掉
  if (step.action === 'monitor' && c.monitor && !e) {
    if (b.kind === 'oth') { c.monitor.small = true; c.monitor.noFill = pick ? { k: pick.k, zh: pick.zh, en: pick.en } : { k: b.id, zh: b.label.zh, en: b.label.en }; }
    else if (isFwd) delete c.monitor.noFill;
  }
  const till = goTo(c, b, us, Math.max(0, Math.floor(Number(b0.addTimes) || 0)));
  if (till) log.note = `→ ${till}${note ? '：' + note : ''}`;
  if (act === 'return' && !b.noRewrite) log.n = c.retN[b.to];
  if (act === 'submit' && c.monitor && c.monitor.small && step.action === 'monitor') log.note = '[Sample too small] ' + log.note;
  if (act === 'cancel' && pick) c.termReason = { k: pick.k, zh: pick.zh, en: pick.en };
  if (e) log.out = e.out;
  if (isItem(c)) {   // 每一站什麼時候完成（RR Helper 的進度條用）；退回時，退回去的那站之後都重來。走「其他」按鈕（例如不需公告）另外記按鈕名稱
    const at = Object.assign({}, c.stepsAt);
    if (b.kind === 'ret') Object.keys(at).forEach((n) => { if (Number(n) >= Number(b.to)) delete at[n]; });
    else at[from] = Object.assign({ at: now() }, b.kind === 'oth' ? { label: b.label } : {});
    c.stepsAt = at;
  }
  c.last = Object.assign({ by: me.email, at: now(), step: from, kind: b.kind, label: b.label, note, link, links }, sh, pk, b0._auto ? { auto: true } : {});
  return commit(c, [log], us).then(() => ({ ok: true, advanced: true }));
}

// ───────── 爭議與上訴（Spec 4.7）─────────
// 每筆爭議存在案件的 disputes 陣列：{ id, mid, rid（沒有 RID 時空白＝對整位成員）, level（1 爭議 / 2 上訴）, parent,
//   reason, by, at, who（決定者）, status: open → rejected / upheld → (correcting →) done, decision, decNote, decBy, decAt, corBy, corNote, corAt }
// 只有被爭議的項目標成「爭議中」，不卡整張單
const D_OPEN = ['open', 'correcting'];
/** 決定者、仲裁者、成績修正負責人：用執行者規則解析；不能是啟案人、成員、成員的直屬主管（職責分離） */
function resolveRole(rule, c, us, what) {
  const avoid = conflictSet(c, us).concat([c.initiator]);
  let list = [];
  rule = rule || 'initiator_sup';
  if (['initiator', 'initiator_sup'].includes(rule)) list = ruleRaw(rule, c, us).map((x) => x.email);
  else if (rule.startsWith('unit:')) list = Object.entries(us).filter(([, u]) => u.unit === rule.slice(5) && u.active !== false).map(([e]) => e);
  list = uniq(list).filter((e) => e && !avoid.includes(e)).map((e) => delegateOf(e, us, avoid, now()).email);
  if (!list.length) fail(`找不到可以${what}的人（不能是啟案人、成員或成員的直屬主管） / No eligible ${what}`);
  return uniq(list);
}
const dOf = (c, did) => (c.disputes || []).find((d) => d.id === did) || fail('找不到這筆爭議 / Dispute not found');
const dActive = (c, mid, rid) => (c.disputes || []).find((d) => d.mid === mid && (d.rid || '') === (rid || '') && D_OPEN.includes(d.status));
/** 爭議成立且完成：移除 RID；成員沒有 RID 了就退出；全部成員退出整張單結案（撤案） */
function applyUpheld(c, d, us, logs) {
  const m = c.members.find((x) => x.id === d.mid);
  if (!m) return;
  if (d.rid) {
    const r = m.rids.find((x) => x.rid === d.rid); if (r) r.removed = true;
    logs.push({ act: 'd_remove', note: `RID ${d.rid}（${(us[m.email] || {}).name || m.email}）` });
  }
  const left = m.rids.filter((x) => !x.removed);
  const pending = (c.disputes || []).some((x) => x.mid === m.id && x.status === 'correcting');
  if ((!d.rid || (m.rids.length && !left.length)) && !pending) {
    m.status = 'removed'; m.removedReason = 'dispute';
    c.assignees = (c.assignees || []).filter((a) => a.mid !== m.id);
    logs.push({ act: 'd_member_out', note: (us[m.email] || {}).name || m.email });
  }
  if (!activeMembers(c).length) {
    c.status = 'closed'; c.result = 'withdrawn'; c.closedAt = now(); c.assignees = []; c.due = 0;
    logs.push({ act: 'close', note: 'withdrawn' });
    return;
  }
  // 剩下的成員都已送出，就往下一步
  const step = stepOf(c, c.step);
  if (step && ['reply', 'monitor'].includes(step.action) && !(step.action === 'monitor' && c.monitor)) {
    if (activeMembers(c).every((x) => (c.done || {})[x.id]) && (!hasCaseLevel(step) || (c.done || {}).case)) {
      if (isBtn(c.snap)) goTo(c, (step.btns || []).find((x) => x.id === c.pend) || fwdBtn(step), us); else enterStep(c, c.step + 1, us);
    }
  }
}
/** 誰可以提出爭議：成員本人、成員的直屬主管、BPO 管理層、目前這一步的處理人（啟案人除外）、管理員 */
function canRaise(c, m, us) {
  if (adm()) return true;
  if (isIni(c, ME)) return false;
  return ME.email === m.email || ME.email === (us[m.email] || {}).sup || ME.unit === 'BPO_MGMT' || (c.assignees || []).some((a) => a.email === ME.email);
}

// ───────── 公告共用 ─────────
const cf0 = () => CONF || {};
const annBrief = (a) => ({ id: a.id, status: a.status, nature: a.nature, l2: a.l2 || [], ver: a.ver, major: a.major, title: (a.cur || a.draft || {}).title || { zh: '', en: '' },
  due: a.due, effective: a.effective, targets: a.targets || [], publisher: a.publisher, publishedAt: a.publishedAt || 0, updatedAt: a.updatedAt, hasDraft: !!a.draft && a.status === 'published' && JSON.stringify(a.draft.html) !== JSON.stringify((a.cur || {}).html) });
function expandAudience(au, us) {
  const units = au.units || [], roles = au.roles || [], tls = au.tls || [];
  return Object.entries(us).filter(([, u]) => u.active !== false && u.role !== 'admin'
    && (!units.length || units.includes(u.unit)) && (!roles.length || roles.map(roleOf).includes(roleOf(u.role))) && (!tls.length || tls.includes(u.sup))).map(([e]) => e).sort();
}
function cleanDraft(x) {
  const s = (v) => String(v || '');
  const qs = {};
  ['zh', 'en'].forEach((l) => { qs[l] = ((x.qs || {})[l] || []).slice(0, 2).map((q) => ({ text: s(q.text).trim(), opts: (q.opts || []).slice(0, 4).map((o) => s(o).trim()), ans: Number(q.ans) || 0, ref: s(q.ref) })); });
  return {
    title: { zh: s((x.title || {}).zh).trim(), en: s((x.title || {}).en).trim() },
    html: { zh: s((x.html || {}).zh), en: s((x.html || {}).en) },
    atts: (x.atts || []).filter((t) => /^[A-Za-z0-9_-]{10,}$/.test(t.fileId || '')).map((t) => ({ kind: t.kind === 'slides' ? 'slides' : 'file', fileId: t.fileId, slide: /^id\.[A-Za-z0-9_-]+$/.test(t.slide || '') ? t.slide : '', caption: s(t.caption).trim() })),
    qs,
  };
}

// ───────── 欄位完成度 ─────────
const filled = (v) => v != null && String(v).trim() !== '';

// ───────── 連結（12/23）：欄位、完成證據、按鈕附的連結共用 ─────────
// 值：[{ url, rm（Remark）, file（上傳的檔名）}]；以前的單是一個網址字串，照樣讀得到
// 設定：many 可以填多筆、lmin／lmax 至少最多幾筆、upload 可以上傳照片和 PDF；沒設過＝都開、1 到 5 筆
const linkCfg = (x) => { const many = (x || {}).many !== false, max = many ? Math.min(20, Math.max(1, Number((x || {}).lmax) || 5)) : 1; return { many, min: many ? Math.min(max, Math.max(1, Number((x || {}).lmin) || 1)) : 1, max, upload: (x || {}).upload !== false }; };
const linksOf = (v) => (Array.isArray(v) ? v : filled(v) ? [{ url: String(v) }] : []).map((x) => ({ url: String(x.url || '').trim(), rm: String(x.rm || '').trim().slice(0, 200), file: String(x.file || '').slice(0, 200) })).filter((x) => x.url);
/** 連結有沒有問題；沒問題回傳空字串 */
function linkBad(nm, v, cfg) {
  const l = linksOf(v), c = linkCfg(cfg);
  if (l.some((x) => !/^https:\/\/[^\s]+$/.test(x.url))) return `${nm}：連結要以 https:// 開頭`;
  if (new Set(l.map((x) => x.url)).size < l.length) return `${nm}：有重複的連結`;
  if (l.length && l.length < c.min) return `${nm}：至少要 ${c.min} 個連結`;
  if (l.length > c.max) return `${nm}：最多 ${c.max} 個連結`;
  return '';
}
/** 上傳一個檔案到 Google Drive 資料夾，回傳 { url, file }；用處理人自己的身分上傳（12/15 測試頁同一套寫法） */
async function driveUpload(file, folder, name) {
  if (!/^image\/|^application\/pdf$/.test(file.type)) fail(`${file.name}：只能上傳照片或 PDF / Photos and PDF only`);
  if (file.size > 100 * 1048576) fail(`${file.name}：檔案不能超過 100 MB / Max 100 MB`);
  if (PREVIEW) { await new Promise((r) => setTimeout(r, 600)); return { url: `https://drive.google.com/file/d/preview-${logId()}/view`, file: file.name }; }
  const token = await S.auth.driveToken(), fields = 'id,webViewLink', base = 'https://www.googleapis.com/upload/drive/v3/files';
  const meta = { name: String(name || file.name).replace(/[\\/:*?"<>|]/g, '_'), parents: [folder] };
  const bad = async (r) => {
    let e = {}; try { e = (await r.json()).error || {}; } catch (_) { /* 沒有內容 */ }
    if (r.status === 401) { const x = new Error('授權過期，請再按一次 / Access expired, please try again'); x.needAllow = true; throw x; }
    // Google 的原因代碼 → 看得懂的說明（12/23）；沒列到的直接顯示 Google 的原文，方便查
    const why = ((e.errors || [])[0] || {}).reason || e.status || '', off = /has not been used|is disabled/i.test(e.message || '');
    const T = why === 'accessNotConfigured' || off ? ['RRACT 專案還沒開啟 Google Drive API，請聯絡管理員', 'Google Drive API is not enabled for RRACT, please contact the admin']
      : why === 'domainPolicy' ? ['公司政策不允許這個上傳方式，請聯絡管理員', 'Blocked by your company policy, please contact the admin']
      : /storageQuota|teamDriveFileLimit/.test(why) ? ['Google Drive 空間不足', 'Google Drive storage is full']
      : why === 'appNotAuthorizedToFile' ? ['RRACT 沒有這個資料夾的權限，請聯絡管理員', 'RRACT cannot access this folder, please contact the admin']
      : /RateLimit/i.test(why) ? ['上傳太頻繁，請等一分鐘再試', 'Too many uploads, please try again in a minute']
      : r.status === 404 ? ['找不到上傳資料夾，或這個資料夾沒有分享給你的帳號', 'Upload folder not found or not shared with your account']
      : /insufficient.*Permissions|teamDriveMembershipRequired/.test(why) ? ['你的帳號不能新增檔案到這個資料夾（要編輯權限）', 'Your account needs edit access to this folder'] : [`上傳失敗：${e.message || ''}`, `Upload failed: ${e.message || ''}`];
    fail(`${T[0]}〔${r.status} ${why}〕 / ${T[1]} [${r.status} ${why}]`);
  };
  const st = await fetch(`${base}?uploadType=resumable&supportsAllDrives=true&fields=${fields}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': file.type }, body: JSON.stringify(meta) });
  if (!st.ok) await bad(st);
  const loc = st.headers.get('Location');
  let r;
  if (loc) r = await fetch(loc, { method: 'PUT', body: file });
  else { const fd = new FormData(); fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' })); fd.append('file', file); r = await fetch(`${base}?uploadType=multipart&supportsAllDrives=true&fields=${fields}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd }); }
  if (!r.ok) await bad(r);
  const o = await r.json();
  return { url: o.webViewLink || `https://drive.google.com/file/d/${o.id}/view`, file: file.name };
}
// ───────── 按鈕附的截圖（12/26）：路徑的按鈕打開「可以附截圖」才有，每次最多 4 張 ─────────
// 原圖存 Drive、小圖存 cases/{id}/shots/{k}；紀錄和 c.last 只記 [{ k 小圖編號, f Drive 檔案 ID }]
const SHOT_MAX = 4;
const shotsOf = (v) => (Array.isArray(v) ? v : []).filter((x) => x && /^r[\w-]{4,40}$/.test(x.k)).slice(0, SHOT_MAX).map((x) => ({ k: x.k, f: String(x.f || '').slice(0, 100) }));
/** 圖片縮到最長邊 side，回傳 data URL；大於 max 就再壓 */
function shotImage(src, side, type, max) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let out = ''; for (const q of [0.85, 0.6, 0.4]) { out = c.toDataURL(type, q); if (!max || out.length < max) break; }
      ok(out);
    };
    img.onerror = () => no(new Error('讀不到這張圖片 / Cannot read this image'));
    img.src = src;
  });
}
/** 貼上或選的圖檔 → 一張待送的截圖 */
async function shotFrom(file) {
  const u = URL.createObjectURL(file);
  try { return { k: 'r' + logId(), img: await shotImage(u, 1600, 'image/jpeg') }; } finally { URL.revokeObjectURL(u); }
}
/** 送出前先存圖（這時候還是自己的站，規則才放行）。傳過的不再傳，失敗可以直接重按 */
async function shotSend(id, items, folder) {
  if (items.length && !folder) fail('還沒設定上傳資料夾，不能附截圖，請聯絡管理員 / No upload folder is set, please contact the admin');
  for (const x of items) {
    if (!x.f) {
      const r = await driveUpload(new File([await (await fetch(x.img)).blob()], x.k + '.jpg', { type: 'image/jpeg' }), folder, `${id}_${x.k}.jpg`);
      x.f = (r.url.match(/\/d\/([\w-]+)/) || r.url.match(/[?&]id=([\w-]+)/) || [])[1] || '';
    }
    if (!x.saved) { await ACTIONS.s_shot_add({ id, k: x.k, img: await shotImage(x.img, 1600, 'image/webp', 600000) }); x.saved = true; }
  }
  return shotsOf(items);
}
/** 追蹤期預計結束日：已開始用 endAt；還沒開始就用「到追蹤站前各站期限＋觀察天數」估（12/18） */
function estMonEnd(c) {
  if (!c.monitor) return 0;
  if (c.monitor.endAt) return c.monitor.endAt;
  const ms = c.snap.steps.find((x) => x.action === 'monitor'); if (!ms) return 0;
  const way = isBtn(c.snap) ? mainLine(c.snap, c.step) : null;
  const gap = c.snap.steps.filter((x) => (way ? way.indexOf(x.no) > 0 && way.indexOf(x.no) < way.indexOf(ms.no) : x.no > c.step && x.no < ms.no && !x.branch)).reduce((a, x) => a + (x.due || 0), 0);
  return now() + (gap + (c.monitor.days || ms.due || 7)) * DAY;
}
/** 欄位的格式和範圍（12/18）：日期最早最晚、整數範圍、選人不能是成員本人 */
function badOf(c, step, mids) {
  const today = dayKey(now()), out = [], mEnd = estMonEnd(c);
  (step.groups || []).forEach((g) => (FIELDS[g] ? FIELDS[g].fields : []).filter((f) => !f.off).forEach((f) => {
    const chk = (src, mid) => {
      if (!fieldOn(c, mid, g, f)) return;
      const v = ((src || {})[g] || {})[f.key];
      if (!filled(v)) return;
      const nm = f.name.zh;
      if (f.type === 'date') {
        const mx = f.dMax === 'today' || f.noFuture ? today : f.dMax === 'monEnd' && mEnd ? dayKey(mEnd) : '';
        if (mx && String(v) > mx) out.push(`${nm}不能晚於 ${mx}`);
        if (f.dMin === 'submit' && String(v) < today) out.push(`${nm}不能早於今天`);
      }
      if (f.type === 'link') { const w = linkBad(nm, v, f); if (w) out.push(w); }
      if (f.type === 'int') { const n = Number(v); if (!Number.isInteger(n)) out.push(`${nm}要填整數`); else { if (f.min != null && n < f.min) out.push(`${nm}至少 ${f.min}`); if (f.max != null && n > f.max) out.push(`${nm}最多 ${f.max}`); } }
      if (f.type === 'person' && f.notMember && mid !== 'case') { const m = activeMembers(c).find((x) => x.id === mid); if (m && m.email === v) out.push(`${nm}不能是成員本人`); }
    };
    if (f.lv === 'case') chk(c.fields.case, 'case'); else mids.forEach((mid) => chk((c.fields.m || {})[mid], mid));
  }));
  return uniq(out);
}
/** 這一步還缺什麼：[{ mid（case＝整張單）, group, key }] */
/** 日期欄位設了 noFuture（例如完成日）不能填未來的日期（12/16） */
function futureOf(c, step, mids) {
  const today = dayKey(now()), out = [];
  (step.groups || []).forEach((g) => (FIELDS[g] ? FIELDS[g].fields : []).filter((f) => !f.off && f.type === 'date' && f.noFuture && f.lv === 'member').forEach((f) => {
    mids.forEach((mid) => { const v = (((c.fields.m || {})[mid] || {})[g] || {})[f.key]; if (v && String(v) > today) out.push(f.name.zh); });
  }));
  return uniq(out);
}
/** 欄位的 showIf：依另一個欄位（同組或指定的組）的值才出現、才必填（12/16） */
function fieldOn(c, mid, g, f) {
  if (!f.showIf) return true;
  const src = mid === 'case' ? (c.fields.case || {}) : ((c.fields.m || {})[mid] || {});
  const v = ((src[f.showIf.g || g]) || {})[f.showIf.key];
  return (Array.isArray(v) ? v : [v]).some((x) => f.showIf.in.includes(x));   // 下拉複選：勾到任一項就成立（12/18）
}
function missingOf(c, step, mid) {
  const out = [];
  (step.groups || []).forEach((g) => (FIELDS[g] ? FIELDS[g].fields : []).forEach((f) => {
    if (!f.req || fieldOff(c.snap, g, f)) return;
    if (f.showIf) {   // 依條件出現的欄位：條件成立才算必填
      if (f.lv === 'case') { if ((mid === undefined || mid === 'case') && fieldOn(c, 'case', g, f) && !filled(((c.fields.case || {})[g] || {})[f.key])) out.push({ mid: 'case', group: g, key: f.key }); return; }
      activeMembers(c).filter((m) => mid === undefined || mid === m.id).forEach((m) => { if (fieldOn(c, m.id, g, f) && !filled((((c.fields.m || {})[m.id] || {})[g] || {})[f.key])) out.push({ mid: m.id, group: g, key: f.key }); });
      return;
    }
    if (f.lv === 'case') { if ((mid === undefined || mid === 'case') && !filled(((c.fields.case || {})[g] || {})[f.key])) out.push({ mid: 'case', group: g, key: f.key }); return; }
    activeMembers(c).filter((m) => mid === undefined || mid === m.id).forEach((m) => {
      if (!filled((((c.fields.m || {})[m.id] || {})[g] || {})[f.key])) out.push({ mid: m.id, group: g, key: f.key });
    });
  }));
  return out;
}
const hasCaseLevel = (step) => (step.groups || []).some((g) => FIELDS[g] && FIELDS[g].fields.some((f) => f.lv === 'case' && !f.off));

// 比較設定有沒有變：不看 key 的順序、不看空值
const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] != null && x[k] !== '' && !(Array.isArray(x[k]) && !x[k].length)).map((k) => [k, canon(x[k])])) : x);
/** 檢查一組欄位，回傳要寫進 config/main 的內容；all＝同一次一起存的其他欄位組（條件可能指過去） */
function fieldsData(cf, b, all) {
  const key = String(b.key || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,20}$/.test(key)) fail('欄位組代碼只能用英文大寫、數字、底線，英文開頭 / Group code: A-Z, 0-9, _');
  if (b.isNew && FIELDS[key]) fail('這個欄位組代碼已經有了 / Group code already exists');
  if (!b.isNew && !FIELDS[key]) fail('找不到這個欄位組 / Group not found');
  const x = b.group || {};
  if (!filled((x.name || {}).zh) || !filled((x.name || {}).en)) fail('請填欄位組名稱（中英） / Group name (zh/en) required');
  const TYPES = ['text', 'line', 'select', 'multi', 'date', 'link', 'int', 'person'];
  const old = FIELDS[key] || { fields: [] };
  const optNames = {};
  const keys = new Set();
  const fields = (x.fields || []).map((f, i) => {
    const nm = `「${x.name.zh}」欄位 ${i + 1}`;
    if (!/^[a-z][a-zA-Z0-9_]{0,30}$/.test(f.key || '')) fail(`${nm}：代碼不正確 / Bad field key`);
    if (keys.has(f.key)) fail(`${nm}：代碼重複 / Duplicate field key`); keys.add(f.key);
    if (!filled((f.name || {}).zh) || !filled((f.name || {}).en)) fail(`${nm}：請填名稱（中英） / Name (zh/en) required`);
    if (!TYPES.includes(f.type)) fail(`${nm}：請選類型 / Choose a type`);
    const prev = old.fields.find((y) => y.key === f.key) || {};
    const out = Object.assign({}, prev, { key: f.key, lv: f.lv === 'case' ? 'case' : 'member', type: f.type, req: !!f.req, name: { zh: f.name.zh.trim(), en: f.name.en.trim() } });
    delete out.opts; delete out.optOff; delete out.showIf; delete out.optFrom;
    ['min', 'max', 'units', 'notMember', 'dMin', 'dMax', 'planDue', 'noFuture', 'many', 'lmin', 'lmax', 'upload'].forEach((k) => { delete out[k]; });
    if (f.type === 'link') { const l = linkCfg(f); Object.assign(out, { many: l.many, lmin: l.min, lmax: l.max, upload: l.upload }); }
    // 類型的設定（12/18）：整數的範圍、選人的單位、日期的最早最晚
    const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.floor(Number(v)));
    if (f.type === 'int') { out.min = num(f.min); out.max = num(f.max); if (out.min != null && out.max != null && out.min > out.max) fail(`${nm}：最小不能大於最大 / min > max`); }
    if (f.type === 'person') { out.units = (f.units || []).filter((u) => cf.units[u]); if (!out.units.length) fail(`${nm}：選人要指定從哪些單位選 / Choose at least one unit`); out.notMember = !!f.notMember; }
    if (f.type === 'date') { out.dMin = f.dMin === 'submit' ? 'submit' : ''; out.dMax = ['today', 'monEnd'].includes(f.dMax) ? f.dMax : ''; out.planDue = !!f.planDue; }
    if (['select', 'multi'].includes(f.type)) {
      const os = (f.opts || []).filter((o) => filled(o.zh) || filled(o.en));
      if (!os.some((o) => !o.off)) fail(`${nm}：下拉選單至少要有一個啟用的選項 / Add at least one option`);
      os.forEach((o, j) => {
        if (!/^[a-z][a-zA-Z0-9_]{0,40}$/.test(o.k || '')) fail(`${nm} 選項 ${j + 1}：代碼不正確 / Bad option key`);
        if (!filled(o.zh) || !filled(o.en)) fail(`${nm} 選項 ${j + 1}：請填中英名稱 / Option name (zh/en) required`);
        optNames[o.k] = { zh: String(o.zh).trim(), en: String(o.en).trim() };
      });
      out.opts = os.map((o) => o.k);
      const off = os.filter((o) => o.off).map((o) => o.k);
      if (off.length) out.optOff = off;
      if (f.optFrom) out.optFrom = String(f.optFrom);
    }
    if (f.showIf && f.showIf.key && !(f.showIf.in || []).length) fail(`${nm}：顯示條件請至少勾一個選項 / Tick at least one option for the condition`);
    if (f.showIf && f.showIf.key && (f.showIf.in || []).length) out.showIf = Object.assign({ key: f.showIf.key, in: f.showIf.in.slice() }, f.showIf.g && f.showIf.g !== key ? { g: f.showIf.g } : {});
    return out;
  });
  fields.forEach((f, i) => { const w = (x.fields[i] || {}); delete f.w; delete f.off; if (w.w === 'half') f.w = 'half'; if (w.off) f.off = true; });   // 半行、停用（12/22）
  if (!fields.length) fail('至少要有一個欄位 / Add at least one field');
  // 條件要指向存在的下拉欄位
  fields.forEach((f, i) => { if (!f.showIf) return;
    const src = f.showIf.g ? ((all || {})[f.showIf.g] || FIELDS[f.showIf.g] || { fields: [] }).fields : fields;
    const t = src.find((y) => y.key === f.showIf.key && ['select', 'multi'].includes(y.type));
    if (!t || t.key === f.key) fail(`欄位 ${i + 1}：條件要選一個下拉選單欄位 / Condition must point to a select field`); });
  // 選項來源：要是沒有再引用別人的下拉欄位；被別的欄位引用的，不能刪掉、也不能改成引用別人
  const at = (r) => { const [g, k] = r.split('|'), l = g === key ? fields : ((all || {})[g] || FIELDS[g] || { fields: [] }).fields; return l.find((y) => y.key === k); };
  fields.forEach((f, i) => { if (!f.optFrom) return;
    const t = at(f.optFrom);
    if (!t || t === f || t.optFrom || !['select', 'multi'].includes(t.type)) fail(`欄位 ${i + 1}「${f.name.zh}」：選項來源要是另一個下拉選單，而且它自己沒有引用別人 / The option source must be another select field with its own options`); });
  Object.entries(Object.assign({}, FIELDS, all || {}, { [key]: { name: x.name, fields } })).forEach(([, g]) => (g.fields || []).forEach((y) => {
    if (!y.optFrom || y.optFrom.split('|')[0] !== key) return;
    const t = at(y.optFrom);
    if (!t || t.optFrom || !['select', 'multi'].includes(t.type)) fail(`「${g.name.zh}」的「${y.name.zh}」正在引用這裡的選項，要先把它改成自己的 / Options are used by ${g.name.en}: ${y.name.en}`);
  }));
  const data = { ['fields.' + key]: { name: { zh: x.name.zh.trim(), en: x.name.en.trim() }, fields } };
  Object.entries(optNames).forEach(([k, v]) => { data['optNames.' + k] = v; });
  return data;
}

// ───────── 摘要與寫入 ─────────
function summaryOf(c, us) {
  const step = stepOf(c, c.step) || {};
  return {
    title: c.title, type: c.type, route: c.route, routeName: c.routeName, severity: c.severity, source: c.source, l2: c.l2 || [],
    step: c.step, stepName: apLive(c) ? AP_NAME[c.ap.st] : step.name || null, action: apLive(c) ? 'appeal' : step.action || '', status: c.status, due: c.due || 0,
    assignees: (c.assignees || []).map((a) => a.email), assigneeNames: (c.assignees || []).map((a) => (us[a.email] || {}).name || a.email),
    dlg: (c.dlg || []).map((a) => a.email), dlgFor: (c.dlg || []).map((a) => (us[a.for] || {}).name || a.for),   // 代理人、代理誰（順序對應）
    rids: activeMembers(c).flatMap((m) => (m.rids || []).filter((x) => !x.removed).map((x) => x.rid)),
    dWho: uniq((c.disputes || []).filter((d) => D_OPEN.includes(d.status)).flatMap((d) => d.who || [])), dOpen: (c.disputes || []).filter((d) => D_OPEN.includes(d.status)).length,
    members: activeMembers(c).map((m) => m.email), memberNames: activeMembers(c).map((m) => (us[m.email] || {}).name || m.email),
    initiator: c.initiator, initiatorName: iniName(c, us),
    viewers: c.viewers, createdAt: c.createdAt, updatedAt: c.updatedAt, closedAt: c.closedAt || 0, result: c.result || '',
    batch: c.batch || '', batchN: c.batchN || 0, ...(c.status === 'open' && step.action === 'monitor' && c.monitor && c.monitor.endAt ? { monEnd: monGate(c.monitor), ...(c.monLook ? { monLook: true } : {}) } : {}),     // monEnd：追蹤什麼時候期滿，排程用（12/27）
    // 狀態呈現（12/18）：退回第幾次（retL＝退回的那顆按鈕的文字）、延長觀察次數、是否在處置分支、終止原因
    retN: c.status === 'open' && (c.retFlag === c.step || (c.step === 1 && c.returnedFrom && c.last && c.last.kind === 'ret')) ? ((c.retN || {})[c.step] || 1) : 0, extN: c.extN || 0, ...(c.status === 'open' && (c.retFlag === c.step || c.returnedFrom) && c.last && c.last.kind === 'ret' ? { retL: c.last.label } : {}), inBr: !!step.branch || step.tag === 'disp', termReason: c.termReason || null,
    ...(c.ap ? { ap: c.ap.st } : {}), ...(c.ridAsk ? { ridAsk: true } : {}),     // QASA 上的專員不同，等 QA 決定（12/25）
    ...(isItem(c) ? { kind: 'item', subj: c.subj || {}, pic: c.pic || '', picName: (us[c.pic] || {}).name || c.pic || '', pic2: c.pic2 || '', pic2Name: (us[c.pic2] || {}).name || c.pic2 || '', cls: c.cls || {}, plus: c.plus || [], ai: c.ai || '', shots: c.shots || [], ...(c.src && c.src.ref ? { ref: c.src.ref } : {}),
      line: mainLine(c.snap).filter((no) => no !== 1).map((no) => Object.assign({ n: no }, stepOf(c, no).name, (c.stepsAt || {})[no] ? { done: c.stepsAt[no] } : {})),   // 主線有哪些站（RR Helper 側邊欄畫進度用）
      last: c.last ? { by: (us[c.last.by] || {}).name || c.last.by || '', label: c.last.label || null, note: String(c.last.note || '').slice(0, 300), ...(c.last.link ? { link: c.last.link } : {}), ...(c.last.shots ? { sn: c.last.shots.length } : {}) } : null } : {}),
  };
}
// RRTP 立案申請（12/18）：路線＝第一條啟用中的測驗成績改善路線；欄位內容由申請算出（RRTP 已算好的近 N 次平均、各題正確率）
const mdOf = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
/**
 * 測驗改善單用哪一條路徑（12/23）：啟用中、適用單位有這位專員的單位、測驗類別對得上
 * units 沒設＝不限單位；quizCats 沒設＝名稱有「晨練」的類別（以前的規則）。RRTP db.js 有同一份，要一起改
 */
const catHit = (r, cat, name) => ((r.quizCats || []).length ? r.quizCats.includes(cat) : !cat && !name ? true : /晨練/.test(name || '') || cat === 'morning');
const quizRoute = (cf, unit, cat, name) => Object.keys(cf.routes || {}).find((k) => { const r = cf.routes[k]; return r.type === 'QUIZ' && r.active && (!(r.units || []).length || r.units.includes(unit)) && catHit(r, cat, name); }) || '';
const intakeRoute = (cf, us, x) => quizRoute(cf, (us[x.email] || {}).unit || '', x.cat || '', x.catName || '');
const NO_QUIZ_ROUTE = '沒有適用這位專員和這個測驗類別的路徑，請檢查路徑設定的「適用單位」「測驗類別」 / No active quiz route fits this agent and quiz category';
/** 啟用中的測驗路徑不能重疊：同一個單位、同一個類別只能有一條，不然不知道要用哪條。回傳撞到的路徑 */
function quizClash(cf, key, r) {
  if (r.type !== 'QUIZ' || !r.active) return '';
  const hit = (a, b) => !(a || []).length || !(b || []).length || a.some((x) => b.includes(x));
  return Object.keys(cf.routes || {}).find((k) => { const o = cf.routes[k]; return k !== key && o.type === 'QUIZ' && o.active && hit(o.units, r.units) && hit(o.quizCats, r.quizCats); }) || '';
}
// ───────── QASA 自動立案（12/24）─────────
// QASA 每小時把評分寫進 qaIn/{RID}；RRACT_QASync.gs 看到新的 WJ 就照這裡的規則開單，停在第 1 站等人補 L1／L2 再送出
/** 接 QASA 的路徑（啟用中、有勾「QASA 自動立案」） */
const wjRoutes = (cf) => Object.keys(cf.routes || {}).filter((k) => cf.routes[k].active && cf.routes[k].auto === 'qasa');
/** 哪一條路徑接這個單位的 WJ：只有一條就用那一條、不看單位；兩條以上時，先找有勾這個單位的，再用沒勾單位的那條 */
const wjRoute = (cf, unit) => { const l = wjRoutes(cf), us = (k) => cf.routes[k].units || []; return l.length < 2 ? l[0] || '' : l.find((k) => us(k).includes(unit)) || l.find((k) => !us(k).length) || ''; };
/** 兩條以上接 QASA 時不能勾到同一個單位，也不能兩條都不勾 */
function wjClash(cf, key, r) {
  if (r.auto !== 'qasa' || !r.active) return '';
  const hit = (a, b) => ((a || []).length && (b || []).length ? a.some((x) => b.includes(x)) : !(a || []).length && !(b || []).length);
  return Object.keys(cf.routes || {}).find((k) => { const o = cf.routes[k]; return k !== key && o.auto === 'qasa' && o.active && hit(o.units, r.units); }) || '';
}
// ───────── 同一個 RID 能不能再開一張（12/25）─────────
// 路徑設定 ridBy：沒設＝整個 RID 一張（WJ）；'agent'＝每位專員各一張（例如扣分平反）。只跟同一條路徑比，別條路徑有單只提示
/** 要一起比對的路徑：接 QASA 的路徑（可能依單位分成幾條）算同一條，其他只看自己 */
const ridLine = (cf, key) => { const rs = cf.routes || {}; return (rs[key] || {}).auto === 'qasa' ? Object.keys(rs).filter((k) => rs[k].auto === 'qasa') : [key]; };
/** 摘要裡擋住這筆 RID 的單（只看進行中）；agent＝要開給誰 */
const ridHit = (cf, key, rows, rid, agent) => rows.find((x) => x.status === 'open' && ridLine(cf, key).includes(x.route) && (x.rids || []).includes(rid) && ((cf.routes[key] || {}).ridBy !== 'agent' || (x.members || []).includes(agent)));
/** QASA 上的專員和單子不同：通知啟案人決定（啟案人是單位就通知整個單位）。用第 1 站的群組；第 1 站沒設通知，就用第一個不是交給專員或 TL 的站 */
function askDocs(c, cf, us, t) {
  const k = c.ridAsk, s = ((c.snap || {}).steps || []).filter((x) => x.no === 1 || !['member', 'member_tl'].includes(x.assignee)).find((x) => ntList(c, cf, x.no).length);
  if (!k || !s || c.status !== 'open') return [];
  const n0 = ntList(c, cf, s.no)[0], zh = (cf.seatalkGroups[n0.grp] || {}).lang === 'zh', nm = (e) => (us[e] || {}).name || String(e).replace(/@.*/, '');
  const n = Object.assign({}, n0, { id: 'ridask', when: 'enter', who: false, sup: false, dlg: false, plus: false, ini: true, mails: [],
    title: zh ? 'QASA 上的專員改了，請確認' : 'Agent changed in QASA, please confirm',
    text: zh ? `{單號} {標題}\nRID ${k.rid}\n案件上的專員：${nm(k.old)}\nQASA 上的專員：${nm(k.agent)}\n請到案件頁選「改成 ${nm(k.agent)}」或「維持 ${nm(k.old)}」` : `{case} {title}\nRID ${k.rid}\nAgent on the case: ${nm(k.old)}\nAgent in QASA: ${nm(k.agent)}\nOpen the case and choose which agent is correct.` });
  return [{ caseId: c.id, step: c.step, stepAt: c.stepAt || 0, due: c.due || 0, kind: 'enter', n, at: t, st: 'wait', tries: 0, made: t }];
}
/** 誰能決定：啟案人、路徑「誰補分類並送出」那個單位的人（TW QA，12/25）；管理員要先打開「代為處理」 */
const canPickAgent = (c, me) => !!c.ridAsk && c.status === 'open' && !!me && (isIni(c, me) || (me.role !== 'agent' && (c.snap || {}).autoBy === 'unit:' + me.unit) || adm());
/** 能不能直接換人：只有一位專員、一筆 RID 的單可以 */
const canSwap = (c) => { const ms = activeMembers(c); return ms.length === 1 && (ms[0].rids || []).filter((r) => !r.removed).length === 1; };
/** 改成 QASA 上的專員：原專員移出，回到第 1 站讓 QA 確認分類再送出。原專員階段填的內容收進 c.was，不留給新專員 */
function swapAgent(c, us) {
  const k = c.ridAsk, x = k.src, u = us[k.agent], old = activeMembers(c)[0], nm = (e) => (us[e] || {}).name || String(e).replace(/@.*/, '');
  if (!canSwap(c)) fail('這張單有多位專員或多筆 RID，不能直接換人。請終止後分開重開 / This case has several agents or RIDs; terminate it and open separate cases');
  if (!u || u.active === false) fail(`${k.agent} 不在使用者名單或已停用，請先到設定新增 / Agent is not on the user list or inactive`);
  const s1 = stepOf(c, 1), keep = s1.groups || [], f1 = {};
  keep.forEach((g) => { if ((c.fields.case || {})[g]) f1[g] = c.fields.case[g]; });
  c.was = (c.was || []).concat({ email: old.email, mid: old.id, step: c.step, at: now(), by: ME.email, fields: c.fields.case || {}, monitor: c.monitor && c.monitor.startAt ? { startAt: c.monitor.startAt, endAt: c.monitor.endAt } : null, ap: c.ap || null, disputes: c.disputes || [] });
  old.status = 'removed'; old.removedReason = 'agent';
  c.members.push({ id: 'm' + (c.members.length + 1), email: k.agent, tlAtCreate: u.sup || '', status: 'active', rids: [{ rid: k.rid, dispute: '' }] });
  c.title = String(c.title || '').split(nm(old.email)).join(nm(k.agent));
  if (String(c.scenario || '').trim() === String((c.src || {}).cmt || '').trim() && String(x.cmt || x.cmtEn || '').trim()) c.scenario = String(x.cmt || x.cmtEn).trim();
  c.src = x; c.fields.case = f1;
  ['ridAsk', 'ridKeep', 'returnedFrom', 'retFlag', 'retN', 'last', 'pend', 'from', 'sent', 'bN', 'ap', 'apPast', 'disputes', 'extN', 'postponed', 'ppN', 'stepsAt', 'suggest', 'via', 'been', 'monLook'].forEach((f) => { delete c[f]; });
  if (c.monitor) c.monitor = { items: c.monitor.items, days: c.monitor.days, startAt: 0, endAt: 0, small: false, autoItems: c.monitor.autoItems || [] };
  c.step = 1; c.stepAt = now(); c.done = {}; c.viewers = [];     // 原專員的 TL 不再看得到
  c.assignees = step1Who(c, us); c.due = stepDue(now(), s1);
  c.snap.steps.filter((s) => s.no !== 1).forEach((s) => resolveStep(s, c, us, now()));     // 換人後每一站都要找得到人
}
/** 案件上的 QA 評分資料（c.src）：from＝qasa 系統帶入、qa 手填 */
function qaSrc(x) {
  const o = { from: 'qasa', wj: x.wj !== false }; ['rid', 'agent', 'flow', 'qa', 'qaAt', 'doneAt', 'close', 'score', 'cmt', 'cmtEn'].forEach((k) => { o[k] = x[k] == null ? '' : x[k]; });
  const g = qaTag(x); if (g.keys.length) { o.cmt = g.cmt; o.cmtEn = g.cmtEn; o.tag = g.keys; if (g.bad.length) o.tagBad = g.bad; }
  return o;
}
/** QA 在評語最前面標的 L1／L2（12/26）：「02-01︿03-01︿評語」→ l2＝['0201', '0301']，bad＝不在清單或停用的，cmt、cmtEn＝拿掉標籤後的文字。QA 標籤頁 qatag.html 用同樣的格式 */
const TAG_HEAD = /^\s*(\d{2})\s*[-－–—]?\s*(\d{2})\s*[︿＾^]\s*/;
function qaTag(x) {
  const cut = (v) => { let s = String(v == null ? '' : v), m; const keys = []; while ((m = s.match(TAG_HEAD))) { if (!keys.includes(m[1] + m[2])) keys.push(m[1] + m[2]); s = s.slice(m[0].length); } return { keys, s: keys.length ? s.trim() : s }; };
  const a = cut(x.cmt), b = cut(x.cmtEn), keys = a.keys.length ? a.keys : b.keys, T = (CONF || {}).tags || {}, good = (k) => T[k] && T[k].active !== false;
  return { keys, l2: keys.filter(good), bad: keys.filter((k) => !good(k)), cmt: a.s, cmtEn: b.s };
}
const tagShow = (l) => l.map((k) => k.slice(0, 2) + '-' + k.slice(2)).join('、');
/** 路徑開了「有標籤就自動送出」：標籤都對得上、第 1 站沒有缺欄位，就直接進下一站；回傳有沒有送出。退回、換過專員、等 QA 決定專員的不自動送 */
function tagGo(c, us, cf) {
  const r = ((cf || {}).routes || {})[c.route] || {}, s1 = stepOf(c, 1);
  if (!r.tagGo || c.status !== 'open' || c.step !== 1 || c.returnedFrom || c.ridAsk || (c.was || []).length || !(c.l2 || []).length || ((c.src || {}).tagBad || []).length || missingOf(c, s1).length) return false;
  const to = isBtn(c.snap) ? (fwdBtn(s1) || {}).to : 2;
  if (!isStep(to)) return false;
  enterStep(c, to, us); viaSet(c, isBtn(c.snap) ? fwdBtn(s1) : null); c.viewers = viewersOf(c, us);
  return true;
}
/** 由 QASA 的一筆評分組出案件（還沒寫入）；x＝qaIn 的內容。autoBy＝誰補分類並送出：'qa' 原評分 QA、'unit:代碼' */
function wjCase(cf, us, x, id) {
  const u = us[x.agent], key = wjRoute(cf, (u || {}).unit || ''), r = cf.routes[key];
  if (!u) fail(`專員 ${x.agent} 不在 RRACT 使用者名單 / Agent not in user list`);
  if (!r) {
    const un = (k) => (((cf.units || {})[k] || {}).zh || k), l = wjRoutes(cf);
    fail(l.length ? `${u.name || x.agent} 是「${un(u.unit)}」的專員，但接 QASA 的路徑只勾了：${l.map((k) => `「${cf.routes[k].name.zh}」${(cf.routes[k].units || []).map(un).join('、')}`).join('；')} / No route takes QASA cases for this agent` : '沒有啟用中的路徑勾「QASA 自動立案」 / No active route takes QASA cases');
  }
  const by = r.autoBy || 'qa', q = us[x.qa] && us[x.qa].active !== false ? x.qa : '';
  if (by === 'qa' && !q) fail(`QA ${x.qa || '（空白）'} 不在 RRACT 使用者名單 / QA not in user list`);
  const t = now(), g = qaTag(x);
  const c = {
    id, type: r.type, route: key, routeName: r.name, snap: JSON.parse(JSON.stringify(r)),
    title: `WJ · ${u.name || x.agent.replace(/@.*/, '')} · ${x.rid}`, scenario: String(g.cmt || g.cmtEn || '').trim() || 'WJ', kind: (cf.caseTypes[r.type] || {}).kind || 'error', l2: typeShow(cf.caseTypes[r.type]).l2 ? g.l2 : [], severity: 'medium',
    source: typeShow(cf.caseTypes[r.type]).source ? 'online' : '', sopNode: typeShow(cf.caseTypes[r.type]).sopNode ? String(x.node || '') : '',
    initiator: by === 'qa' ? q : by, createdAt: t, status: 'open', result: '', src: qaSrc(x),
    members: [{ id: 'm1', email: x.agent, tlAtCreate: u.sup || '', status: 'active', rids: [{ rid: x.rid, dispute: '' }] }],
    fields: { case: {}, m: {} }, done: {}, viewers: [], monitor: monSnapshot(r), step: 1, stepAt: t, due: 0,
  };
  c.assignees = resolveStep(Object.assign({}, stepOf(c, 1), { assignee: by === 'qa' ? 'initiator' : by }), c, us, t);
  const s1 = stepOf(c, 1); c.due = stepDue(t, s1);   // 第 1 站也可以設期限：等人補 L1／L2
  r.steps.filter((st) => st.no !== 1).forEach((st) => resolveStep(st, c, us, t));   // 後面每一站都要找得到人，不要開到一半才卡住
  c.viewers = viewersOf(c, us);
  return c;
}
/** 達標標準的文字（12/21）：跟著路線的判定方式；平均以外都是每次都要達標 */
function intakeStd(x, r) {
  const it = ((r && r.monitorItems) || []).find((m) => m.type === 'score');
  if (it && it.judge !== 'avg') return `立案後新考的 ${it.times || x.n} 次每次都 ≥ ${it.target}`;
  return `立案後新考的近 ${x.n} 次平均 ≥ ${x.target}`;
}
/** 開單前把每一站都試算一次，有違反職責分離或找不到人就擋下（RRTP 立案也用這一份） */
function tryRoute(c, us) {
  c.snap.steps.forEach((st) => resolveStep(st, c, us, now()));
  // 送單的人不能處理下一站（職責分離 appeal）：先確認換人後還找得到處理的人
  c.snap.steps.forEach((st) => (st.btns || []).forEach((bt) => {
    const to = isStep(bt.to) ? stepOf(c, bt.to) : null;
    if (to && sodOf(to) === 'appeal') resolveStep(st, c, us, now()).forEach((h) => resolveStep(to, Object.assign({}, c, { from: h.email }), us, now()));
  }));
}
function intakeQinfo(x, r) {
  const sc = (x.scores || []).map((s) => `${mdOf(s.at)} ${s.v}`).join('、');
  const q = x.qavg || [];
  const o = { trigger: `近 ${x.n} 次${x.catName || '晨練'}平均未達標（${sc}），門檻 ${x.target}，平均 ${x.avg}`, recent: String(x.avg), std: intakeStd(x, r) };
  if (q[0] != null) o.q1 = q[0] + '%';
  if (q[1] != null) o.q2 = q[1] + '%';
  return o;
}
const intakeTitle = (x, u) => `測驗成績改善 · ${(u && u.name) || String(x.email).replace(/@.*/, '')} · ${dayKey(x.at || now())}`;
const intakeScenario = (x, r) => `${intakeQinfo(x, r).trigger}。期望${intakeStd(x, r)}。（由 RRTP 長期追蹤建議立案）`;
/** 這位專員進行中的測驗改善單（含處置分支）；沒有回傳空字串 */
async function openQuizCase(email) {
  const rows = await sumsOf(await whoAmI(), await conf(), ['QUIZ']);
  const o = rows.find((r) => r.type === 'QUIZ' && r.status === 'open' && (r.members || []).includes(email));
  return o ? o.id : '';
}
/** 看得到這張單的人。12/22：成員本人不直接放進來，輪到他處理（assignees）才看得到，處理過的留在 c.viewers；BPO 的單到 TL 為止，專員看不到 */
// 12/23：代理人、路徑設定的「關注人」（snap.watch，只能看）也看得到；順便更新 c.dlg
function viewersOf(c, us) {
  const ms = activeMembers(c).map((m) => m.email);
  c.dlg = deputiesOf(c, us);
  const watch = ((c.snap || {}).watch || []).flatMap((r) => ruleRaw(r, c, us)).map((x) => x.email).filter((e) => e && us[e] && us[e].active !== false && !ms.includes(e));
  return uniq((iniUnit(c) ? [] : [c.initiator]).concat(isItem(c) ? uniq([c.pic, c.pic2]) : [], watch, c.dlg.map((a) => a.email), ms.map((e) => (us[e] || {}).sup), (c.assignees || []).map((a) => a.email), (c.disputes || []).flatMap((d) => (d.who || []).concat([d.by])), c.viewers || []));
}
/** 群組的通知方式（12/25）：bot＝SeaTalk Bot（群組 ID）、hook＝系統帳號（webhook）。以前存的沒有 via，有群組 ID 才當成 Bot */
const ntVia = (g) => (g || {}).via || ((g || {}).gid ? 'bot' : 'hook');
// ───────── SeaTalk 通知（12/23）─────────
// 每一站自己的通知：steps[].notify = [{ id, when, days（期限前幾天）, from（逾期第幾天開始）, repeat（逾期每天發）, time（每日彙總的時間 HH:MM）, title、text 自訂文字（{單號}、{欄位組.欄位}）, grp（SeaTalk 群組代碼）, who 處理人, sup 處理人的主管, dlg 處理人的代理人, ini 啟案人, mails, type: card／text }]
// 存檔時站別、期限、處理人有變，就寫一筆 notifyQ（什麼時候發、發什麼）；Apps Script 每分鐘發時間到的。這裡不碰 webhook
// Hourly_RRACT_Quiz_Sync.py 的 notify_docs 要一起改
const NT_WHEN = { enter: ['進到這一站', 'Enters this step'], before: ['期限前', 'Before due'], overdue: ['逾期', 'Overdue'], return: ['被退回到這一站', 'Returned to this step'], close: ['從這一站結案', 'Closed from this step'],
  owe: ['有項目要補', 'Something to add'], daily: ['每日彙總', 'Daily summary'] };     // owe、daily 只有追蹤站能用；daily 由 Apps Script 每天整理一次，不排進 notifyQ
// 自訂標題、內文可以插入的案件資料（12/23）：[中文, 英文]，兩種寫法都認得；實際代入在 RRACT_Notify.gs 的 fill
const NT_TOKENS = [['單號', 'case'], ['標題', 'title'], ['專員', 'agent'], ['專員帳號', 'agent id'], ['專員 Email', 'agent email', '專員 email'], ['站名', 'step'], ['期限', 'due'], ['剩幾天', 'days left'], ['逾期幾天', 'days overdue'], ['退回原因', 'reason'], ['要補的項目', 'missing items'], ['退回說明', 'remark'], ['對象', 'subject'], ['PIC', 'pic'],
  ['RID', 'rid'], ['Case Type', 'case type'], ['QA', 'qa'], ['QA 完成時間', 'qa time', 'qa 完成時間'], ['扣分內容', 'qa comment'], ['案件連結', 'case link']];     // 12/24：QASA 帶入的資料，Apps Script 的 message 也要一起改
/** 文字通知最下面要不要附案件連結（12/29）：取消勾選、或內文自己放了 {案件連結} 就不附 */
const ntLink = (n) => n.type === 'text' && !n.noLink && !/\{\s*(案件連結|case link)\s*\}/i.test(n.text || '');
const NT_QA = ['Case Type', 'QA', 'QA 完成時間', '扣分內容'];     // 只有接 QASA 的路徑才有
const NT_MON = ['owe', 'daily'];
const ORIG = new WeakMap();   // 案件讀進來時的樣子，存檔時拿來比
const ntSnap = (c) => ({ status: c.status, step: c.step, stepAt: c.stepAt || 0, due: c.due || 0, who: (c.assignees || []).map((a) => a.email), dl: (c.dlg || []).map((a) => a.email) });
/** 期限提醒、逾期只在台灣時間 9:00–20:00 發，其他時間順延到早上 9 點 */
function ntHours(ms) { const H = 3600000, d = Math.floor((ms + 8 * H) / DAY) * DAY - 8 * H, h = (ms - d) / H; return h < 9 ? d + 9 * H : h >= 20 ? d + DAY + 9 * H : ms; }
const twDay = (ms) => Math.floor((ms + 8 * 3600000) / DAY) * DAY - 8 * 3600000;     // 台灣時間當天 0 點
/** 工作天的站，遇到假日再順延到上班日早上 9 點 */
function ntAt(ms, step) { let x = ntHours(ms); while (isWork(step) && dayOff(x)) x = twDay(x) + DAY + 9 * 3600000; return x; }
/** 開單後路徑升版了，舊單的這一站對到現在路徑的哪一站：先比站名，站名改過就比站號＋處理人；對不上回傳 undefined（12/30） */
function ntStep(c, r, no) {
  const os = (c.snap || {}).steps || [], ns = r.steps || [], o = os.find((s) => s.no === no), zh = (s) => (s.name || {}).zh;
  if (r.version === (c.snap || {}).version) return ns.find((s) => s.no === no);
  if (!o) return undefined;
  const same = (s) => s.action === o.action && zh(s) === zh(o), l = ns.filter(same);
  return l.find((s) => s.no === no) || l[0] || ns.find((s) => s.no === no && s.action === o.action && s.assignee === o.assignee && !os.some((x) => x !== o && zh(x) === zh(s)));
}
/** 這一站的通知設定：一律用現在的設定（改通知馬上生效）；那一站在現在的路徑對不上，才用開單時的。all＝群組已經刪掉的也列出來 */
function ntList(c, cf, no, all) {
  const r = ((cf || {}).routes || {})[c.route], s = (r && ntStep(c, r, no)) || ((c.snap || {}).steps || []).find((x) => x.no === no);
  return ((s || {}).notify || []).filter((n) => all || ((cf || {}).seatalkGroups || {})[n.grp]);
}
/** 早就排好的提醒（期限前、逾期），發送時換成現在的設定；那則通知已經刪掉回傳 null，不用發（12/30） */
const ntFresh = (q, c, cf) => (['before', 'overdue'].includes(q.kind) && q.n && q.n.id ? ntList(c, cf, q.step, true).find((n) => n.id === q.n.id && n.when === q.kind) || null : q.n);
function notifyDocs(p, c, cf, t) {
  const cur = ntSnap(c), out = [], add = (n, kind, step, at) => out.push({ caseId: c.id, step, stepAt: cur.stepAt, due: cur.due, kind, n, at, st: 'wait', tries: 0, made: t });
  if (cur.status !== 'open') { if (p && p.status === 'open') ntList(c, cf, p.step).filter((n) => n.when === 'close').forEach((n) => add(n, 'close', p.step, t)); return out; }
  const list = ntList(c, cf, cur.step), moved = !p || p.status !== 'open' || p.step !== cur.step || p.stepAt !== cur.stepAt;
  const back = moved && (c.retFlag === c.step || (c.step === 1 && !!p) || (c.last && c.last.kind === 'ret' && c.last.at >= cur.stepAt));
  if (moved || cur.who.some((e) => !p.who.includes(e))) {   // 換站，或換了處理人
    const ret = back ? list.filter((n) => n.when === 'return') : [];
    // 「進到這一站」可以指定從哪顆按鈕進來（12/29）：有指定的就只發指定的，沒有才發不限的
    const en = list.filter((n) => n.when === 'enter'), hit = c.via && c.via.at === cur.stepAt ? en.filter((n) => n.via === c.via.b) : [];
    const any = en.filter((n) => !n.via), old = c.via && !((((cf || {}).routes || {})[c.route] || {}).steps || []).some((s) => (s.btns || []).some((b) => b.id === c.via.b));
    // 舊單按的按鈕在現在的路徑已經沒有，又每一則都指定了按鈕：發第一則，不要漏通知
    (ret.length ? ret : hit.length ? hit : any.length || !old ? any : en.slice(0, 1)).forEach((n) => add(n, back ? 'return' : 'enter', cur.step, t));
  }
  const step = stepOf(c, cur.step) || {};
  if (cur.due && (moved || p.due !== cur.due)) list.forEach((n) => {
    if (n.when === 'before') { const at = ntAt(addDue(cur.due, -n.days, step), step); if (at > t && at < cur.due) add(n, 'before', cur.step, at); }
    // 日曆天的站：一逾期就算第 1 天。工作天的站：到期後的第 1 個上班日算第 1 天，早上 9 點發
    if (n.when === 'overdue') { const from = n.from || 1, at = isWork(step) ? twDay(addDue(cur.due, from, step)) : cur.due + 60000 + (from - 1) * DAY; add(n, 'overdue', cur.step, ntAt(Math.max(at, t), step)); }
    // 前面的項目要等觀察期滿才知道沒達標：先排一則，發的時候再看是不是真的要補
    if (n.when === 'owe' && ((c.monitor || {}).items || []).some((it) => { const d = depOf(it, c.monitor.items), u = d && c.monitor.items.find((y) => y.id === d.item); return u && d.when === 'miss' && u.type !== 'score'; })) add(n, 'owe', cur.step, ntAt(Math.max(c.monitor.endAt + 60000, t), step));
  });
  return out;
}
/** 一筆追蹤紀錄有沒有達標：true／false；證據、回報、比率這類沒有單筆標準的回傳 null */
const monResult = (it, e) => (e.absent ? false : it.type === 'caselog' || it.type === 'wjcount' ? (e.result === 'void' || !e.result ? null : e.result !== 'wj') : it.type === 'score' || it.type === 'daily' ? (it.type === 'score' ? Number(e.value) >= it.target : passes(Number(e.value), it)) : null);
/** 要補的項目（例如沒達標要補證據）：[{ e 成員, nm 項目名稱, k }] */
const oweList = (c, ents, t) => (c.monitor ? activeMembers(c).flatMap((m) => monOwe(c.monitor, ents, m.id, t).map((x) => ({ e: m.email, nm: x.it.name, k: `${m.id}|${x.it.id}` }))) : []);
/** 存了追蹤資料後，多出要補的項目就通知。p＝存檔前的樣子，was／ents＝存檔前、後的紀錄（cases/{id}/mon） */
function oweDocs(p, c, cf, was, ents, t) {
  if (c.status !== 'open' || c.step !== p.step || c.stepAt !== p.stepAt) return [];
  const had = oweList(c, was, t).map((x) => x.k);
  if (!oweList(c, ents, t).some((x) => !had.includes(x.k))) return [];
  return ntList(c, cf, c.step).filter((n) => n.when === 'owe').map((n) => ({ caseId: c.id, step: c.step, stepAt: c.stepAt, due: c.due || 0, kind: 'owe', n, at: t, st: 'wait', tries: 0, made: t }));
}
// 訊息裡的欄位：存成 {欄位組代碼.欄位代碼}（改名不會壞），畫面上顯示 {欄位組／欄位}
const NT_REF = /^([A-Za-z0-9_]+)\.([A-Za-z0-9_]+)$/;
const ntDec = (s, fs) => String(s || '').replace(/\{([^{}]*)\}/g, (m, k) => { const r = k.match(NT_REF), G = r && fs[r[1]], f = G && G.fields.find((y) => y.key === r[2]); return f ? `{${G.name.zh}／${f.name.zh}}` : m; });
const ntEnc = (s, fs) => String(s || '').replace(/\{([^{}]*)\}/g, (m, k) => {
  for (const [g, G] of Object.entries(fs)) for (const f of G.fields) if (`${G.name.zh}／${f.name.zh}` === k.trim()) return `{${g}.${f.key}}`;
  return m;
});
/** 前面站填過的欄位 → 訊息文字：選項、人員換成名稱，長文字截到 200 字，連結只寫幾個，沒填是「—」，多位成員一人一行 */
const asList = (v) => (Array.isArray(v) ? v : [v]);
/**
 * 測驗單自動組的句子換成英文（12/28）：標題、觸發原因、達標標準、輔導原因與期望，RRACT 和 RRTP 組的都認得
 * 只在顯示時換，存的內容不動；人改過、對不上固定句型的照原文
 */
function quizEn(text) {
  const s = String(text == null ? '' : text), x = s.trim(), cat = (v) => v.replace(/晨練/g, 'Morning Quiz').trim();
  let m;
  if (/^測驗成績改善 · /.test(x)) return x.replace('測驗成績改善', 'Quiz improvement');
  if ((m = x.match(/^(近|連續) (\d+) 次(.*?)(?:平均)?未達標（([^（）]*)），門檻 ([\d.]+)，平均 ([\d.]+)$/))) return `${m[1] === '近' ? `Average of the last ${m[2]} ${cat(m[3])} scores is` : `Last ${m[2]} ${cat(m[3])} scores in a row are`} below target (${m[4].split('、').join(', ')}); target ${m[5]}, average ${m[6]}`;
  if ((m = x.match(/^立案後新考的 (\d+) 次每次都 ≥ ([\d.]+)$/))) return `Each of the next ${m[1]} scores after the case opens ≥ ${m[2]}`;
  if ((m = x.match(/^立案後新考的近 (\d+) 次平均 ≥ ([\d.]+)$/))) return `Average of the ${m[1]} most recent scores after the case opens ≥ ${m[2]}`;
  if ((m = x.match(/^([^。]+)。期望([^。]+)。（由 RRTP 長期追蹤建議立案）$/))) {
    const a = quizEn(m[1]), b = quizEn(m[2]);
    if (a !== m[1] && b !== m[2]) return `${a}. Goal: ${b}. (Suggested by RRTP long-term tracking)`;
  }
  return s;
}
// ───────── 填寫內容的自動翻譯（12/31）─────────
// 送出後由 Apps Script（RRACT_Translate.gs）翻好，存在 caseTr/{單號}：t＝{ 原文代碼_語言: 譯文 }、bad＝{ 同上: 失敗次數 }
// 用原文內容當代碼，不管文字出現在哪個欄位、哪筆紀錄都找得到；原文改了代碼就不同，會重翻。案件本身不存譯文
let TRN = {};
const trSet = (x) => { TRN = x || {}; };
const trClean = (s) => String(s == null ? '' : s).trim();
/** 文字的代碼（53 位元雜湊） */
function trHash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 'h' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** 文字是中文還是英文；只有連結、數字、代號（WJ、RCA）的不用翻，回傳空白 */
function trLang(v) {
  const s = trClean(v).replace(/https?:\/\/\S+|\S+@\S+/g, ' '), zh = (s.match(/[\u4e00-\u9fff]/g) || []).length, la = s.match(/[A-Za-z]{2,}/g) || [];
  if (!zh && la.every((w) => w === w.toUpperCase())) return '';
  return zh >= la.length ? 'zh' : 'en';
}
const trTo = (v) => ({ zh: 'en', en: 'zh' }[trLang(v)] || '');
const trKey = (v, to) => trHash(trClean(v)) + '_' + to;
/** 譯文；不用翻或還沒翻好回傳空白 */
const trText = (v, to) => (trTo(v) === to ? (TRN.t || {})[trKey(v, to)] || '' : '');
const trBad = (v, to) => ((TRN.bad || {})[trKey(v, to)] || 0) >= 3;
/** 紀錄裡人寫的 Remark：拿掉「→ 2：」和追蹤更新後面的筆數。系統寫的不翻 */
const trNote = (l) => (l.by === 'rr-scheduler' || l.auto ? '' : trClean(l.act === 'mon_update' ? String(l.note || '').replace(/\s*（\d+）$/, '') : String(l.note || '').replace(/^→\s*\d+[:：]\s*/, '')));
/** 這張單要翻的文字：多行文字欄位、案件說明、建議、每次送出的 Remark、追蹤的說明。人名、連結、單行欄位、選項不翻 */
function trTexts(c, logs, ents) {
  const out = [], add = (v) => { const s = trClean(v), to = trTo(s); if (to && !(to === 'en' && quizEn(s) !== s) && !out.includes(s)) out.push(s); };
  const box = (gs) => Object.entries(gs || {}).forEach(([g, kv]) => ((FIELDS[g] || {}).fields || []).filter((f) => f.type === 'text').forEach((f) => add((kv || {})[f.key])));
  const src = c.src || {};
  if (!(src.from === 'qasa' && src.cmtEn && c.scenario === trClean(src.cmt))) add(c.scenario);     // QASA 的扣分內容已經有英文
  add(c.suggest);
  box((c.fields || {}).case); activeMembers(c).forEach((m) => box(((c.fields || {}).m || {})[m.id]));
  (logs || []).forEach((l) => add(trNote(l)));
  if (c.last && !c.last.auto) add(c.last.note);
  if (c.ap) ['reason', 'decNote', 'corNote'].forEach((k) => add(c.ap[k]));
  (ents || []).forEach((e) => { if (e.by !== 'rr-scheduler') add(e.note); });
  return out;
}
/** 字典：[不要翻, 中文, English, 中文其他寫法, English other forms]，設定頁存過就用設定的 */
const DICT_DEFAULT = [
  [0, '平反駁回', 'Appeal rejected', '駁回平反', ''],
  [0, '平反成立', 'Appeal upheld', '', ''],
  [0, '平反', 'Appeal', '申訴、提出平反', ''],
  [0, '錯誤判斷', 'Wrong Judgement', '', 'wrong judgment、misjudgement、misjudgment'],
  [0, '真實退貨原因', 'Real Return Reason', '真實原因', 'actual return reason'],
  [0, '有效協議', 'valid agreement', '協議成立', 'valid agreements'],
  [0, '雙方協議', 'mutual agreement', '達成協議', 'buyer-seller agreement'],
  [0, '補寄', 'resend', '重寄、再寄', 'resent、re-sent、reship、reshipment'],
  [0, '缺件', 'missing item', '少件、漏寄', 'missing items、incomplete item'],
  [0, '錯誤包裹', 'wrong item', '寄錯商品', 'wrong items、wrong parcel'],
  [0, '套組', 'bundle', '組合商品', 'bundles'],
  [0, '贈品', 'free gift', '', 'free gifts、freebie'],
  [0, '證據效力', 'evidence validity', '', 'validity of evidence'],
  [0, '放寬條件', 'relaxed rule', '', 'relaxed rules'],
  [0, '買家分級', 'buyer tier', '', 'buyer tiers'],
  [0, '貨態', 'parcel status', '物流狀態', 'shipment status、logistics status'],
  [0, '退款金額', 'refund amount', '', 'refund amounts'],
  [0, '部分退款', 'partial refund', '', 'partial refunds'],
  [0, '工單', 'ticket', '', 'tickets'],
  [0, '專員', 'agent', '', 'agents'],
  [0, '晨練', 'Morning Quiz', '', 'morning quiz'],
  [0, '陪同審件', 'side-by-side case review', '', ''],
  [0, '一對一講解', 'one-on-one coaching', '', ''],
  [0, '預防措施', 'preventive action', '', 'preventive actions'],
  [0, '專員疏漏', 'agent oversight', '粗心、疏忽', 'carelessness、careless mistake'],
  [0, '鑑賞期', 'cooling-off period', '', ''],
  [1, 'WJ', 'WJ', '', ''],
  [1, 'RCA', 'RCA', '', ''],
  [1, 'RID', 'RID', '', ''],
  [1, 'SPX', 'SPX', '', ''],
  [1, 'SOP', 'SOP', '', ''],
  [1, 'DMS', 'DMS', '', ''],
  [1, 'QASA', 'QASA', '', ''],
  [1, 'RRACT', 'RRACT', '', ''],
  [1, 'RRTP', 'RRTP', '', ''],
  [1, 'SeaTalk', 'SeaTalk', '', ''],
  [1, 'BPO', 'BPO', '', ''],
  [1, 'TL', 'TL', '', ''],
  [1, 'QA', 'QA', '', ''],
  [1, 'TW', 'TW', '', ''],
  [1, 'Mall', 'Mall', '', ''],
  [1, 'Nesting', 'Nesting', '', ''],
  [1, 'Node', 'Node', '', ''],
  [1, 'Flow A', 'Flow A', '', ''],
  [1, 'Flow B', 'Flow B', '', ''],
  [1, 'Flow C', 'Flow C', '', ''],
  [1, 'Training', 'Training', '', ''],
];
const dictOf = (cf) => ((cf || {}).dict ? cf.dict : DICT_DEFAULT.map(([keep, zh, en, zh2, en2]) => ({ keep: !!keep, zh, en, zh2, en2 })));
function ntField(c, us, g, k, zh) {
  const f = ((FIELDS[g] || {}).fields || []).find((y) => y.key === k), T = (a, b) => (zh ? a : b), nm = (e) => (us[e] || {}).name || String(e).replace(/@.*/, '');
  if (!f) return '—';
  const val = (v) => {
    if (v == null || String(v).trim() === '' || (Array.isArray(v) && !v.length)) return '—';
    if (f.type === 'link') { const n = linksOf(v).length; return T(`${n} 個連結或檔案`, `${n} link(s) or file(s)`); }
    if (f.type === 'person') return nm(v);
    if (f.type === 'select' || f.type === 'multi') return asList(v).map((o) => (OPT_NAME[o] ? T(OPT_NAME[o].zh, OPT_NAME[o].en || OPT_NAME[o].zh) : o)).join(T('、', ', '));
    const s = (trText(v, zh ? 'zh' : 'en') || (zh ? String(v) : quizEn(v))).trim(); return s.length > 200 ? s.slice(0, 200) + T('…（詳見案件）', '… (see the case)') : s;
  };
  if (f.lv !== 'member') return val((((c.fields || {}).case || {})[g] || {})[k]);
  const ms = activeMembers(c), one = (m) => val((((((c.fields || {}).m || {})[m.id]) || {})[g] || {})[k]);
  return ms.length === 1 ? one(ms[0]) : ms.map((m) => `${nm(m.email)}${T('：', ': ')}${one(m)}`).join('\n');
}
/** 一次寫入案件、摘要、紀錄；通知另外寫，寫不進去不影響案件 */
async function commit(c, logs, us) {
  if (c.ridAsk && c.status !== 'open') fail('QASA 上這筆 RID 的專員改了，請 QA 先在案件頁選要改成誰，再結案 / The agent changed in QASA. QA must choose the agent before it can be closed');
  c.updatedAt = now();
  c.viewers = viewersOf(c, us);
  const o0 = ORIG.get(c), was = o0 ? o0.who.concat(o0.dl) : [ME.email];     // 這次動作之前的處理人和代理人
  const ops = [{ op: 'set', path: 'cases/' + c.id, data: c }, { op: 'set', path: 'caseSummaries/' + c.id, data: summaryOf(c, us) }];
  (logs || []).forEach((l) => ops.push({ op: 'set', path: `cases/${c.id}/log/${logId()}`, data: Object.assign({ at: now(), by: ME.email, actingFor: '', step: c.step, note: '' }, l, actedFor(c, l, was) ? { ovr: true } : {}) }));
  await S.batch(ops);
  await queueNotify(c.id, async () => { const l = notifyDocs(ORIG.get(c), c, await conf(), now()); ORIG.set(c, ntSnap(c)); return l; });
  return c;
}
/** 改了代理人（或停用）：這些人手上、還有這些人在代理的單，更新代理人和看得到的人，不留處理紀錄 */
const dlgSig = (u) => JSON.stringify([u.delegates || [], u.active !== false]);
async function refreshDeputies(emails) {
  if (!emails.length) return;
  const us = await users(), rows = (await S.list('caseSummaries')).filter((r) => r.status === 'open' && (r.assignees || []).concat(r.dlg || []).some((e) => emails.includes(e)));
  for (const r of rows) {
    const c = await loadCase(r.id), was = JSON.stringify(c.dlg || []);
    c.viewers = viewersOf(c, us);
    if (JSON.stringify(c.dlg) === was) continue;
    const s = summaryOf(c, us);
    await S.batch([{ op: 'update', path: 'cases/' + c.id, data: { dlg: c.dlg, viewers: c.viewers } }, { op: 'update', path: 'caseSummaries/' + c.id, data: { dlg: s.dlg, dlgFor: s.dlgFor, viewers: s.viewers } }]);
  }
}
/** 把通知排進清單；失敗只提示，不影響案件 */
async function queueNotify(id, make) {
  try {
    const nq = await make();
    if (nq.length) await S.batch(nq.map((x) => ({ op: 'set', path: `notifyQ/${id}_${logId()}`, data: Object.assign(x, { by: ME.email }) })));
  } catch (e) { console.error('notifyQ', e); window.dispatchEvent(new CustomEvent('rract-notify-fail', { detail: e.message })); }
}
/** 進到某一步：解析執行者、重算期限、清掉這一步的完成標記 */
/** 期限往後加幾天：步驟設成台灣工作天時跳過假日（假日表在第 3 段做；沒有假日表就只跳過週末） */
const isWork = (step) => !!(step && step.dueUnit === 'work');
/** 台灣放不放假：週末、假日表；補班日要上班 */
function dayOff(t) { const h = (CONF || {}).holidays || {}, k = dayKey(t), wd = new Date(t).getDay(); return (h.on || []).includes(k) ? false : (h.off || []).includes(k) || wd === 0 || wd === 6; }
/** days 可以是負的（往前算，期限前提醒用） */
function addDue(from, days, step) {
  if (!isWork(step)) return from + days * DAY;
  const d = days < 0 ? -1 : 1;
  let t = from, n = 0;
  while (n < Math.abs(days)) { t += d * DAY; if (!dayOff(t)) n++; }
  return t;
}
/** 這一站的期限：設天數就往後加；設「當天」（dueDay＝截止時間，例如 18:00）就是進站當天的那個時間，已經過了或工作天的站遇到假日就往後一天；都沒設回傳 0（12/26） */
function stepDue(from, step) {
  if (!step) return 0;
  if (step.due) return addDue(from, step.due, step);
  if (!step.dueDay) return 0;
  const [h, m] = step.dueDay.split(':').map(Number);
  let t = twDay(from) + h * 3600000 + m * 60000;
  while (t <= from || (isWork(step) && dayOff(t))) t += DAY;
  return t;
}
/** 逾期第幾天：工作天的站不算假日 */
function lateDays(due, t, step) {
  let n = 0;
  for (let d = day0(due) + DAY; d <= day0(t); d += DAY) if (!isWork(step) || !dayOff(d)) n++;
  return Math.max(1, n);
}
function enterStep(c, no, us) {
  delete c.retFlag;   // 往下走或重新送出，就不再是「退回重寫」
  const step = stepOf(c, no);
  if (!step) { c.status = 'closed'; c.assignees = []; c.due = 0; return; }
  { const a = apCfg(c.snap); if (a && no > a.no) c.apPast = true; }   // 已經過了可以平反的那一站
  c.step = no; c.stepAt = now(); c.done = {}; delete c.monLook; if (c.monitor) delete c.monitor.retDue;
  if (!(c.been || []).includes(no)) c.been = (c.been || []).concat(no);     // 到過哪些站（12/30）
  c.assignees = resolveStep(step, c, us, now());
  c.due = stepDue(now(), step);
  if (step.action === 'monitor' && c.monitor) {
    // 觀察期從進到這一步開始；延長觀察時由 extend 設定新的結束日
    if (!c.monitor.startAt) c.monitor.startAt = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    if (!c.monitor.endAt || c.monitor.endAt < now()) c.monitor.endAt = c.monitor.startAt + (c.monitor.days || step.due || 14) * DAY;
    c.due = monBase(c.monitor);   // 測驗成績：觀察期滿的隔天還有一天可以補分數或勾原因，過了那天才算逾期（自動展延，12/15）
  }
}
/** 這張單輪到我處理的部分：自己的優先；自己沒有份（或已經送出）才看代理別人的 */
function myAssign(c) {
  const own = (c.assignees || []).filter((a) => a.email === ME.email);
  return own.length ? own : (c.dlg || []).filter((a) => a.email === ME.email).map((a) => ({ email: a.email, actingFor: a.for, mid: a.mid || '' }));
}
/** 誰能終止：管理員；啟案人（設定可關）；勾選的單位；結案步驟有開「終止」選項時，這一步的處理人（12/18） */
function canTerminate(c, me, cf) {
  if (c.status !== 'open') return false;
  if (adm()) return true;
  const w = termWhoOf(cf);
  if (w.initiator && isIni(c, me)) return true;
  if ((w.units || []).includes(me.unit)) return true;
  const step = stepOf(c, c.step);
  if (step && !isBtn(c.snap) && step.action === 'close' && !step.branch && closeOptsOf(c.snap, step).cancel.on && myAssign(c).length) return true;
  return false;
}
// 管理員「代為處理」（12/23）：平常關著，管理員和其他人一樣只能處理輪到自己的單；打開才能動別人的站、改派、終止、刪除。
// 30 分鐘沒有操作就自動關，重新整理或重新登入也會關。這是防止按錯，不是權限（規則沒有變）
const OVR_MS = 30 * 60000;
let ovrTill = 0;
const adm = () => !!(ME && ME.isAdmin) && ovrTill > now();
const needAdm = () => { if (!ME.isAdmin) fail('只有管理員可以做這個動作 / Admins only'); if (!adm()) fail('請先打開右上角的「代為處理」 / Turn on "Act for others" first'); };
/** 不給參數＝查還剩幾毫秒；true／false＝開關；'touch'＝有操作，開著的話重新計時 */
function override(v) {
  if (v === true) ovrTill = ME && ME.isAdmin ? now() + OVR_MS : 0;
  else if (v === false) ovrTill = 0;
  else if (v === 'touch' && adm()) ovrTill = now() + OVR_MS;
  return adm() ? ovrTill - now() : 0;
}
/** 這個動作是不是代替別人做的（紀錄要寫出來） */
function actedFor(c, l, who) {
  if (!adm() || l.auto || l.act === 'comment' || who.includes(ME.email)) return false;
  if (l.act === 'cancel' && isIni(c, ME)) return false;
  return !(/^d_/.test(l.act) && (c.disputes || []).some((d) => (d.who || []).includes(ME.email)));
}
/**
 * 建一張「事項」的單（12/24）：網頁手動開單和 RR Helper（RRACT_SopWeb.gs）共用，只組出內容、不寫入
 * b＝{ type, route, title, scenario, suggest, severity, subj { name, loc, url, pid, pages }, pic, pic2, cls { sheet, flow, scope, type, prio }, shots [Drive 檔案 ID], vals, src }；by＝啟案人
 */
function itemCase(cf, us, b, by, id) {
  const r = cf.routes[b.route], sj = b.subj || {}, S1 = (v, n) => String(v || '').trim().slice(0, n || 200), pic = S1(b.pic).toLowerCase(), pic2 = S1(b.pic2).toLowerCase(), k = b.cls || {};
  if (!filled(b.title)) fail('請填標題 / Title is required');
  if (!filled(b.scenario)) fail('請填內容說明 / Description is required');
  if (!filled(sj.name)) fail('請填對象，例如哪一份講義 / Subject is required');
  if (filled(sj.url) && !/^https:\/\/\S+$/.test(S1(sj.url, 500))) fail('對象的連結要以 https:// 開頭 / The subject link must start with https://');
  if (r.steps.some((s) => s.assignee === 'pic') && !pic) fail('請選 PIC / Choose a PIC');
  if (pic) picOk(us, pic);
  if (pic2) { picOk(us, pic2); if (pic2 === pic) fail('副 PIC 不能和 PIC 同一人 / The second PIC must be someone else'); }
  const c = { id, type: b.type, route: b.route, routeName: r.name, snap: JSON.parse(JSON.stringify(r)), title: S1(b.title, 80), scenario: S1(b.scenario, 5000), kind: 'item', l2: [], severity: b.severity || 'medium', source: '', sopNode: '',
    initiator: by, createdAt: now(), status: 'open', result: '', members: [], fields: { case: {}, m: {} }, done: {}, viewers: [], monitor: null,
    subj: Object.assign({ name: S1(sj.name, 120), url: S1(sj.url, 500), loc: S1(sj.loc, 120) }, sj.pid ? { pid: S1(sj.pid), pages: (sj.pages || []).map(String).slice(0, 20) } : {}), pic, pic2, plus: [],
    cls: { sheet: S1(k.sheet), flow: S1(k.flow), scope: S1(k.scope), type: S1(k.type), prio: S1(k.prio) }, shots: (b.shots || []).filter(Boolean).slice(0, 4) };
  if (filled(b.suggest)) c.suggest = S1(b.suggest, 5000);
  if (b.src) c.src = b.src;
  const s1 = r.steps[0];
  (s1.groups || []).filter((g) => FIELDS[g]).forEach((g) => { const kv = (((b.vals || {}).case || {})[g]) || {}, keep = {}; FIELDS[g].fields.filter((f) => f.lv === 'case' && filled(kv[f.key])).forEach((f) => { keep[f.key] = kv[f.key]; }); c.fields.case[g] = keep; });
  const miss = missingOf(c, s1); if (miss.length) fail(`還有 ${miss.length} 個必填欄位沒填 / ${miss.length} required field(s) missing`);
  r.steps.forEach((s) => resolveStep(s, c, us, now()));   // 每一站都要先找得到人，不要開到一半才卡住
  enterStep(c, fwdBtn(s1).to, us); viaSet(c, fwdBtn(s1));
  return c;
}
/** 換 PIC（12/24）：管理員（要開代為處理）、目前的 PIC 和他的主管、現在的處理人、啟案人 */
const canSetPic = (c, me, us) => c.status === 'open' && isItem(c) && (adm() || [c.pic, c.pic2, c.initiator, ((us || {})[c.pic] || {}).sup].includes(me.email) || myAssign(c).length > 0);
/** PIC 要是在職的 TW 人員或非專員 */
function picOk(us, e) { const u = us[e]; if (!u || u.active === false) fail('PIC 不在使用者名單或已停用 / PIC is not an active user'); if (u.role === 'agent') fail('PIC 不能是專員 / An agent cannot be the PIC'); }
// ───────── SOP 問題回報（12/24）─────────
// RR Helper 的側邊欄嵌入 sop.html，直接在這裡開單；設定在 config/main.sop：
//   { type 案件類型代碼, folder 截圖資料夾, decks: [{ id, name }] 開放回報的簡報（空的＝不限制）, types 問題類型, prios 優先度, sheets: [{ name, combos: [{ flow, scope, type, pic, pic2 }] }] }
/** 符合的組合：流程相同，範圍、類型各自「相同或空白」；範圍 2 分、類型 1 分，取最高（同分取上面那列） */
function sopPic(combos, flow, scope, type) {
  let best = null, top = -1;
  (combos || []).forEach((x) => {
    if (x.flow !== flow || (x.scope && x.scope !== scope) || (x.type && x.type !== type)) return;
    const n = (x.scope ? 2 : 0) + (x.type ? 1 : 0); if (n > top) { best = x; top = n; }
  });
  return best;
}
const sopDeckOk = (sop, pid) => !(sop.decks || []).length || sop.decks.some((x) => x.id === pid);
async function sopSum(id) { const r = /^ACT-[\w-]+$/.test(id || '') ? await S.get('caseSummaries/' + id) : null; if (!r || r.kind !== 'item') fail('找不到這筆回報 / Report not found'); return Object.assign({ id }, r); }
function canAct(c) { return c.status === 'open' && (myAssign(c).length > 0 || adm()); }
async function loadCase(id) {
  const c = await S.get('cases/' + id);
  if (!c) fail('找不到案件 ' + id + ' / Case not found');
  apNorm(c.snap);
  ORIG.set(c, ntSnap(c));
  return c;
}

// ───────── 動作 ─────────
/**
 * SeaTalk 發送（12/14）：webhook 存在 hooks/seatalk（只有 TW 讀得到，BPO 讀不到），從瀏覽器直接送。
 * SeaTalk 不允許瀏覽器跨網域呼叫，所以用 no-cors + text/plain：送得出去，但讀不到回應，
 * 只有網路錯誤才知道失敗；是否成功要到群組確認。預覽模式不真的送。
 */
async function seatalkSend(groups, text) {
  const res = { sent: [], failed: [], preview: PREVIEW };
  if (!groups.length || !filled(text)) return res;
  const hooks = PREVIEW ? {} : (((await S.get('hooks/seatalk')) || {}).groups || {});
  const body = JSON.stringify({ tag: 'text', text: { content: text } });
  for (const g of groups) {
    if (PREVIEW) { res.sent.push(g); continue; }
    if (!hooks[g]) { res.failed.push(g); continue; }
    try { await fetch(hooks[g], { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body }); res.sent.push(g); }
    catch (e) { res.failed.push(g); }
  }
  return res;
}
/** 發送紀錄（只新增）：誰、何時、發到哪些群組、結果 */
function notifyLogOp(me, data, r) {
  return { op: 'set', path: 'notifyLog/' + logId(), data: Object.assign({ by: me.email, at: now(), sent: r.sent, failed: r.failed }, data) };
}

/** 測試通知發不發得出去（12/26）：bad＝不能發的原因，warn＝發得出去但可能 @ 不到，ok＝會怎麼發 */
function ntTestWhy(cf, us, b) {
  const g = (cf.seatalkGroups || {})[b.grp], u = us[b.to], dm = b.how === 'dm';
  if (!g) return { bad: '請選群組 / Choose a group' };
  if (b.to && !u) return { bad: '這個人不在使用者名單 / Not on the user list' };
  if (dm && !u) return { bad: '請選要私訊給誰 / Choose who to message' };
  if (dm && ntVia(g) !== 'bot') return { bad: '系統帳號不能發私訊，請選 Bot 的群組 / Webhooks cannot send direct messages; choose a bot group' };
  if (dm && unitExt(cf, u.unit)) return { bad: 'BPO 是外部帳號，不能私訊，請改用群組 @ / BPO accounts cannot get direct messages; mention them in the group' };
  if (dm) return { ok: `會用 email 找到 ${u.name}，發私訊給他 / Sends a direct message to ${u.name}` };
  if (!u) return { ok: '只發到群組，不 @ 任何人 / Posts to the group without a mention' };
  if (u.stId) return { ok: `有 SeaTalk ID ${u.stId}，會用 ID @ ${u.name} / Mentions ${u.name} by SeaTalk ID ${u.stId}` };
  return unitExt(cf, u.unit) ? { warn: `${u.name} 還沒有 SeaTalk ID，會用 email @，可能 @ 不到 / No SeaTalk ID yet; the email mention may not reach ${u.name}` } : { ok: `會用 email @ ${u.name} / Mentions ${u.name} by email` };
}
const ST_ID = /^\d{3,20}$/;     // SeaTalk ID
const ACTIONS = {
  me: async () => { PERMS = null; ME = null; return whoAmI(); },

  /** SOP 回報：這份簡報的所有回報 */
  s_list: async (b) => {
    const me = await whoAmI(), sop = (await conf()).sop || {};
    if (!me.can.sop_report) fail(NO_ACCESS);
    if (!sopDeckOk(sop, b.pid)) return { allowed: false, list: [] };
    return { allowed: true, list: (await S.query('caseSummaries', 'subj.pid', '==', String(b.pid || ''), { type: sop.type })).filter((r) => r.kind === 'item').sort((x, y) => y.createdAt - x.createdAt) };
  },
  /** SOP 回報：算出 PIC 開單。b.check＝只檢查不開單（先檢查，沒問題才上傳截圖）；b.ref＝這次送出的編號，b.retry＝重送，已經開好就回傳那一張 */
  s_submit: async (b) => {
    if (!b.check) fresh();
    const me = await whoAmI(), S1 = (v) => String(v || '').trim();
    if (!me.can.sop_report) fail(NO_ACCESS);
    const [cf, us] = await Promise.all([conf(), users()]), sop = cf.sop || {}, ty = cf.caseTypes[sop.type];
    if (b.retry && b.ref) { const old = (await S.query('caseSummaries', 'ref', '==', b.ref, { type: sop.type })).find((x) => x.initiator === me.email); if (old) return { row: old }; }
    if (!ty || ty.kind !== 'item' || ty.active === false) fail('SOP 回報的案件類型還沒啟用，請洽 SOP Team / The case type is not active');
    const route = Object.keys(cf.routes).find((k) => cf.routes[k].type === sop.type && cf.routes[k].active && me.open.includes(k)) || fail('沒有啟用中的 SOP 路徑，請洽 SOP Team / No active SOP route');
    if (!filled(b.core)) fail('請填寫「一句話核心問題」 / Core issue is required');
    if (!filled(b.suggest)) fail('請填寫「建議更改作法/內容」 / Suggested change is required');
    if (!filled(b.pid) || !(b.pages || []).length) fail('缺少簡報或頁面資訊 / Slide info is missing');
    if (!sopDeckOk(sop, b.pid)) fail('這份簡報目前未開放回報 / Reporting is not open for this deck');
    const sh = (sop.sheets || []).find((x) => x.name === b.sheet) || (sop.sheets || [])[0] || {}, p = sopPic(sh.combos, b.flow, b.scope, b.type);
    if (!p || !p.pic) fail('這個組合還沒設定 PIC，請洽 SOP Team / No PIC is set for this combination');
    const deck = (sop.decks || []).find((x) => x.id === b.pid) || {}, d = {
      type: sop.type, route, title: b.core, scenario: S1(b.detail) || b.core, suggest: b.suggest, severity: { P1: 'high', P3: 'low' }[b.prio] || 'medium',
      subj: { name: S1(b.deckTitle) || deck.name || 'SOP 講義', loc: S1(b.loc), url: `https://docs.google.com/presentation/d/${b.pid}/edit#slide=id.${b.pages[0]}`, pid: b.pid, pages: b.pages },
      pic: p.pic, pic2: p.pic2 || '', cls: { sheet: sh.name, flow: b.flow, scope: b.scope, type: b.type, prio: b.prio }, shots: b.shots, src: { from: 'rrh', ref: b.ref || '' } };
    itemCase(cf, us, d, me.email, 'ACT-CHECK');
    if (b.check) return { ok: true };
    const ym = new Date().toISOString().slice(2, 7).replace('-', ''), n = await S.nextIds('case' + ym, 1), c = itemCase(cf, us, d, me.email, `ACT-${ym}-${String(n).padStart(3, '0')}`);
    await commit(c, [{ act: 'create', step: 1 }], us);
    return { row: Object.assign({ id: c.id }, summaryOf(c, us)) };
  },
  /** 截圖的顯示用小圖：原圖在 Drive，但看的人的瀏覽器不一定能直接顯示 Drive 的圖，所以另外存一份在案件底下 */
  s_shots_save: async (b) => {
    const me = await whoAmI(), imgs = (b.imgs || []).filter((x) => /^data:image\/(webp|jpeg);base64,/.test(x) && x.length < 900000).slice(0, 4);
    for (let i = 0; i < imgs.length; i++) await S.batch([{ op: 'set', path: `cases/${b.id}/shots/s${i + 1}`, data: { by: me.email, at: now(), n: i + 1, img: imgs[i] } }]);   // 一張一張寫，單次不會太大
    return { n: imgs.length };
  },
  /** 按鈕附的截圖：一張一張存，k＝小圖編號 */
  s_shot_add: async (b) => {
    const me = await whoAmI();
    if (!shotsOf([b]).length || !/^data:image\/(webp|jpeg|png);base64,/.test(b.img || '') || b.img.length > 900000) fail('這張截圖不能存，請重新貼上 / This image cannot be saved, please paste it again');
    await S.batch([{ op: 'set', path: `cases/${b.id}/shots/${b.k}`, data: { by: me.email, at: now(), n: b.k, img: b.img } }]);
    return { ok: true };
  },
  s_shots: async (b) => { await whoAmI(); return { imgs: Object.fromEntries((await S.list(`cases/${b.id}/shots`)).map((x) => [x.n, x.img])) }; },
  s_plus: async (b) => {
    const me = await whoAmI(), r = await sopSum(b.id);
    if (!me.can.sop_report) fail(NO_ACCESS);
    if (r.status !== 'open') fail('這筆已經結案 / Already closed');
    if (r.initiator === me.email) fail('自己的回報不用 +1 / This is your own report');
    await S.batch(['cases/', 'caseSummaries/'].map((p) => ({ op: 'union', path: p + b.id, field: 'plus', value: me.email })));
    return { plus: uniq((r.plus || []).concat(me.email)) };
  },
  s_ai: async (b) => {
    const me = await whoAmI(), r = await sopSum(b.id), ai = String(b.ai || '').trim().slice(0, 2000);
    if (!ai || r.initiator !== me.email) fail('只能寫入自己回報的摘要 / You can only update your own report');
    await S.batch(['cases/', 'caseSummaries/'].map((p) => ({ op: 'update', path: p + b.id, data: { ai } })));
    return { ok: true };
  },
  /** AI 摘要的連線設定：和 webhook 一樣放 hooks（只有 TW 讀得到、管理員能改）；沒設定就不產生摘要 */
  s_smart: async () => { const me = await whoAmI(); return me.can.sop_report && !PREVIEW ? (await S.get('hooks/smart').catch(() => null)) || {} : {}; },
  cfg_sop_save: async (b) => {
    const me = await whoAmI(); if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf(), us = await users(), x = b.sop || {}, S1 = (v) => String(v || '').trim(), id = (v, re) => (S1(v).match(re) || S1(v).match(/^([\w-]{10,})$/) || [])[1] || '';
    if ((cf.caseTypes[x.type] || {}).kind !== 'item') fail('請選「事項」類別的案件類型 / Choose an item case type');
    const folder = id(x.folder, /\/folders\/([\w-]{10,})/); if (S1(x.folder) && !folder) fail('截圖資料夾要貼 Google Drive 資料夾的網址 / Paste a Google Drive folder link');
    const decks = (x.decks || []).filter((d) => S1(d.id)).map((d) => ({ id: id(d.id, /\/d\/([\w-]{10,})/) || fail(`簡報網址不正確：${d.id} / Invalid deck link`), name: S1(d.name) }));
    const sheets = (x.sheets || []).map((s) => {
      if (!S1(s.name)) fail('請填問題表名稱 / Table name is required');
      const seen = new Set();
      return { name: S1(s.name), combos: (s.combos || []).filter((c) => S1(c.flow)).map((c) => {
        const o = { flow: S1(c.flow), scope: S1(c.scope), type: S1(c.type), pic: S1(c.pic).toLowerCase(), pic2: S1(c.pic2).toLowerCase() }, nm = [o.flow, o.scope, o.type].filter(Boolean).join('／'), k = JSON.stringify([o.flow, o.scope, o.type]);
        if (seen.has(k)) fail(`「${s.name}」的組合重複：${nm} / Duplicate combination`); seen.add(k);
        if (!o.pic) fail(`「${nm}」還沒選 PIC / Choose a PIC`); if (o.pic === o.pic2) fail(`「${nm}」的副 PIC 和 PIC 是同一人 / The second PIC must be someone else`);
        return o; }) }; });
    if (new Set(sheets.map((s) => s.name)).size !== sheets.length) fail('問題表名稱重複 / Duplicate table name');
    const l = (v) => uniq((v || []).map(S1)), sop = { type: x.type, folder, decks, types: l(x.types), prios: l(x.prios), sheets };
    await S.batch([{ op: 'update', path: 'config/main', data: { sop } }].concat(b.smart ? [{ op: 'set', path: 'hooks/smart', data: { hash: S1(b.smart.hash), key: S1(b.smart.key), user: S1(b.smart.user), by: me.email, at: now() } }] : []));
    CONF = null;
    return { ok: true, noAcc: uniq(sheets.flatMap((s) => s.combos.flatMap((c) => [c.pic, c.pic2]))).filter((e) => !us[e] || us[e].active === false) };
  },

  /** 設定和使用者（畫面共用）；使用者只給畫面需要的欄位 */
  cfg: async () => {
    PERMS = null;
    // RRTP 的測驗類別：成績同步每小時抄一份到 config/quizCats（RRACT 網頁讀不到 RRTP）
    const quizCatList = async () => (ME.isAdmin ? ((await S.get('config/quizCats')) || {}).items || (PREVIEW ? [{ id: 'newbie', name: '新人訓練' }, { id: 'morning', name: '晨練' }, { id: 'monthly', name: '月考' }] : []) : []);
    await whoAmI();
    const [c, us] = await Promise.all([conf(), users()]);
    const people = {};
    Object.entries(us).forEach(([e, u]) => {
      people[e] = { name: u.name, unit: u.unit, role: u.role, sup: u.sup || '', active: u.active !== false, isExt: extOf(u) };
      if (ME.internal) Object.assign(people[e], { src: u.src || 'manual', delegates: u.delegates || [], leave: u.leave || null, lang: u.lang || 'zh', stId: u.stId || '' });
    });
    return { conf: c, users: people, perms: await perms(), quizCats: await quizCatList(), fields: FIELDS, opts: OPT_NAME, fieldsBase: Object.keys(BASE_FIELDS) };
  },

  /** 案件清單：看得到全部的路徑，加上跟自己有關的 */
  c_list: async () => {
    const me = await whoAmI();
    return (await mySums(me)).sort((a, b) => b.id.localeCompare(a.id));
  },

  /** 建立前預覽：各步驟會交給誰、有沒有違反職責分離 */
  c_preview: async (b) => {
    await whoAmI();
    const [cf, us] = await Promise.all([conf(), users()]);
    const r = cf.routes[b.route] || fail('沒有這條路徑 / Route not found');
    const c = { initiator: ME.email, members: (b.members || []).filter((m) => m.email).map((m, i) => ({ id: 'm' + (i + 1), email: m.email })), snap: r, kind: (cf.caseTypes[r.type] || {}).kind, pic: String(b.pic || '').toLowerCase(), pic2: String(b.pic2 || '').toLowerCase() };
    const steps = r.steps.map((s) => {
      // 還沒加成員時，「成員本人」「成員的 TL」這類步驟先不判斷，避免一進頁面就顯示錯誤
      if (!c.members.length && ['member', 'member_tl'].includes(s.assignee)) return { no: s.no, ok: true, who: [], waitMembers: true };
      if (s.assignee === 'pic' && !c.pic) return { no: s.no, ok: true, who: [], waitMembers: true };
      try { return { no: s.no, ok: true, who: resolveStep(s, c, us, now()).map((a) => ({ email: a.email, name: (us[a.email] || {}).name || a.email, actingFor: a.actingFor })) }; }
      catch (e) { return { no: s.no, ok: false, err: e.message }; }
    });
    // RID 已經在進行中的單（建立頁即時提示，原型 CaseCreate）
    const rids = (b.members || []).flatMap((m) => m.rids || []);
    const ridUsed = {}, ridNote = {};     // 12/25：key＝專員|RID。ridUsed 會擋；ridNote 只提示（別條路徑有單，或同一條路徑已結案）
    if (rids.length) {
      const rows = await sumsOf(ME, cf, lineTypes(cf, b.route)), line = ridLine(cf, b.route);
      (b.members || []).forEach((m) => (m.rids || []).forEach((rid) => {
        const k = m.email + '|' + rid, hit = ridHit(cf, b.route, rows, rid, m.email);
        if (hit) { ridUsed[k] = hit.id; return; }
        const l = rows.filter((x) => (x.rids || []).includes(rid)).map((x) => ({ id: x.id, open: x.status === 'open', same: line.includes(x.route), routeName: x.routeName, names: x.memberNames || [] }));
        if (l.length) ridNote[k] = l;
      }));
    }
    return { steps, ridUsed, ridNote };
  },

  /** 建立案件：用 RID 查 QASA 送來的評分（qaIn/{RID}），沒有就回傳 null */
  qa_get: async (b) => {
    const me = await whoAmI(); if (!me.internal) fail('只有 TW 可以查 / TW only');
    const rid = String(b.rid || '').trim(); if (!rid || rid.includes('/')) return { x: null };
    await conf();
    try { const x = await S.get('qaIn/' + rid) || null, g = x && qaTag(x); return { x: g && g.keys.length ? Object.assign({}, x, { cmt: g.cmt, cmtEn: g.cmtEn, l2: g.l2, tagBad: g.bad }) : x }; } catch (e) { if (/permission|insufficient/i.test(e.code + e.message)) fail('還讀不到 QASA 資料，請先發布新的 Firebase 規則 / Publish the new Firestore rules first'); throw e; }
  },
  c_create: async (b) => {
    fresh();
    const me = await whoAmI();
    if (!me.open.length) fail(NO_ACCESS);
    const [cf, us] = await Promise.all([conf(), users()]);
    const r = cf.routes[b.route];
    if (!r || !r.active || r.type !== b.type) fail('請選擇案件類型和路徑 / Choose a case type and route');
    if (!me.open.includes(b.route)) fail(`你沒有「${r.name.zh}」的開單權限，請聯絡管理員 / You cannot create cases on this route`);
    if (!filled(b.title)) fail('請填標題 / Title is required');
    const show = typeShow(cf.caseTypes[b.type]);
    if (!filled(b.scenario)) fail('請填內容說明 / Description is required');
    if (!show.rids) (b.members || []).forEach((m) => { m.rids = []; });
    const ms = (b.members || []).filter((m) => m.email);
    // 事項的單（12/24）：不選成員，填對象和 PIC
    if (cf.caseTypes[b.type].kind === 'item') {
      itemCase(cf, us, b, me.email, 'ACT-CHECK');
      const ym = new Date().toISOString().slice(2, 7).replace('-', ''), n = await S.nextIds('case' + ym, 1), c = itemCase(cf, us, b, me.email, `ACT-${ym}-${String(n).padStart(3, '0')}`);
      await commit(c, [{ act: 'create', step: 1 }], us);
      return { id: c.id, ids: [c.id] };
    }
    if (!ms.length) fail('至少要有一位成員 / Add at least one member');
    const seen = new Set();
    ms.forEach((m) => { if (!us[m.email]) fail('成員不在使用者名單 / Member not on user list: ' + m.email); if (seen.has(m.email)) fail('成員重複 / Duplicate member: ' + m.email); seen.add(m.email); });
    // 同一筆 RID 能不能再開（Spec 4.5；12/25 改成照路徑設定 ridBy，只跟同一條路徑進行中的單比）：摘要裡有 RID，不用讀每張單
    const rids = ms.flatMap((m) => (m.rids || []).map((x) => String(x).trim()).filter(Boolean));
    const perAgent = r.ridBy === 'agent' && (r.oneRid || (cf.caseTypes[b.type] || {}).split);     // 每位專員各一張、送出會拆單：不同專員可以填同一筆
    const ridKeys = perAgent ? ms.flatMap((m) => (m.rids || []).map((x) => String(x).trim()).filter(Boolean).map((x) => m.email + '|' + x)) : rids;
    if (new Set(ridKeys).size !== ridKeys.length) fail('同一張單裡 RID 重複 / Duplicate RID in this case');
    if (rids.length) {
      const rows = await sumsOf(me, cf, lineTypes(cf, b.route));
      const dup = ms.flatMap((m) => (m.rids || []).map((x) => String(x).trim()).filter(Boolean).map((x) => [x, ridHit(cf, b.route, rows, x, m.email)])).filter((x) => x[1]);
      if (dup.length) fail('這些 RID 已在進行中的單裡 / RIDs already in an open case: ' + dup.map(([x, o]) => `${x}（${o.id}）`).join('、'));
    }
    // 每位成員各開一張單（12/15，案件類型設定 split）：一次選多位專員，送出後拆成多張，標題和說明共用，第 1 步的成員欄位各自帶入
    // 開了平反的路徑（12/22）：一位專員、一筆 RID 開一張單，貼多筆就拆成多張
    const one = r.oneRid ? ms.flatMap((m) => { const l = (m.rids || []).map((x) => String(x).trim()).filter(Boolean); return l.length ? l.map((rid) => [Object.assign({}, m, { rids: [rid] })]) : [[m]]; }) : null;
    const split = one ? one.length > 1 : !!(cf.caseTypes[b.type] || {}).split && ms.length > 1;
    const groups = one || (split ? ms.map((m) => [m]) : [ms]);
    const yymm = new Date().toISOString().slice(2, 7).replace('-', '');
    const s1 = r.steps[0];
    // 手動開單的 QA 評分資料（12/24）：QASA 有這個 RID 就用 QASA 的；沒有才用手填的（手填只在一筆 RID 時有效）
    const qaOf = {};
    if (r.auto === 'qasa') for (const m of ms) for (const rid of (m.rids || []).map((x) => String(x).trim()).filter(Boolean)) {
      const x = await S.get('qaIn/' + rid).catch(() => null);
      if (x && x.agent && x.agent !== m.email) fail(`QASA 上 RID ${rid} 的專員是 ${(us[x.agent] || {}).name || x.agent}，和選的成員不同 / RID ${rid} belongs to ${x.agent} in QASA`);
      const q = b.qa || {};
      if (x) qaOf[rid] = qaSrc(x);
      else if (rids.length === 1 && ['flow', 'qa', 'qaAt', 'doneAt'].some((k) => filled(q[k]))) {
        if (filled(q.qa) && !us[q.qa]) fail('QA Agent 不在使用者名單 / QA agent not on the user list');
        if (filled(q.qaAt) && filled(q.doneAt) && String(q.doneAt) < String(q.qaAt)) fail('QA Complete Date 不能早於 QA Create Date / QA complete date is before the create date');
        qaOf[rid] = { from: 'qa', rid, flow: String(q.flow || '').trim(), qa: q.qa || '', qaAt: q.qaAt || '', doneAt: q.doneAt || '' };
      }
    }
    const build = (gms, id) => {
    const c = {
      id, type: b.type, route: b.route, routeName: r.name, snap: JSON.parse(JSON.stringify(r)),   // 路徑快照：之後改設定只影響新開的單
      title: b.title.trim(), scenario: b.scenario.trim(), kind: cf.caseTypes[b.type].kind || 'error', l2: show.l2 ? b.l2 || [] : [], severity: b.severity || 'medium', source: show.source ? b.source || 'online' : '', sopNode: show.sopNode ? (b.sopNode || '').trim() : '',
      initiator: me.email, createdAt: now(), status: 'open', result: '',
      members: gms.map((m, i) => ({ id: 'm' + (i + 1), email: m.email, tlAtCreate: (us[m.email] || {}).sup || '', status: 'active', rids: (m.rids || []).map((x) => String(x).trim()).filter(Boolean).map((rid) => ({ rid, dispute: '' })) })),
      fields: { case: {}, m: {} }, done: {}, viewers: [], monitor: monSnapshot(r, b.monTargets, b.monExtras, b.monDays, b.monOff),
    };
    if (gms.length === 1 && (gms[0].rids || []).length === 1 && qaOf[String(gms[0].rids[0]).trim()]) c.src = qaOf[String(gms[0].rids[0]).trim()];
    if (b.src) c.src = b.src;   // 12/18：由 RRTP 立案申請建立（in_create 帶入；來源、申請編號、作答明細連結）
    // 第 1 步的欄位組建立時就要填（12/15）：整張單層級從 vals.case，成員層級從 vals.m[email]（例如每位專員各自的測驗未達標資料）
    (s1.groups || []).forEach((g) => { if (!FIELDS[g]) return;
      const pick = (kv, lv) => { const keep = {}; FIELDS[g].fields.filter((f) => f.lv === lv).forEach((f) => { if (filled((kv || {})[f.key])) keep[f.key] = String(kv[f.key]).trim(); }); return keep; };
      c.fields.case[g] = pick((((b.vals || {}).case || {})[g]), 'case');
      c.members.forEach((m) => { const kv = ((((b.vals || {}).m || {})[m.email]) || {})[g]; const keep = pick(kv, 'member'); if (Object.keys(keep).length) { c.fields.m[m.id] = c.fields.m[m.id] || {}; c.fields.m[m.id][g] = keep; } });
    });
    const miss1 = missingOf(c, s1);
    if (miss1.length) {
      const who = [...new Set(miss1.filter((x) => x.mid !== 'case').map((x) => (us[(c.members.find((m) => m.id === x.mid) || {}).email] || {}).name))].filter(Boolean);
      fail(`還有 ${miss1.length} 個必填欄位沒填${who.length ? '（' + who.join('、') + '）' : ''} / ${miss1.length} required field(s) missing`);
    }
    tryRoute(c, us);
    return c;
    };
    // 全部先檢查過（必填、處理人），沒問題才開單，避免拆單開到一半失敗
    groups.forEach((gms) => build(gms, 'ACT-CHECK'));
    const first = await S.nextIds('case' + yymm, groups.length);
    const ids = [];
    for (let k = 0; k < groups.length; k++) {
      const id = `ACT-${yymm}-${String(first + k).padStart(3, '0')}`;
      const c = build(groups[k], id);
      if (split) { c.batch = `ACT-${yymm}-${String(first).padStart(3, '0')}`; c.batchN = groups.length; }   // 同批開的單：記第一張單號和張數（12/15）
      enterStep(c, fwdBtn(s1).to, us); viaSet(c, fwdBtn(s1));
      await commit(c, [{ act: 'create', step: 1, note: split ? `批次建立（${groups.length} 張）` : '' }], us);
      ids.push(id);
    }
    return { id: ids[0], ids };
  },

  // ───────── RRTP 立案申請（12/18）─────────
  // RRTP「長期追蹤」按「確認立案」時寫一筆 intakes/{id}（status pending）；這裡顯示確認畫面、按「建立」才開單
  // 12/21：RRTP 按「確認立案」已經直接開單（申請馬上變 created）；這個畫面留給 12/21 前送出、還沒建立的申請，和 RRTP 開單失敗時備用
  // 資料全部由申請帶入、不能改；開單前再檢查一次這位專員有沒有進行中的測驗改善單
  in_get: async (b) => {
    const me = await whoAmI();
    if (!me.internal) fail('只有 TW 可以建立案件 / Only TW can create cases');
    const [cf, us, x] = await Promise.all([conf(), users(), S.get('intakes/' + String(b.id || ''))]);
    if (!x) fail('找不到這筆立案申請 / Intake not found');
    const rk = intakeRoute(cf, us, x);
    const r = rk ? cf.routes[rk] : null;
    const u = us[x.email] || null;
    const open = x.status === 'pending' ? await openQuizCase(x.email) : '';
    let next = [];
    if (r && u) {
      const c = { initiator: ME.email, members: [{ id: 'm1', email: x.email }], snap: r };
      const st2 = r.steps[1];
      try { next = st2 ? resolveStep(st2, c, us, now()).map((a) => (us[a.email] || {}).name || a.email) : []; } catch (e) { next = ['（' + e.message + '）']; }
    }
    return { x, route: rk, routeName: r ? r.name : null, step2: r && r.steps[1] ? r.steps[1].name : null, next, member: u ? { name: u.name, sup: (us[u.sup] || {}).name || u.sup || '' } : null,
      open, qinfo: intakeQinfo(x, r), title: intakeTitle(x, u), scenario: intakeScenario(x, r) };
  },
  in_create: async (b) => {
    const me = await whoAmI();
    if (!me.internal) fail('只有 TW 可以建立案件 / Only TW can create cases');
    const id = String(b.id || '');
    const [cf, us, x] = await Promise.all([conf(), users(), S.get('intakes/' + id)]);
    if (!x) fail('找不到這筆立案申請 / Intake not found');
    if (x.status === 'created') fail(`這筆申請已經建立過了：${x.caseId} / Already created`);
    if (x.status !== 'pending') fail('這筆申請已失效（RRTP 選了不立案） / This intake was withdrawn in RRTP');
    if (!us[x.email]) fail(`${x.email} 不在 RRACT 使用者名單，請先加入 / Not on the RRACT user list`);
    const open = await openQuizCase(x.email);
    if (open) fail(`${(us[x.email] || {}).name || x.email} 已有進行中的單：${open} / Already has an open case`);
    const rk = intakeRoute(cf, us, x) || fail(NO_QUIZ_ROUTE);
    const rt = cf.routes[rk];
    const r = await ACTIONS.c_create({ type: 'QUIZ', route: rk, title: intakeTitle(x, us[x.email]), scenario: intakeScenario(x, rt),
      members: [{ email: x.email }], vals: { m: { [x.email]: { QINFO: intakeQinfo(x, rt) } } },
      src: { from: 'rrtp', intake: id, by: x.by || '', links: (x.scores || []).map((s) => ({ label: `${mdOf(s.at)} ${s.v}`, url: String(s.url || '') })) } });
    await S.batch([{ op: 'update', path: 'intakes/' + id, data: { status: 'created', caseId: r.id, createdBy: ME.email, createdAt: now() } }]);
    return r;
  },

  /** 請 Apps Script 馬上重讀這張單的 SeaTalk 討論（大約一分鐘） */
  st_read: async (b) => {
    const me = await whoAmI();
    if (me.role === 'agent') fail('沒有權限 / No access');
    const t = now();
    if (!PREVIEW) await S.batch([{ op: 'set', path: `notifyQ/${b.id}_${logId()}`, data: { kind: 'thread', caseId: b.id, step: 0, stepAt: 0, due: 0, n: {}, at: t, st: 'wait', tries: 0, made: t, by: me.email } }]);
    return { ok: true };
  },
  /** SeaTalk 編號對到哪一位使用者：BPO 的訊息沒有 email，選一次之後都認得；email 空白＝取消 */
  st_person: async (b) => {
    const me = await whoAmI(), sid = String(b.sid || ''), email = String(b.email || '').toLowerCase();
    if (!me.isAdmin) fail('只有管理員可以設定 / Admins only');
    if (!/^\d{1,20}$/.test(sid)) fail('SeaTalk 編號不正確 / Invalid SeaTalk ID');
    if (email && !(await users())[email]) fail('不在使用者名單 / Not on the user list');
    const items = Object.assign({}, ((await S.get('config/stPeople')) || {}).items);
    if (email) items[sid] = email; else delete items[sid];
    await S.batch([{ op: 'set', path: 'config/stPeople', data: { items, by: me.email, at: now() } }]);
    return { items };
  },

  c_get: async (b) => {
    const me = await whoAmI();
    const c = await loadCase(b.id);
    if (!canSeeCase(me, c, await conf())) fail('沒有權限查看這張單 / No access to this case');
    let log = (await S.list(`cases/${b.id}/log`)).sort((x, y) => x.at - y.at);
    if (!me.internal && (c.was || []).length) { const t0 = c.was.at(-1).at; log = log.filter((l) => l.at >= t0 && l.act !== 'agent'); delete c.was; }     // 換過專員：外部只看到換人之後的紀錄（12/25）
    const mon = c.monitor ? (await S.list(`cases/${b.id}/mon`)).sort((x, y) => x.at - y.at) : [];
    // 之後每一步預計的處理人（步驟列顯示用；找不到人就空白）
    const us = await users(), plan = {};
    if (c.status === 'open') c.snap.steps.filter((s) => (isBtn(c.snap) ? s.no !== c.step && s.no !== 1 : s.no > c.step)).forEach((s) => { try { plan[s.no] = resolveStep(s, c, us, now()).map((a) => a.email); } catch (_) { plan[s.no] = []; } });
    // SeaTalk 討論串（12/24）：由 Apps Script 讀回來；專員看不到。規則還沒更新時讀不到，不影響案件頁
    const st = me.role === 'agent' ? null : await S.get('stThreads/' + b.id).catch(() => null);
    trSet(await S.get('caseTr/' + b.id).catch(() => null));     // 譯文（12/31）；規則還沒更新時讀不到，照樣顯示原文
    const people = st && (st.old || []).concat(st.msgs || []).some((x) => !x.bot && !x.e) ? ((await S.get('config/stPeople').catch(() => null)) || {}).items || {} : {};
    return { c, log, mon, plan, st, people, mine: myAssign(c).map((a) => a.mid || '*'), canAct: canAct(c), actAs: (c.assignees || []).some((a) => a.email === me.email) ? 'own' : myAssign(c).length ? 'dep' : adm() ? 'adm' : '', actFor: (myAssign(c)[0] || {}).actingFor || '' };
  },

  /** 儲存回覆欄位（可以多次儲存，不會進到下一步）；vals＝{ case: {group:{k:v}}, m: { m1: {group:{k:v}} } } */
  c_save: async (b) => {
    await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    if (!canAct(c)) fail('現在不是你處理的步驟 / Not your step');
    if (apLive(c)) fail('平反處理中，不能填這一站的欄位 / Appeal in progress');
    const step = stepOf(c, c.step);
    const mine = myAssign(c).map((a) => a.mid);
    const okMid = (mid) => adm() || mine.includes('') || mine.includes(mid);
    const allow = new Set(step.groups || []);
    Object.entries((b.vals && b.vals.case) || {}).forEach(([g, kv]) => { if (allow.has(g)) c.fields.case[g] = Object.assign({}, c.fields.case[g], kv); });
    Object.entries((b.vals && b.vals.m) || {}).forEach(([mid, gs]) => {
      if (!okMid(mid)) return;
      Object.entries(gs).forEach(([g, kv]) => { if (!allow.has(g)) return; c.fields.m[mid] = c.fields.m[mid] || {}; c.fields.m[mid][g] = Object.assign({}, c.fields.m[mid][g], kv); });
    });
    await commit(c, [], us);
    return { ok: true };
  },

  /** Monitor：儲存一次更新（可以多次儲存，不會進到下一步；存下 TW 就看得到）
   *  entries＝[{ mid, item, date, value, rid, result, link, note, sample }] */
  c_mon_save: async (b) => {
    const me = await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    if (!canAct(c)) fail('現在不是你處理的步驟 / Not your step');
    const step = stepOf(c, c.step);
    if (step.action !== 'monitor' || !c.monitor) fail('現在不是 Monitor 步驟 / Not the monitor step');
    const mine = myAssign(c).map((a) => a.mid);
    const okMid = (mid) => adm() || mine.includes('') || mine.includes(mid);
    const items = Object.fromEntries(c.monitor.items.map((it) => [it.id, it]));
    const mids = new Set(activeMembers(c).map((m) => m.id));
    const ops = [];
    (b.entries || []).forEach((e) => {
      if (e.item === '_skip') {   // 自動展延：勾選那天沒考試的原因
        if (!mids.has(e.mid) || !okMid(e.mid) || !['leave', 'off'].includes(e.skip)) return;
        ops.push({ op: 'set', path: `cases/${c.id}/mon/${logId()}`, data: { mid: e.mid, item: '_skip', date: String(e.date || '').slice(0, 10), skip: e.skip, by: me.email, at: now() } });
        return;
      }
      const it = items[e.item];
      if (!it || !mids.has(e.mid) || !okMid(e.mid)) return;
      if (it.auto && !PREVIEW) fail(it.type === 'wjcount' ? `${it.name.zh}：由系統從 QASA 帶入，不能手動填 / WJ count comes from QASA automatically` : `${it.name.zh}：分數由系統從 RRTP 帶入，不能手動填 / Scores come from RRTP automatically`);   // 12/21（預覽可以填，模擬排程帶入）
      const x = { mid: e.mid, item: e.item, date: String(e.date || dayKey(now())).slice(0, 10), by: me.email, at: now() };
      if (it.type === 'caselog') { if (!filled(e.rid)) fail('案件監控要填 RID / RID required'); Object.assign(x, { rid: String(e.rid).trim(), result: e.result === 'wj' ? 'wj' : 'ok', note: String(e.note || '').trim() }); if (it.rec === 'rid') delete x.result; }
      else if (it.type === 'wjcount') { if (!filled(e.rid)) fail('要有 RID / RID required'); Object.assign(x, { rid: String(e.rid).trim(), result: ['wj', 'void'].includes(e.result) ? e.result : 'ok' }); }
      else if (it.type === 'score' || it.type === 'daily') { const v = Number(e.value); if (!Number.isFinite(v)) fail(`${it.name.zh}：請填數字 / number required`); x.value = v; }
      if (it.type === 'score') x.slot = Math.min(Math.max(Number(e.slot) || 1, 1), it.times || 1);
      else if (it.type === 'rate') { const v = Number(e.value), n = Number(e.sample); if (!Number.isFinite(v) || !Number.isFinite(n)) fail(`${it.name.zh}：請填比率和樣本數 / rate and sample required`); Object.assign(x, { value: v, sample: n }); }
      else if (it.type === 'evidence') { const l = linksOf(e.links || e.link), w = linkBad(it.name.zh, l, it); if (it.evidenceReq && !l.length) fail(`${it.name.zh}：請附連結或上傳檔案 / Add a link or upload a file`); if (w) fail(`${w} / Please check the links`); Object.assign(x, { link: l.length ? l[0].url : '', links: l, note: String(e.note || '').trim() }); }
      else if (it.type === 'report') { if (!filled(e.note)) return; x.note = String(e.note).trim(); }
      if (e.link && !x.link) x.link = String(e.link).trim();
      ops.push({ op: 'set', path: `cases/${c.id}/mon/${logId()}`, data: x });
    });
    const rl = c.monitor.items.filter((it) => it.type === 'caselog' && it.rec === 'rid').map((it) => it.id);
    if (rl.length && ops.some((o) => rl.includes(o.data.item))) {   // 只登記 RID 的項目：同一輪不能重複登記
      const key = (e) => `${e.mid}|${e.item}|${e.rid}`, had = new Set((await S.list(`cases/${c.id}/mon`)).filter((e) => rl.includes(e.item) && (e.at || 0) >= (c.monitor.roundAt || 0)).map(key));
      const dup = ops.filter((o) => rl.includes(o.data.item)).filter((o) => { const k = key(o.data), d = had.has(k); had.add(k); return d; }).map((o) => o.data.rid);
      if (dup.length) fail(`這些 RID 已經登記過：${dup.join('、')} / RIDs already logged: ${dup.join(', ')}`);
    }
    const note = String(b.note || '').trim();
    if (!ops.length && !note) fail('沒有要儲存的內容 / Nothing to save');
    await S.batch(ops);
    if (c.monitor.items.some((it) => it.type === 'score' || it.dep || it.needIf)) c.due = monCaseDue(c, await S.list(`cases/${c.id}/mon`), now());   // 勾了原因就往後延
    const acting = (myAssign(c)[0] || {}).actingFor || '';
    const logs = [{ act: 'mon_update', step: c.step, actingFor: acting, note, chg: ops.map((o) => { const x = Object.assign({}, o.data); if (x.links) x.nl = x.links.length; ['by', 'at', 'link', 'links', 'note'].forEach((k) => delete x[k]); return x; }) }];
    // 達標自動結案（12/18，追蹤站開關）：所有成員都達標就直接結案（已改善），不經過結案站
    let auto = false;
    if (step.autoClose) {
      const ents = await S.list(`cases/${c.id}/mon`);
      if (activeMembers(c).every((m) => monStatus(c.monitor, ents, m.id).ok)) {
        c.status = 'closed'; c.result = 'improved'; c.closedAt = now(); c.assignees = []; c.due = 0; auto = true;
        logs.push({ act: 'close', step: c.step, actingFor: '', note: '全部達標，系統自動結案 / Everyone is on target, closed automatically', auto: true });
      }
    }
    const p0 = ORIG.get(c), after = await S.list(`cases/${c.id}/mon`), mine0 = new Set(ops.map((o) => o.path.split('/').pop()));
    await commit(c, logs, us);
    await queueNotify(c.id, async () => oweDocs(p0, c, await conf(), after.filter((x) => !mine0.has(x.id)), after, now()));
    const ab = isBtn(c.snap) ? step.btns.find((x) => x.auto && x.cond === 'allMet') : null;   // 達標自動按（畫布版）：沒達標就不動
    if (ab && !btnWhy(c, step, ab, await S.list(`cases/${c.id}/mon`), us)) { await pressBtn(c, step, { act: 'press', btn: ab.id, note: '全部達標 / Everyone is on target', _auto: true }, us, await conf()); auto = true; }
    // 人填的項目是最後一塊：該填的都填完了，沒有條件的自動按鈕就接著按（分數最後才到時由排程按）
    const sb = isBtn(c.snap) && !auto && ops.some((o) => items[o.data.item] && !items[o.data.item].auto) ? step.btns.find((x) => x.auto && x.kind === 'fwd' && !x.cond) : null;
    if (sb && !missingOf(c, step).length) {
      const ents = await S.list(`cases/${c.id}/mon`);
      if (!btnWhy(c, step, sb, ents, us) && activeMembers(c).every((m) => monStatus(c.monitor, ents, m.id).met)) { await pressBtn(c, step, { act: 'press', btn: sb.id, note: '該填的都填完 / Everything is filled in', _auto: true }, us, await conf()); auto = true; }
    }
    return { ok: true, n: ops.length, autoClosed: auto };
  },

  /** 批次處理（12/15；12/26 改成站別要先開放）：同一站的多張單一次按同一顆按鈕；每張照一般流程檢查，個別失敗不影響其他張 */
  c_batch: async (b) => {
    await whoAmI();
    const cf = await conf(), ok = [], bad = [];
    for (const id of (b.ids || []).slice(0, 50)) {
      try {
        const c = await loadCase(id), bt = batchCfg(cf, c);
        if (b.step && c.step !== Number(b.step)) fail('這張單已經不在這一站，請重新整理 / This case has moved on, please refresh');
        if (!bt) fail('這一站沒有開放批次處理 / Batch processing is off for this step');
        await ACTIONS.c_act({ id, act: 'press', btn: bt.btn.id, note: b.note || '', outcome: b.outcome || '' }); ok.push(id);
      } catch (e) { bad.push({ id, msg: e.message }); }
    }
    return { ok, bad };
  },

  /** 刪除案件（12/23，只有管理員）：連同處理紀錄、追蹤紀錄、還沒發的通知一起永久刪除，留一筆誰刪的 */
  c_delete: async (b) => {
    const me = await whoAmI();
    needAdm();
    const ok = [], bad = [];
    for (const id of uniq(b.ids || []).slice(0, 100)) {
      try {
        const [sm, mon, log, nq] = await Promise.all([S.get('caseSummaries/' + id), S.list(`cases/${id}/mon`), S.list(`cases/${id}/log`), S.query('notifyQ', 'caseId', '==', id)]);
        const th = await S.get('stThreads/' + id).catch(() => null);
        const shots = await S.list(`cases/${id}/shots`).catch(() => []), tr = await S.get('caseTr/' + id).catch(() => null);
        // 案件和摘要排最後：中途斷線時單還在清單上，可以再刪一次
        await S.batch([{ op: 'set', path: 'delLog/' + logId(), data: { caseId: id, title: (sm || {}).title || '', by: me.email, at: now() } }]
          .concat(shots.map((x) => ({ op: 'del', path: `cases/${id}/shots/${x.id}` })), mon.map((x) => ({ op: 'del', path: `cases/${id}/mon/${x.id}` })), log.map((x) => ({ op: 'del', path: `cases/${id}/log/${x.id}` })), nq.map((x) => ({ op: 'del', path: 'notifyQ/' + x.id })),
            th ? [{ op: 'del', path: 'stThreads/' + id }] : [], tr ? [{ op: 'del', path: 'caseTr/' + id }] : [], [{ op: 'del', path: 'cases/' + id }, { op: 'del', path: 'caseSummaries/' + id }]));
        ok.push(id);
      } catch (e) { bad.push({ id, msg: friendly(e) }); }
    }
    return { ok, bad };
  },

  /** 提出爭議：rid 空白＝對整位成員（沒有 RID 的案件，例如績效輔導） */
  d_raise: async (b) => {
    await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    if (c.status !== 'open') fail('這張單已經結束 / This case is no longer open');
    if (c.snap.noDispute) fail('這條路徑不開放爭議 / Disputes are not open on this route');
    const m = activeMembers(c).find((x) => x.id === b.mid) || fail('找不到這位成員 / Member not found');
    const rid = String(b.rid || '');
    if (rid && !m.rids.some((x) => x.rid === rid && !x.removed)) fail('找不到這筆 RID / RID not found');
    if (!canRaise(c, m, us)) fail('你不能對這位成員提出爭議 / You cannot dispute for this member');
    if (dActive(c, m.id, rid)) fail('這個項目已經在爭議中 / Already disputed');
    if ((c.disputes || []).some((d) => d.mid === m.id && (d.rid || '') === rid && d.level === 1)) fail('這個項目已經提出過爭議，被駁回後只能上訴 / Already disputed once; appeal instead');
    const reason = String(b.reason || '').trim(); if (!reason) fail('請填爭議理由 / Reason required');
    const who = resolveRole(c.snap.disputeDecider, c, us, '裁決爭議');
    const d = { id: 'd' + ((c.disputes || []).length + 1), mid: m.id, rid, level: 1, parent: '', reason, by: ME.email, at: now(), who, status: 'open', decision: '', decNote: '' };
    c.disputes = (c.disputes || []).concat([d]);
    await commit(c, [{ act: 'd_raise', note: `${rid ? 'RID ' + rid : (us[m.email] || {}).name}：${reason}` }], us);
    return { ok: true };
  },
  /** 裁決：upheld＝爭議成立、rejected＝不成立 */
  d_decide: async (b) => {
    await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    const d = dOf(c, b.did);
    if (d.status !== 'open') fail('這筆爭議已經有結果 / Already decided');
    if (!(d.who || []).includes(ME.email) && !adm()) fail('你不是這筆爭議的裁決者 / You are not the decider');
    if (!['upheld', 'rejected'].includes(b.decision)) fail('請選擇成立或不成立 / Choose a decision');
    const note = String(b.note || '').trim(); if (!note) fail('請填裁決說明 / Note required');
    Object.assign(d, { decision: b.decision, decNote: note, decBy: ME.email, decAt: now() });
    // 有上訴的話，原本那筆也跟著結果走
    const parent = d.parent ? dOf(c, d.parent) : null;
    const logs = [{ act: d.level === 2 ? 'd_arbitrate' : 'd_decide', note: `${b.decision}：${note}` }];
    if (b.decision === 'rejected') { d.status = 'rejected'; if (parent) parent.status = 'rejected'; }
    else if (c.snap.correctionOwner) {
      d.status = 'correcting'; d.who = resolveRole(c.snap.correctionOwner, c, us, '修正成績');
      if (parent) parent.status = 'upheld';
    } else { d.status = 'done'; if (parent) parent.status = 'upheld'; applyUpheld(c, d, us, logs); }
    await commit(c, logs, us);
    return { ok: true };
  },
  /** 上訴：只有路徑有設定仲裁者、而且第一層被駁回時可以，最多一次 */
  d_appeal: async (b) => {
    await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    if (c.status !== 'open') fail('這張單已經結束 / This case is no longer open');
    const d = dOf(c, b.did);
    if (!c.snap.appealArbiter) fail('這條路徑沒有上訴 / No appeal on this route');
    if (d.level !== 1 || d.status !== 'rejected') fail('只有被駁回的爭議可以上訴 / Only rejected disputes can be appealed');
    if ((c.disputes || []).some((x) => x.parent === d.id)) fail('已經上訴過了 / Already appealed');
    const m = c.members.find((x) => x.id === d.mid);
    if (!canRaise(c, m, us)) fail('你不能上訴 / You cannot appeal');
    const reason = String(b.reason || '').trim(); if (!reason) fail('請填上訴理由 / Reason required');
    const who = resolveRole(c.snap.appealArbiter, c, us, '仲裁上訴').filter((e) => e !== d.decBy);
    if (!who.length) fail('仲裁者不能是原本的裁決者 / Arbiter must differ from the decider');
    d.status = 'appealed';
    c.disputes.push({ id: 'd' + (c.disputes.length + 1), mid: d.mid, rid: d.rid, level: 2, parent: d.id, reason, by: ME.email, at: now(), who, status: 'open', decision: '', decNote: '' });
    await commit(c, [{ act: 'd_appeal', note: `${d.rid ? 'RID ' + d.rid : ''}：${reason}` }], us);
    return { ok: true };
  },
  /** 成績修正完成：負責人在原系統改好分數後回覆（RRACT 不回寫 QA 系統） */
  d_correct: async (b) => {
    await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    const d = dOf(c, b.did);
    if (d.status !== 'correcting') fail('這筆不是待修正成績 / Not waiting for correction');
    if (!(d.who || []).includes(ME.email) && !adm()) fail('你不是成績修正負責人 / Not the correction owner');
    const note = String(b.note || '').trim(); if (!note) fail('請填修正說明或證據連結 / Note or evidence required');
    Object.assign(d, { status: 'done', corBy: ME.email, corNote: note, corAt: now() });
    const logs = [{ act: 'd_correct', note }];
    applyUpheld(c, d, us, logs);
    await commit(c, logs, us);
    return { ok: true };
  },

  /** 流程動作：submit（回覆送出）、approve（審核或複核通過）、return（退回）、correction（要求更正，退回啟案人）、
   *  close（結案）、resubmit（啟案人修正後重送）、cancel（撤銷）、reassign（改派，管理員） */
  c_act: async (b) => {
    const me = await whoAmI();
    const us = await users();
    const c = await loadCase(b.id);
    if (c.status !== 'open') fail('這張單已經結束 / This case is no longer open');
    const step = stepOf(c, c.step);
    const acting = (myAssign(c)[0] || {}).actingFor || '';
    const note = String(b.note || '').trim();
    const log = (o) => Object.assign({ step: c.step, actingFor: acting, note }, o);

    if (b.act === 'cancel') {   // 終止（12/18：原「撤銷」，要選原因）
      const cfx = await conf();
      if (!canTerminate(c, me, cfx)) fail('你不能終止這張單 / You cannot terminate this case');
      const trs = termReasons(cfx).filter((o) => !o.off);
      const tr = trs.find((o) => o.k === b.reason);
      if (trs.length && !tr) fail('請選終止原因 / Choose a reason');
      if (!note) fail('請在 Remark 說明 / Remark required');
      c.status = 'cancelled'; c.closedAt = now(); c.assignees = []; c.due = 0;
      if (tr) c.termReason = { k: tr.k, zh: tr.zh, en: tr.en };
      return commit(c, [log(Object.assign({ act: 'cancel' }, tr ? { reason: tr.k, reasonName: { zh: tr.zh, en: tr.en } } : {}))], us).then(() => ({ ok: true }));
    }
    if (b.act === 'reassign') {
      needAdm();
      const to = String(b.to || '').toLowerCase();
      if (!us[to]) fail('不在使用者名單 / Not on user list');
      if (sodOf(step) && conflictSet(c, us).includes(to)) fail('職責分離：不能改派給成員或成員的直屬主管 / Separation of duties');
      const from = (c.assignees || []).map((a) => a.email).join(', ');
      c.assignees = [{ email: to, actingFor: '', mid: '' }];
      return commit(c, [log({ act: 'reassign', note: `${from} → ${to}${note ? '：' + note : ''}` })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'setpic') {   // 換 PIC（12/24）：輪到 PIC 的站，處理人一起換；期限不重算
      if (!canSetPic(c, me, us)) fail('你不能更換這張單的 PIC / You cannot change the PIC');
      const to = String(b.to || '').trim().toLowerCase(), old = c.pic;
      picOk(us, to);
      if (to === old) fail('已經是這位 PIC / Already the PIC');
      if (!note) fail('請填原因 / Reason required');
      c.pic = to; if (c.pic2 === to) c.pic2 = '';
      c.snap.steps.filter((s) => s.action !== 'create').forEach((s) => resolveStep(s, c, us, now()));   // 換了以後每一站都要找得到人，審核的站不能只剩 PIC 自己
      if (step.assignee === 'pic' || (sodOf(step) && (c.assignees || []).some((a) => a.email === to))) c.assignees = resolveStep(step, c, us, now());
      return commit(c, [log({ act: 'setpic', note: `${(us[old] || {}).name || old || '—'} → ${(us[to] || {}).name || to}：${note}` })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'comment') {
      // 留言不改變流程狀態（Spec 4.6：TW 在 Monitor 期間可以留言給負責的人）
      if (!note) fail('請輸入留言 / Write a comment');
      return commit(c, [log({ act: 'comment' })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'agent') {   // QASA 上的專員不同：改成新專員，或維持原專員（12/25）
      if (!c.ridAsk) fail('這張單沒有要確認的專員，請重新整理 / Nothing to confirm, please refresh');
      if (!canPickAgent(c, me)) fail('只有開單的人、負責補分類的 QA，或管理員（先打開「代為處理」）可以決定 / Only the opener, the QA team or an admin acting for others can decide');
      if (b.agent !== c.ridAsk.agent) fail('QASA 上的專員又改了，請重新整理 / The agent changed again, please refresh');
      const k = c.ridAsk, nm = (e) => (us[e] || {}).name || e, tail = note ? '：' + note : '', at = c.step;
      if (b.pick === 'keep') {
        c.ridKeep = { agent: k.agent, by: me.email, at: now() }; delete c.ridAsk;
        return commit(c, [log({ act: 'agent', note: `維持 ${nm(k.old)}${tail}` })], us).then(() => ({ ok: true }));
      }
      if (b.pick !== 'new') fail('請選要改成誰 / Choose an agent');
      swapAgent(c, us);
      if (c.assignees.some((a) => a.email === me.email)) ORIG.set(c, Object.assign({}, ORIG.get(c), { step: 1, stepAt: c.stepAt, who: c.assignees.map((a) => a.email) }));     // 自己按的，不用再通知自己「輪到你」；期限提醒照排
      return commit(c, [log({ act: 'agent', step: at, note: `${nm(k.old)} → ${nm(k.agent)}，回到第 1 站${tail}` })], us).then(() => ({ ok: true }));
    }
    if (!canAct(c)) fail('現在不是你處理的步驟 / Not your step');
    if (c.ridAsk && c.step === 1) fail('請先選這張單要開給哪一位專員，再送出 / Choose the agent before submitting');

    // 畫布版的單：除了下面幾個固定動作，都是按按鈕
    if (isBtn(c.snap) && !['correction', 'resubmit', 'nofill', 'postpone'].includes(b.act)) return pressBtn(c, step, b, us, await conf());

    // 以下是換版前開的單（路徑快照沒有按鈕）
    // 平反（12/22）：提出 → 審核（成立、駁回）→ 改成績 → 撤案
    if (b.act === 'ap_raise') {
      if (!apCan(c)) fail(c.ap ? '這張單已經提過平反，只能提一次 / Already appealed once' : '現在不能提平反 / Appeal is not available now');
      if (!note) fail('請填平反理由 / Reason required');
      const link = String(b.link || '').trim();
      if (link && !/^https?:\/\//.test(link)) fail('證據連結要以 https:// 開頭 / The link must start with https://');
      c.ap = { st: 'open', reason: note, link, by: me.email, at: now() };
      const ac = apCfg(c.snap);
      apAssign(c, ac.decider, ac.decideDays, us, '審核平反', me.email);
      return commit(c, [log({ act: 'ap_raise' })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'ap_ok' || b.act === 'ap_no') {
      if (!apLive(c) || c.ap.st !== 'open') fail('這張單沒有待審核的平反 / No appeal to review');
      if (!note) fail('請填審核說明 / Note required');
      Object.assign(c.ap, { decNote: note, decBy: me.email, decAt: now() });
      const ac = apCfg(c.snap), at = c.step;
      if (b.act === 'ap_no') { c.ap.st = 'rejected'; enterStep(c, at, us); }   // 回到提出的那一站，期限重新計算
      else if (ac.correct) { c.ap.st = 'fix'; apAssign(c, ac.correct, ac.correctDays, us, '改成績'); }
      else { c.ap.st = 'done'; c.status = 'closed'; c.result = 'withdrawn'; c.closedAt = now(); c.assignees = []; c.due = 0; }   // 這條路徑不用改成績
      return commit(c, [log({ act: b.act, step: at })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'ap_fix') {
      if (!apLive(c) || c.ap.st !== 'fix') fail('這張單沒有待改的成績 / No score to fix');
      if (!note) fail('請填修正說明或證據連結 / Note or evidence required');
      const ann = String(b.ann || '').trim();
      if (ann && !/^https?:\/\//.test(ann)) fail('公告連結要以 https:// 開頭 / The link must start with https://');
      Object.assign(c.ap, { st: 'done', corNote: note, ann, corBy: me.email, corAt: now() });
      c.status = 'closed'; c.result = 'withdrawn'; c.closedAt = now(); c.assignees = []; c.due = 0;
      return commit(c, [log({ act: 'ap_fix' })], us).then(() => ({ ok: true }));
    }
    if (apLive(c)) fail('平反處理中，不能做這個動作 / Appeal in progress');

    if (b.act === 'correction') {
      if (c.step === 1) fail('已經在啟案人這一步 / Already with the initiator');
      if (c.snap.noCorrection) fail('這條路徑不開放要求更正 / Correction requests are off on this route');
      if (!note) fail('請說明要更正的內容 / Describe what to correct');
      const from = c.step;
      c.step = 1; c.stepAt = now(); c.done = {}; c.due = 0; c.returnedFrom = from;
      c.assignees = step1Who(c, us);
      return commit(c, [log({ act: 'correction', step: from })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'resubmit') {
      if (c.step !== 1) fail('不是啟案人修正的步驟 / Not at the initiator step');
      const miss1 = missingOf(c, stepOf(c, 1));
      if (miss1.length) fail(`還有 ${miss1.length} 個必填欄位沒填 / ${miss1.length} required field(s) missing`);
      const cfNow = await conf();
      const back = c.returnedFrom || (isBtn(c.snap) ? fwdBtn(stepOf(c, 1)).to : 2);
      ['title', 'scenario', 'sopNode', 'severity', 'source'].forEach((k) => { if (b.patch && filled(b.patch[k])) c[k] = String(b.patch[k]).trim(); });
      if (b.patch && Array.isArray(b.patch.l2)) c.l2 = b.patch.l2.filter((k) => ((cfNow.tags || {})[k]));
      if (c.src && c.src.from === 'qasa') {
        if (typeShow(cfNow.caseTypes[c.type]).l2 && !(c.l2 || []).length) fail('請選 L1／L2 分類 / Choose the L1 / L2 tag');
      }
      const bt1 = ((stepOf(c, 1) || {}).btns || []).some((x) => x.shot), sh = bt1 ? shotsOf(b.shots) : [];     // 退回補充說明時，第 1 站的按鈕有開才能附截圖
      if (b.check) return { ok: true };
      const first = !c.returnedFrom;   // 自動立案的單第一次送出，不是修正
      delete c.returnedFrom;
      enterStep(c, back, us);
      return commit(c, [log(Object.assign({ act: first ? 'create' : 'resubmit', step: 1 }, sh.length ? { shots: sh } : {}))], us).then(() => ({ ok: true }));
    }
    if (b.act === 'return') {
      const to = Number(b.to);
      if (!(step.returnTo || []).includes(to)) fail('這一步不能退回到那裡 / Cannot return to that step');
      const rrs = (step.retReasons || []).filter((o) => !o.off);
      const rr = rrs.find((o) => o.k === b.reason);
      if (rrs.length && !rr) fail('請選退回原因 / Choose a return reason');
      if (!note) fail(rrs.length ? '請在 Remark 寫明缺什麼 / Remark required' : '請填退回原因 / Reason required');
      const from = c.step;
      c.retN = Object.assign({}, c.retN, { [to]: (((c.retN || {})[to]) || 0) + 1 });   // 退回次數（第 2 次以上要升級檢討，12/15）
      if (to === 1) { c.step = 1; c.stepAt = now(); c.done = {}; c.due = 0; c.returnedFrom = from; c.assignees = step1Who(c, us); }
      else { enterStep(c, to, us); retMon(c, to); }
      c.retFlag = to;   // 清單上顯示「退回重寫」（12/18）
      return commit(c, [log(Object.assign({ act: 'return', step: from, note: `→ ${to}：${note}`, n: c.retN[to] }, rr ? { reason: rr.k, reasonName: { zh: rr.zh, en: rr.en } } : {}))], us).then(() => ({ ok: true }));
    }
    // 往下走的結果選項（12/18）：純分類，有設選項就要選一個，記在處理紀錄
    const fwdOpt = () => { const os = (step.fwdOpts || []).filter((o) => !o.off); if (!os.length) return {}; const o = os.find((x) => x.k === b.outcome); if (!o) fail('請選結果 / Choose an outcome'); return { reason: o.k, reasonName: { zh: o.zh, en: o.en } }; };
    if (b.act === 'approve') {
      if (!['review', 'check'].includes(step.action)) fail('這一步不是審核或複核 / Not a review step');
      const miss = missingOf(c, step);
      if (miss.length) fail(`還有 ${miss.length} 個必填欄位沒填 / ${miss.length} required field(s) missing`);
      const fo = fwdOpt();
      const from = c.step;
      enterStep(c, c.step + 1, us);
      return commit(c, [log(Object.assign({ act: 'approve', step: from }, fo))], us).then(() => ({ ok: true }));
    }
    if (b.act === 'nofill') {
      // 無法補齊成績（12/18）：例如專員離職，選原因寫 Remark，交給下一站判斷
      if (step.action !== 'monitor' || !c.monitor) fail('只有追蹤步驟可以用 / Only at the monitor step');
      if (!canAct(c)) fail('現在不是你處理的步驟 / Not your step');
      if (monAuto(c.monitor) && !PREVIEW) fail('這條路線的成績由 RRTP 帶入，專員離職由 RRTP 標記後系統自動送出 / Handled automatically from RRTP');   // 12/21
      const rs = (step.noFill && step.noFill.length ? step.noFill : NOFILL_DEFAULT).filter((o) => !o.off);
      const r = rs.find((o) => o.k === b.reason);
      if (!r) fail('請選原因 / Choose a reason');
      if (!note) fail('請在 Remark 說明 / Remark required');
      c.monitor.small = true; c.monitor.noFill = { k: r.k, zh: r.zh, en: r.en };
      const from = c.step;
      if (isBtn(c.snap)) goTo(c, sendBtn(step), us); else enterStep(c, c.step + 1, us);
      return commit(c, [log({ act: 'nofill', step: from, reason: r.k, reasonName: { zh: r.zh, en: r.en } })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'submit' && step.action === 'monitor' && c.monitor) {
      // 全部目標達成才能送出；期滿還沒達成也可以送，但標記「樣本不足」（Spec 4.6）
      const ents = await S.list(`cases/${c.id}/mon`);
      const missG = missingOf(c, step);   // 追蹤站掛的欄位組（例如完成證據，12/18）
      if (missG.length) fail(`還有 ${missG.length} 個必填欄位沒填 / ${missG.length} required field(s) missing`);
      const badG = badOf(c, step, activeMembers(c).map((m) => m.id));
      if (badG.length) fail(`${badG.join('；')} / Please check the field values`);
      // 測驗成績要填滿 X 格才能送出；期限到了還有空格就自動展延，不能用「樣本不足」送出（12/15）
      const blank = activeMembers(c).filter((m) => scoreBlank(c.monitor, ents, m.id, now()));
      if (blank.length) fail(`還有 ${blank.length} 位成員的測驗成績沒填滿，不能送出 / ${blank.length} member(s) still have empty score slots`);
      checkOwe(c, ents); checkPend(c, ents);
      const short = activeMembers(c).map((m) => ({ m, st: monStatus(c.monitor, ents, m.id) })).filter((x) => !x.st.met);
      if (short.length && now() < monGate(c.monitor)) fail(`還有 ${short.length} 位成員未達標，期滿（${dayKey(monGate(c.monitor))}）前不能送出 / ${short.length} member(s) not on target yet`);
      c.monitor.small = short.length > 0;
      const from = c.step;
      if (step.autoClose && activeMembers(c).every((m) => monStatus(c.monitor, ents, m.id).ok)) {   // 達標自動結案
        c.status = 'closed'; c.result = 'improved'; c.closedAt = now(); c.assignees = []; c.due = 0;
        return commit(c, [log({ act: 'submit', step: from }), log({ act: 'close', note: '全部達標，系統自動結案 / Everyone is on target, closed automatically', auto: true })], us).then(() => ({ ok: true, advanced: true }));
      }
      enterStep(c, c.step + 1, us);
      return commit(c, [log(Object.assign({ act: 'submit', step: from, note: (c.monitor.small ? '[Sample too small] ' : '') + note }, fwdOpt()))], us).then(() => ({ ok: true, advanced: true }));
    }
    if (b.act === 'submit') {
      if (!['reply', 'monitor'].includes(step.action)) fail('這一步不是回覆 / Not a reply step');
      const fo = fwdOpt();
      // 送出自己負責的成員；所有成員都送出後才往下一步（Spec 4.3 推進規則）
      const mine = myAssign(c).map((a) => a.mid);
      const mids = activeMembers(c).map((m) => m.id).filter((mid) => adm() || mine.includes('') || mine.includes(mid));
      // 整張單共用的欄位（例如團隊措施）：單位處理人負責；處理人是成員本人或成員的 TL 時，由最後送出的人負責（12/22：原本沒人能填，送出後會卡住）
      const caseMine = adm() || mine.includes('') || activeMembers(c).every((m) => c.done[m.id] || mids.includes(m.id));
      const miss = mids.flatMap((mid) => missingOf(c, step, mid)).concat(hasCaseLevel(step) && caseMine ? missingOf(c, step, 'case') : []);
      if (miss.length) fail(`還有 ${miss.length} 個必填欄位沒填 / ${miss.length} required field(s) missing`);
      const bad = badOf(c, step, mids);
      if (bad.length) fail(`${bad.join('；')} / Please check the field values`);
      const fut = futureOf(c, step, mids);
      if (fut.length) fail(`${fut.join('、')}不能是未來的日期：要做完再送出，專員不在請申請延期 / Dates cannot be in the future; postpone if the agent is away`);
      mids.forEach((mid) => { c.done[mid] = true; });
      if (hasCaseLevel(step) && caseMine) c.done.case = true;
      const allDone = activeMembers(c).every((m) => c.done[m.id]) && (!hasCaseLevel(step) || c.done.case);
      const from = c.step;
      if (allDone) enterStep(c, c.step + 1, us);
      else c.assignees = c.assignees.filter((x) => !x.mid || !c.done[x.mid]);   // 負責特定成員的人送出後就從待辦拿掉
      return commit(c, [log(Object.assign({ act: 'submit', step: from, note: allDone ? note : note + (note ? ' ' : '') + `（${mids.length} / ${activeMembers(c).length}）` }, fo))], us).then(() => ({ ok: true, advanced: allDone }));
    }
    if (b.act === 'postpone' && step.postpone) {
      // 每站延期設定（12/18）：最多幾次、每次幾天、原因選項；被退回重寫時可以設定不能延期
      if (!canAct(c)) fail('現在不是你處理的步驟 / Not your step');
      const pp = step.postpone;
      if (pp.noOnReturn && c.retFlag === c.step) fail('被退回重寫時不能延期 / No postponing while rewriting a returned step');
      const used = ((c.ppN || {})[c.step]) || 0;
      if (used >= pp.max) fail(`這一步最多延期 ${pp.max} 次，已用完 / Up to ${pp.max} postponement(s) per step`);
      const rs = (pp.reasons && pp.reasons.length ? pp.reasons : PP_DEFAULT).filter((o) => !o.off);
      const r = rs.find((o) => o.k === b.reason);
      if (!r) fail('請選延期原因 / Choose a reason');
      if (isOtherOpt(r) && !note) fail('原因選「其他」要寫說明 / Explain the reason');
      c.ppN = Object.assign({}, c.ppN, { [c.step]: used + 1 });
      c.postponed = Object.assign({}, c.postponed, { [c.step]: (((c.postponed || {})[c.step]) || 0) + pp.days });
      c.due = addDue(c.due || now(), pp.days, step);
      return commit(c, [log({ act: 'postpone', note: `+${pp.days}${note ? '：' + note : ''}`, reason: r.k, reasonName: { zh: r.zh, en: r.en }, n: used + 1 })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'postpone') {
      // 申請延期（12/15，做法 A）：回覆步驟的處理人自己延，選原因、留紀錄；每一步累計不能超過路徑設定的天數
      if (step.action !== 'reply') fail('只有回覆步驟可以延期 / Only reply steps can be postponed');
      if (!canAct(c)) fail('現在不是你處理的步驟 / Not your step');
      const max = c.snap.postponeDays || 0;
      if (!max) fail('這條路徑不開放自行延期 / Postponing is not open on this route');
      const days = Math.floor(Number(b.days) || 0);
      const used = ((c.postponed || {})[c.step]) || 0;
      if (days < 1) fail('請填要延幾天 / Days required');
      if (used + days > max) fail(`這一步最多延 ${max} 天，已延 ${used} 天 / Up to ${max} days per step (${used} used)`);
      if (!['leave', 'other'].includes(b.reason)) fail('請選原因 / Choose a reason');
      if (b.reason === 'other' && !note) fail('原因選「其他」要寫說明 / Explain the reason');
      c.postponed = Object.assign({}, c.postponed, { [c.step]: used + days });
      c.due = (c.due || now()) + days * DAY;
      return commit(c, [log({ act: 'postpone', note: `+${days}（${b.reason === 'leave' ? '專員休假' : '其他'}）${note ? '：' + note : ''}` })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'dispose') {
      // 主線結案：未達標，轉處置（12/15）
      if (step.action !== 'close' || step.branch) fail('只有主線的結案步驟可以轉處置 / Only at the main close step');
      if (!closeOptsOf(c.snap, step).dispose.on) fail('這條路徑沒有開放轉處置 / Referral is not enabled');
      const first = c.snap.steps.find((s) => s.branch);
      if (!first) fail('這條路徑沒有處置分支 / This route has no disposition steps');
      if ((c.disputes || []).some((d) => D_OPEN.includes(d.status))) fail('還有爭議沒處理完，不能轉處置 / Open disputes');
      const from = c.step;
      enterStep(c, first.no, us);
      return commit(c, [log({ act: 'dispose', step: from })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'extend') {
      // 結案步驟：延長觀察，回到 Monitor 步驟並設定新的結束日
      if (step.action !== 'close' || step.branch) fail('只有主線的結案步驟可以延長觀察 / Only at the main close step');
      const ms = c.snap.steps.find((s) => s.action === 'monitor');
      if (!ms || !c.monitor) fail('這條路徑沒有 Monitor 步驟 / No monitor step');
      const co = closeOptsOf(c.snap, step);
      if (!co.extend.on) fail('這條路徑沒有開放延長觀察 / Extension is not enabled');
      const xmax = co.extend.max;
      if (xmax != null && (c.extN || 0) >= xmax) fail(`這條路徑最多延長觀察 ${xmax} 次，請結案或轉處置 / Extension limit reached`);
      c.extN = (c.extN || 0) + 1;
      // 延長門檻（12/18）：近 N 次平均 ≥ avgMin，且比立案時分數高 gainMin
      if (co.extend.avgMin != null || co.extend.gainMin != null) {
        const sit = c.monitor.items.find((it) => it.type === 'score');
        if (sit) {
          const ents = await S.list(`cases/${c.id}/mon`);
          const [bg, bk] = String(co.extend.base || '').split('|');
          activeMembers(c).forEach((m) => {
            const st = monItemStatus(Object.assign({}, sit, { judge: 'avg', n: sit.n || 3 }), ents.filter((e) => e.mid === m.id && e.item === sit.id), c.monitor, now());
            const who = (us[m.email] || {}).name || m.email;
            if (co.extend.avgMin != null && !(st.avg >= co.extend.avgMin)) fail(`${who}：近 ${sit.n || 3} 次平均 ${st.avg ?? '—'}，未達延長門檻 ${co.extend.avgMin}，請轉處置 / below the extension threshold`);
            if (co.extend.gainMin != null && bg && bk) {
              const base = Number(String((((c.fields.m || {})[m.id] || {})[bg] || {})[bk] ?? '').replace(/[^\d.\-]/g, ''));
              if (!Number.isFinite(base)) fail(`${who}：立案時分數不是數字，無法判斷延長門檻 / baseline is not a number`);
              if (!(st.avg - base >= co.extend.gainMin)) fail(`${who}：比立案時（${base}）只進步 ${st.avg == null ? '—' : Math.round((st.avg - base) * 10) / 10} 分，未達延長門檻 ${co.extend.gainMin} 分，請轉處置 / not enough progress`);
            }
          });
        }
      }
      if (co.extend.days) b.date = dayKey(now() + co.extend.days * DAY);   // 設定了延長天數：從今天起算，不用選日期
      const end = new Date(String(b.date || '') + 'T00:00:00').getTime();
      if (!Number.isFinite(end) || end <= now()) fail('請選擇今天之後的結束日 / Choose a future end date');
      c.monitor.endAt = end + DAY - 1; c.monitor.small = false; c.monitor.ext = 0;
      // 測驗成績：延長觀察時追加幾格（12/15）
      const add = Math.max(0, Math.floor(Number(b.addTimes) || 0));
      c.monitor.items.forEach((it) => {
        if (it.type !== 'score') return;
        if (it.judge === 'avg') { it.from = it.times || 1; it.times = (it.times || 1) + Math.max(add, it.n || 3); return; }   // 平均：延長後重新累計近 N 次
        if (it.judge === 'each') { const round = (it.times || 1) - (it.from || 0); it.from = it.times || 1; it.times = (it.times || 1) + Math.max(add, round); return; }   // 12/21 每次都要達標：延長後新的一輪重新看，沒填追加次數就照上一輪的次數
        if (add) { if (it.need == null) it.need = it.times || 1; it.times = (it.times || 1) + add; }
      });
      enterStep(c, ms.no, us);
      return commit(c, [log({ act: 'extend', note: `→ ${b.date}${add ? `（+${add}）` : ''}${note ? '：' + note : ''}` })], us).then(() => ({ ok: true }));
    }
    if (b.act === 'close') {
      if (step.action !== 'close') fail('這一步不是結案 / Not the close step');
      if ((c.disputes || []).some((d) => D_OPEN.includes(d.status))) fail('還有爭議沒處理完（含待修正成績），不能結案 / Open disputes or pending score corrections');
      if (step.branch) b.result = 'disposed';   // 處置分支結案：結果固定是「轉處置」
      else if (b.result === 'disposed') fail('要先轉處置 / Use Dispose first');
      // 有處置分支的路徑（12/18，Kevin 定案版）：主線結案只能是「已改善」，而且觀察項目要達標；沒達標請延長觀察或轉處置
      if (!step.branch && step.closeOpts && b.result === 'improved' && !closeOptsOf(c.snap, step).improved.on) fail('這條路徑沒有開放「已改善」結案 / Not enabled');
      if (!step.branch && c.snap.steps.some((x) => x.branch)) {
        if (b.result !== 'improved') fail('沒達標請延長觀察或轉處置 / Not met: extend tracking or refer for action');
        if (c.monitor) {
          const ents = await S.list(`cases/${c.id}/mon`);
          const short = activeMembers(c).filter((m) => !monStatus(c.monitor, ents, m.id).ok);
          if (short.length) fail(`還有 ${short.length} 位成員沒達標，請延長觀察或轉處置 / ${short.length} member(s) not on target: extend or refer for action`);
        }
      }
      if (!['improved', 'not_improved', 'disposed'].includes(b.result)) fail('請選擇結案結果 / Choose a result');
      c.status = 'closed'; c.result = b.result; c.closedAt = now(); c.assignees = []; c.due = 0;
      return commit(c, [log({ act: 'close', note: `${b.result}${note ? '：' + note : ''}` })], us).then(() => ({ ok: true }));
    }
    return fail('不支援的動作 / Unknown action: ' + b.act);
  },

  /** 正式環境第一次使用：管理員把路徑、L1/L2 草案寫進 config/main，並建立自己的人員文件（只在 config/main 還不存在時可以執行）
   *  之後的名單由 RR_Scheduler 從 TW、BPO 兩份名單 Sheet 每天同步 */
  init_config: async () => {
    const me = await whoAmI();
    if (!me.isOwner) fail('只有管理員可以初始化 / Owner only');
    if (await S.get('config/main')) fail('已經初始化過了 / Already initialized');
    const owner = { name: 'Chris', unit: 'SOP', role: 'admin', sup: '', lang: 'zh', delegates: [], leave: null, active: true, src: 'manual' };
    await S.batch([
      { op: 'set', path: 'config/main', data: demoConfig() },
      { op: 'set', path: 'config/users', data: { items: { [me.email]: owner } } },
      { op: 'set', path: 'users/' + me.email, data: owner },
    ]);
    CONF = null; USERS = null; ME = null;
    return { ok: true };
  },

  // ───────── 設定（12/13 改：路徑、L1/L2 在系統裡直接改，不用 Config Sheet）─────────
  /** 儲存一條路徑：檢查步驟、執行者、職責分離；步驟有變就升版（已開的單用快照，不受影響） */
  cfg_route_save: async (b) => {
    // 12/22 畫布版：每站存自己的按鈕（btns）和結束點（ends）；b.fields＝這次一起改的欄位組。傳舊格式進來會先轉成按鈕
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = JSON.parse(JSON.stringify(await conf()));
    const key = String(b.key || '').trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,30}$/.test(key)) fail('路徑代碼只能用英文大寫、數字、底線 / Route code: A-Z, 0-9, _');
    if (b.isNew && cf.routes[key]) fail('這個路徑代碼已經有了 / Route code already exists');
    const r = orderSteps(toBtns(JSON.parse(JSON.stringify(b.route || {}))));
    if (!cf.caseTypes[r.type]) fail('請選擇案件類型 / Choose a case type');
    if (!filled(r.name && r.name.zh) || !filled(r.name && r.name.en)) fail('請填路徑名稱（中英） / Route name (zh/en) required');
    // 欄位組先檢查，跟路徑同一次寫入
    const data = {}, fs = Object.assign({}, FIELDS);
    Object.entries(b.fields || {}).forEach(([g, x]) => { fs[g] = x; });
    Object.entries(b.fields || {}).forEach(([g, x]) => Object.assign(data, fieldsData(cf, { key: g, group: x, isNew: !FIELDS[g] }, b.fields)));
    const int = (v, min) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.max(min, Math.floor(Number(v)))), num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
    const str = (o) => ({ zh: String((o || {}).zh || '').trim(), en: String((o || {}).en || '').trim() });
    // 選項清單（結果、退回原因、延期原因、無法補齊）：代碼建立後不改，用過的只停用
    const optList = (list, label) => { const seen = new Set(); return (list || []).filter((o) => filled(o.zh) || filled(o.en)).map((o) => {
      const k = String(o.k || ''); if (!/^[a-z][a-z0-9_]{1,30}$/.test(k) || seen.has(k)) fail(`${label}：選項代碼不正確 / bad option code`); seen.add(k);
      if (!filled(o.zh) || !filled(o.en)) fail(`${label}：請填中英名稱 / option name (zh/en) required`);
      return Object.assign({ k }, str(o), o.off ? { off: true } : {}); }); };
    const steps = (r.steps || []).map((s) => {
      const nm = `第 ${s.no} 站 / Step ${s.no}`, pp = s.postpone;
      const x = { no: s.no, name: str(s.name), action: s.action, assignee: s.action === 'create' ? 'initiator' : s.assignee, groups: (s.groups || []).filter((g) => fs[g]), due: Math.max(0, Number(s.due) || 0), dueUnit: s.dueUnit === 'work' ? 'work' : '',
        ...(s.dueDay && !Number(s.due) && s.action !== 'monitor' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.dueDay) ? { dueDay: s.dueDay } : {}),     // 當天到期（12/26）
        sod: ['check', 'close'].includes(s.action) && !s.sod ? 'member' : ['member', 'init', 'appeal'].includes(s.sod) ? s.sod : '',
        postpone: pp && pp.on && !['create', 'monitor'].includes(s.action) ? { on: true, max: int(pp.max, 1) || 1, days: int(pp.days, 1) || 1, noOnReturn: !!pp.noOnReturn, reasons: optList(pp.reasons, nm) } : null,
        noFill: s.action === 'monitor' ? optList(s.noFill, nm) : [],
        btns: (s.btns || []).map((bt) => {
          const o = { id: String(bt.id), kind: ['fwd', 'ret', 'oth'].includes(bt.kind) ? bt.kind : 'fwd', label: str(bt.label), to: bt.to, remark: ['opt', 'req'].includes(bt.remark) ? bt.remark : 'none' };
          if (bt.kind === 'fwd') { const l = optList(bt.opts, nm); if (l.length) o.opts = l; } else o.reasons = optList(bt.reasons, nm);
          const mx = int(bt.max, 1), dy = int(bt.days, 1);
          if (mx) o.max = mx; if (dy) o.days = dy;
          if (['allMet', 'extend', 'first'].includes(bt.cond)) o.cond = bt.cond;
          if (bt.cond === 'extend') o.thr = { avgMin: num((bt.thr || {}).avgMin), gainMin: num((bt.thr || {}).gainMin), base: String((bt.thr || {}).base || '') };
          if (bt.link) o.link = true;
          if (bt.shot) o.shot = true;
          if (bt.auto && s.action === 'monitor' && bt.kind === 'fwd') o.auto = true;
          if (bt.noRewrite && bt.kind === 'ret') o.noRewrite = true;
          if (bt.remarkLabel && filled(bt.remarkLabel.zh)) o.remarkLabel = str(bt.remarkLabel);
          return o;
        }) };
      if (s.tag === 'disp') x.tag = 'disp';
      if (s.batch) {     // 批次處理（12/26）：只留還存在的欄位
        const bf = batchFields(r, cf.caseTypes[r.type]).map(([k]) => k).concat('mon');
        x.batch = { show: uniq((s.batch.show || []).map(String)).filter((k) => { const m = k.match(NT_REF); return m ? ((fs[m[1]] || {}).fields || []).some((f) => f.key === m[2] && !f.off) && r.steps.some((y) => (y.groups || []).includes(m[1])) : bf.includes(k); }) };
      }
      if ((s.notify || []).length) x.notify = s.notify.map((n) => Object.assign({ id: String(n.id), when: n.when, grp: String(n.grp || ''), who: !!n.who, sup: !!n.sup, dlg: !!n.dlg, ini: !!n.ini, ...(n.plus ? { plus: true } : {}), ...(ntVia((cf.seatalkGroups || {})[n.grp]) === 'bot' && ['both', 'dm'].includes(n.how) && n.when !== 'daily' ? { how: n.how } : {}), mails: uniq((n.mails || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean)), type: n.type === 'text' ? 'text' : 'card', ...(n.type === 'text' && n.noLink && n.when !== 'daily' ? { noLink: true } : {}) },
        String(n.nm || '').trim() ? { nm: String(n.nm).trim().slice(0, 40) } : {}, String(n.title || '').trim() ? { title: String(n.title).trim().slice(0, 100) } : {}, String(n.text || '').trim() ? { text: String(n.text).trim().slice(0, 1000) } : {},
        n.when === 'enter' && n.via ? { via: String(n.via) } : {}, n.when === 'before' ? { days: int(n.days, 1) || 1 } : {}, n.when === 'overdue' ? { repeat: !!n.repeat, from: int(n.from, 1) || 1 } : {}, n.when === 'daily' ? { time: /^([01]\d|2[0-3]):[0-5]\d$/.test(n.time || '') ? n.time : '11:30' } : {}));
      if (s.pos) x.pos = { x: Math.round(Number(s.pos.x) || 0), y: Math.round(Number(s.pos.y) || 0) };
      return x;
    });
    const ends = (r.ends || []).filter((e) => e.id in Object.fromEntries((r.ends || []).map((y) => [y.id, 1])) && e.out in END_RESULT).map((e) => Object.assign({ id: String(e.id), out: e.out }, e.pos ? { pos: { x: Math.round(Number(e.pos.x) || 0), y: Math.round(Number(e.pos.y) || 0) } } : {}));
    if (new Set(steps.flatMap((s) => s.btns.map((x) => x.id))).size !== steps.reduce((a, s) => a + s.btns.length, 0)) fail('按鈕代碼重複，請重新整理 / Duplicate button id');
    const rules = ['initiator', 'initiator_sup', 'member', 'member_tl'].concat(Object.keys(cf.units).map((u) => 'unit:' + u));
    ['disputeDecider', 'appealArbiter', 'correctionOwner'].forEach((k) => { if (r[k] && !rules.includes(r[k])) fail('爭議設定的執行者不正確 / invalid dispute setting'); });
    if (['member', 'member_tl'].includes(r.disputeDecider)) fail('爭議裁決不能由成員或成員的 TL 決定 / Separation of duties');
    // 觀察項目：類型固定在程式裡，這裡只設定名稱、目標、起案人可調整的範圍
    const ids = new Set();
    if (!steps.some((s) => s.action === 'monitor')) r.monitorItems = [];   // 沒有追蹤站就用不到觀察項目（12/24：拿掉追蹤站後留下空白項目，會存不了）
    const monitorItems = (r.monitorItems || []).map((it) => {
      if (!MON_TYPES[it.type]) fail('觀察項目類型不正確 / invalid monitor item type');
      const id = String(it.id || '').trim();
      if (!/^[a-z0-9_]{1,20}$/.test(id) || ids.has(id)) fail('觀察項目代碼重複或格式不對（英文小寫、數字） / item code'); ids.add(id);
      if (!filled(it.name && it.name.zh) || !filled(it.name && it.name.en)) fail(`觀察項目 ${id}：請填中英名稱 / name required`);
      const num = (v) => (v === '' || v == null ? null : Number(v));
      const x = { id, type: it.type, name: { zh: it.name.zh.trim(), en: it.name.en.trim() }, target: Number(it.target) || 0, min: num(it.min), max: num(it.max), required: it.required !== false };
      if ((x.min == null) !== (x.max == null) || (x.min != null && !(x.min <= x.target && x.target <= x.max))) fail(`觀察項目 ${id}：可調整範圍要包含目標值 / range must include target`);
      if (['daily', 'rate'].includes(it.type)) x.dir = it.dir === 'le' ? 'le' : 'ge';
      if (it.type === 'caselog' && it.rec === 'rid') x.rec = 'rid';
      if (it.type === 'wjcount') { x.auto = true; x.target = Math.max(0, Math.floor(x.target)); }
      if (it.stop) x.stop = true;
      if (it.type === 'wjcount' && it.sure) { x.sure = Number(it.sure); if (x.sure < 2 || !steps.some((s) => s.no === x.sure)) fail(`觀察項目「${x.name.zh}」：「等平反確定」要選一個站 / choose the step`); }
      if (it.type === 'daily') x.minDays = Math.max(1, Number(it.minDays) || 1);
      if (it.type === 'rate') x.minSample = Math.max(0, Number(it.minSample) || 0);
      if (it.type === 'score') { x.times = Math.max(1, Number(it.times) || 1); x.judge = ['each', 'count', 'avg'].includes(it.judge) ? it.judge : 'count'; if (x.judge === 'avg') { x.n = Math.max(1, Math.floor(Number(it.n) || 3)); if (x.n > x.times) fail(`觀察項目 ${id}：平均次數不能多於測驗格數 / N cannot exceed slots`); } if (it.auto) x.auto = true; }
      const k = extraKey(x);
      if (k) {
        x.extraMin = num(it.extraMin); x.extraMax = num(it.extraMax);
        if ((x.extraMin == null) !== (x.extraMax == null) || (x.extraMin != null && !(x.extraMin <= x[k] && x[k] <= x.extraMax))) fail(`觀察項目 ${id}：額外條件的可調整範圍要包含預設值 / extra range must include the default`);
      }
      if (it.type === 'evidence') { const l = linkCfg(it); Object.assign(x, { evidenceReq: it.evidenceReq !== false, many: l.many, lmin: l.min, lmax: l.max, upload: l.upload }); }
      const dep = depOf(it, r.monitorItems);
      if (dep) x.dep = { item: String(dep.item || ''), when: dep.when === 'ok' ? 'ok' : 'miss', days: Math.max(0, Math.floor(Number(dep.days ?? 2)) || 0) };
      return x;
    });
    { const p = depProblems(monitorItems)[0]; if (p) fail(`${p.zh} / ${p.en}`); }
    // 觀察期天數：預設是 Monitor 步驟的期限，起案時可在範圍內調整
    const monStep = steps.find((s) => s.action === 'monitor');
    const dMin = r.monDaysMin === '' || r.monDaysMin == null ? null : Number(r.monDaysMin), dMax = r.monDaysMax === '' || r.monDaysMax == null ? null : Number(r.monDaysMax);
    if (monStep && ((dMin == null) !== (dMax == null) || (dMin != null && !(dMin <= monStep.due && monStep.due <= dMax)))) fail('觀察期的可調整範圍要包含 Monitor 步驟的期限 / period range must include the monitor step due days');
    monitorItems.filter((x) => x.type === 'daily').forEach((x) => { const top = dMax != null ? dMax : (monStep ? monStep.due : 0); if ((x.extraMax != null ? x.extraMax : x.minDays) > top && monStep) fail(`觀察項目 ${x.id}：至少達標天數不能超過觀察期 / days to meet exceed the period`); });
    steps.forEach((x) => { if (x.batch && batchNo({ steps, ends }, x)) delete x.batch; });
    const bad = routeProblems({ type: r.type, auto: r.auto, steps, ends, monitorItems }, fs, cf);
    if (bad.length) fail(`${bad.slice(0, 3).map((x) => x.zh).join('；')}${bad.length > 3 ? `，還有 ${bad.length - 3} 個` : ''} / ${bad.slice(0, 3).map((x) => x.en).join('; ')}`);
    const old = cf.routes[key];
    // 站別、按鈕或觀察項目有改才升版；只改名稱、規則、畫布位置不升版
    const sig = (x) => JSON.stringify([((x && x.steps) || []).map((s) => { const o = Object.assign({}, s); delete o.pos; delete o.notify; delete o.batch; return canon(o); }), ((x && x.ends) || []).map((e) => [e.id, e.out]), canon((x && x.monitorItems) || [])]);
    const version = old ? (sig(old) === sig({ steps, ends, monitorItems }) ? old.version || 1 : (old.version || 1) + 1) : 1;
    const route = { type: r.type, name: str(r.name), version, active: r.active !== false, monitorItems, monDaysMin: dMin, monDaysMax: dMax,
      disputeDecider: r.disputeDecider || '', appealArbiter: r.appealArbiter || '', correctionOwner: r.correctionOwner || '', steps, ends,
      noDispute: !!r.noDispute, noCorrection: !!r.noCorrection, noAgree: !!r.noAgree, oneRid: !!r.oneRid };
    if (r.ridBy === 'agent') route.ridBy = 'agent';     // 同一個 RID：每位專員各一張；沒設＝整個 RID 一張（12/25），不影響版本
    if (Array.isArray(r.list)) {     // 案件清單顯示什麼（12/26）：和預設一樣就不存，不影響版本
      const ct = cf.caseTypes[r.type], ok = listOpts(ct), l = r.list.map((x) => String(x || ''));
      if (l.length !== 4 || l.some((k) => k && !ok.includes(k))) fail('案件清單的設定不正確 / invalid case list setting');
      if (l.join() !== listDef({ type: r.type, auto: r.auto }, ct).join()) route.list = l;
    }
    // 關注人、適用單位、測驗類別（12/23）：沒設就不存
    const watch = uniq(r.watch || []); watch.forEach((w) => { if (!rules.concat('tl_sup').includes(w)) fail('關注人的設定不正確 / invalid watcher'); }); if (watch.length) route.watch = watch;
    if (r.type === 'QUIZ') {
      const un = uniq(r.units || []), qc = uniq((r.quizCats || []).map(String));
      un.forEach((u) => { if (!cf.units[u]) fail('適用單位不正確 / invalid unit'); });
      if (un.length) route.units = un; if (qc.length) route.quizCats = qc;
      const cl = quizClash(cf, key, route);
      if (cl) fail(`和「${cf.routes[cl].name.zh}」的適用單位、測驗類別重疊，RRTP 開單會不知道用哪一條。請把兩條路徑分開，或停用其中一條 / Overlaps with "${cf.routes[cl].name.en}" (units and quiz categories)`);
    }
    if (r.auto === 'qasa') {   // QASA 自動立案（12/24）
      route.auto = 'qasa'; route.autoBy = r.autoBy || 'qa';
      if (r.tagGo && typeShow(cf.caseTypes[r.type]).l2) route.tagGo = true;     // 評語有 L1／L2 標籤就自動送出第 1 站（12/26），不影響版本
      if (route.autoBy !== 'qa' && !cf.units[String(route.autoBy).replace(/^unit:/, '')]) fail('自動立案：誰補分類的設定不正確 / invalid intake handler');
      if (!typeShow(cf.caseTypes[r.type]).rids) fail('自動立案的案件類型要有 RID / This case type must use RIDs');
      const un = uniq(r.units || []); un.forEach((u) => { if (!cf.units[u]) fail('適用單位不正確 / invalid unit'); }); if (un.length) route.units = un;
      const cl = wjClash(cf, key, route); if (cl) fail(`和「${cf.routes[cl].name.zh}」都接 QASA，但勾到同一個單位（或兩條都沒勾單位）。請分開，或停用其中一條 / Overlaps with "${cf.routes[cl].name.en}"`);
    }
    data['routes.' + key] = route;
    // 新路徑：複製來的帶原本那條的名單，空白的只有管理員（12/25）
    const from = b.isNew && cf.routes[b.from] ? b.from : '';
    const pops = await permSync(Object.assign({}, cf, { routes: Object.assign({}, cf.routes, { [key]: route }) }), me.email, (l) => { if (b.isNew) ['see:', 'open:'].forEach((x) => { l[x + key] = from ? l[x + from] || [] : []; }); }, !!b.isNew);
    await S.batch([{ op: 'update', path: 'config/main', data }].concat(pops));
    CONF = null; PERMS = null; ME = null;
    return { key, version };
  },

  /** 權限名單：items＝{ 名單代碼: ['單位|角色', email…] }，一次可以存好幾份；空的＝只有管理員 */
  cfg_perm_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    CONF = null; const cf = await conf(), us = await users(), ok = permKeys(cf), set = {};
    Object.entries(b.items || {}).forEach(([k, l]) => {
      if (!ok.includes(k)) fail('沒有這個權限項目，請重新整理 / Unknown permission: ' + k);
      set[k] = uniq((l || []).map((x) => String(x || '').trim()).filter(Boolean));
      set[k].forEach((x) => {
        if (x.includes('|')) {
          const [n, r] = x.split('|');
          if (!isMenu(k) && n !== '*' && cf.units[n] && unitExt(cf, n)) fail(`${cf.units[n].zh} 是外部單位，不能開放 / External units cannot be added`);
          if (n !== '*' && !cf.units[n] && n !== 'QA_TAG') fail('找不到這個單位 / Unit not found: ' + n);
          if (!['*', 'agent', 'staff'].includes(r)) fail('角色不正確 / Invalid role: ' + r);
        } else if (!us[x]) fail('不在使用者名單 / Not on the user list: ' + x);
        else if (!isMenu(k) && extOf(us[x])) fail(`${us[x].name} 是外部人員，不能開放 / External users cannot be added`);
      });
    });
    await S.batch(await permSync(cf, me.email, (items) => Object.assign(items, set), true));     // 先讀最新的再改，不會蓋掉別人剛改的其他名單
    PERMS = null; ME = null;
    return { ok: true };
  },
  /** 刪除路徑（12/15）：已開的單用自己的路徑快照，不受影響；還有進行中的單就不能刪（請改成停用） */
  cfg_route_delete: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf(), key = String(b.key || '');
    if (!cf.routes[key]) fail('找不到這條路徑 / Route not found');
    const open = (await S.list('caseSummaries')).filter((x) => x.route === key && x.status === 'open');
    if (open.length) fail(`還有 ${open.length} 張進行中的單用這條路徑（${open.slice(0, 3).map((x) => x.id).join('、')}），不能刪除，可以先改成停用 / ${open.length} open case(s) use this route; deactivate it instead`);
    await S.batch([{ op: 'update', path: 'config/main', data: { ['routes.' + key]: S.deleteField() } }].concat(await permSync(Object.assign({}, cf, { routes: Object.fromEntries(Object.entries(cf.routes).filter(([k]) => k !== key)) }), me.email)));
    CONF = null; PERMS = null; ME = null;
    return { ok: true };
  },
  /** 翻譯字典（12/31）：整份取代。一列＝{ keep 不要翻, zh, en, zh2, en2 }，其他寫法用「、」分開 */
  cfg_dict_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const forms = (v) => uniq(String(v || '').split(/[、,，;；]/).map((x) => x.trim())).join('、'), seen = {}, out = [];
    (b.rows || []).forEach((r, i) => {
      const keep = !!r.keep, zh = String(r.zh || '').trim(), en = String(r.en || '').trim(), x = { keep, zh: zh || (keep ? en : ''), en: en || (keep ? zh : ''), zh2: keep ? '' : forms(r.zh2), en2: keep ? '' : forms(r.en2) };
      if (!x.zh && !x.en) return;
      if (!x.zh || !x.en) fail(`第 ${i + 1} 列中英文都要填 / Row ${i + 1}: both languages are required`);
      if (keep && zh && en && zh !== en) fail(`第 ${i + 1} 列是「不要翻」，中英文要一樣 / Row ${i + 1}: a term that is not translated must be the same in both columns`);
      [['zh', [x.zh].concat(x.zh2.split('、'))], ['en', [x.en].concat(x.en2.split('、'))]].forEach(([l, ws]) => uniq(ws.map((w) => w.toLowerCase())).forEach((w) => {
        const k = l + '|' + w; if (seen[k]) fail(`「${w}」在第 ${seen[k]} 列和第 ${i + 1} 列重複 / "${w}" appears in rows ${seen[k]} and ${i + 1}`); seen[k] = i + 1;
      }));
      out.push(x);
    });
    if (out.length > 500) fail('字典最多 500 個詞 / Up to 500 terms');
    await S.batch([{ op: 'update', path: 'config/main', data: { dict: out } }]);
    CONF = null;
    return { n: out.length };
  },

  /** 台灣工作天的假日表（12/18）：一行一個日期，後面寫「放假」或「補班」；整份取代 */
  cfg_holidays_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    await conf();
    const off = [], on = [], bad = [];
    String(b.text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).forEach((line, i) => {
      const m = line.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*[,，\t ]?\s*(.*)$/);
      if (!m) { bad.push(i + 1); return; }
      const k = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
      (/補班|上班|work/i.test(m[4]) ? on : off).push(k);
    });
    if (bad.length) fail(`第 ${bad.slice(0, 5).join('、')} 行看不懂，日期請寫成 2027-01-01 / Bad date on line ${bad.slice(0, 5).join(', ')}`);
    await S.batch([{ op: 'update', path: 'config/main', data: { holidays: { off: uniq(off).sort(), on: uniq(on).sort() } } }]);
    CONF = null;
    return { off: uniq(off).length, on: uniq(on).length };
  },
  /** 顯示名稱與終止原因（12/18）：只改文字；reset＝還原預設 */
  cfg_labels_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    await conf();
    if (b.reset) { await S.batch([{ op: 'update', path: 'config/main', data: { labels: S.deleteField(), termReasons: S.deleteField(), termWho: S.deleteField() } }]); CONF = null; return { ok: true }; }
    const labels = {};
    Object.keys(LABEL_DEFAULT).forEach((k) => { const v = (b.labels || {})[k]; if (!v) return;
      if (!filled(v.zh) || !filled(v.en)) fail('顯示名稱中英都要填 / Both names are required');
      labels[k] = { zh: String(v.zh).trim(), en: String(v.en).trim() }; });
    const seen = new Set();
    const termReasons = (b.termReasons || []).filter((o) => filled(o.zh) || filled(o.en)).map((o, j) => {
      if (!filled(o.zh) || !filled(o.en)) fail(`終止原因 ${j + 1}：請填中英名稱 / name (zh/en) required`);
      const k = String(o.k || '');
      if (!/^t_[a-z0-9]{2,20}$/.test(k) || seen.has(k)) fail(`終止原因 ${j + 1}：代碼不正確 / bad code`); seen.add(k);
      return Object.assign({ k, zh: String(o.zh).trim(), en: String(o.en).trim() }, o.off ? { off: true } : {});
    });
    if (!termReasons.some((o) => !o.off)) fail('至少要有一個啟用的終止原因 / Keep at least one reason');
    const cf0 = await conf();
    const termWho = { initiator: !!(b.termWho || {}).initiator, units: ((b.termWho || {}).units || []).filter((u) => cf0.units[u]) };
    await S.batch([{ op: 'update', path: 'config/main', data: { labels, termReasons, termWho } }]);
    CONF = null;
    return { ok: true };
  },
  /** 欄位組（12/16）：新增或修改。欄位和選項的代碼建立後不改（案件資料靠它對應），選項不刪只停用 */
  cfg_fields_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    await S.batch([{ op: 'update', path: 'config/main', data: fieldsData(await conf(), b) }]);
    CONF = null;
    return { key: String(b.key || '').trim().toUpperCase() };
  },
  /** 程式內建的欄位組：還原成預設；自己新增的：刪除（路徑還在用就不能刪） */
  cfg_fields_reset: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf(), key = String(b.key || '');
    const builtIn = !!BASE_FIELDS[key];
    if (!builtIn) {
      const rs = Object.entries(cf.routes).filter(([, r]) => (r.steps || []).some((st) => (st.groups || []).includes(key))).map(([k]) => k);
      if (rs.length) fail(`路徑 ${rs.join('、')} 還在用這個欄位組，不能刪除 / Used by route(s) ${rs.join(', ')}`);
    }
    if (!builtIn) Object.values(FIELDS).forEach((g) => (g.fields || []).forEach((y) => { if (y.optFrom && y.optFrom.split('|')[0] === key && g !== FIELDS[key]) fail(`「${g.name.zh}」的「${y.name.zh}」正在引用這組的選項，不能刪除 / Options are used by ${g.name.en}: ${y.name.en}`); }));
    if (!(cf.fields || {})[key]) fail(builtIn ? '這個欄位組沒有改過 / Not changed' : '找不到這個欄位組 / Group not found');
    await S.batch([{ op: 'update', path: 'config/main', data: { ['fields.' + key]: S.deleteField() } }]);
    CONF = null;
    return { ok: true };
  },

  /** 範本路徑（12/15）：示範資料裡有、正式設定還沒有的路徑，管理員可以一鍵加入（連同案件類型、用到的單位） */
  cfg_templates: async () => {
    const cf = await conf(), demo = demoConfig();
    return Object.entries(demo.routes).filter(([k]) => !cf.routes[k]).map(([k, r]) => ({ key: k, name: r.name, type: r.type, typeName: (demo.caseTypes[r.type] || {}).name }));
  },
  cfg_seed_template: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf(), demo = demoConfig();
    const key = String(b.key || '');
    const r = toBtns(demo.routes[key]) || fail('找不到這個範本 / Template not found');
    if (cf.routes[key]) fail('這條路徑已經存在 / Route already exists');
    const data = { ['routes.' + key]: Object.assign({}, r, { version: 1 }) };
    if (!cf.caseTypes[r.type]) data['caseTypes.' + r.type] = demo.caseTypes[r.type];
    // 執行者用到的單位，正式設定沒有就一起加
    routeRules(r).filter((x) => String(x || '').startsWith('unit:')).forEach((x) => {
      const u = x.slice(5); if (!cf.units[u] && demo.units[u]) data['units.' + u] = demo.units[u];
    });
    await S.batch([{ op: 'update', path: 'config/main', data }].concat(await permSync(Object.assign({}, cf, { routes: Object.assign({}, cf.routes, { [key]: data['routes.' + key] }) }), me.email, null, true)));
    CONF = null; PERMS = null; ME = null;
    return { key };
  },

  /** 案件類型：名稱、類別、建立頁顯示哪些欄位 */
  cfg_type_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const key = String(b.key || '').trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,30}$/.test(key)) fail('類型代碼只能用英文大寫、數字、底線 / Type code: A-Z, 0-9, _');
    const x = b.type || {};
    if (!filled(x.name && x.name.zh) || !filled(x.name && x.name.en)) fail('請填類型名稱（中英） / Name (zh/en) required');
    const kind = ['perf', 'item'].includes(x.kind) ? x.kind : 'error';
    { const was = ((await conf()).caseTypes[key] || {}).kind; if (was && (was === 'item') !== (kind === 'item') && Object.values((await conf()).routes).some((r) => r.type === key)) fail('這個類型已經有路徑，不能在「事項」和其他類別之間切換，請另外新增一個類型 / Routes already use this type; add a new type instead'); }
    const show = {}; ['source', 'sopNode', 'l2', 'rids'].forEach((k) => { show[k] = kind !== 'item' && !!(x.show || {})[k]; });
    await S.batch([{ op: 'update', path: 'config/main', data: { ['caseTypes.' + key]: { name: { zh: x.name.zh.trim(), en: x.name.en.trim() }, active: x.active !== false, kind, show, split: kind !== 'item' && !!x.split } } }]);
    CONF = null;
    return { key };
  },

  /** SeaTalk 群組 webhook（管理員才看得到完整網址） */
  cfg_hooks: async () => {
    const me = await whoAmI();
    if (!me.isAdmin) return { groups: {} };
    return { groups: ((await S.get('hooks/seatalk')) || {}).groups || {} };
  },
  /** 通知發送程式（Apps Script）的狀況：最近執行時間、最近失敗的通知 */
  nt_status: async () => {
    const me = await whoAmI();
    if (!me.internal) return { beat: 0, fails: [] };
    const [m, f] = await Promise.all([S.get('meta/notify'), S.query('notifyQ', 'st', '==', 'fail')]);
    return { beat: (m || {}).at || 0, sync: (m || {}).syncAt || 0, syncErr: (m || {}).syncErr || '', dailyErr: (m || {}).dailyErr || '', botErr: (m || {}).botErr || '', botErrAt: (m || {}).botErrAt || 0, fails: f.filter((x) => x.kind !== 'test').sort((a, b) => b.made - a.made).slice(0, 5) };
  },
  /** 測試通知（12/26）：發一則訊息確認群組和 @ 人，不碰案件；Apps Script 每分鐘發一次。b＝{ grp, to, how: 'grp'／'dm', text } */
  nt_test: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以發測試通知 / Admins only');
    const [cf, us] = await Promise.all([conf(), users()]), why = ntTestWhy(cf, us, b);
    if (why.bad) fail(why.bad);
    if (!filled(b.text)) fail('請填內容 / Enter a message');
    const t = now(), id = 'test_' + logId();
    await S.batch([{ op: 'set', path: 'notifyQ/' + id, data: { kind: 'test', caseId: '', step: 0, stepAt: 0, due: 0, n: { grp: b.grp, how: b.how === 'dm' ? 'dm' : 'grp', mails: b.to ? [b.to] : [], text: String(b.text).trim().slice(0, 500) }, at: t, st: 'wait', tries: 0, made: t, by: me.email } }]);
    return { id };
  },
  /** 最近 10 則測試通知和結果 */
  nt_tests: async () => {
    const me = await whoAmI(); if (!me.isAdmin) return { rows: [] };
    return { rows: (await S.query('notifyQ', 'kind', '==', 'test')).sort((a, b) => b.made - a.made).slice(0, 10) };
  },
  /** SeaTalk 群組清單：名稱、代碼、通知方式在 config/main（大家讀得到）；webhook 另存 hooks/seatalk（只有 TW 讀得到）。只檢查、只存選到的那一種 */
  cfg_groups_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const g = {}, h = {};
    (b.groups || []).forEach((x) => {
      const code = String(x.code || '').trim().toUpperCase();
      if (!/^[A-Z0-9_]{2,30}$/.test(code)) fail('群組代碼只能用英文大寫、數字、底線 / Group code: A-Z, 0-9, _');
      if (g[code]) fail('群組代碼重複 / Duplicate code: ' + code);
      if (!filled(x.zh) || !filled(x.en)) fail(`${code}：請填中英名稱 / name required`);
      const bot = x.via === 'bot', url = bot ? '' : String(x.hook || '').trim(), gid = bot ? String(x.gid || '').trim() : '';
      if (!bot && !/^https:\/\/openapi\.seatalk\.io\/webhook\/group\/[\w-]+$/.test(url)) fail(`${code}：webhook 要是 https://openapi.seatalk.io/webhook/group/… / Invalid webhook`);
      if (bot && !gid) fail(`${code}：請填群組 ID（Apps Script 執行 botTest 會列出來） / Group ID required`);
      if (gid && !/^[\w=+/-]{6,80}$/.test(gid)) fail(`${code}：群組 ID 格式不對，請用 botTest 列出來的 / Invalid group ID`);
      g[code] = Object.assign({ zh: x.zh.trim(), en: x.en.trim(), lang: x.lang === 'zh' ? 'zh' : 'en', via: bot ? 'bot' : 'hook' }, gid ? { gid } : {}, x.rrtp ? { rrtp: true } : {});     // rrtp＝開放給 RRTP 發測驗通知（12/28）
      if (url) h[code] = url;
    });
    Object.values((await conf()).routes || {}).forEach((r) => (r.steps || []).forEach((s) => (s.notify || []).forEach((n) => { if (!g[n.grp]) fail(`「${r.name.zh}」第 ${s.no} 站的通知還在用群組 ${n.grp}，要先改掉 / Group ${n.grp} is still used by a route notification`); })));
    await S.batch([{ op: 'update', path: 'config/main', data: { seatalkGroups: g } }, { op: 'set', path: 'hooks/seatalk', data: { groups: h, by: me.email, at: now() } }]);
    CONF = null;
    return { ok: true };
  },

  /** 儲存 L1/L2：代碼不能重複、不能刪除（只能停用），避免舊案件的統計對不上 */
  cfg_tags_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf();
    const l1 = {}, tags = {};
    (b.l1 || []).forEach((x) => {
      const code = String(x.code || '').trim();
      if (!/^\d{2}$/.test(code)) fail('L1 代碼要是 2 位數字 / L1 code: 2 digits');
      if (l1[code]) fail('L1 代碼重複 / Duplicate L1: ' + code);
      if (!filled(x.zh) || !filled(x.en)) fail(`L1 ${code}：請填中英名稱 / name required`);
      l1[code] = { zh: x.zh.trim(), en: x.en.trim() };
    });
    (b.tags || []).forEach((x) => {
      const code = String(x.code || '').trim();
      if (!/^\d{4}$/.test(code)) fail('L2 代碼要是 4 位數字 / L2 code: 4 digits');
      if (tags[code]) fail('L2 代碼重複 / Duplicate L2: ' + code);
      if (!l1[x.l1]) fail(`L2 ${code}：L1 不存在 / unknown L1`);
      if (!filled(x.zh) || !filled(x.en)) fail(`L2 ${code}：請填中英名稱 / name required`);
      tags[code] = { l1: x.l1, zh: x.zh.trim(), en: x.en.trim(), active: x.active !== false };
    });
    const gone = Object.keys(cf.tags).filter((k) => !tags[k]).concat(Object.keys(cf.l1).filter((k) => !l1[k]));
    if (gone.length) fail('代碼不能刪除，請改成停用 / Codes cannot be deleted, deactivate instead: ' + gone.join(', '));
    await S.batch([{ op: 'update', path: 'config/main', data: { l1, tags } }]);
    CONF = null;
    return { ok: true };
  },

  /** 單位（12/15）：管理員新增、改名、設定內部或外部（BPO）。改了內外部，這個單位所有人的 users/{email}.ext 一起更新 */
  cfg_unit_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf(), us = await users();
    const key = String(b.key || '').trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,20}$/.test(key)) fail('單位代碼只能用英文大寫、數字、底線 / Unit code: A-Z, 0-9, _');
    const x = b.unit || {};
    if (b.isNew && cf.units[key]) fail('這個單位代碼已經有了 / Unit code already exists');
    if (!b.isNew && !cf.units[key]) fail('找不到這個單位 / Unit not found');
    if (!filled(x.zh) || !filled(x.en)) fail('請填單位名稱（中英） / Name (zh/en) required');
    // 上傳資料夾（12/23）：貼資料夾網址或 ID，存 ID；這個單位的專員，案件上傳的檔案放這裡
    const fd = String(x.folder || '').trim(), folder = (fd.match(/\/folders\/([\w-]{10,})/) || fd.match(/^([\w-]{10,})$/) || [])[1] || '';
    if (fd && !folder) fail('上傳資料夾要貼 Google Drive 資料夾的網址 / Paste a Google Drive folder link');
    const unit = { zh: String(x.zh).trim(), en: String(x.en).trim(), ext: !!x.ext, folder };
    const ops = [{ op: 'update', path: 'config/main', data: { ['units.' + key]: unit } }];
    const items = {};
    Object.entries(us).filter(([, u]) => u.unit === key && !!u.ext !== unit.ext).forEach(([e, u]) => {
      const nu = Object.assign({}, u, { ext: unit.ext });
      ops.push({ op: 'set', path: 'users/' + e, data: nu }); items[e] = nu;
    });
    if (Object.keys(items).length) ops.push({ op: 'set', path: 'config/users', data: { items }, merge: true });
    if (b.isNew) ops.push(...await permSync(cf, me.email, null, true));     // 新單位預設什麼都看不到（12/25）
    await S.batch(ops);
    CONF = null; USERS = null; ME = null; PERMS = null;
    return { key, moved: Object.keys(items).length };
  },
  cfg_unit_delete: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改設定 / Admins only');
    const cf = await conf(), us = await users(), key = String(b.key || '');
    if (!cf.units[key]) fail('找不到這個單位 / Unit not found');
    const n = Object.values(us).filter((u) => u.unit === key).length;
    if (n) fail(`還有 ${n} 位使用者在這個單位，不能刪除 / ${n} user(s) still in this unit`);
    const rule = 'unit:' + key;
    const rs = Object.entries(cf.routes).filter(([, r]) => routeRules(r).includes(rule)).map(([k]) => k);
    if (rs.length) fail(`路徑 ${rs.join('、')} 還用到這個單位，不能刪除 / Used by route(s) ${rs.join(', ')}`);
    await S.batch([{ op: 'update', path: 'config/main', data: { ['units.' + key]: S.deleteField() } }].concat(await permSync(cf, me.email, (l) => Object.keys(l).forEach((k) => { l[k] = l[k].filter((x) => !x.startsWith(key + '|')); }))));
    CONF = null; PERMS = null; ME = null;
    return { ok: true };
  },

  /** 使用者：基本資料（姓名、單位、主管、在職）來自 TW、BPO 名單同步；RRACT 自己的欄位在這裡改
   *  manual＝名單同步還沒上線前，管理員手動新增的人（同步時若名單裡有，改用名單資料） */
  user_save: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改使用者 / Admins only');
    const cf = await conf();
    const us = await users();
    const email = String(b.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@(shopee\.com|shopeemobile-external\.com|sea\.com)$/.test(email)) fail('email 只能是公司或 BPO 網域 / Company or BPO email only');
    const old = us[email] || null;
    const x = b.user || {};
    if (!ROLES.includes(x.role)) fail('請選擇角色 / Choose a role');
    const delegates = (x.delegates || []).map((d) => String(d || '').toLowerCase()).filter(Boolean);
    delegates.forEach((d) => { if (!us[d]) fail('代理人不在名單 / Delegate not on list: ' + d); if (d === email) fail('不能代理自己 / Cannot delegate to yourself'); });
    const stId = x.stId === undefined ? (old || {}).stId || '' : String(x.stId).trim();     // SeaTalk ID：群組 @ 人用（12/26）
    if (stId && !ST_ID.test(stId)) fail('SeaTalk ID 只能是數字 / SeaTalk ID must be digits only');
    { const o = stId && Object.keys(us).find((e) => e !== email && us[e].stId === stId); if (o) fail(`這個 SeaTalk ID 已經是 ${us[o].name} 的 / SeaTalk ID already used by ${us[o].name}`); }
    const leave = x.leaveFrom ? { from: new Date(x.leaveFrom + 'T00:00:00').getTime(), to: new Date((x.leaveTo || x.leaveFrom) + 'T00:00:00').getTime() } : null;
    if (leave && leave.to < leave.from) fail('休假結束日早於開始日 / Leave end before start');
    let u;
    if (old && old.src && old.src !== 'manual') {
      // 名單同步來的人：只改 RRACT 欄位
      u = Object.assign({}, old, { role: x.role, delegates, leave, lang: x.lang === 'en' ? 'en' : 'zh', stId, ext: unitExt(cf, old.unit) });
    } else {
      if (!filled(x.name)) fail('請填姓名 / Name required');
      if (!cf.units[x.unit]) fail('請選擇單位 / Choose a unit');
      if (x.sup && !us[x.sup]) fail('直屬主管不在名單 / Supervisor not on list');
      u = { name: x.name.trim(), unit: x.unit, sup: x.sup || '', active: x.active !== false, src: 'manual', role: x.role, delegates, leave, lang: x.lang === 'en' ? 'en' : 'zh', stId, ext: unitExt(cf, x.unit) };
    }
    await S.batch([
      { op: 'set', path: 'users/' + email, data: u },
      { op: 'set', path: 'config/users', data: { items: { [email]: u } }, merge: true },
    ]);
    USERS = null; ME = null;
    if (old && dlgSig(old) !== dlgSig(u)) await refreshDeputies([email]);
    return { ok: true };
  },

  /** 匯入使用者名單（12/23）：rows＝[{ email, name, unit, role, sup, d1, d2, d3, lang, active, stId }]，都是文字
   *  已有的人：空白＝不改，「-」＝清空；名單上沒有的人不會動。dry＝只檢查，回傳每一列會怎麼變；有任何一列有錯就整批不寫 */
  user_import: async (b) => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以修改使用者 / Admins only');
    USERS = null; PERMS = null;   // 重新讀最新名單，不要蓋掉別人剛改的
    const cf = await conf(), us = await users(), ps = await perms(), S1 = (v) => String(v == null ? '' : v).trim(), low = (v) => S1(v).toLowerCase();
    const rows = (b.rows || []).slice(0, 1000).map((r) => Object.assign({}, r, { email: low(r.email) }));
    if (!rows.length) fail('名單是空的 / The list is empty');
    const count = {}; rows.forEach((r) => { count[r.email] = (count[r.email] || 0) + 1; });
    const stOf = {}, stNew = Object.fromEntries(rows.map((r) => [r.email, S1(r.stId)])); Object.entries(us).forEach(([e, u]) => { const v = stNew[e] ? (stNew[e] === '-' ? '' : stNew[e]) : u.stId; if (v) (stOf[v] = stOf[v] || []).push(e); }); rows.forEach((r) => { const v = stNew[r.email]; if (v && v !== '-' && !us[r.email]) (stOf[v] = stOf[v] || []).push(r.email); });     // 匯入後每個 SeaTalk ID 是誰的
    const names = {}; Object.entries(us).forEach(([e, u]) => { names[e] = u.name; }); rows.forEach((r) => { if (S1(r.name)) names[r.email] = S1(r.name); else if (!(r.email in names)) names[r.email] = ''; });
    const unitOf = (v) => Object.keys(cf.units).find((k) => [k, cf.units[k].zh, cf.units[k].en].some((x) => low(x) === low(v)));
    const pickOf = (v, words) => (Object.entries(words).find(([, l]) => l.includes(low(v))) || [])[0];
    const ROLE = { agent: ['agent', '專員'], staff: ['staff', 'non-agent', 'non agent', '非專員'], admin: ['admin', '管理員'] }, LANG = { zh: ['zh', '中文', 'chinese'], en: ['en', 'english', '英文'] };
    const ACT = { y: ['y', 'yes', 'true', '1', '是', '在職', 'active'], n: ['n', 'no', 'false', '0', '否', '離職', '停用', 'inactive'] };
    const plan = rows.map((r) => {
      const err = [], warn = [], E = (zh, en) => err.push(`${zh} / ${en}`), old = us[r.email] || null, synced = !!(old && old.src && old.src !== 'manual');
      // 主管、代理人可以填 Email 或姓名；姓名要剛好對到一個人
      const who = (v, zh, en) => {
        const e = low(v); if (e in names) return e;
        const hit = e.includes('@') ? [] : Object.keys(names).filter((k) => low(names[k]) === e);
        if (hit.length === 1) return hit[0];
        E(hit.length ? `${zh}「${S1(v)}」有 ${hit.length} 個同名的人，請改填 Email` : `${zh}「${S1(v)}」不在名單上`, hit.length ? `${en} "${S1(v)}" matches ${hit.length} people, use the email` : `${en} "${S1(v)}" is not on the list`); return '';
      };
      if (!/^[^@\s]+@(shopee\.com|shopeemobile-external\.com|sea\.com)$/.test(r.email)) E(r.email ? 'Email 只能是公司或 BPO 網域' : '沒有填 Email', r.email ? 'company or BPO email only' : 'email is missing');
      if (r.email && count[r.email] > 1) E('這個 Email 在名單裡重複', 'duplicate email in the list');
      const u = old ? Object.assign({}, old) : { name: '', unit: '', sup: '', active: true, src: 'manual', role: '', delegates: [], leave: null, lang: '' };
      if (!synced) {
        if (S1(r.name)) u.name = S1(r.name);
        if (S1(r.unit)) { const k = unitOf(r.unit); if (k) u.unit = k; else E(`沒有「${S1(r.unit)}」這個單位`, `unknown unit "${S1(r.unit)}"`); }
        if (S1(r.sup)) u.sup = S1(r.sup) === '-' ? '' : who(r.sup, '主管', 'supervisor');
        if (S1(r.active)) { const a = pickOf(r.active, ACT); if (a) u.active = a === 'y'; else E(`在職「${S1(r.active)}」看不懂，請填 是 或 否`, `active must be Y or N`); }
      }
      if (S1(r.role)) { const k = pickOf(r.role, ROLE); if (k) u.role = k; else E(`角色「${S1(r.role)}」看不懂，請填 專員、非專員 或 管理員`, `role must be Agent, Non-agent or Admin`); }
      if (S1(r.lang)) { const k = pickOf(r.lang, LANG); if (k) u.lang = k; else E(`語言「${S1(r.lang)}」看不懂，請填 中文 或 English`, `language must be Chinese or English`); }
      if (S1(r.stId)) {
        const v = S1(r.stId), o = (stOf[v] || []).filter((e) => e !== r.email);
        if (v === '-') u.stId = ''; else if (!ST_ID.test(v)) E(`SeaTalk ID「${v}」只能是數字，試算表的那一欄請設成純文字`, `SeaTalk ID "${v}" must be digits; format the column as plain text`); else if (o.length) E(`SeaTalk ID「${v}」和 ${o.map((e) => names[e] || e).join('、')} 重複`, `SeaTalk ID "${v}" is also used by ${o.map((e) => names[e] || e).join(', ')}`); else u.stId = v;
      }
      const ds = [r.d1, r.d2, r.d3].map(S1).filter(Boolean);
      if (ds.length) u.delegates = uniq(ds.filter((x) => x !== '-').map((x) => who(x, '代理人', 'delegate')).filter(Boolean));
      if (!u.name) E('沒有填姓名', 'name is missing');
      if (!u.unit && !S1(r.unit)) E('沒有填單位', 'unit is missing');
      if (!u.role && !S1(r.role)) E('沒有填角色', 'role is missing');
      if (u.sup && u.sup === r.email) E('主管不能是自己', 'cannot be their own supervisor');
      if (u.delegates.includes(r.email)) E('不能代理自己', 'cannot delegate to themselves');
      if (r.email === me.email && (roleOf(u.role) !== 'admin' || !u.active)) E('不能把自己的管理員權限拿掉', 'you cannot remove your own admin access');
      if (synced && [r.name, r.unit, r.sup, r.active].some((v, i) => { const x = low(v), now1 = [old.name, old.unit, old.sup, old.active === false ? '否' : '是'][i]; return x && x !== low(now1) && !(i === 1 && unitOf(v) === old.unit) && !(i === 2 && x === low(names[old.sup])) && !(i === 3 && (pickOf(v, ACT) === 'y') === (old.active !== false)); })) warn.push('姓名、單位、主管、在職由名單同步，這裡不會改 / Name, unit, supervisor and status come from the roster and are not changed here');
      if (u.unit) { u.ext = unitExt(cf, u.unit); if (!u.lang) u.lang = u.ext ? 'en' : 'zh'; }
      if (/external/.test(r.email) && u.unit && !u.ext) warn.push('外部帳號放在內部單位，會照這個單位的權限看得到案件 / External account in an internal unit gets that unit\'s access');
      const diff = old ? ['name', 'unit', 'role', 'sup', 'delegates', 'lang', 'active', 'stId'].filter((k) => (k === 'role' ? roleOf(old.role) !== roleOf(u.role) : JSON.stringify(old[k] == null ? '' : old[k]) !== JSON.stringify(u[k] == null ? '' : u[k])) && !(k === 'delegates' && !(old.delegates || []).length && !u.delegates.length)).map((k) => ({ k, from: old[k] == null ? '' : old[k], to: u[k] })) : [];
      if (diff.some((d) => d.k === 'role') === false && old) u.role = old.role;   // 舊的角色代碼（lead、tl…）沒改就留著
      // 匯入後的權限和現在差在哪（名單代碼）
      const has = (x) => (x && x.role ? permKeys(cf).filter((k) => !isMenu(k) && permHit(ps.items[k], r.email, x)) : []), was = has(old), will = err.length ? was : has(u);
      const perm = { add: will.filter((k) => !was.includes(k)), del: was.filter((k) => !will.includes(k)) };
      return { email: r.email, line: r.line, perm, state: err.length ? 'err' : !old ? 'new' : diff.length ? 'upd' : 'same', err, warn, diff, u };
    });
    if (b.dry) return { plan };
    if (plan.some((p) => p.state === 'err')) fail('名單有錯誤，沒有匯入，請重新檢查 / The list has errors, nothing was imported');
    const go = plan.filter((p) => p.state !== 'same');
    if (go.length) await S.batch([{ op: 'set', path: 'config/users', data: { items: Object.fromEntries(go.map((p) => [p.email, p.u])) }, merge: true }].concat(go.map((p) => ({ op: 'set', path: 'users/' + p.email, data: p.u }))));
    USERS = null; ME = null;
    await refreshDeputies(go.filter((p) => p.state === 'upd' && p.diff.some((d) => ['delegates', 'active'].includes(d.k))).map((p) => p.email));
    return { added: go.filter((p) => p.state === 'new').length, updated: go.filter((p) => p.state === 'upd').length };
  },

  // ───────── 公告（Spec 5）─────────
  // anns/{id}：公告本體；cur＝目前發布版本的內容（專員只讀這一份），draft＝編輯中的草稿；ver/{v}＝每個發布版本（鎖住不改）
  // anns/{id}/reads/{email}：每位專員的開啟、作答紀錄（管理頁統計用）；annMe/{email}：專員自己所有公告的狀態（清單頁只讀 1 次）
  // 確認題的答案放在公告裡，前端判斷對錯（免費方案沒有後端，懂技術的人看得到答案；屬於讀後確認，不是考試）
  a_list: async () => {
    const me = await whoAmI();
    if (me.internal || me.can.ann_edit) return { anns: (await S.list('anns')).map(annBrief), mine: (await S.get('annMe/' + me.email)) || { items: {} } };
    const rows = (await S.query('anns', 'targets', 'array-contains', me.email)).filter((a) => a.status === 'published');
    return { anns: rows.map(annBrief), mine: (await S.get('annMe/' + me.email)) || { items: {} } };
  },
  a_get: async (b) => {
    const me = await whoAmI();
    const a = (await S.get('anns/' + b.id)) || fail('找不到公告 / Announcement not found');
    if (!me.internal && !me.can.ann_edit && !(a.targets || []).includes(me.email)) fail('這則公告不是發給你的 / Not in the audience');
    const read = await S.get(`anns/${b.id}/reads/${me.email}`);
    return { a: Object.assign({ id: b.id }, a), read };
  },
  a_version: async (b) => {
    await whoAmI();
    return (await S.get(`anns/${b.id}/ver/${String(b.v).replace('.', '_')}`)) || fail('找不到這個版本 / Version not found');
  },
  /** 發送對象展開成名單：單位、角色、TL（組別）；三個條件都有選時取交集，沒選的條件不限制 */
  a_audience: async (b) => { await whoAmI(); const us = await users(); return { emails: expandAudience(b.audience || {}, us) }; },
  /** 儲存草稿：還沒發布的公告直接存；已發布的公告存在 draft，發布時才產生新版本 */
  a_save: async (b) => {
    const me = await whoAmI();
    if (!me.can.ann_edit) fail(NO_ACCESS);
    const x = b.ann || {};
    let id = b.id;
    const old = id ? await S.get('anns/' + id) : null;
    if (id && !old) fail('找不到公告 / Announcement not found');
    if (!id) { const d = new Date(); const mmdd = String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); const n = await S.nextIds('ann' + mmdd, 1); id = `ANN-${mmdd}-${String(n).padStart(2, '0')}`; }
    const draft = cleanDraft(x);
    const meta = { nature: x.nature === 'reminder' ? 'reminder' : 'new', l2: x.l2 || [], related: (x.related || []).map((s) => String(s).trim().toUpperCase()).filter(Boolean), audience: x.audience || {}, effective: x.effective || '', due: x.due || '', updatedAt: now() };
    const doc = old ? Object.assign({}, old, meta, { draft }) : Object.assign({ id, status: 'draft', publisher: me.email, createdAt: now(), ver: '', major: 0, minor: 0, versions: [], targets: [], cur: null }, meta, { draft });
    delete doc.reads;
    await S.batch([{ op: 'set', path: 'anns/' + id, data: doc }]);
    return { id };
  },
  /** 發布：第一次＝v1；之後 minor（錯字、排版，v1.1，不用重新答題）或 major（實質修改，v2，所有人重新答題、重發 SeaTalk） */
  a_publish: async (b) => {
    const me = await whoAmI();
    if (!me.can.ann_edit) fail(NO_ACCESS);
    const us = await users(); await conf();
    const a = (await S.get('anns/' + b.id)) || fail('找不到公告 / Announcement not found');
    const d = a.draft || fail('沒有草稿 / No draft');
    if (!filled(d.title.zh) && !filled(d.title.en)) fail('請填標題 / Title required');
    const langs = ['zh', 'en'].filter((l) => filled(d.title[l]) && filled(d.html[l]));
    if (!langs.length) fail('至少要有一個語言版本有標題和內文 / At least one language needs a title and content');
    langs.forEach((l) => {
      const qs = d.qs[l] || [];
      if (!qs.length || qs.length > 2) fail(`${l === 'zh' ? '中文' : '英文'}版要有 1–2 題確認題 / 1–2 questions per language`);
      qs.forEach((q, i) => { if (!filled(q.text) || (q.opts || []).filter(filled).length < 2 || !filled((q.opts || [])[q.ans])) fail(`${l === 'zh' ? '中文' : '英文'}第 ${i + 1} 題：題目、至少兩個選項和正確答案都要填 / Question ${i + 1} incomplete`); });
    });
    if (a.nature === 'reminder' && !(a.l2 || []).length) fail('提醒公告要選 L2 分類 / Reminders need an L2 tag');
    const targets = expandAudience(a.audience || {}, us);
    if (!targets.length) fail('發送對象是空的 / Audience is empty');
    let major = a.major || 0, minor = a.minor || 0, type = 'major';
    if (a.status === 'published') {
      type = b.type === 'minor' ? 'minor' : 'major';
      if (!filled(b.note)) fail('請填「這次改了什麼」 / Describe what changed');
      if (type === 'minor') minor += 1; else { major += 1; minor = 0; }
    } else { major = 1; minor = 0; }
    const v = minor ? `${major}.${minor}` : `${major}`;
    const cur = { title: d.title, html: d.html, atts: d.atts, qs: d.qs, langs, changeNote: String(b.note || '').trim(), type };
    const versions = (a.versions || []).concat([{ v, type, note: cur.changeNote, by: me.email, at: now() }]);
    const ops = [
      { op: 'set', path: `anns/${b.id}/ver/${v.replace('.', '_')}`, data: Object.assign({ v, by: me.email, at: now() }, cur) },
      { op: 'set', path: 'anns/' + b.id, data: Object.assign({}, a, { status: 'published', ver: v, major, minor, versions, cur, targets, publishedAt: a.publishedAt || now(), lastPublishedAt: now(), updatedAt: now() }) },
    ];
    await S.batch(ops);
    // SeaTalk：發布成功後由瀏覽器直接送；小修正不重發
    const groups = (b.groups || []).filter((g) => (cf0().seatalkGroups || {})[g] && ntVia(cf0().seatalkGroups[g]) === 'hook');     // 公告只用系統帳號發
    let st = { sent: [], failed: [] };
    if (groups.length && type === 'major') {
      st = await seatalkSend(groups, b.text || '');
      try { await S.batch([notifyLogOp(me, { annId: b.id, v, groups, kind: 'publish', text: b.text || '' }, st)]); } catch (e) { /* 紀錄失敗不影響發布 */ }
    }
    return { id: b.id, v, sent: st.sent, failed: st.failed };
  },
  /** 刪除草稿：只有從沒發布過的公告可以刪；發布過的只能下架（閱讀紀錄要保留） */
  a_delete: async (b) => {
    const me = await whoAmI();
    if (!me.can.ann_edit) fail(NO_ACCESS);
    const a = (await S.get('anns/' + b.id)) || fail('找不到公告 / Announcement not found');
    if (a.status !== 'draft' || (a.versions || []).length) fail('發布過的公告不能刪除，只能下架 / Published announcements can only be unpublished');
    await S.batch([{ op: 'del', path: 'anns/' + b.id }]);
    return { ok: true };
  },
  a_unpublish: async (b) => {
    const me = await whoAmI();
    if (!me.can.ann_edit) fail(NO_ACCESS);
    await S.batch([{ op: 'update', path: 'anns/' + b.id, data: { status: 'archived', unpublishedAt: now(), updatedAt: now() } }]);
    return { ok: true };
  },
  /** 手動發 SeaTalk 提醒（給還沒通過的人，瀏覽器直接送） */
  a_remind: async (b) => {
    const me = await whoAmI();
    if (!me.can.ann_edit) fail(NO_ACCESS);
    await conf();
    const groups = (b.groups || []).filter((g) => (cf0().seatalkGroups || {})[g] && ntVia(cf0().seatalkGroups[g]) === 'hook');     // 公告只用系統帳號發
    if (!groups.length) fail('請選擇 SeaTalk 群組 / Choose a group');
    const st = await seatalkSend(groups, b.text || '');
    try { await S.batch([notifyLogOp(me, { annId: b.id, groups, kind: 'remind', text: b.text || '' }, st)]); } catch (e) { /* 紀錄失敗不影響發送 */ }
    return { sent: st.sent, failed: st.failed };
  },
  /** 專員打開公告：記第一次開啟時間（區分「沒打開」和「打開了沒通過」） */
  a_open: async (b) => {
    const me = await whoAmI();
    const p = `anns/${b.id}/reads/${me.email}`;
    const r = await S.get(p);
    if (r && r.firstOpenAt) return { ok: true };
    const mine = (await S.get('annMe/' + me.email)) || { items: {} };
    mine.items[b.id] = Object.assign({}, mine.items[b.id], { open: now() });
    await S.batch([{ op: 'set', path: p, data: Object.assign({ firstOpenAt: now(), attempts: [] }, r || {}, { firstOpenAt: now() }) }, { op: 'set', path: 'annMe/' + me.email, data: mine }]);
    return { ok: true };
  },
  /** 作答：全部答對才算讀過；每次作答都記錄 */
  a_attempt: async (b) => {
    const me = await whoAmI();
    const a = (await S.get('anns/' + b.id)) || fail('找不到公告 / Announcement not found');
    if (a.status !== 'published') fail('公告已下架 / Not published');
    const lang = a.cur.langs.includes(b.lang) ? b.lang : a.cur.langs[0];
    const qs = a.cur.qs[lang] || [];
    const res = qs.map((q, i) => { const sel = Number((b.answers || [])[i]); return { q: i, sel, ok: sel === q.ans }; });
    if (res.some((x) => !Number.isFinite(x.sel))) fail('每一題都要作答 / Answer every question');
    const ok = res.every((x) => x.ok);
    const p = `anns/${b.id}/reads/${me.email}`;
    const r = (await S.get(p)) || { firstOpenAt: now(), attempts: [] };
    const tries = (r.attempts || []).filter((x) => x.major === a.major).length;
    r.attempts = (r.attempts || []).concat([{ at: now(), v: a.ver, major: a.major, lang, res, ok }]);
    if (ok) Object.assign(r, { passedAt: now(), passedMajor: a.major, passedV: a.ver, firstTry: tries === 0 });
    const mine = (await S.get('annMe/' + me.email)) || { items: {} };
    mine.items[b.id] = Object.assign({}, mine.items[b.id], { open: (mine.items[b.id] || {}).open || now(), tries: tries + 1 }, ok ? { passedMajor: a.major, passedAt: now() } : {});
    await S.batch([{ op: 'set', path: p, data: r }, { op: 'set', path: 'annMe/' + me.email, data: mine }]);
    return { ok, res: ok ? res : res.map((x) => ({ q: x.q, ok: x.ok })) };
  },
  /** 管理頁：閱讀狀況（讀這則公告所有人的紀錄） */
  a_stats: async (b) => {
    const me = await whoAmI();
    if (!me.internal) fail('TW only');
    const a = (await S.get('anns/' + b.id)) || fail('找不到公告 / Announcement not found');
    const reads = Object.fromEntries((await S.list(`anns/${b.id}/reads`)).map((r) => [r.id, r]));
    return { targets: a.targets || [], reads };
  },

  /** 預覽：清掉資料重新放示範資料 */
  /** 匯出設定（12/15）：正式站的 config/main（路徑、案件類型、單位、L1/L2、SeaTalk 群組名稱；webhook 不在這裡），給預覽模式匯入測試用 */
  cfg_export: async () => {
    const me = await whoAmI();
    if (!me.isAdmin) fail('只有管理員可以匯出設定 / Admins only');
    return { at: new Date().toISOString(), by: me.email, conf: JSON.parse(JSON.stringify(await conf())) };
  },
  /** 預覽模式匯入正式設定：只換 config/main，示範使用者照舊；已有的示範案件用自己的路徑快照，不受影響 */
  dev_import_conf: async (b) => {
    if (!PREVIEW) fail('Preview only');
    const x = (b && b.data && b.data.conf) || (b && b.data) || {};
    ['routes', 'caseTypes', 'units', 'l1', 'tags'].forEach((k) => { if (!x[k] || typeof x[k] !== 'object') fail('這不是 RRACT 匯出的設定檔（缺少 ' + k + '） / Not an RRACT config export'); });
    await S.batch([{ op: 'set', path: 'config/main', data: x }]);
    await S.batch([{ op: 'del', path: 'config/perms' }]);
    CONF = null; ME = null; PERMS = null;
    // 示範使用者沒有的單位，列出來提醒（那些步驟會找不到處理人）
    const us = await users();
    const used = new Set(Object.values(x.routes).flatMap(routeRules).filter((v) => String(v || '').startsWith('unit:')).map((v) => v.slice(5)));
    const missing = [...used].filter((u) => !Object.values(us).some((p) => p.unit === u && p.active !== false));
    return { routes: Object.keys(x.routes).length, missing };
  },
  dev_reset: async () => { if (!PREVIEW) fail('Preview only'); S.reset(); CONF = null; USERS = null; PERMS = null; const keep = currentEmail; await seedPreview(); currentEmail = keep; ME = null; return { ok: true }; },
};

async function api(action, payload) {
  const fn = ACTIONS[action];
  if (!fn) throw new Error('開發中：這個功能還沒做（' + action + '）/ Not available yet');
  try { return await fn(payload || {}); }
  catch (e) { const err = new Error(friendly(e)); err.code = e && e.code; throw err; }
}

// ───────── 啟動 ─────────
(async () => {
  try {
    if (!PREVIEW && !(CFG.firebase && CFG.firebase.apiKey)) throw new Error('尚未設定 config.js 的 firebase；可以先在網址加 ?preview=1 預覽');
    S = PREVIEW ? memoryStore() : await firestoreStore();
    if (PREVIEW) await seedPreview();
  } catch (e) {
    window.RRACT_DB = { error: friendly(e) };
    window.dispatchEvent(new Event('rract-db-ready'));
    return;
  }
  window.RRACT_DB = {
    preview: PREVIEW,
    pv2: PV2,
    api,
    trTo, trText, trBad, trNote, dictOf,     // 自動翻譯（12/31）
    isItem, FEATS, MENUS, permHit, SHOT_MAX, shotFrom, shotSend, canSetPic, sopPic, driveToken: () => S.auth.driveToken(), FIELDS, OPT_NAME, optSync, MON_TYPES, monStatus, monGate, scoreBlank, wjClash, ntVia, isIni: (c) => isIni(c, ME), canPickAgent: (c) => canPickAgent(c, ME), canSwap, NT_WHEN, NT_TOKENS, ntLink, NT_QA, NT_MON, NT_REF, quizRoute, quizClash, ntDec, ntEnc, linkCfg, linksOf, driveUpload, monOwe, depOf, depWord, DEP_TYPES, monWait, monAuto, monNotes, isBtn, toBtns, mainLine, orderSteps, routeProblems, endOf, fwdBtn, btnWhy, sodOf, apCfg, apLive, apCan, fieldOff, mdOf, labelsOf, termReasons, termWhoOf, closeOptsOf, PP_DEFAULT, NOFILL_DEFAULT, addDue, missingOf, badOf, roleOf, unitExt, dayKey, typeShow, KIND_DEFAULT, ntTestWhy, batchFields, batchBtn, batchNo, batchCfg, LIST_F, listOpts, listCfg, quizEn, listCells,
    signIn: async (email) => { try { await S.auth.signIn(email); } catch (e) { throw new Error(friendly(e)); } },
    override,
    signOut: () => { ME = null; ovrTill = 0; currentEmail = null; return S.auth.signOut(); },
    onAuth: (cb) => S.auth.onAuth((u) => { if ((u ? u.email : null) !== currentEmail) ovrTill = 0; ME = null; currentEmail = u ? u.email : null; cb(u); }),
    demoUsers: PREVIEW ? demoUsers : null,
    devPut: PREVIEW ? (path, d) => S.batch([{ op: 'set', path, data: d }]) : undefined,   // 只在預覽：測試放資料（例如 RRTP 立案申請）
  };
  window.dispatchEvent(new Event('rract-db-ready'));
})();
