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
  // 期限顯示到分鐘（12/16：24 小時制，例 12/17 11:29）；追蹤步驟的觀察期以天計，只顯示日期
  const fmtDue = (ms, action) => { if (!ms) return '—'; if (action === 'monitor') return fmtD(ms); const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const fmtDT = (ms) => { if (!ms) return '—'; const d = new Date(ms); return `${d.getFullYear()}/${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };

  // ───────── i18n（中英對照；BPO 預設英文、TW 預設中文，右上角可切換）─────────
  let lang = store.get('rract:lang') || '';
  const I18N = {
    zh: {
      myTurn: '輪到我', me: '我', nMembers: '{a} 人 / {r} 筆 RID', stepOf: '{n} / {m}', casesLead: '你建立、審核、回覆或追蹤的輔導改善案件。',
      searchL: '搜尋', allTypes: '全部類型', allTags: '全部分類', allSrc: '線上＋線下', tab_mine: '我的待辦', tab_open: '全部進行中', tab_done: '已結束',
      stMine: '等我處理', stMineSub: '其中 {n} 張逾期', stLate: '逾期', stLateSub: '超過步驟期限', stOpen: '進行中', stOpenSub: '共 {n} 位成員', stClosed: '本月結案', stClosedSub: '{n} 張已改善',
      role_admin: '管理員', role_staff: '非專員', role_lead: '非專員', role_tl: '非專員', role_mgmt: '非專員', role_agent: '專員',
      replyDone: '已完成回覆', yourReply: '待你回覆', waiting: '等待回覆', opened: '{d} 由 {who} 建立', routeLocked: '路徑 v{v} 已鎖定',
      factsSub: '整張單共用', membersSub: '每位成員分開填寫', membersOnly: '成員', sbLater: '之後', sbDone: '完成', sbNow: '目前', sbNext: '下一步', dueOn: '期限 {d}', mDone: '{a} / {b} 位成員完成',
      rule_initiator: '啟案人', rule_initiator_sup: '啟案人的主管', rule_member: '成員本人', rule_member_tl: '成員的 TL',
      saveDraft: '儲存草稿', replyHint: '可以先儲存草稿，之後再回來填；按送出後才算完成。', actions: '其他動作', cancelHint: '專員離職、異動或立案誤判時，整張單不再處理；要選原因',
      cfgLead: '路徑、L1/L2 由管理員維護；使用者基本資料來自 TW、BPO 名單同步。', cfgLeadAdmin: '路徑、L1/L2 可以直接修改，改了只影響新開的單；使用者基本資料來自 TW、BPO 名單同步，RRACT 角色、代理人、休假在這裡設定。',
      ct_routes: '路徑', ct_fields: '欄位組', ct_tags: 'L1 / L2', ct_users: '使用者與角色', ct_units: '單位', typeRoute: '案件類型與路徑', inactive: '停用', none: '無',
      a_create: '建立', a_review: '審核', a_reply: '回覆', a_check: '複核', a_monitor: '追蹤', a_close: '結案', lvCase: '整張單', lvMember: '每位成員', lvBoth: '整張單＋成員',
      dueDays: '期限（天）', level: '填寫層級', stepN: '步驟 {n}', or: ' 或 ', routeCode: '路徑代碼', routeName: '路徑名稱', activeRoute: '啟用（建立案件時可選）',
      disputesTitle: '各路徑的爭議設定', decidedBy: '爭議裁決', arbiter: '上訴仲裁（選填）', correctionOwner: '成績修正（選填）',
      disputesNote: '啟案人、成員和成員的直屬主管一律不能擔任裁決者；最多上訴一次。爭議成立時，有設定成績修正的話，先由負責人在原系統修正成績並在這裡確認，該筆 RID 才移出案件。',
      monitorTitle: 'Monitor 觀察項目', monitorNext: '觀察項目（案件監控、成績、證據、定期報告、每日指標、比率）下一輪做，目前追蹤步驟先用文字回報。',
      addStep: '＋ 步驟', saveRoute: '儲存路徑', newRoute: '複製成新路徑', editRoute: '編輯這條路徑', savedV: '已儲存（v{v}）',
      xScore: '測驗次數', r_times: '次，每次照實填分數', r_adjTimes: '次數', slotN: '第 {n} 次', slotPass: '達標', slotFail: '未達標', slotAbs: '缺考', scoreFill: '已填 {a} / {b} · 達標 {p} / {n}', scoreAvg: '已填 {a} / {b} · 近 {n} 次平均 {avg}（{k} 次）', scorePh: '分數', scoreFix: '修改分數',
      waitTest: '等待測驗', extN: '已自動展延 {n} 天', skipH: '觀察期已過，測驗成績還沒填滿。每一天填上那天的分數，或勾選沒考試的原因，就會自動展延 1 天；有一天沒處理，隔天起算逾期。', skipNone: '有考試請填上面的分數', skip_leave: '休假', skip_off: '沒排班', todayL: '今天',
      autoNote: '分數、缺考和錯誤註記由系統每小時從 RRTP 帶入，這裡不用填。', errSum: '錯誤主因（{n} 題）', errNone: '還沒有錯誤註記', errQ: '案件 {c} · Q{q}', ansLink: '作答明細', autoWait: '觀察期已過，還在等 RRTP 帶入這幾天的成績：{d}。講師還沒標缺考原因的那天會停在這裡。', autoL: '分數由系統從 RRTP 帶入（人不能填）', noFillBanner: '追蹤沒有考完就送出：{r}',
      scoreBlank: '測驗成績要填滿才能送出，還差：', addTimes: '追加測驗', addTimesU: '次',
      fl_dispGo: '未達標，轉處置', fl_dispTag: '處置', fl_dispL: '處置分支', fl_doneOk: '已改善', fl_doneDisp: '轉處置', br_main: '主線', br_disp: '處置分支', disposeBtn: '未達標，轉處置', disposeAsk: '確定轉處置？案件會交給處置分支的第一步。', act_dispose: '轉處置', res_disposed: '已處置', closeDisp: '確認處置完成並結案',
      ruleTitle: '路徑規則', noDispute: '不開放爭議（例如測驗類，分數客觀）', extendMax: '延長觀察最多', extendMaxU: '次（空白＝不限）', postponeDays: '回覆步驟可自行延期，每步最多', postponeDaysU: '天（0＝不開放）', disputeOff: '不開放爭議', extendLim: '延長觀察 {n} 次為限', extendNoLim: '延長觀察不限次數', postponeOn: '回覆可自行延期 {n} 天', postponeOff: '回覆不能自行延期',
      postponeBtn: '申請延期', ppDays: '延幾天', ppReason: '原因', pp_leave: '專員休假', pp_other: '其他（寫在備註）', ppLeft: '這一步還可以延 {n} 天', act_postpone: '延期', retN: '已退回 {n} 次',
      fl_noDisp: '這條路徑不開放爭議。', fl_corr: '要求更正不在流程線上：第 2 步以後的處理人發現單子本身寫錯（開錯人、資料填錯），都可以退回啟案人修正，修好後回到原本那一步。', fl_noCorr: '這條路徑不開放要求更正。', noCorrection: '不開放要求更正（單子寫錯只能由啟案人撤銷重開）', correctionOff: '不開放要求更正',
      filledShort: '未達標', monSendRuleScore: '測驗成績要填滿才能送回 TW（沒達標也照實填，結案時判定）；觀察期滿還沒填滿會自動展延，每天要填分數或勾沒考試的原因。', chainDisp: '｜未達標轉處置：',
      unitsLead: '流程每一步由誰處理，是用「單位」或「成員的 TL」決定；角色只分專員、非專員、管理員。外部（BPO）單位的人只看得到跟自己有關的單。', unitCode: '單位代碼', unitKind: '類型', unitInt: '內部（TW）', unitExt: '外部（BPO）', unitUsers: '人數', unitAdd: '新增單位', unitSaved: '已儲存單位', unitMoved: '已儲存，{n} 位使用者的內外部一起更新', unitDelAsk: '確定刪除單位「{n}」？', unitDelDone: '已刪除單位', unitExtWarn: '改成內部，這個單位的人就看得到所有案件。確定嗎？', roleHint: '專員：可以被加進案件；非專員：TL、主管、TW 人員；管理員：可以改設定',
      monInCell: '觀察項目在下方設定（目前 {n} 項）', monInCellV: '觀察項目 {n} 項', monOfStep: '步驟 {n}「{name}」', monNoStep: '這條路徑沒有追蹤步驟。要設定觀察項目，請把某一步的動作改成「追蹤」。',
      delRoute: '刪除路徑', delRouteAsk: '確定刪除路徑「{n}」？已結案的單不受影響；有進行中的單時不能刪。', delRouteDone: '已刪除路徑',
      timesV: '測驗 {n} 次', tplAdd: '加入範本路徑', tplDone: '已加入範本路徑',
      pv_title: '站別預覽', pv_lang: '處理人畫面', pv_prev: '上一站', pv_next: '下一站', pv_toSet: '跳到這站的設定', pv_screen: '{who} 在案件頁看到的畫面（示意，按鈕不會送出）',
      pv_who: '處理人', pv_whoNote: '休假時給代理人', pv_due: '期限', pv_fill: '要填', pv_rules: '這站的規則', pv_out: '按了會去哪', pv_in: '會從哪幾站來',
      pv_noFill: '不用填欄位', pv_noItems: '還沒有觀察項目', pv_auto: '系統從 RRTP 帶入', pv_fc: '{n} 欄（必填 {r}）', pv_cond: '，其中 {n} 欄看其他欄位的值才出現',
      pv_dueN: '送到這站後 {n} 天（{u}）', pv_dueNone: '沒有期限', pv_dueMon: '觀察期預設 {n} 天{adj}；沒填滿會自動展延', pv_adj: '，啟案人開單時可調 {a} 到 {b} 天',
      pv_pp: '可以延期：最多 {m} 次、每次 {d} 天，要選原因', pv_ppNoRet: '；被退回重寫時不能延期', pv_fwdOpts: '往下走時要選結果：{o}', pv_sod: '職責分離：不能是成員或成員的 TL',
      pv_autoClose: '每位成員都達標就自動結案（已改善），不經過結案站', pv_extThr: '延長門檻：近 N 次平均 ≥ {a}，且比立案時高 {g} 分',
      pv_o_submit: '送出 → {to}', pv_o_approve: '通過 → {to}', pv_o_monAuto: '成績帶滿後系統自動送出 → {to}', pv_o_end: '{x} → 結束', pv_o_ext: '{x} → 回到 {to}', pv_extD: '，延 {d} 天', pv_extM: '，最多 {m} 次',
      pv_o_to: '{x} → {to}', pv_o_ret: '退回 → {to}', pv_o_retR: '（選退回原因＋Remark）', pv_o_retN: '（Remark 必填）', pv_o_nofill: '無法補齊成績 → {to}', pv_o_nofillAuto: 'RRTP 標記專員離職 → 系統直接送 {to}', pv_o_corr: '要求更正 → {to}，改好回到這一站',
      pv_i_create: '建立案件', pv_i_prev: '{from} 送出', pv_i_ret: '{from} 退回', pv_i_ext: '{from} 延長觀察', pv_i_disp: '{from} 轉處置', pv_i_corr: '第 2 站以後要求更正',
      pv_createNote: '第 1 站在建立案件頁填寫；下面是被退回時啟案人看到的畫面。', pv_case: '整張單', pv_member: '每位成員（示範）',
      pv_demo: '示意', pv_demoDep: '{g}的「{f}」是', pv_demoMon: '觀察結果', pv_met: '都達標', pv_notMet: '有成員沒達標', pv_tryCond: '下方有條件欄位，選了對應的值才會出現', pv_noneShown: '照上面示意的值，這站沒有要填的欄位，直接按往下走的按鈕。',
      pv_res: '按下「{b}」：', pv_resNone: '按鈕不會真的送出，按了會在這裡說明案件會去哪裡。', pv_r_next: '案件送到 {to}，處理人：{who}{due}。', pv_r_dueN: '，期限 {n} 天',
      pv_r_save: '只存草稿，案件留在這一站。', pv_r_pp: '期限往後延，案件留在這一站。', pv_r_ret: '案件退回 {to}，處理人：{who}。那一站送出後會回到這一站。', pv_r_close: '案件結案。',
      pv_r_cancel: '案件直接結束，記下終止原因。', pv_r_ext: '案件回到 {to}，觀察期延長；不符合延長門檻會擋下來。', pv_r_resub: '案件送回退回它的那一站。',
      fl_title: '流程圖', fl_hint: '點方塊看那一站處理人的畫面', fl_main: '主線', fl_loop: '退回／延長觀察', fl_endL: '結案', fl_done: '完成', fl_ret: '退回', fl_ext: '延長觀察',
      fl_go_create: '送出', fl_go_reply: '送出', fl_go_review: '通過', fl_go_check: '通過', fl_go_monitor: '送回', fl_go_close: '結案', fl_items: '觀察 {n} 項', fl_noGroups: '不用填欄位', fl_empty: '還沒有步驟',
      fl_disp: '爭議不在主線上：任何步驟都可以對成員或 RID 提出，裁決和上訴的人見下方「爭議設定」。',
      routeEditNote: '第 1 步固定是「建立」、最後一步固定是「結案」；處置分支的步驟放在最後，接在主線結案後面，最後一步也要是「結案」；複核和結案不能交給成員或成員的 TL。步驟有改動會升一版，進行中的單照舊版本走完。',
      actionsFixed: '動作固定在程式裡：建立、審核、回覆、複核、追蹤、結案；路徑只負責排列。', fieldName: '欄位', fieldType: '類型', required: '必填', yes: '是',
      ft_text: '多行文字', ft_line: '單行文字', ft_select: '下拉選單', ft_multi: '下拉複選', ft_date: '日期', ft_link: '連結', fieldsNote: '欄位組寫在程式裡，路徑只能選要填哪些欄位組；要新增欄位請跟開發者說。',
      tagsNote: '代碼不能刪除，只能停用，避免舊案件的統計對不上；停用的 L2 建立案件時選不到。', editTags: '編輯 L1 / L2', addL1: '＋ L1', addL2: '＋ L2', enabled: '啟用', disabled: '停用',
      usersNote: '姓名、單位、直屬主管、在職狀態來自 TW、BPO 名單，每天同步；RRACT 角色、代理人、休假在這裡設定。名單同步上線前，可以先手動新增。',
      searchUser: '搜尋姓名或 email', addUser: '新增使用者', delegates: '代理人', leave: '休假', src_TW: 'TW 名單', src_BPO: 'BPO 名單', src_manual: '手動',
      inactiveU: '離職', activeU: '在職', name: '姓名', langL: '語言', delegateN: '第 {n} 代理人', leaveFrom: '休假開始', leaveTo: '休假結束',
      syncedNote: '這位使用者來自{src}，姓名、單位、主管由名單同步，這裡只能改 RRACT 欄位。',
      secRoute: '案件類型與路徑', routeLockNote: '路徑來自設定頁，送出後會鎖定在這張單上', monitorAtCreate: 'Monitor 觀察項目和目標下一輪加在這裡設定。', perMember: '每位成員', upToDays: '最多 {n} 天',
      secWhat: '錯誤內容', l2Hint: '可複選，L1 自動帶出', addTag: '＋ 新增分類', addMemberPh: '輸入專員姓名或 email', notOnList: '不在使用者名單裡', dupMember: '這位成員已經加入',
      addRid: '輸入 RID 按 Enter', noMembers: '還沒有成員', ridInOpen: 'RID {r} 已經在進行中的單', ridInOpen2: '，請在這裡移除，或先把那張單結案。', submitCase: '建立並送出',
      tagHistory: '這個分類的紀錄', histEmpty: '選了 L2 分類後，這裡會列出同分類的過往案件', pastCases: '同分類的過往案件', repeatWarn: '{who} 之前已經有同分類的輔導紀錄，可以考慮提高嚴重度或改用重複犯錯路徑。',
      annLater: '相關公告和成員的已讀狀態，等公告功能做好後會顯示在這裡。',
      mPeriod: '觀察期', dayOf: '第 {a} 天 / 共 {b} 天', endsOn: '{d} 結束', mLast: '最後更新', smallSample: '樣本不足', mSaveHint: '可以多次儲存，每次儲存 TW 都會立刻看到。',
      wjN: '期間 {n} 筆 WJ', wj0: '目前沒有 WJ', passAt: '門檻 {op} {n}%', done: '已完成', openLink: '開啟連結', dailyRule: '每天 {op} {n}，至少 {m} 天', missedN: '漏填 {n} 天', timesTarget: '目標 {n} 次',
      date: '日期', result: '結果', correct: '正確', moreEarlier: '還有 {n} 筆較早的紀錄', addCase: '加入', sampleN: '樣本數', value: '數值', missedDays: '漏填的日子', reportPh: '今天為這位專員做了什麼', lastReport: '上次回報',
      metOf: '{a} / {b} 項達標', targets: '達標', metShort: '達標', staleN: '{n} 天沒更新', comments: '留言', commentsSub: '留言不會改變流程', writeComment: '寫留言給負責的人', postComment: '送出留言',
      mUpdates: '更新紀錄', updNote: '這次更新的摘要（選填）', saveUpdate: '儲存更新', sendTW: '完成並送回 TW', monTitle: 'Monitor 進度', monRO: '唯讀，BPO 每次儲存都會即時更新',
      smallSampleNote: '觀察期滿但目標未全部達成（樣本不足），請決定結案、延長觀察或退回。', allMet: '所有成員都達標了，可以送回 TW。', sendLocked: '全部目標達成才能送回 TW。還差：', afterEnd: '。{d} 觀察期滿後也可以送出，會標記「樣本不足」。',
      ridReq: '請填 RID', unsaved: '未儲存', extendBtn: '延長觀察到', monItemsRoute: '這條路徑的 Monitor 觀察項目', monItemsSub: '每位成員分開計算，目標可在範圍內調整', optional: '選填', target: '目標', fixed: '固定',
      monSendRule: '全部目標達成就能送回 TW；觀察期滿還沒達成也可以送，但會標記「樣本不足」由 TW 決定。', minDaysV: '至少 {n} 天', minSampleV: '樣本 ≥ {n}', linkReq: '需附連結',
      itemCode: '代碼', itemName: '項目名稱', itemType: '類型', adjRange: '起案時可調整的範圍', itemExtra: '額外條件', extraTitle: '每日指標：至少幾天達標；比率：最少樣本數', noItems: '這條路徑沒有觀察項目', addItem: '＋ 觀察項目',
      monItemsNote: '類型固定在程式裡：案件監控、測驗成績、完成證據、定期回報、每日指標、比率。數值全部手動填寫，沒填的日子顯示為漏填。只有目標數字不同就用可調整範圍，項目不同才開新路徑。',
      act_mon_update: '更新 Monitor', act_comment: '留言', act_extend: '延長觀察',
      lowest: '最低', highest: '最高', xDaily: '至少幾天達標', xRate: '最少樣本數',
      adjExplain: '起案人開單時可以在這個範圍內改目標，例如目標 10 筆、範圍 8–15，嚴重的單可以調高到 15。兩格都留空＝目標固定，起案人不能改。',
      extraExplain: '只有兩種類型需要：「每日指標」要填至少幾天達標（例如觀察 10 天、至少 8 天達標）；「比率」要填最少樣本數（例如至少看 20 筆才算數）。這個數字也可以設可調整範圍，觀察期天數也一樣，起案時依案件調整，不用為了數字不同開新路徑。',
      xRange: '起案時可調整', adjShort: '可調', periodL: '觀察期', periodDef: '預設為 Monitor 步驟的期限', dayUnit: '天',
      dirGe: '≥ 越高越好', dirLe: '≤ 越低越好',
      th_caselog: '之後的案件逐筆登記 RID、對或錯，達到 N 筆', th_score: '之後 X 次測驗照實填分數，填滿才能送出，結案時看達標幾次', th_evidence: '做完一件事附連結，例如輔導紀錄', th_report: '主管寫文字回報，達到 N 次',
      th_daily: '每天填一個數字，N 天中有 M 天達標', th_rate: '整段期間一個百分比，例如正確率',
      typeGuide: '怎麼選類型：要逐筆看後續案件對錯 → 案件監控；考一次試 → 測驗成績；做完某件事附證明 → 完成證據；主管寫進度文字 → 定期回報；每天一個數字（產能、當天 WJ 筆數）→ 每日指標；整段期間一個百分比（正確率）→ 比率。',
      opGe: '≥ 以上', opLe: '≤ 以下', itemN: '項目 {n}', nameZh: '名稱（中文）', nameEn: 'Name (English)', r_rule: '達標條件', r_adj: '起案時可調整', to: '到',
      r_case1: '登記滿', r_case2: '（出現 WJ 會自動標記）', r_score: '分數', r_report: '回報滿', r_evidence: '附上連結或說明即算完成', r_evLink: '一定要附連結',
      r_daily1: '每天', r_daily2: '，觀察期內至少', r_daily3: '天做到', r_rate1: '期間比率', r_rate2: '，樣本至少', r_rate3: '筆才算數',
      r_noAdj: '不需要', r_adjTarget: '目標', r_adjDays: '至少天數', r_adjSample: '樣本數', r_blankFixed: '（留空＝固定，起案人不能改）',
      p_def: '預設 {n} 天（就是 Monitor 步驟的期限）', p_adj: '天數',
      adjExplain2: '「起案時可調整」讓開單的人依案件輕重改數字，例如目標 120、可調 80 到 150。「一定要觀察」不勾的項目，開單時可以取消，例如路徑有產能和 WJ 兩項，這位專員只看產能。所以數字或項目多寡不同都不用開新路徑。',
      mustWatch: '一定要觀察', mustHint: '不勾＝開單時可以取消這一項', mustShort: '必選', optShort: '可取消', mustCol: '開單時',
      afterMembers: '加入成員後顯示',
      secWhy: '輔導原因', scenPerf: '輔導原因與期望', scenPerfPh: '例如：近兩週 WJ 平均每天 3 筆，產能每天約 60 件；期望 WJ 每天 0 筆、產能每天 100 件以上', nPeople: '{a} 人', typesTitle: '案件類型', kindL: '類別', kind_error: '錯誤改善', kind_perf: '績效輔導', showL: '建立時顯示', sh_source: '來源', sh_sopNode: 'SOP 節點', sh_l2: 'L2 分類', sh_rids: 'RID', addType: '＋ 案件類型', typeCode: '類型代碼', typesNote: '錯誤改善：有特定犯錯案件（來源、SOP 節點、L2、RID）。績效輔導：WJ 過高、產能太低等整體表現問題，建立時不需要這些欄位。顯示哪些欄位也可以個別勾選。',
      edit: '編輯',
      membersOnly: '成員', memberHistory: '成員過去的輔導', memberHistEmpty: '加入成員後，這裡會列出他們過去的輔導案件', noPast: '沒有過去的案件',
      dispute: '爭議', disputeMember: '對這位成員提出爭議', disputeRid: '對 RID {r} 提出爭議', dReasonPh: '說明為什麼判斷有誤（附 SOP 依據或證據連結）', dSubmit: '送出爭議', dRaised: '已送出爭議',
      ridRemoved: '已移除', disputes: '爭議', disputesSub: '只有被爭議的項目暫停，其他照常進行', disputeN: '爭議', appealN: '上訴', wholeMember: '整位成員',
      ds_open: '待裁決', ds_appeal: '上訴中', ds_rejected: '不成立', ds_upheld: '成立', ds_correcting: '待修正成績', ds_done: '成立，已移除', ds_appealed: '已上訴',
      decResult: '裁決', arbResult: '仲裁', dec_upheld: '爭議成立', dec_rejected: '爭議不成立', decNotePh: '裁決說明（必填）', waitDecide: '等待 {who} 裁決', waitCorrect: '等待 {who} 修正成績',
      corHint: '請先到原系統（例如 QA 系統）修正成績，再回來確認。', corNotePh: '修正說明或證據連結（必填）', corBtn: '已修正成績', corDone: '成績已修正',
      appealPh: '上訴理由（必填），上訴只能一次', appealBtn: '提出上訴', res_withdrawn: '撤案',
      act_d_raise: '提出爭議', act_d_decide: '裁決爭議', act_d_arbitrate: '仲裁上訴', act_d_appeal: '提出上訴', act_d_correct: '確認成績已修正', act_d_remove: '移除 RID', act_d_member_out: '成員退出',
      ct_groups: 'SeaTalk 群組',
      appSub: 'RR 輔導追蹤平台', signIn: '請使用公司 Google 帳號登入', signInGoogle: '使用 Google 帳號登入', signOut: '登出', loading: '載入中…',
      reassignHint: '換人處理這一步（管理員）', confirmX: '確定{x}',
      submitBox: '填好了就送出',
      feLead: '欄位組是每一步要填的表單。程式內建的是預設值，在這裡改過會標「已調整」，可以隨時還原；也可以新增自己的欄位組，再到路徑的步驟裡勾選。', feAdd: '新增欄位組', feCode: '代碼', feName: '名稱', feFields: '欄位', feUsed: '使用中的路徑', feOwn: '自訂', feChanged: '已調整', feBase: '預設', feRestore: '還原預設', feRestoreAsk: '確定把「{n}」還原成程式預設？在這裡改過的都會清掉。', feDelAsk: '確定刪除欄位組「{n}」？', feCondShort: '有條件', reqShort: '必填', lvCase: '整張單', feEditT: '編輯欄位組：{n}', feEditNote: '欄位和選項的代碼建立後不會改，已填的資料靠它對應；用過的選項不能刪，只能停用（舊案件照樣顯示，新填的看不到）。', feFieldN: '欄位 {n}', feType: '類型', feOpts: '下拉選項', feOff: '停用', feAddOpt: '＋ 選項', feCond: '顯示條件', feAlways: '一律顯示', feCondOn: '依其他欄位的答案決定', feWhen: '當', feChose: '選了以下任一項時，才顯示這個欄位：', feCondHint: '沒勾到的情況下這個欄位會隱藏，也不用填；顯示時是否必填，依上面的「必填」。', feCondEmpty: '欄位 {n}：顯示條件請至少勾一個選項', feThisGroup: '本組', feAddField: '＋ 欄位', moveUp: '上移', moveDown: '下移',
      fillBelow: '請在下方成員區填寫：{g}，填完在最下面按「{btn}」。', goFill: '前往填寫', actNotePh: 'Remark（選填，會記在處理紀錄）', retNotePh: 'Remark（退回必填：說明原因）', fwdTo: '送出到 → {to}', fwdApprove: '通過，送到 → {to}', fwdClose: '結案', backTo: '退回 → {to}', backTitle: '退回', backTitleClose: '未改善的處理', dispHint: '交給處置分支，處置完成才結案', extUntil: '觀察到', ppAsk: '需要延期？',
      batchOf: '同批 {n} 張', nCases: '{n} 張', batchGo: '批次處理', batchTitle: '批次處理', batchNone: '這一步已經沒有等你處理的單了', batchLeadReview: '勾選沒問題的單，一次通過；有問題的請點「單張處理」個別退回', batchLeadClose: '勾選已改善的單，一次結案；要延長觀察或轉處置的請點「單張處理」', batchNotAll: '還有項目沒達標，預設不勾', batchOne: '單張處理', batchDetail: '展開內容', batchHintReview: '通過後每張單照原本流程往下一步', batchHintClose: '結案結果都會記為「已改善」', batchApproveN: '通過選取的 {n} 張', batchCloseN: '選取的 {n} 張結案（已改善）', batchDone: '已處理 {n} 張', batchPart: '已處理 {a} / {b} 張，其餘請看錯誤訊息',
      splitCol: '開單方式', splitNo: '一張單多位成員',
      splitL: '每位成員各開一張單', splitNote: '這個案件類型每位專員各開一張單：送出後會建立 {n} 張，標題和輔導原因共用，下面各自的資料分別帶入。', createdN: '已建立 {n} 張：{ids}',
      brNote: '結案時若未達標，可以轉處置（另外 {n} 步），轉處置後才會出現在案件上。',
      sbSkip: '未經過', sbLate: '逾期', sbBrL: '未達標轉處置時', sbCreateNow: '建立（你）', monDaysS: '觀察 {n} 天',
      cfgExport: '匯出設定', cfgExportHint: '下載目前的路徑、案件類型、單位、L1/L2，給預覽模式匯入測試', cfgExported: '已下載設定檔，到預覽模式的設定頁按「匯入正式設定」', cfgImport: '匯入正式設定', cfgImported: '已匯入 {n} 條路徑', cfgImpMissing: '；這些單位沒有示範使用者，相關步驟會找不到處理人：{u}（可以在「使用者與角色」新增）',
      ct_labels: '顯示名稱', lbLead: '案件結果和清單上小標籤的文字。全系統共用；只改顯示的文字，什麼時候出現由系統判斷。', lbKind: '類別', lbWhen: '什麼時候出現', lbRes: '結果', lbTag: '標籤', lbw_res_improved: '主線結案（達標）', lbw_res_withdrawn: '平反或爭議成立，整張單撤案', lbw_res_disposed: '處置分支走完結案', lbw_res_cancelled: '按「終止案件」', lbw_tag_returned: '這一步是被退回來的', lbw_tag_extended: '在追蹤步驟且延長觀察過', lbw_tag_disp: '已轉處置、還在處置分支', lbTermLead: '終止案件時要選的原因。用過的只能停用。', lbRestore: '還原預設', lbRestoreAsk: '確定把顯示名稱和終止原因還原成預設？',
      feMin: '最小', feMax: '最大', feUnits: '從哪些單位選', feNotMember: '不能選成員本人', feDMin: '最早', feDMax: '最晚', feDSubmit: '送出當天之後', feDToday: '今天', feDMonEnd: '追蹤期結束日', fePlanDue: '這是計畫完成日', ft_int: '整數', ft_person: '選人', ct_calendar: '假日表', calLead: '時限設成「台灣工作天」的步驟會跳過週末和這裡的放假日；補班日照常算工作天。一行一個日期，後面寫「放假」或「補班」，整份貼上後儲存（會取代原本的）。', calYear: '{y} 年放假 {n} 天', calOn: '補班 {n} 天', calNone: '還沒有假日資料，現在只跳過週末', calSaved: '已儲存：放假 {a} 天、補班 {b} 天', planSt: '計畫', plan_done: '已完成', plan_early: '提前達標，免繼續執行', plan_miss: '未完成', plan_wip: '進行中',
      judgeL: '判定方式', judge_count: '達標次數夠', judge_each: '每次都要達標', judge_avg: '近 N 次平均', judgeN: '看最近', judgeNU: '次', pMon: '追蹤站', autoCloseL: '達標就自動結案（已改善），不經過結案站', noFillLead: '「無法補齊成績」的原因選項', noFillT: '無法補齊成績', noFillHint: '例如專員離職；選原因、在上面 Remark 說明，送到下一站判斷', noFillBtn: '無法補齊，送出', coThr: '門檻：近 N 次平均 ≥', coThr2: '且比立案時高', coThr3: '分，立案時分數取自', coBasePick: '選欄位', act_nofill: '無法補齊成績',
      pickOutcome: '請先選結果', ppLeftN: '這一步還可以延期 {n} 次，每次 {d} 天', ppPick: '選延期原因', postponeBtnD: '延期 {d} 天', fwdOptL: '結果', closeNoImproved: '這條路徑的結案站沒有開放「已改善」，請用右邊的選項。', extDaysFixed: '從今天起延長 {n} 天',
      unitCal: '日曆天', unitWork: '台灣工作天', branchL: '主線或分支', pBasic: '基本', pFwd: '往下走', pFwdLead: '結果選項（純分類；不設就不用選）', pRet: '退回', pPp: '延期', ppOnL: '開放處理人自己延期', ppMax: '最多', ppMaxU: '次，每次', ppDaysU: '天', ppNoRet: '被退回重寫時不能延期', ppReasonsLead: '延期原因選項（選「其他」要寫 Remark）', pClose: '結案選項', pCloseLead: '四個動作固定；勾選要開放的，文字可以改', co_improved: '已改善', co_extend: '延長觀察', co_dispose: '轉處置', co_cancel: '終止', coMax: '延長最多', coMaxU: '次', coDays: '每次', coDaysPh: '自選', coDaysU: '天（從延長當天起算；空白＝處理人自己選結束日）', noLimit: '不限', coCancelNote: '開放「終止」時，這一站的處理人也能終止；其他可以終止的人在設定 → 顯示名稱。', delStep: '刪除這一站', ruleMoved: '延期和延長觀察次數改到每一站設定', 
      termWho: '可以終止的人', termWhoLead: '管理員一律可以終止。另外勾選的人在任何一步都能終止，終止時要選原因、寫 Remark。', termWhoInit: '啟案人',
      termReason: '終止原因', nthTime: '第 {n} 次', closeNeedOk: '還有成員沒達標：請延長觀察或轉處置。',
      rrLead: '退回原因選項（退回時必選；不設選項就只寫 Remark）', rrCount: '退回原因 {n} 種', rrLabel: '退回原因', rrPick: '請選擇', rrNotePh: 'Remark：寫明缺什麼（必填）', retNth: '第 {n} 次退回',
      pv2Lead: '站別測試：請選你負責的那一站登入。每一站都已經放好等你處理的單，在「待辦」裡就看得到。', pv2Note: '測試資料只存在你自己的瀏覽器分頁，不會影響別人，也不會動到正式資料。想重來就關掉分頁重開這個連結。',
      previewPick: '預覽模式：選一位示範使用者登入', previewReset: '重設示範資料', previewTag: '預覽',
      navTodo: '我的待辦', navCases: '案件', navNew: '建立案件', navAnn: '公告', navDash: 'Dashboard', navConfig: '設定', soon: '下一輪',
      errTitle: '發生錯誤', reLogin: '登入已失效，請重新登入',
      todoEmpty: '目前沒有輪到你處理的案件', cases: '案件', tabOpen: '進行中', tabClosed: '已結束', tabAll: '全部', search: '搜尋單號、標題、成員、RID',
      colCase: '案件', colStep: '目前步驟', colWho: '處理人', colDue: '期限', colMembers: '成員', colStatus: '狀態', empty: '沒有案件',
      overdue: '逾期',
      st_open: '進行中', st_closed: '已結案', st_cancelled: '終止', res_improved: '已改善', res_not_improved: '未改善',
      sev_high: '高', sev_medium: '中', sev_low: '低', src_online: '線上', src_offline: '線下',
      // 建立
      newCase: '建立案件', type: '案件類型', route: '路徑', title: '標題', scenario: '錯誤情境與正確做法', l2: 'L2 錯誤分類', severity: '嚴重度', source: '來源', sopNode: 'SOP 節點',
      members: '成員與 RID', addMember: '＋ 成員', member: '成員', rids: 'RID（一行一筆或用逗號分隔）', pickAgent: '選擇專員', remove: '移除',
      routePreview: '路徑與處理人', previewHint: '選好路徑和成員後，這裡會顯示每一步交給誰', create: '建立', cancel: '取消', created: '已建立 {id}',
      // 詳情
      back: '返回案件', facts: '案件內容', initiator: '啟案人', createdAt: '建立時間', steps: '流程', log: '處理紀錄', yourTurn: '輪到你處理',
      waitFor: '等待 {who} 處理', fieldsFor: '{name} 的回覆', caseLevel: '整張單', notFilled: '未填', saved: '已儲存', save: '儲存', submit: '送出',
      approve: '通過', returnTo: '退回到', returnBtn: '退回', note: 'Remark', reasonReq: 'Remark（必填）', correction: '要求更正', correctionHint: '判斷沒問題、但單子內容錯了（算錯人、RID 貼錯、情境寫錯），退回啟案人修正',
      resubmit: '修正後重新送出', closeAs: '結案結果', closeBtn: '結案', cancelCase: '終止案件', reassign: '改派', reassignTo: '改派給',
      cancelAsk: '確定終止 {id}？', submittedPart: '已送出，等其他成員完成後才會進到下一步', advanced: '已送出，進到下一步',
      act_ap_raise: '提出平反', act_ap_ok: '平反成立', act_ap_no: '駁回平反', act_ap_fix: '確認成績已修正，撤案',
      act_create: '建立', act_approve: '通過', act_return: '退回', act_submit: '送出', act_close: '結案', act_cancel: '終止', act_correction: '要求更正', act_resubmit: '修正後重送', act_reassign: '改派',
      actingFor: '代理 {who}', returnedNote: '退回原因：', missingN: '還有 {n} 個必填欄位', doneTag: '已送出', sod: '職責分離',
      monitorSoon: 'Monitor 的觀察項目（案件監控、成績、每日指標等）下一輪做，現在先用文字回報追蹤結果。',
      // 設定
      users: '使用者', unit: '單位', role: '角色', sup: '直屬主管',
      stepNo: '步驟', stepName: '名稱', action: '動作', assignee: '執行者', groups: '欄位組', due: '期限', days: '{n} 天', retTo: '可退回',
    },
    en: {
      myTurn: 'My turn', me: 'Me', nMembers: '{a} agents / {r} RIDs', stepOf: '{n} of {m}', casesLead: 'Coaching and improvement cases you start, review, reply to or follow.',
      searchL: 'Search', allTypes: 'All types', allTags: 'All tags', allSrc: 'Online + Offline', tab_mine: 'My tasks', tab_open: 'All open', tab_done: 'Closed',
      stMine: 'WAITING ON ME', stMineSub: '{n} overdue', stLate: 'OVERDUE', stLateSub: 'Past the step due date', stOpen: 'OPEN', stOpenSub: '{n} members in total', stClosed: 'CLOSED THIS MONTH', stClosedSub: '{n} improved',
      role_admin: 'Admin', role_staff: 'Non-agent', role_lead: 'Non-agent', role_tl: 'Non-agent', role_mgmt: 'Non-agent', role_agent: 'Agent',
      replyDone: 'Reply complete', yourReply: 'Your reply', waiting: 'Waiting', opened: 'Opened {d} by {who}', routeLocked: 'Route v{v} locked',
      factsSub: 'filled once for the whole case', membersSub: 'each member is filled separately', membersOnly: 'Members', sbLater: 'LATER', sbDone: 'DONE', sbNow: 'NOW', sbNext: 'NEXT', dueOn: 'due {d}', mDone: '{a} of {b} members done',
      rule_initiator: 'Initiator', rule_initiator_sup: "Initiator's supervisor", rule_member: 'Member', rule_member_tl: "Member's TL",
      saveDraft: 'Save draft', replyHint: 'You can save a draft and come back later. It only counts once you submit.', actions: 'Actions', cancelHint: 'Stop the case when the agent left, moved or it was filed in error. Pick a reason',
      cfgLead: 'Routes and L1/L2 are maintained by admins; user basics are synced from the TW and BPO rosters.', cfgLeadAdmin: 'Edit routes and L1/L2 here; changes apply to new cases only. User basics are synced from the TW and BPO rosters; set RRACT roles, delegates and leave here.',
      ct_routes: 'Routes', ct_fields: 'Field groups', ct_tags: 'Tags (L1 / L2)', ct_users: 'Users and roles', ct_units: 'Units', typeRoute: 'Case type and route', inactive: 'inactive', none: 'None',
      a_create: 'Create', a_review: 'Review', a_reply: 'Reply', a_check: 'Check', a_monitor: 'Monitor', a_close: 'Close', lvCase: 'Case', lvMember: 'Member', lvBoth: 'Case + member',
      dueDays: 'Due days', level: 'Level', stepN: 'Step {n}', or: ' or ', routeCode: 'Route code', routeName: 'Route name', activeRoute: 'Active (selectable when creating cases)',
      disputesTitle: 'Disputes by route', decidedBy: 'Decided by', arbiter: 'Appeal arbiter (optional)', correctionOwner: 'Score correction (optional)',
      disputesNote: 'The initiator, members and their direct supervisors are always excluded as deciders. One appeal at most. If upheld and a score correction owner is set, they fix the score in the source system and confirm here before the RID leaves the case.',
      monitorTitle: 'Monitor items', monitorNext: 'Monitor items (case log, score, evidence, periodic report, daily metric, rate) come next round. For now the Monitor step uses a text report.',
      addStep: '+ Step', saveRoute: 'Save route', newRoute: 'Copy as new route', editRoute: 'Edit this route', savedV: 'Saved (v{v})',
      xScore: 'Tests', r_times: ' tests, enter every score as taken', r_adjTimes: 'Tests', slotN: 'Test {n}', slotPass: 'Pass', slotFail: 'Below', slotAbs: 'Absent', scoreFill: '{a} / {b} entered · {p} / {n} passed', scoreAvg: '{a} / {b} entered · last {n} avg {avg} ({k} taken)', scorePh: 'Score', scoreFix: 'Correct score',
      waitTest: 'Waiting for tests', extN: 'auto-extended {n} day(s)', skipH: 'The period has ended but score slots are not full. For each day, enter that day\'s score or choose why there was no test, and the deadline moves 1 day. A day left blank becomes overdue the next day.', skipNone: 'Took a test: enter the score above', skip_leave: 'On leave', skip_off: 'Not scheduled', todayL: 'today',
      autoNote: 'Scores, absences and error notes come from RRTP every hour. Nothing to enter here.', errSum: 'Error causes ({n})', errNone: 'No error notes yet', errQ: 'Case {c} · Q{q}', ansLink: 'Answers', autoWait: 'The period has ended. Still waiting for RRTP scores for: {d}. A day stays here until the trainer marks the absence reason.', autoL: 'Scores come from RRTP (no manual entry)', noFillBanner: 'Sent before all tests were taken: {r}',
      scoreBlank: 'All score slots must be filled before sending. Still needed: ', addTimes: 'Add tests', addTimesU: '',
      fl_dispGo: 'Not met → dispose', fl_dispTag: 'Disp.', fl_dispL: 'Disposition', fl_doneOk: 'Improved', fl_doneDisp: 'Referred', br_main: 'Main', br_disp: 'Disposition', disposeBtn: 'Not met, dispose', disposeAsk: 'Send this case to the disposition steps?', act_dispose: 'Sent to disposition', res_disposed: 'Disposed', closeDisp: 'Confirm and close',
      ruleTitle: 'Route rules', noDispute: 'No disputes (e.g. quizzes with objective scores)', extendMax: 'Extend monitoring at most', extendMaxU: 'times (empty = no limit)', postponeDays: 'Reply steps can be postponed by up to', postponeDaysU: 'days per step (0 = off)', disputeOff: 'No disputes', extendLim: 'Extend up to {n} time(s)', extendNoLim: 'No extension limit', postponeOn: 'Replies can be postponed up to {n} days', postponeOff: 'No postponing',
      postponeBtn: 'Postpone', ppDays: 'Days', ppReason: 'Reason', pp_leave: 'Agent on leave', pp_other: 'Other (explain in note)', ppLeft: 'Up to {n} more day(s) for this step', act_postpone: 'Postponed', retN: 'Returned {n} time(s)',
      fl_noDisp: 'Disputes are not open on this route.', fl_corr: 'Correction requests are not on the flow lines: from step 2 on, whoever handles a step can send the case back to the initiator if the case itself is wrong (wrong agent, wrong details); it then returns to that step.', fl_noCorr: 'Correction requests are off on this route.', noCorrection: 'No correction requests (a wrong case can only be cancelled and reopened by the initiator)', correctionOff: 'No correction requests',
      filledShort: 'not met', monSendRuleScore: 'All score slots must be filled before sending to TW (enter every score as taken; TW judges at close). If the period ends first it extends automatically: each day needs a score or a reason for no test.', chainDisp: '| if not met, dispose: ',
      unitsLead: 'Who handles each step is set by unit or by the member\'s TL; roles are only Agent, Non-agent and Admin. People in external (BPO) units only see cases related to them.', unitCode: 'Unit code', unitKind: 'Type', unitInt: 'Internal (TW)', unitExt: 'External (BPO)', unitUsers: 'Users', unitAdd: 'Add unit', unitSaved: 'Unit saved', unitMoved: 'Saved; {n} user(s) updated', unitDelAsk: 'Delete unit "{n}"?', unitDelDone: 'Unit deleted', unitExtWarn: 'Making this unit internal lets its people see all cases. Continue?', roleHint: 'Agent: can be added to cases; Non-agent: TL, leads, TW staff; Admin: can change settings',
      monInCell: 'Set monitor items below ({n} now)', monInCellV: '{n} monitor item(s)', monOfStep: 'Step {n} "{name}"', monNoStep: 'This route has no Monitor step. To set monitor items, change a step\'s action to Monitor.',
      delRoute: 'Delete route', delRouteAsk: 'Delete route "{n}"? Closed cases are not affected. Routes with open cases cannot be deleted.', delRouteDone: 'Route deleted',
      timesV: '{n} tests', tplAdd: 'Add template route', tplDone: 'Template route added',
      pv_title: 'Step preview', pv_lang: 'Handler screen', pv_prev: 'Previous', pv_next: 'Next', pv_toSet: 'Go to step settings', pv_screen: "What {who} sees on the case page (preview; buttons don't send)",
      pv_who: 'Handler', pv_whoNote: 'Goes to the delegate during leave', pv_due: 'Due', pv_fill: 'To fill in', pv_rules: 'Step rules', pv_out: 'Where buttons go', pv_in: 'Comes from',
      pv_noFill: 'No fields', pv_noItems: 'No monitor items yet', pv_auto: 'filled from RRTP', pv_fc: '{n} field(s), {r} required', pv_cond: '; {n} appear only for certain answers',
      pv_dueN: '{n} day(s) after it arrives ({u})', pv_dueNone: 'No due date', pv_dueMon: 'Tracking period {n} days by default{adj}; extends automatically if not filled', pv_adj: ' (initiator can set {a}–{b} days)',
      pv_pp: 'Can postpone up to {m} time(s), {d} day(s) each, with a reason', pv_ppNoRet: '; not while rewriting a returned step', pv_fwdOpts: 'Outcome to pick when moving on: {o}', pv_sod: "Separation of duties: not the member or the member's TL",
      pv_autoClose: 'Closes automatically (improved) when every member is on target', pv_extThr: 'Extension threshold: last-N average ≥ {a} and up by {g} points',
      pv_o_submit: 'Submit → {to}', pv_o_approve: 'Approve → {to}', pv_o_monAuto: 'Sent automatically when all scores are in → {to}', pv_o_end: '{x} → ends', pv_o_ext: '{x} → back to {to}', pv_extD: ', +{d} day(s)', pv_extM: ', up to {m} time(s)',
      pv_o_to: '{x} → {to}', pv_o_ret: 'Return → {to}', pv_o_retR: ' (reason + Remark)', pv_o_retN: ' (Remark required)', pv_o_nofill: 'Cannot complete scores → {to}', pv_o_nofillAuto: 'RRTP marks the agent as left → sent to {to}', pv_o_corr: 'Request correction → {to}, then back here',
      pv_i_create: 'Case created', pv_i_prev: '{from} submits', pv_i_ret: '{from} returns', pv_i_ext: '{from} extends tracking', pv_i_disp: '{from} refers for action', pv_i_corr: 'Correction requests from step 2 on',
      pv_createNote: 'Step 1 is filled on the create page. Below is what the initiator sees when the case is returned.', pv_case: 'Case', pv_member: 'Each member (sample)',
      pv_demo: 'Preview', pv_demoDep: '{g} · {f} is', pv_demoMon: 'Tracking result', pv_met: 'All on target', pv_notMet: 'Some not on target', pv_tryCond: 'Some fields below appear only for certain answers', pv_noneShown: 'With the values above, there is nothing to fill in at this step.',
      pv_res: '"{b}": ', pv_resNone: "Buttons don't send anything here; clicking one explains where the case goes.", pv_r_next: 'The case goes to {to}, handled by {who}{due}.', pv_r_dueN: ', due in {n} day(s)',
      pv_r_save: 'Saves a draft; the case stays here.', pv_r_pp: 'Moves the due date; the case stays here.', pv_r_ret: 'The case goes back to {to}, handled by {who}. When that step submits, it returns here.', pv_r_close: 'The case is closed.',
      pv_r_cancel: 'The case ends with the termination reason.', pv_r_ext: 'The case goes back to {to} with a longer tracking period; blocked if below the extension threshold.', pv_r_resub: 'The case goes back to the step that returned it.',
      fl_title: 'Flow', fl_hint: "Click a box to see that step's handler screen", fl_main: 'Main path', fl_loop: 'Return / extend', fl_endL: 'Close', fl_done: 'Done', fl_ret: 'Return', fl_ext: 'Extend',
      fl_go_create: 'Submit', fl_go_reply: 'Submit', fl_go_review: 'Approve', fl_go_check: 'Approve', fl_go_monitor: 'Send back', fl_go_close: 'Close', fl_items: '{n} monitor item(s)', fl_noGroups: 'No fields', fl_empty: 'No steps yet',
      fl_disp: 'Disputes are not on the main path: they can be raised on a member or RID at any step. See Dispute settings below for who decides.',
      routeEditNote: 'Step 1 is always Create and the last step is always Close. Disposition steps go at the end, after the main Close, and also end with Close. Check and Close cannot go to the member or their TL. Changing steps creates a new version; open cases finish on their version.',
      actionsFixed: 'Actions are fixed in code: Create, Review, Reply, Check, Monitor, Close. Routes only arrange them.', fieldName: 'Field', fieldType: 'Type', required: 'Required', yes: 'Yes',
      ft_text: 'Long text', ft_line: 'Short text', ft_select: 'Dropdown', ft_multi: 'Multi-select', ft_date: 'Date', ft_link: 'Link', fieldsNote: 'Field groups are defined in code; routes only choose which groups to fill. Ask the developer for new fields.',
      tagsNote: 'Codes cannot be deleted, only deactivated, so old case statistics stay consistent. Inactive L2 tags cannot be picked for new cases.', editTags: 'Edit L1 / L2', addL1: '+ L1', addL2: '+ L2', enabled: 'Active', disabled: 'Inactive',
      usersNote: 'Name, unit, supervisor and status come from the TW and BPO rosters, synced daily. Set RRACT roles, delegates and leave here. Until roster sync is live, users can be added manually.',
      searchUser: 'Search name or email', addUser: 'Add user', delegates: 'Delegates', leave: 'Leave', src_TW: 'TW roster', src_BPO: 'BPO roster', src_manual: 'Manual',
      inactiveU: 'Left', activeU: 'Active', name: 'Name', langL: 'Language', delegateN: 'Delegate {n}', leaveFrom: 'Leave from', leaveTo: 'Leave to',
      syncedNote: 'This user comes from the {src}. Name, unit and supervisor are synced; only RRACT fields can be changed here.',
      secRoute: 'Case type and route', routeLockNote: 'Route from Settings, locked to this case when submitted', monitorAtCreate: 'Monitor items and targets will be set here next round.', perMember: 'per member', upToDays: 'up to {n} days',
      secWhat: 'What went wrong', l2Hint: 'multi-select, L1 filled automatically', addTag: '+ Add tag', addMemberPh: 'Agent name or email', notOnList: 'Not on the user list', dupMember: 'Already added',
      addRid: 'Type a RID and press Enter', noMembers: 'No members yet', ridInOpen: 'RID {r} is already in open case', ridInOpen2: '. Remove it here or close that case first.', submitCase: 'Create and submit',
      tagHistory: 'History for these tags', histEmpty: 'Pick an L2 tag to see past cases with the same tag', pastCases: 'Past cases with these tags', repeatWarn: '{who} already had coaching for the same tag. Consider raising severity or using the repeat-offender route.',
      annLater: 'Related announcements and members’ read status will show here once announcements are built.',
      mPeriod: 'PERIOD', dayOf: 'Day {a} of {b}', endsOn: 'ends {d}', mLast: 'Last update', smallSample: 'Sample too small', mSaveHint: 'Save as often as needed. Every saved update is visible to TW right away.',
      wjN: '{n} WJ in period', wj0: '0 WJ so far', passAt: 'pass at {op} {n}%', done: 'Done', openLink: 'Open link', dailyRule: '{op} {n} per day on at least {m} days', missedN: '{n} days missing', timesTarget: 'target {n} times',
      date: 'Date', result: 'Result', correct: 'Correct', moreEarlier: '{n} earlier cases', addCase: 'Add case', sampleN: 'Sample size', value: 'Value', missedDays: 'Missing days', reportPh: 'What was done today for this agent', lastReport: 'Last report',
      metOf: '{a} of {b} items met', targets: 'Targets', metShort: 'met', staleN: 'no update for {n} days', comments: 'Comments', commentsSub: 'Comments do not change the step', writeComment: 'Write a comment', postComment: 'Post comment',
      mUpdates: 'Update history', updNote: 'Summary of this update (optional)', saveUpdate: 'Save update', sendTW: 'Complete and send to TW', monTitle: 'Monitor progress', monRO: 'Read only. Updates as BPO saves',
      smallSampleNote: 'The period ended before all targets were met (sample too small). Close, extend or return.', allMet: 'All members are on target. You can send to TW.', sendLocked: 'Send to TW unlocks when every target is met. Still needed: ', afterEnd: '. After {d} it can be sent and is marked "Sample too small".',
      ridReq: 'RID required', unsaved: 'unsaved', extendBtn: 'Extend monitoring to', monItemsRoute: 'Monitor items for this route', monItemsSub: 'per member, targets adjustable within range', optional: 'Optional', target: 'Target', fixed: 'fixed',
      monSendRule: 'Can send to TW when all targets are met. If the period ends first, it can still be sent but is marked "Sample too small" for TW to decide.', minDaysV: 'at least {n} days', minSampleV: 'sample ≥ {n}', linkReq: 'link required',
      itemCode: 'Code', itemName: 'Item', itemType: 'Item type', adjRange: 'Initiator can adjust', itemExtra: 'Extra rule', extraTitle: 'Daily metric: days to meet; Rate: minimum sample', noItems: 'No monitor items on this route', addItem: '+ Monitor item',
      monItemsNote: 'Item types are fixed in code: Case log, Score, Evidence, Periodic report, Daily metric, Rate. All values are entered manually; a missed day shows as missing. Use the adjustable range for different numbers; new route only when the items differ.',
      act_mon_update: 'Monitor update', act_comment: 'Comment', act_extend: 'Monitoring extended',
      lowest: 'Min', highest: 'Max', xDaily: 'Days to meet', xRate: 'Min sample',
      adjExplain: 'When opening a case, the initiator can change the target within this range (e.g. target 10, range 8–15). Leave both empty to keep the target fixed.',
      extraExplain: 'Only two types need it: Daily metric = how many days must meet the target (e.g. 8 of 10 days); Rate = minimum sample size (e.g. at least 20 cases). It can have an adjustable range too, as can the monitoring period, so different numbers never need a new route.',
      xRange: 'Initiator can adjust', adjShort: 'adjustable', periodL: 'Monitoring period', periodDef: 'defaults to the Monitor step due days', dayUnit: 'days',
      dirGe: '≥ higher', dirLe: '≤ lower',
      th_caselog: 'Log each later case (RID, correct or WJ) until N cases', th_score: 'Enter the next X test scores as taken; send when all are filled, TW judges at close', th_evidence: 'Attach a link once done, e.g. coaching record', th_report: 'Supervisor writes a text update, N times',
      th_daily: 'One number per day; met on at least M days', th_rate: 'One percentage for the period, e.g. accuracy',
      typeGuide: 'Which type: check each later case → Case log; one test → Score; proof that something was done → Evidence; supervisor progress notes → Periodic report; one number per day (output, WJ count that day) → Daily metric; one percentage for the period (accuracy) → Rate.',
      opGe: '≥ at least', opLe: '≤ at most', itemN: 'Item {n}', nameZh: '名稱（中文）', nameEn: 'Name (English)', r_rule: 'Met when', r_adj: 'Initiator can adjust', to: 'to',
      r_case1: 'Log', r_case2: ' (WJ is flagged automatically)', r_score: 'Score', r_report: 'Report', r_evidence: 'A link or note marks it done', r_evLink: 'Link required',
      r_daily1: 'Each day', r_daily2: ', on at least', r_daily3: 'days of the period', r_rate1: 'Period rate', r_rate2: ', with at least', r_rate3: 'samples',
      r_noAdj: 'Not needed', r_adjTarget: 'Target', r_adjDays: 'Days', r_adjSample: 'Samples', r_blankFixed: '(leave empty = fixed)',
      p_def: 'Default {n} days (the Monitor step due days)', p_adj: 'Days',
      adjExplain2: '"Initiator can adjust" lets the person opening a case change the numbers, e.g. target 120, adjustable 80 to 150. Items not marked "Always watched" can be dropped when opening a case, e.g. watch only productivity. So neither different numbers nor fewer items need a new route.',
      mustWatch: 'Always watched', mustHint: 'Unchecked = the initiator can drop this item when opening a case', mustShort: 'Always', optShort: 'Optional', mustCol: 'At creation',
      afterMembers: 'shown after adding members',
      secWhy: 'Why coaching', scenPerf: 'Reason and expectation', scenPerfPh: 'e.g. WJ averaged 3 per day and output about 60 per day over two weeks; expected 0 WJ and 100+ per day', nPeople: '{a} agents', typesTitle: 'Case types', kindL: 'Kind', kind_error: 'Error improvement', kind_perf: 'Performance coaching', showL: 'Shown when creating', sh_source: 'Source', sh_sopNode: 'SOP node', sh_l2: 'L2 tags', sh_rids: 'RIDs', addType: '+ Case type', typeCode: 'Type code', typesNote: 'Error improvement: a specific wrong case (source, SOP node, L2, RIDs). Performance coaching: overall issues such as high WJ or low output, without those fields. Each field can also be toggled.',
      edit: 'Edit',
      membersOnly: 'Members', memberHistory: 'Members’ past coaching', memberHistEmpty: 'Add members to see their past cases', noPast: 'No past cases',
      dispute: 'Dispute', disputeMember: 'Dispute for this member', disputeRid: 'Dispute RID {r}', dReasonPh: 'Why the judgement is wrong (SOP basis or evidence link)', dSubmit: 'Submit dispute', dRaised: 'Dispute submitted',
      ridRemoved: 'removed', disputes: 'Disputes', disputesSub: 'Only the disputed item pauses; everything else continues', disputeN: 'Dispute', appealN: 'Appeal', wholeMember: 'whole member',
      ds_open: 'Awaiting decision', ds_appeal: 'Under appeal', ds_rejected: 'Rejected', ds_upheld: 'Upheld', ds_correcting: 'Score correction pending', ds_done: 'Upheld, removed', ds_appealed: 'Appealed',
      decResult: 'Decision', arbResult: 'Arbitration', dec_upheld: 'Uphold dispute', dec_rejected: 'Reject dispute', decNotePh: 'Decision note (required)', waitDecide: 'Waiting for {who} to decide', waitCorrect: 'Waiting for {who} to correct the score',
      corHint: 'Fix the score in the source system (e.g. the QA system) first, then confirm here.', corNotePh: 'Correction note or evidence link (required)', corBtn: 'Score corrected', corDone: 'Score corrected',
      appealPh: 'Appeal reason (required). One appeal only', appealBtn: 'Appeal', res_withdrawn: 'Withdrawn',
      act_d_raise: 'Dispute raised', act_d_decide: 'Dispute decided', act_d_arbitrate: 'Appeal decided', act_d_appeal: 'Appeal raised', act_d_correct: 'Score correction confirmed', act_d_remove: 'RID removed', act_d_member_out: 'Member left the case',
      ct_groups: 'SeaTalk groups',
      appSub: 'RR Coaching & Tracking', signIn: 'Sign in with your company Google account', signInGoogle: 'Sign in with Google', signOut: 'Sign out', loading: 'Loading…',
      reassignHint: 'Give this step to someone else (admin)', confirmX: 'Confirm: {x}',
      submitBox: 'Done? Submit',
      feLead: 'Field groups are the forms filled at each step. Built-in groups are defaults: changes made here show as Changed and can be restored. You can also add your own groups and tick them on a route step.', feAdd: 'Add field group', feCode: 'Code', feName: 'Name', feFields: 'Fields', feUsed: 'Used by routes', feOwn: 'Custom', feChanged: 'Changed', feBase: 'Default', feRestore: 'Restore default', feRestoreAsk: 'Restore "{n}" to the built-in default? Changes made here will be cleared.', feDelAsk: 'Delete field group "{n}"?', feCondShort: 'conditional', reqShort: 'Required', lvCase: 'Whole case', feEditT: 'Edit field group: {n}', feEditNote: 'Field and option codes never change once created, because saved answers rely on them. Used options cannot be deleted, only turned off (old cases still show them; new entries cannot pick them).', feFieldN: 'Field {n}', feType: 'Type', feOpts: 'Options', feOff: 'Off', feAddOpt: '+ Option', feCond: 'Show', feAlways: 'Always', feCondOn: 'Depending on another answer', feWhen: 'When', feChose: 'is one of these, show this field:', feCondHint: 'Otherwise the field is hidden and not needed. When shown, Required above applies.', feCondEmpty: 'Field {n}: tick at least one option for the condition', feThisGroup: 'This group', feAddField: '+ Field', moveUp: 'Up', moveDown: 'Down',
      fillBelow: 'Fill in {g} for each member below, then click {btn} at the bottom.', goFill: 'Go to form', actNotePh: 'Remark (optional, saved in the log)', retNotePh: 'Remark (required to return: why)', fwdTo: 'Send to → {to}', fwdApprove: 'Approve, send to → {to}', fwdClose: 'Close', backTo: 'Return → {to}', backTitle: 'Return', backTitleClose: 'If not improved', dispHint: 'Goes to the disposition steps; closes when done', extUntil: 'until', ppAsk: 'Need more time?',
      batchOf: 'Batch of {n}', nCases: '{n} cases', batchGo: 'Batch process', batchTitle: 'Batch processing', batchNone: 'No cases are waiting for you at this step', batchLeadReview: 'Tick the cases that are fine and approve them at once; open a case on its own to return it', batchLeadClose: 'Tick the improved cases and close them at once; open a case on its own to extend or dispose', batchNotAll: 'some items not met, unticked by default', batchOne: 'Open case', batchDetail: 'Details', batchHintReview: 'Each approved case moves to its next step', batchHintClose: 'All are closed as Improved', batchApproveN: 'Approve {n} selected', batchCloseN: 'Close {n} selected (Improved)', batchDone: '{n} cases done', batchPart: '{a} of {b} done; see errors for the rest',
      splitCol: 'Cases per member', splitNo: 'One case, many members',
      splitL: 'One case per member', splitNote: 'This case type opens one case per agent: {n} cases will be created with the same title and reason, each with its own details below.', createdN: '{n} cases created: {ids}',
      brNote: 'If not met at close, the case can go to disposition ({n} more steps); they appear on the case only after that.',
      sbSkip: 'Skipped', sbLate: 'Overdue', sbBrL: 'If not met, disposition', sbCreateNow: 'Create (you)', monDaysS: 'monitor {n} days',
      cfgExport: 'Export settings', cfgExportHint: 'Download routes, case types, units and L1/L2 to import into preview mode', cfgExported: 'Settings file downloaded. In preview mode, open Settings and click Import live settings', cfgImport: 'Import live settings', cfgImported: '{n} route(s) imported', cfgImpMissing: '; no demo users in these units, so their steps have no assignee: {u} (add users under Users and roles)',
      ct_labels: 'Display names', lbLead: 'Wording for case results and the small tags in the case list. Shared by the whole system; only the text changes, the system still decides when each one appears.', lbKind: 'Kind', lbWhen: 'When it appears', lbRes: 'Result', lbTag: 'Tag', lbw_res_withdrawn: 'Appeal or dispute upheld, case withdrawn', lbw_res_improved: 'Closed on the main line (target met)', lbw_res_disposed: 'Closed after the disposition branch', lbw_res_cancelled: 'Terminate case', lbw_tag_returned: 'This step was returned', lbw_tag_extended: 'In the tracking step after an extension', lbw_tag_disp: 'Referred, still in the disposition branch', lbTermLead: 'Reasons to choose when terminating a case. Used ones can only be turned off.', lbRestore: 'Restore defaults', lbRestoreAsk: 'Restore the display names and termination reasons to the defaults?',
      feMin: 'Min', feMax: 'Max', feUnits: 'Pick from units', feNotMember: 'Not the member', feDMin: 'Earliest', feDMax: 'Latest', feDSubmit: 'From the day sent', feDToday: 'Today', feDMonEnd: 'End of tracking', fePlanDue: 'This is the plan due date', ft_int: 'Whole number', ft_person: 'Person', ct_calendar: 'Holidays', calLead: 'Steps timed in TW working days skip weekends and the days off listed here; make-up workdays count as working days. One date per line followed by 放假 (off) or 補班 (workday). Pasting replaces the whole list.', calYear: '{y}: {n} days off', calOn: '{n} make-up workdays', calNone: 'No holidays yet; only weekends are skipped', calSaved: 'Saved: {a} days off, {b} make-up workdays', planSt: 'Plan', plan_done: 'Completed', plan_early: 'Not needed, target met early', plan_miss: 'Not completed', plan_wip: 'In progress',
      judgeL: 'Judge by', judge_count: 'Enough passes', judge_each: 'Every test passes', judge_avg: 'Average of last N', judgeN: 'last', judgeNU: 'tests', pMon: 'Tracking', autoCloseL: 'Close automatically (improved) when on target, skipping the close step', noFillLead: 'Reasons for "cannot complete scores"', noFillT: 'Cannot complete scores', noFillHint: 'For example the agent left. Pick a reason, explain in the Remark above, and send it to the next step', noFillBtn: 'Send without full scores', coThr: 'Threshold: last-N average ≥', coThr2: 'and up by', coThr3: 'points from the baseline in', coBasePick: 'Field', act_nofill: 'Cannot complete scores',
      pickOutcome: 'Choose an outcome first', ppLeftN: '{n} postponement(s) left for this step, {d} day(s) each', ppPick: 'Reason', postponeBtnD: 'Postpone {d} day(s)', fwdOptL: 'Outcome', closeNoImproved: 'Improved is not enabled at this close step. Use the options on the right.', extDaysFixed: 'Extends {n} day(s) from today',
      unitCal: 'calendar days', unitWork: 'TW working days', branchL: 'Main or branch', pBasic: 'Basics', pFwd: 'Forward', pFwdLead: 'Outcome options (labels only; none = nothing to pick)', pRet: 'Return', pPp: 'Postpone', ppOnL: 'Handler can postpone', ppMax: 'Up to', ppMaxU: 'time(s), each', ppDaysU: 'day(s)', ppNoRet: 'Not while rewriting a returned step', ppReasonsLead: 'Postpone reasons (Other needs a Remark)', pClose: 'Close options', pCloseLead: 'Four fixed actions: tick the ones to offer; the text can change', co_improved: 'Improved', co_extend: 'Extend', co_dispose: 'Refer', co_cancel: 'Terminate', coMax: 'Extend up to', coMaxU: 'time(s)', coDays: 'each', coDaysPh: 'pick', coDaysU: 'day(s) from the day of extension (blank = handler picks the end date)', noLimit: 'no limit', coCancelNote: 'With Terminate on, this step\'s handler can also terminate. Others who can terminate are set in Settings, Display names.', delStep: 'Delete step', ruleMoved: 'Postponing and extension limits are now set per step', 
      termWho: 'Who can terminate', termWhoLead: 'Admins can always terminate. People ticked here can terminate at any step, with a reason and a Remark.', termWhoInit: 'Initiator',
      termReason: 'Reason', nthTime: '#{n}', closeNeedOk: 'Some members are not on target: extend tracking or refer for action.',
      rrLead: 'Return reasons (must pick one when returning; with none set, only the Remark is needed)', rrCount: '{n} return reasons', rrLabel: 'Return reason', rrPick: 'Choose', rrNotePh: 'Remark: say what is missing (required)', retNth: 'return #{n}',
      pv2Lead: 'Station test: sign in as the person for your station. Each station already has cases waiting for you under To do.', pv2Note: 'Test data stays in your own browser tab. It does not affect anyone else or the live data. To start over, close the tab and open this link again.',
      previewPick: 'Preview: pick a demo user', previewReset: 'Reset demo data', previewTag: 'Preview',
      navTodo: 'My tasks', navCases: 'Cases', navNew: 'New case', navAnn: 'Announcements', navDash: 'Dashboard', navConfig: 'Settings', soon: 'Next round',
      errTitle: 'Something went wrong', reLogin: 'Session expired, please sign in again',
      todoEmpty: 'Nothing is waiting for you', cases: 'Cases', tabOpen: 'Open', tabClosed: 'Finished', tabAll: 'All', search: 'Search ID, title, member, RID',
      colCase: 'Case', colStep: 'Current step', colWho: 'With', colDue: 'Due', colMembers: 'Members', colStatus: 'Status', empty: 'No cases',
      overdue: 'Overdue',
      st_open: 'Open', st_closed: 'Closed', st_cancelled: 'Terminated', res_improved: 'Improved', res_not_improved: 'Not improved',
      sev_high: 'High', sev_medium: 'Medium', sev_low: 'Low', src_online: 'Online', src_offline: 'Offline',
      newCase: 'New case', type: 'Case type', route: 'Route', title: 'Title', scenario: 'Scenario and correct handling', l2: 'L2 error tags', severity: 'Severity', source: 'Source', sopNode: 'SOP node',
      members: 'Members and RIDs', addMember: '+ Member', member: 'Member', rids: 'RIDs (one per line or comma separated)', pickAgent: 'Choose agent', remove: 'Remove',
      routePreview: 'Route and assignees', previewHint: 'Pick a route and members to see who handles each step', create: 'Create', cancel: 'Cancel', created: '{id} created',
      back: 'Back to cases', facts: 'Case details', initiator: 'Initiator', createdAt: 'Created', steps: 'Workflow', log: 'Activity', yourTurn: 'Your turn',
      waitFor: 'Waiting for {who}', fieldsFor: 'Reply for {name}', caseLevel: 'Whole case', notFilled: 'Not filled', saved: 'Saved', save: 'Save', submit: 'Submit',
      approve: 'Approve', returnTo: 'Return to', returnBtn: 'Return', note: 'Remark', reasonReq: 'Remark (required)', correction: 'Request correction', correctionHint: 'The judgement stands but the case details are wrong (wrong agent, RID or scenario): send back to the initiator',
      resubmit: 'Resubmit', closeAs: 'Result', closeBtn: 'Close case', cancelCase: 'Terminate case', reassign: 'Reassign', reassignTo: 'Reassign to',
      cancelAsk: 'Terminate {id}?', submittedPart: 'Submitted. The case moves on when all members are done', advanced: 'Submitted, moved to the next step',
      act_ap_raise: 'Appeal submitted', act_ap_ok: 'Appeal upheld', act_ap_no: 'Appeal rejected', act_ap_fix: 'Score fixed, case withdrawn',
      act_create: 'Created', act_approve: 'Approved', act_return: 'Returned', act_submit: 'Submitted', act_close: 'Closed', act_cancel: 'Terminated', act_correction: 'Correction requested', act_resubmit: 'Resubmitted', act_reassign: 'Reassigned',
      actingFor: 'on behalf of {who}', returnedNote: 'Reason for return: ', missingN: '{n} required field(s) left', doneTag: 'Submitted', sod: 'Separation of duties',
      monitorSoon: 'Monitor items (case log, scores, daily metrics, etc.) come next round. For now, report the result as text.',
      users: 'Users', unit: 'Unit', role: 'Role', sup: 'Supervisor',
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
    const nav = `<nav class="nav">${a('cases', '#/cases', t('navCases'))}${a('ann', '#/ann', t('navAnn'))}<span title="${esc(t('soon'))}">${esc(t('navDash'))}</span>${me.internal ? a('config', '#/config', t('navConfig')) : ''}</nav>`;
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
  const isMine = (s) => s.status === 'open' && ((s.assignees || []).includes(me.email) || (s.dWho || []).includes(me.email));   // 輪到我處理，或有爭議等我裁決／修正
  // 結果與標籤的顯示名稱（12/18）：設定頁「顯示名稱」可改，沒改用程式預設
  const LB = (k) => L(DB().labelsOf(CF.conf)[k]) || k;
  // 測驗成績的摘要文字（12/18）：平均模式顯示近 N 次平均
  const scoreText = (it, st) => (it.judge === 'avg' ? t('scoreAvg', { a: st.value || 0, b: it.times || 1, avg: st.avg == null ? '—' : st.avg, k: st.avgN || 0, n: it.n || 3 }) : t('scoreFill', { a: st.value || 0, b: it.times || 1, p: st.pass || 0, n: st.need || it.times || 1 }));
  const resName = (s) => (s.status === 'cancelled' ? LB('res_cancelled') : s.result ? LB('res_' + s.result) : t('st_closed'));
  const U = (zh, en) => (lang === 'en' ? en : zh);
  /** 狀態標籤（照原型）：逾期、輪到我、進行中、已改善、轉處置、終止 */
  function statusPill(s) {
    if (s.status === 'open') {
      if (isOverdue(s)) return `<span class="pill late">${esc(t('overdue'))}</span>`;
      if (isMine(s)) return `<span class="pill mine">${esc(t('myTurn'))}</span>`;
      return `<span class="pill">${esc(t('st_open'))}</span>`;
    }
    if (s.status === 'closed') return `<span class="pill ${s.result === 'improved' ? 'done' : s.result === 'withdrawn' ? '' : 'late'}">${esc(resName(s))}</span>`;
    return `<span class="pill">${esc(resName(s))}</span>${s.termReason ? `<div class="sub">${esc(L(s.termReason))}</div>` : ''}`;
  }
  function dueText(s) {
    if (s.status !== 'open' || !s.due) return '<span class="soft">—</span>';
    return `<span class="${isOverdue(s) ? 'late-text' : ''}">${fmtDue(s.due, s.action)}</span>`;
  }
  const tagName = (code) => { const x = CF.conf.tags[code]; return x ? `${code} ${L(x)}` : code; };

  // ───────── login ─────────
  // 站別測試（preview=2，12/17）：依站別列出要登入的人，各站的人選自己那一站
  function pv2Pick() {
    const U = DB().demoUsers();
    const ST = [
      ['第 1 站・建立測驗改善單', 'Station 1 · Create the case', ['sop.ivy@shopee.com']],
      ['第 2 站・BPO TL 回覆 RCA 與訪談複習紀錄', 'Station 2 · BPO TL replies with RCA and review record', ['rommel.tl@shopeemobile-external.com', 'jane.tl@shopeemobile-external.com']],
      ['第 3 站・TW 管理單位審核', 'Station 3 · TW review', ['ben.qa@shopee.com', 'amy.qa@shopee.com']],
      ['第 4 站・追蹤後續測驗成績', 'Station 4 · Track follow-up scores', ['bpo.mgr@shopeemobile-external.com']],
      ['第 5 站・TW 管理單位結案', 'Station 5 · TW closes the case', ['tw.bpo@shopee.com']],
      ['處置分支・第 6 站專員處置指示、第 7 站回填處置證據、第 8 站確認處置並結案', 'Disposition · Station 6 instruction, Station 7 evidence, Station 8 confirm and close', ['tw.bpo@shopee.com', 'jane.tl@shopeemobile-external.com']],
      ['管理員（看設定）', 'Admin (settings)', ['rr.admin@shopee.com']],
    ];
    return `<div class="pv2"><div class="small">${esc(t('pv2Lead'))}</div>
      ${ST.map(([zh, en, es]) => `<div class="pv2-st"><div class="pv2-h">${esc(lang === 'en' ? en : zh)}</div><div class="pv-users">${es.filter((e) => U[e]).map((e) => `<button class="btn sm" type="button" data-pv="${esc(e)}">${esc(U[e].name)}</button>`).join('')}</div></div>`).join('')}
      <div class="small muted">${esc(t('pv2Note'))}</div></div>`;
  }
  function renderLogin(msg) {
    const pv = DB() && DB().preview;
    app().innerHTML = `<div class="login"><div class="card">
        <span class="logo" aria-hidden="true">A</span>
        <h1>RRACT</h1>
        <div class="muted">${esc(t('appSub'))}</div>
        ${msg ? `<div class="banner warn" style="width:100%">${esc(msg)}</div>` : ''}
        ${pv && DB().pv2 ? pv2Pick() : pv ? `<div class="small muted" style="margin-top:8px">${esc(t('previewPick'))}</div><div class="pv-users">${Object.entries(DB().demoUsers()).map(([e, u]) => `<button class="btn sm" type="button" data-pv="${esc(e)}">${esc(u.name)}</button>`).join('')}</div>`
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
    if (page === 'intake' && arg && me.internal) return viewIntake(decodeURIComponent(arg));
    if (page === 'ann' && arg) return viewAnn(decodeURIComponent(arg));
    if (page === 'ann') return viewAnnList();
    if (page === 'ann-edit' && arg && me.internal) return viewAnnEdit(decodeURIComponent(arg));
    if (page === 'config' && me.internal) return viewConfig();
    if (page === 'batch' && arg) return viewBatch(decodeURIComponent(arg));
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
        <td>${esc(L(CF.conf.caseTypes[s.type] && CF.conf.caseTypes[s.type].name))}<div class="sub">${s.source ? esc(t('src_' + s.source)) + '・' : ''}${esc(t('sev_' + s.severity))}</div></td>
        <td>${esc(t('nMembers', { a: s.members.length, r: (s.rids || []).length }))}<div class="sub">${s.memberNames.map(esc).join('、')}</div></td>
        <td>${s.status === 'open' ? `${esc(t('stepOf', { n: s.step, m: total }))} · ${esc(L(s.stepName))}${stepTags(s)}` : '<span class="soft">—</span>'}</td>
        <td>${who}</td><td>${dueText(s)}</td><td>${statusPill(s)}</td></tr>`;
      }).join('')}</tbody></table>`;
  }
  /** 目前步驟旁的小標籤（12/18）：退回重寫、延長觀察中、處置分支 */
  function stepTags(s) {
    const out = [];
    if (s.retN) out.push(`<span class="pill red">${esc(LB('tag_returned'))} · ${esc(t('nthTime', { n: s.retN }))}</span>`);
    if (s.extN && s.action === 'monitor') out.push(`<span class="pill late">${esc(LB('tag_extended'))}</span>`);
    if (s.inBr) out.push(`<span class="pill mine">${esc(LB('tag_disp'))}</span>`);
    return out.length ? `<div class="tags">${out.join('')}</div>` : '';
  }
  function bindRows(box) { $$('[data-case]', box).forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.closest('a')) return; location.hash = '#/case/' + tr.dataset.case; })); }

  // ───────── 批次處理（12/15）：同一條路徑、停在同一步的審核或結案，可以一次處理 ─────────
  const batchIds = (c) => { const m = String(c.batch).match(/^(ACT-\d{4}-)(\d+)$/); if (!m) return [c.id]; return Array.from({ length: c.batchN || 1 }, (_, i) => m[1] + String(Number(m[2]) + i).padStart(3, '0')); };
  function batchGroups(mine) {
    const g = {};
    mine.filter((s) => ['review', 'check', 'close'].includes(s.action) && !(s.dWho || []).includes(me.email)).forEach((s) => { const k = `${s.route}~${s.step}`; (g[k] = g[k] || []).push(s); });
    return Object.entries(g).filter(([, list]) => list.length >= 2);
  }
  function batchBanner(mine) {
    const gs = batchGroups(mine);
    if (!gs.length) return '';
    return `<div class="batchbar">${gs.map(([k, list]) => `<div class="bb"><div><b>${esc(L(list[0].stepName))}</b><span class="sub" style="margin:0"> · ${esc(L(CF.conf.caseTypes[list[0].type] && CF.conf.caseTypes[list[0].type].name))} · ${esc(t('nCases', { n: list.length }))}</span></div>
      <a class="btn sm primary" href="#/batch/${encodeURIComponent(k)}">${esc(t('batchGo'))}</a></div>`).join('')}</div>`;
  }
  async function viewBatch(key) {
    const [rk, sno] = key.split('~');
    const main = shell('cases', `<div><a href="#/todo" class="small">${esc(t('back'))}</a><h1 style="margin-top:8px">${esc(t('batchTitle'))}</h1><p class="lead" id="bLead"></p></div><div id="bBox">${spinBox()}</div>`);
    try {
      const rows = (await api('c_list')).filter((s) => isMine(s) && s.route === rk && String(s.step) === sno);
      if (!rows.length) { $('#bBox', main).innerHTML = `<div class="empty-state">${esc(t('batchNone'))}</div>`; return; }
      const ds = await Promise.all(rows.map((s) => api('c_get', { id: s.id })));
      const step = ds[0].c.snap.steps.find((x) => x.no === Number(sno));
      const isClose = step.action === 'close';
      $('#bLead', main).textContent = `${L(step.name)} · ${t(isClose ? 'batchLeadClose' : 'batchLeadReview')}`;
      // 每張單要看的內容：審核看前面步驟填的成員欄位（RCA、計畫）；結案看觀察結果。結案時沒全部達標的預設不勾
      const detail = (d) => {
        const c = d.c, ms = c.members.filter((m) => m.status !== 'removed');
        if (isClose && c.monitor) return ms.map((m) => { const st = DB().monStatus(c.monitor, d.mon, m.id, Date.now());
          return `<div class="bm"><b>${esc(uName(m.email))}</b> ${st.items.map((x) => `<span class="pill ${x.it.type === 'score' ? (x.st.ok ? 'done' : 'late') : x.st.met ? 'done' : 'late'}">${esc(L(x.it.name))}${COL()}${esc(x.it.type === 'score' ? scoreText(x.it, x.st) : x.it.type === 'evidence' ? (x.st.met ? t('done') : '—') : x.st.label || '—')}</span>`).join(' ')}</div>`; }).join('');
        const gs = uniqGroups(c.snap.steps.filter((x) => x.no < c.step));
        return ms.map((m) => `<div class="bm"><b>${esc(uName(m.email))}</b>${gs.map((g) => groupBlock(g, 'member', ((c.fields.m || {})[m.id] || {})[g] || {}, false, '', (c.fields.m || {})[m.id] || {})).join('')}</div>`).join('');
      };
      const allPass = (d) => !isClose || !d.c.monitor || d.c.members.filter((m) => m.status !== 'removed').every((m) => DB().monStatus(d.c.monitor, d.mon, m.id, Date.now()).items.every((x) => (x.it.type === 'score' ? x.st.ok : x.st.met || x.it.required === false)));
      $('#bBox', main).innerHTML = `<section class="box">${ds.map((d) => `<div class="brow"><label class="ck"><input type="checkbox" data-bid="${esc(d.c.id)}" ${allPass(d) ? 'checked' : ''}> <b class="mono">${esc(d.c.id)}</b></label>
          <span class="sub" style="margin:0">${esc(d.c.title)} · ${esc(t('colDue'))} ${fmtDue(d.c.due, step.action)}${isClose && !allPass(d) ? ` · <span class="late-text">${esc(t('batchNotAll'))}</span>` : ''}</span><span class="spacer"></span><a href="#/case/${esc(d.c.id)}" class="small">${esc(t('batchOne'))}</a>
          <details ${ds.length <= 3 ? 'open' : ''}><summary class="small">${esc(t('batchDetail'))}</summary>${detail(d)}</details></div>`).join('')}
        ${!isClose && (step.fwdOpts || []).filter((o) => !o.off).length ? `<label class="fl2"><span>${esc(t('fwdOptL'))} <b class="req">*</b></span><select id="bOut" class="in"><option value="">${esc(t('rrPick'))}</option>${step.fwdOpts.filter((o) => !o.off).map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label>` : ''}
        <textarea id="bNote" rows="2" placeholder="${esc(t('note'))}"></textarea>
        <div class="row"><span class="sub" style="margin:0">${esc(t(isClose ? 'batchHintClose' : 'batchHintReview'))}</span><span class="spacer"></span><span id="bErr" class="small err-text"></span><button class="btn primary" type="button" id="bGo"></button></div></section>`;
      const sel = () => $$('[data-bid]', main).filter((x) => x.checked).map((x) => x.dataset.bid);
      const label = () => { const n = sel().length; $('#bGo', main).textContent = t(isClose ? 'batchCloseN' : 'batchApproveN', { n }); $('#bGo', main).disabled = !n; };
      $$('[data-bid]', main).forEach((x) => x.addEventListener('change', label)); label();
      $('#bGo', main).onclick = async () => {
        const ids = sel(); if (!ids.length) return;
        $('#bGo', main).disabled = true;
        if ($('#bOut', main) && !$('#bOut', main).value) { $('#bErr', main).textContent = t('pickOutcome'); $('#bGo', main).disabled = false; return; }
        const r = await api('c_batch', { ids, act: isClose ? 'close' : 'approve', note: $('#bNote', main).value, outcome: $('#bOut', main) ? $('#bOut', main).value : '' });
        if (r.bad.length) { $('#bErr', main).innerHTML = r.bad.map((x) => `${esc(x.id)}${COL()}${esc(x.msg)}`).join('<br>'); toast(t('batchPart', { a: r.ok.length, b: ids.length })); setTimeout(() => viewBatch(key), 2500); }
        else { toast(t('batchDone', { n: r.ok.length })); location.hash = '#/todo'; }
      };
    } catch (e) { showError(e, $('#bBox', main)); }
  }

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
      $('#box', main).innerHTML = (tab === 'mine' ? batchBanner(rows.filter(isMine)) : '') + (tab === 'mine' && !list.length && !q ? `<div class="empty-state">${esc(t('todoEmpty'))}</div>` : caseRows(list));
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

  // ───────── 建立案件（原型 CaseCreate）─────────
  function l2Picker(sel) {
    const byL1 = {};
    Object.entries(CF.conf.tags).filter(([, x]) => x.active).forEach(([code, x]) => { (byL1[x.l1] = byL1[x.l1] || []).push([code, x]); });
    return Object.keys(byL1).sort().map((l1) => `<div class="l2grp"><div class="small soft">${esc(l1)} ${esc(L(CF.conf.l1[l1]))}</div>
      ${byL1[l1].map(([code, x]) => `<label class="ck"><input type="checkbox" name="l2" value="${esc(code)}" ${sel.includes(code) ? 'checked' : ''}> ${esc(code)} ${esc(L(x))}</label>`).join('')}</div>`).join('');
  }
  // ───────── RRTP 立案申請確認（12/18）─────────
  // RRTP 長期追蹤按「確認立案」後開到這裡；資料全部由 RRTP 帶入、不能改，案件類型和路線自動選，按「建立」才開單
  async function viewIntake(id) {
    const main = shell('cases', spinBox());
    let d;
    try { d = await api('in_get', { id }); } catch (e) { showError(e, main); return; }
    const x = d.x, q = d.qinfo;
    const row = (k, v) => `<div class="in-row"><div class="in-k">${esc(k)}</div><div class="in-v">${v}</div></div>`;
    const links = (x.scores || []).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(DB().mdOf(s.at))} ${esc(s.v)}</a>`).join('　');
    let state = '';
    if (x.status === 'created') state = `<div class="waitbox">${esc(U('這筆申請已經建立：', 'Already created: '))}<a href="#/case/${esc(x.caseId)}">${esc(x.caseId)}</a></div>`;
    else if (x.status !== 'pending') state = `<div class="waitbox err-text">${esc(U('這筆申請已失效（RRTP 選了不立案），不能建立。', 'This intake was withdrawn in RRTP.'))}</div>`;
    else if (d.open) state = `<div class="waitbox err-text">${esc(U(`${(d.member || {}).name || x.email} 已有進行中的單：`, 'Already has an open case: '))}<a href="#/case/${esc(d.open)}">${esc(d.open)}</a>${esc(U('，不能建立。', '.'))}</div>`;
    else if (!d.member) state = `<div class="waitbox err-text">${esc(U(`${x.email} 不在 RRACT 使用者名單，請先到設定加入。`, 'Not on the RRACT user list.'))}</div>`;
    else if (!d.route) state = `<div class="waitbox err-text">${esc(U('沒有啟用中的測驗成績改善路線。', 'No active quiz route.'))}</div>`;
    const canGo = !state;
    main.innerHTML = `<div><a href="#/cases" class="small">${esc(t('back'))}</a><h1 style="margin-top:8px">${esc(U('確認立案申請', 'Confirm intake'))}</h1>
        <div class="sub">${esc(U(`來自 RRTP · ${uName(x.by)} ${fmtDT(x.at)} 送出`, `From RRTP · sent by ${uName(x.by)} ${fmtDT(x.at)}`))}</div></div>
      ${state}
      <section class="box"><h2>${esc(U('案件內容', 'Case'))}</h2>
        <div class="sub" style="margin:0 0 10px">${esc(U('案件類型：測驗成績改善 · 路線：', 'Type: Quiz improvement · Route: '))}${esc(L(d.routeName) || '—')}${esc(U('（建立時鎖定）', ' (locked at creation)'))}</div>
        ${row(U('標題', 'Title'), esc(d.title))}
        ${row(U('成員', 'Member'), esc(d.member ? d.member.name : x.email) + (d.member && d.member.sup ? `<span class="soft">${esc(U(`（直屬主管 ${d.member.sup}）`, ` (TL ${d.member.sup})`))}</span>` : ''))}
        ${row(U('輔導原因與期望', 'Reason and goal'), esc(d.scenario))}
        ${row(U('近期平均', 'Recent average'), esc(q.recent))}
        ${q.q1 || q.q2 ? row(U('Q1／Q2 正確率', 'Q1 / Q2 accuracy'), esc([q.q1 ? 'Q1 ' + q.q1 : '', q.q2 ? 'Q2 ' + q.q2 : ''].filter(Boolean).join(' · '))) : ''}
        ${row(U('達標標準', 'Pass standard'), esc(q.std))}
        ${row(U('作答明細（RRTP）', 'Answer details (RRTP)'), links || '—')}
        ${d.step2 ? `<div class="sub" style="margin:12px 0 0">${esc(U('建立後送到 → ', 'Next → '))}2. ${esc(L(d.step2))}${d.next.length ? `（${esc(d.next.join('、'))}）` : ''}</div>` : ''}
        <div class="sub" style="margin:6px 0 0">${esc(U('這些資料由 RRTP 帶入，不能修改；有問題請回 RRTP 用「排除某次考試並重算」或「不立案」。', 'Data comes from RRTP and cannot be edited here; use Exclude or Do not open in RRTP.'))}</div>
        <div class="row" style="margin-top:14px"><span class="spacer"></span><span class="err-text small" id="inErr"></span><button class="btn primary" id="inGo" ${canGo ? '' : 'disabled'}>${esc(U('建立', 'Create'))}</button></div>
      </section>`;
    if (!canGo) return;
    $('#inGo', main).onclick = async (e) => {
      e.target.disabled = true; $('#inErr', main).textContent = '';
      try { const r = await api('in_create', { id }); toast(t('created', { id: r.id })); location.hash = '#/case/' + r.id; }
      catch (er) { $('#inErr', main).textContent = er.message; e.target.disabled = false; }
    };
  }

  async function viewNew() {
    const cf = CF.conf;
    const types = Object.entries(cf.caseTypes).filter(([, x]) => x.active);
    const agents = Object.entries(CF.users).filter(([, u]) => u.active && u.role === 'agent').sort((a, b) => a[1].name.localeCompare(b[1].name));
    const st = { type: types.length ? types[0][0] : '', route: '', l2: [], members: [], src: 'online', sev: 'medium' };
    let pv = { steps: [], ridUsed: {} }, past = [], drawing = false;
    const main = shell('cases', `<div><a href="#/cases" class="small">${esc(t('back'))}</a><h1 style="margin-top:8px">${esc(t('newCase'))}</h1></div>
      <div class="cols">
        <div class="maincol">
          <section class="box"><h2>${esc(t('secRoute'))}</h2>
            <div class="g2"><label class="fl">${esc(t('type'))}<select class="in" id="nType">${types.map(([k, x]) => `<option value="${esc(k)}">${esc(L(x.name))}</option>`).join('')}</select></label>
              <label class="fl">${esc(t('route'))}<select class="in" id="nRoute"></select></label></div>
            <div class="sub" style="margin:0">${esc(t('routeLockNote'))}</div>
            <div class="stepbar-wrap flat" id="chain"></div>
            <div id="monbox"></div></section>
          <section class="box"><h2 id="secWhat">${esc(t('secWhat'))}</h2>
            <label class="fl">${esc(t('title'))}<input class="in" id="nTitle" maxlength="80"></label>
            <label class="fl"><span id="scenL">${esc(t('scenario'))}</span><textarea class="in" id="nScen" rows="4"></textarea></label>
            <div id="s1f" class="casefields"></div>
            <div class="g3"><label class="fl" data-show="source">${esc(t('source'))}<select class="in" id="nSrc"><option value="online">${esc(t('src_online'))}</option><option value="offline">${esc(t('src_offline'))}</option></select></label>
              <label class="fl">${esc(t('severity'))}<select class="in" id="nSev"><option value="high">${esc(t('sev_high'))}</option><option value="medium" selected>${esc(t('sev_medium'))}</option><option value="low">${esc(t('sev_low'))}</option></select></label>
              <label class="fl" data-show="sopNode">${esc(t('sopNode'))}<input class="in" id="nSop" maxlength="40"></label></div>
            <div class="fl" data-show="l2">${esc(t('l2'))} <span class="h-sub">${esc(t('l2Hint'))}</span>
              <div class="tagrow" id="tags"></div><div class="sub" id="l1line" style="margin:0"></div></div></section>
          <section class="box"><div class="row"><h2 id="memH">${esc(t('members'))}</h2><span class="spacer"></span><span class="sub" id="mcount" style="margin:0"></span></div>
            <div id="mlist" class="mlist"></div>
            <div class="row"><input class="in" id="mAdd" list="agentList" placeholder="${esc(t('addMemberPh'))}" style="max-width:360px"><datalist id="agentList">${agents.map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}</option>`).join('')}</datalist><button class="btn" type="button" id="mAddBtn">${esc(t('addMember'))}</button><span id="merr" class="small err-text"></span></div></section>
          <div class="row"><span class="spacer"></span><span id="nerr" class="small err-text"></span><a class="btn" href="#/cases">${esc(t('cancel'))}</a><button class="btn primary" type="button" id="go">${esc(t('submitCase'))}</button></div>
        </div>
        <aside class="sidecol">
          <section class="box"><h2 id="histH">${esc(t('tagHistory'))}</h2><div id="hist" class="small"></div></section>
        </aside>
      </div>`);
    const u = (e) => CF.users[e] || {};
    // 案件類型決定要顯示哪些欄位：錯誤改善有來源、SOP 節點、L2、RID；績效輔導沒有
    const typeShowNow = () => DB().typeShow(cf.caseTypes[st.type]);
    const applyType = () => {
      const sh = typeShowNow(), perf = (cf.caseTypes[st.type] || {}).kind === 'perf';
      $$('[data-show]', main).forEach((el) => { el.hidden = !sh[el.dataset.show]; });
      $('#secWhat', main).textContent = t(perf ? 'secWhy' : 'secWhat');
      $('#scenL', main).textContent = t(perf ? 'scenPerf' : 'scenario');
      $('#nScen', main).placeholder = perf ? t('scenPerfPh') : '';
      $('#memH', main).textContent = t(sh.rids ? 'members' : 'membersOnly');
      $('#histH', main).textContent = t(sh.l2 ? 'tagHistory' : 'memberHistory');
      drawHist();
      if (!sh.l2) { st.l2 = []; drawTags(); }
      drawMembers();
    };
    const fillRoutes = () => {
      const rs = Object.entries(cf.routes).filter(([, r]) => r.active && r.type === st.type);
      $('#nRoute', main).innerHTML = rs.map(([k, r]) => `<option value="${esc(k)}">${esc(L(r.name))} · v${r.version}</option>`).join('');
      st.route = rs.length ? rs[0][0] : '';
      drawChain(); drawMon(); refresh();
    };
    // Monitor 觀察項目：目標值可在路徑設定的範圍內調整（原型 CaseCreate）
    const drawMon = () => {
      const r = cf.routes[st.route]; const items = (r && r.monitorItems) || [];
      st.monTargets = {}; st.monExtras = {}; st.monDays = null; st.monOff = [];
      const ms = r ? r.steps.find((x) => x.action === 'monitor') : null;
      $('#monbox', main).innerHTML = items.length ? `<div class="monbox"><div class="fl">${esc(t('monItemsRoute'))} <span class="h-sub">${esc(t('monItemsSub'))}</span></div>
        <div class="tiles">${items.map((it) => `<div class="tile2" data-tile="${esc(it.id)}"><div class="n">${it.required === false ? `<label class="ck"><input type="checkbox" data-mon-on="${esc(it.id)}" checked> ${esc(L(it.name))}</label>` : `${esc(L(it.name))} <span class="pill" style="font-weight:400">${esc(t('mustShort'))}</span>`}</div><div class="sub" style="margin:0">${esc(L(MT()[it.type]))}</div>
          ${it.type === 'evidence' ? `<div class="sub" style="margin:0">${esc(it.evidenceReq !== false ? t('linkReq') : t('r_evidence'))}</div>`
            : `<label class="tg">${esc(t('target'))} <input class="in num" type="number" data-mt="${esc(it.id)}" value="${it.target}" ${it.min == null ? 'disabled' : `min="${it.min}" max="${it.max}"`}> ${esc(L(MT()[it.type].unit))} <span class="soft">${it.min == null ? esc(t('fixed')) : `(${it.min}–${it.max})`}</span></label>`}
          ${['daily', 'rate', 'score'].includes(it.type) ? `<label class="tg">${esc(t(it.type === 'daily' ? 'xDaily' : it.type === 'rate' ? 'xRate' : 'xScore'))} <input class="in num" type="number" data-mx="${esc(it.id)}" value="${it.type === 'daily' ? it.minDays || 1 : it.type === 'rate' ? it.minSample || 0 : it.times || 1}" ${it.extraMin == null ? 'disabled' : `min="${it.extraMin}" max="${it.extraMax}"`}> <span class="soft">${it.extraMin == null ? esc(t('fixed')) : `(${it.extraMin}–${it.extraMax})`}</span></label>` : ''}</div>`).join('')}</div>
        ${ms ? `<label class="tg">${esc(t('periodL'))} <input class="in num" type="number" id="mDays" value="${ms.due || 14}" ${r.monDaysMin == null ? 'disabled' : `min="${r.monDaysMin}" max="${r.monDaysMax}"`}> ${esc(t('dayUnit'))} <span class="soft">${r.monDaysMin == null ? esc(t('fixed')) : `(${r.monDaysMin}–${r.monDaysMax})`}</span></label>` : ''}
        <div class="sub" style="margin:0">${esc(t(items.some((it) => it.type === 'score') ? 'monSendRuleScore' : 'monSendRule'))}</div></div>` : '';
      $$('[data-mt]', main).forEach((el) => el.addEventListener('input', () => { st.monTargets[el.dataset.mt] = Number(el.value); }));
      $$('[data-mx]', main).forEach((el) => el.addEventListener('input', () => { st.monExtras[el.dataset.mx] = Number(el.value); }));
      st.monOff = [];
      $$('[data-mon-on]', main).forEach((el) => el.addEventListener('change', () => {
        st.monOff = $$('[data-mon-on]', main).filter((x) => !x.checked).map((x) => x.dataset.monOn);
        $(`[data-tile="${el.dataset.monOn}"]`, main).classList.toggle('off', !el.checked);
      }));
      if ($('#mDays', main)) $('#mDays', main).addEventListener('input', (e) => { st.monDays = Number(e.target.value); });
    };
    // 第 1 步的欄位組（整張單層級）在建立頁就填（12/15）
    // 只有換路徑時才重畫；同一條路徑（例如加成員後重算處理人）保留已經填的內容
    const drawS1 = () => {
      if (st.s1Route === st.route) return;
      const keep = (collectVals($('#s1f', main)).case) || {};
      st.s1Route = st.route;
      const r = cf.routes[st.route];
      $('#s1f', main).innerHTML = r ? (r.steps[0].groups || []).filter((g) => CF.fields[g]).map((g) => groupBlock(g, 'case', keep[g] || {}, true, 'case')).join('') : '';
    };
    // 步驟卡片（12/15）：每一步下面寫處理人和期限，處理人等 c_preview 算好後補上
    const drawChain = () => {
      drawS1();
      const r = cf.routes[st.route];
      if (!r) { $('#chain', main).innerHTML = ''; return; }
      // 處置分支（12/15）：建立時只顯示主線，分支等轉處置後才在案件頁出現；這裡留一行提示
      const brN = r.steps.filter((s) => s.branch).length;
      $('#chain', main).innerHTML = stepCards(r.steps.filter((s) => !s.branch), (s) => {
        if (s.no === 1) return { cls: 'now', k: t('sbCreateNow'), who: me.name || me.email };
        const p = (pv.route === st.route ? pv.steps : []).find((x) => x.no === s.no);
        const who = !p ? '…' : p.waitMembers ? t('afterMembers') : p.ok ? [...new Set(p.who.map((w) => w.name + (w.actingFor ? `（${t('actingFor', { who: uName(w.actingFor) })}）` : '')))].join('、') : p.err;
        return { cls: 'later', k: `${t('a_' + s.action)}${stepDays(s) ? ' · ' + stepDays(s) : ''}`, who, whoCls: p && !p.ok ? 'err-text' : p && p.waitMembers ? 'soft' : '' };
      }, t('sbBrL')) + (brN ? `<div class="sub" style="margin:10px 0 0">${esc(t('brNote', { n: brN }))}</div>` : '');
    };
    const drawTags = () => {
      const active = Object.entries(cf.tags).filter(([k, x]) => x.active && !st.l2.includes(k));
      $('#tags', main).innerHTML = st.l2.map((k) => `<span class="tagon">${esc(tagName(k))}<button type="button" data-rm="${esc(k)}" aria-label="remove">×</button></span>`).join('')
        + `<select class="tagadd" id="tagAdd"><option value="">${esc(t('addTag'))}</option>${Object.keys(cf.l1).sort().map((l1) => { const xs = active.filter(([, x]) => x.l1 === l1); return xs.length ? `<optgroup label="${esc(l1)} ${esc(L(cf.l1[l1]))}">${xs.map(([k, x]) => `<option value="${esc(k)}">${esc(k)} ${esc(L(x))}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
      const l1s = [...new Set(st.l2.map((k) => (cf.tags[k] || {}).l1))].filter(Boolean);
      $('#l1line', main).textContent = l1s.length ? `L1${COL()}${l1s.map((x) => L(cf.l1[x])).join('、')}` : '';
      $$('[data-rm]', main).forEach((b) => { b.onclick = () => { st.l2 = st.l2.filter((x) => x !== b.dataset.rm); drawTags(); drawHist(); }; });
      $('#tagAdd', main).onchange = (e) => { if (e.target.value) { st.l2.push(e.target.value); drawTags(); drawHist(); } };
    };
    // 第 1 步的成員層級欄位（12/15，例如每位專員各自的測驗未達標資料）：重畫前先把已填的值收起來
    st.mvals = st.mvals || {};
    const keepMvals = () => $$('[name^="mem:"]', main).forEach((el) => { const [mk, g, k] = el.name.split('|'); const em = mk.slice(4); ((st.mvals[em] = st.mvals[em] || {})[g] = st.mvals[em][g] || {})[k] = el.value; });
    const s1MemberGroups = () => { const r = cf.routes[st.route]; return r ? (r.steps[0].groups || []).filter((g) => CF.fields[g] && CF.fields[g].fields.some((f) => f.lv === 'member')) : []; };
    const drawMembers = () => {
      keepMvals();
      $('#mcount', main).textContent = typeShowNow().rids ? t('nMembers', { a: st.members.length, r: st.members.reduce((n, m) => n + m.rids.length, 0) }) : t('nPeople', { a: st.members.length });
      drawing = true;   // 重畫時輸入框會被移除並觸發 blur，這段期間不要再加 RID
      $('#mlist', main).innerHTML = st.members.map((m, i) => {
        const dup = m.rids.filter((r) => pv.ridUsed[r]);
        return `<div class="mrow2 ${dup.length ? 'dup' : ''}" data-mi="${i}"><div class="mrow2-in">
          <div class="who2"><div class="mname">${esc(u(m.email).name || m.email)}</div><div class="sub">${esc(L(cf.units[u(m.email).unit]) || '')} · ${esc(t('sup'))} ${esc(uName(u(m.email).sup) || '—')}</div></div>
          <div class="ridbox" ${typeShowNow().rids ? '' : 'hidden'}>${m.rids.map((r) => `<span class="rid ${pv.ridUsed[r] ? 'bad' : ''}">RID ${esc(r)}<button type="button" data-rr="${esc(r)}" aria-label="remove">×</button></span>`).join('')}<input class="ridin" placeholder="${esc(t('addRid'))}"></div>
          <button class="btn sm ghost" type="button" data-mx>${esc(t('remove'))}</button></div>
          ${dup.map((r) => `<div class="duptext">${esc(t('ridInOpen', { r }))} <a href="#/case/${esc(pv.ridUsed[r])}">${esc(pv.ridUsed[r])}</a>${esc(t('ridInOpen2'))}</div>`).join('')}
          ${s1MemberGroups().length ? `<div class="mfields">${s1MemberGroups().map((g) => groupBlock(g, 'member', ((st.mvals[m.email] || {})[g]) || {}, true, 'mem:' + m.email)).join('')}</div>` : ''}</div>`;
      }).join('') || `<div class="sub" style="margin:0">${esc(t('noMembers'))}</div>`;
      const ct = cf.caseTypes[st.type] || {};
      const rt = cf.routes[st.route], nR = rt && rt.appeal && rt.appeal.on ? st.members.reduce((n, m) => n + Math.max(1, m.rids.length), 0) : 0;
      if (nR > 1) $('#mlist', main).insertAdjacentHTML('beforeend', `<div class="banner info" style="margin-top:4px">${esc(U(`這條路徑一位專員、一筆 RID 開一張單：送出後會建立 ${nR} 張，標題和內容說明共用。`, `This route opens one case per agent and RID: ${nR} cases will be created with the same title and description.`))}</div>`);
      else if (!nR && ct.split && st.members.length > 1) $('#mlist', main).insertAdjacentHTML('beforeend', `<div class="banner info" style="margin-top:4px">${esc(t('splitNote', { n: st.members.length }))}</div>`);
      drawing = false;
      $$('[data-mi]', main).forEach((row) => {
        const m = st.members[Number(row.dataset.mi)];
        $('[data-mx]', row).onclick = () => { st.members.splice(Number(row.dataset.mi), 1); drawMembers(); refresh(); };
        $$('[data-rr]', row).forEach((b) => { b.onclick = () => { m.rids = m.rids.filter((x) => x !== b.dataset.rr); drawMembers(); refresh(); }; });
        const inp = $('.ridin', row);
        const add = () => { if (drawing) return; const vs = inp.value.split(/[\s,，、]+/).map((x) => x.trim()).filter(Boolean); if (!vs.length) return; vs.forEach((v) => { if (!m.rids.includes(v)) m.rids.push(v); }); drawMembers(); refresh(); setTimeout(() => { const n = $(`[data-mi="${st.members.indexOf(m)}"] .ridin`, main); if (n) n.focus(); }, 0); };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } });
        inp.addEventListener('paste', () => setTimeout(add, 0));
        inp.addEventListener('blur', add);
      });
    };
    const addMember = () => {
      const v = $('#mAdd', main).value.trim().toLowerCase();
      const hit = CF.users[v] ? v : (agents.find(([, x]) => x.name.toLowerCase() === v) || [])[0];
      $('#merr', main).textContent = '';
      if (!hit) { $('#merr', main).textContent = t('notOnList'); return; }
      if (st.members.some((m) => m.email === hit)) { $('#merr', main).textContent = t('dupMember'); return; }
      st.members.push({ email: hit, rids: [] }); $('#mAdd', main).value = ''; drawMembers(); refresh();
    };
    function drawHist() {
      const box = $('#hist', main);
      if (!typeShowNow().l2) {
        // 沒有 L2 的類型（績效輔導）：列出這些成員過去的輔導案件
        const ms = st.members.map((m) => m.email);
        if (!ms.length) { box.innerHTML = `<div class="soft">${esc(t('memberHistEmpty'))}</div>`; return; }
        const rows = past.filter((s) => s.members.some((e) => ms.includes(e))).slice(0, 10);
        box.innerHTML = rows.map((s) => `<div class="hrow"><a href="#/case/${esc(s.id)}">${esc(s.id)}</a> · ${esc(s.memberNames.join('、'))} · ${esc(s.title)} · ${s.status === 'open' ? esc(t('st_open')) : esc(s.result ? t('res_' + s.result) : t('st_' + s.status))}</div>`).join('') || `<div class="soft">${esc(t('noPast'))}</div>`;
        return;
      }
      if (!st.l2.length) { box.innerHTML = `<div class="soft">${esc(t('histEmpty'))}</div>`; return; }
      const rows = past.filter((s) => (s.l2 || []).some((x) => st.l2.includes(x))).slice(0, 8);
      const ms = st.members.map((m) => m.email);
      const repeat = ms.filter((e) => past.some((s) => (s.l2 || []).some((x) => st.l2.includes(x)) && s.members.includes(e)));
      box.innerHTML = `${repeat.length ? `<div class="warnbox">${esc(t('repeatWarn', { who: repeat.map(uName).join('、') }))}</div>` : ''}
        <div class="fl" style="margin-top:6px">${esc(t('pastCases'))}</div>
        ${rows.map((s) => `<div class="hrow"><a href="#/case/${esc(s.id)}">${esc(s.id)}</a> · ${esc(s.title)} · ${s.status === 'open' ? esc(t('st_open')) : esc(s.result ? t('res_' + s.result) : t('st_' + s.status))}</div>`).join('') || `<div class="soft">—</div>`}
        <div class="sub">${esc(t('annLater'))}</div>`;
    }
    let seq = 0;
    async function refresh() {
      const my = ++seq;
      if (!st.route) { drawChain(); return; }
      try {
        pv = await api('c_preview', { route: st.route, members: st.members });
        if (my !== seq) return;
        const r = cf.routes[st.route];
        pv.route = st.route; drawChain();
        drawMembers(); drawHist();
      } catch (e) { toast(e.message); }
    }
    $('#nType', main).onchange = (e) => { st.type = e.target.value; applyType(); fillRoutes(); };
    $('#nRoute', main).onchange = (e) => { st.route = e.target.value; drawChain(); drawMon(); refresh(); };
    $('#mAddBtn', main).onclick = addMember;
    $('#mAdd', main).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addMember(); } });
    drawTags(); drawMembers(); applyType(); fillRoutes();
    api('c_list').then((rows) => { past = rows; drawHist(); }).catch(() => {});
    $('#go', main).onclick = async () => {
      $('#go', main).disabled = true; $('#nerr', main).textContent = '';
      try {
        const r = await api('c_create', { type: st.type, route: st.route, title: $('#nTitle', main).value, scenario: $('#nScen', main).value, l2: st.l2,
          severity: $('#nSev', main).value, source: $('#nSrc', main).value, sopNode: $('#nSop', main).value, members: st.members, monTargets: st.monTargets, monExtras: st.monExtras, monDays: st.monDays, monOff: st.monOff, vals: (keepMvals(), { case: collectVals($('#s1f', main)).case, m: st.mvals }) });
        if ((r.ids || []).length > 1) { toast(t('createdN', { n: r.ids.length, ids: r.ids.join('、') })); location.hash = '#/cases'; }
        else { toast(t('created', { id: r.id })); location.hash = '#/case/' + r.id; }
      } catch (e) { $('#nerr', main).textContent = e.message; $('#go', main).disabled = false; }
    };
  }

  // ───────── 案件詳情 ─────────
  // 下拉複選（12/18）：值存成陣列；舊的單選值當成勾一項
  const asList = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
  const hitIn = (f, v) => asList(v).some((x) => f.showIf.in.includes(x));
  function fieldInput(f, v, name) {
    if (f.type === 'multi') { const vs = asList(v);
      return `<div class="msel">${f.opts.filter((o) => !(f.optOff || []).includes(o) || vs.includes(o)).map((o) => `<label class="ck"><input type="checkbox" name="${name}" value="${o}" ${vs.includes(o) ? 'checked' : ''}> ${esc(L(CF.opts[o]) || o)}</label>`).join('')}</div>`; }
    const val = v == null ? '' : v;
    if (f.type === 'text') return `<textarea name="${name}" rows="3">${esc(val)}</textarea>`;
    if (f.type === 'select') return `<select name="${name}"><option value=""></option>${f.opts.filter((o) => !(f.optOff || []).includes(o) || val === o).map((o) => `<option value="${o}" ${val === o ? 'selected' : ''}>${esc(L(CF.opts[o]) || o)}</option>`).join('')}</select>`;
    if (f.type === 'date') return `<input type="date" name="${name}" value="${esc(val)}"${f.noFuture || f.dMax === 'today' ? ` max="${DB().dayKey(Date.now())}"` : ''}${f.dMin === 'submit' ? ` min="${DB().dayKey(Date.now())}"` : ''}>`;
    if (f.type === 'int') return `<input type="number" step="1" name="${name}" value="${esc(val)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''} style="max-width:140px">`;
    if (f.type === 'person') return `<select name="${name}"><option value=""></option>${Object.entries(CF.users).filter(([e, u]) => (u.active !== false && (f.units || []).includes(u.unit)) || e === val).map(([e, u]) => `<option value="${esc(e)}" ${val === e ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`;
    return `<input type="text" name="${name}" value="${esc(val)}" ${f.type === 'link' ? 'placeholder="https://"' : ''}>`;
  }
  function fieldShow(f, v) {
    if (v == null || String(v).trim() === '') return `<span class="soft">${esc(t('notFilled'))}</span>`;
    if (f.type === 'multi' || f.type === 'select') return asList(v).map((x) => esc(L(CF.opts[x]) || x)).join('、');
    if (f.type === 'person') return esc(uName(v));
    if (f.type === 'link' && /^https?:\/\//.test(v)) return `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>`;
    return esc(v).replace(/\n/g, '<br>');
  }
  /** 一個欄位組的區塊：可編輯（輪到我、這一步的欄位組）或唯讀 */
  /** 欄位組。all＝這位成員（或整張單）所有欄位組的值，用來判斷 showIf（依另一個欄位的值才出現，12/16） */
  let vSnap = null;   // 正在畫的路徑快照：開了平反的路徑不顯示「是否同意 QA 判斷」（12/22）
  function groupBlock(g, lv, vals, editable, prefix, all) {
    const def = CF.fields[g]; all = all || { [g]: vals };
    const on = (f) => !f.showIf || hitIn(f, ((f.showIf.g && f.showIf.g !== g ? all[f.showIf.g] : vals) || {})[f.showIf.key]);
    // 同一組的條件欄位，編輯時跟著主欄位即時出現或隱藏；其他組的條件，不成立就不畫
    const fs = def.fields.filter((f) => f.lv === lv && !DB().fieldOff(vSnap, g, f) && (on(f) || (editable && f.showIf && (!f.showIf.g || f.showIf.g === g))));
    if (!fs.length) return '';
    return `<div class="fg"><div class="fg-h">${esc(L(def.name))}</div>${fs.map((f) => { const dyn = editable && f.showIf && (!f.showIf.g || f.showIf.g === g);
      return `<div class="fg-r"${dyn ? ` data-sif="${esc(`${prefix}|${g}|${f.showIf.key}`)}" data-sin="${esc(f.showIf.in.join(','))}"${on(f) ? '' : ' hidden'}` : ''}><div class="fg-k">${esc(L(f.name))}${f.req && editable ? ' <span class="req">*</span>' : ''}</div>
      <div class="fg-v">${editable ? fieldInput(f, vals[f.key], `${prefix}|${g}|${f.key}`) : fieldShow(f, vals[f.key])}</div></div>`; }).join('')}</div>`;
  }
  // 條件欄位：主欄位改了，跟著出現或隱藏
  document.addEventListener('change', (e) => {
    const n = e.target && e.target.name; if (!n) return;
    const cur = e.target.type === 'checkbox' ? [...document.querySelectorAll(`input[type=checkbox][name="${CSS.escape(n)}"]`)].filter((x) => x.checked).map((x) => x.value) : [e.target.value];
    document.querySelectorAll(`[data-sif="${CSS.escape(n)}"]`).forEach((r) => { const sin = r.dataset.sin.split(','); r.hidden = !cur.some((x) => sin.includes(x)); });
  });

  async function viewCase(id) {
    const main = shell('cases', spinBox());
    let d;
    try { d = await api('c_get', { id }); } catch (e) { showError(e, main); return; }
    const c = d.c, step = c.snap.steps.find((s) => s.no === c.step) || {};
    if (c.monitor) c._monOk = c.members.filter((m) => m.status !== 'removed').every((m) => DB().monStatus(c.monitor, d.mon || [], m.id, Date.now()).ok);
    const open = c.status === 'open';
    const myTurn = open && d.canAct;
    vSnap = c.snap;
    const apL = DB().apLive(c), apC = myTurn && DB().apCan(c);   // 平反（12/22）
    const mineAll = d.mine.includes('') || d.mine.includes('*') || me.isAdmin;
    const replyStep = ['reply', 'monitor'].includes(step.action);
    // 退回啟案人（第 1 步）時，第 1 步的欄位（例如測驗未達標資料）可以改（12/15）
    const fixing = myTurn && step.action === 'create';
    const editMid = (mid) => !apL && (fixing || (myTurn && (replyStep ? (mineAll || d.mine.includes(mid)) && !(c.done || {})[mid] : ['check', 'review'].includes(step.action) && mineAll)));
    const editCase = !apL && (fixing || (myTurn && replyStep && !(c.done || {}).case));   // 12/22：處理人是成員的 TL 時，整張單共用的欄位也由他填
    // 顯示到目前為止走過的步驟的欄位組
    // 平反處理中、平反成立撤案時沒有 RCA 可看，不列一排「未填」（12/22）
    const shownGroups = apL || (c.ap && c.ap.st === 'done') ? [] : uniqGroups(c.snap.steps.filter((s) => s.no <= c.step || !open));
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
      const pill = !open || !replyStep || (step.action === 'monitor' && c.monitor) ? '' : done ? `<span class="pill done">${esc(t('replyDone'))}</span>` : ed ? `<span class="pill mine">${esc(t('yourReply'))}</span>` : `<span class="pill">${esc(t('waiting'))}</span>`;
      return `<div class="mcard"><div class="mhead"><div><span class="mname">${esc(u.name || m.email)}</span><span class="sub"> · ${esc(t('sup'))} ${esc(uName(u.sup))}</span></div>${pill}</div>
        ${m.rids.length || c.kind !== 'perf' ? `<div class="rids">${ridChips(c, m) || '<span class="soft small">—</span>'}</div>` : ''}${memberDisputeBtn(c, m) ? `<div>${memberDisputeBtn(c, m)}${dFor(c, m.id, '').length ? '' : ''}</div>` : ''}${!m.rids.length && dFor(c, m.id, '').length ? `<div>${dPill(dFor(c, m.id, '').at(-1))}</div>` : ''}
        ${shownGroups.map((g) => groupBlock(g, 'member', mv[g] || {}, ed && stepGroups.has(g), m.id, mv)).join('')}</div>`;
    }).join('');

    // 要填欄位的步驟（回覆，或有欄位的審核）：上面只放提示，填寫區在下方成員區，送出按鈕放在填完的位置（12/15）
    const fillHere = myTurn && !apL && (step.action === 'reply' || (['review', 'check'].includes(step.action) && liveGroups(c, step).length > 0));
    main.innerHTML = `<div><a href="#/cases" class="small">${esc(t('back'))}</a>
        <div class="dhead2"><h1>${esc(c.id)} · ${esc(c.title)}</h1>${statusPill(s0)}</div>
        <div class="meta">${esc(L(CF.conf.caseTypes[c.type] && CF.conf.caseTypes[c.type].name))}${c.source ? ` · ${esc(t('src_' + c.source))}` : ''} · ${esc(t('severity'))} ${esc(t('sev_' + c.severity))} · ${esc(t('opened', { d: fmtD(c.createdAt), who: uName(c.initiator) }))} · ${esc(t('routeLocked', { v: c.snap.version || 1 }))}${c.batch ? ` · ${esc(t('batchOf', { n: c.batchN }))}${COL()}${batchIds(c).map((x) => x === c.id ? `<b>${esc(x.slice(-3))}</b>` : `<a href="#/case/${esc(x)}">${esc(x.slice(-3))}</a>`).join(' ')}` : ''}${open && c.due ? ` · ${esc(t('colDue'))} <span class="${isOverdue(s0) ? 'late-text' : ''}">${fmtDue(c.due, step.action)}</span>` : ''}</div></div>
      <section class="box stepbar-wrap">${stepBar(c, d.log, memberCount(), d.plan)}</section>
      <div class="cols">
        <div class="maincol">
          ${apC ? apChoice(c) : ''}${c.ap ? apCard(c, step, myTurn) : ''}
          ${apL && myTurn ? '' : fillHere ? guideBox(c, step, lastReturn) : myTurn && !(step.action === 'monitor' && c.monitor) ? yourStep(c, step, lastReturn) : open && !myTurn ? `<div class="waitbox">${esc(t('waitFor', { who: (c.assignees || []).map((a) => uName(a.email)).join('、') }))}</div>` : ''}
          ${disputeSection(c)}
          ${monSection(c, d, step, myTurn)}
          <section class="box casebox"><h2>${esc(t('facts'))}</h2>
            <div class="cb-part"><div class="cb-h">${esc(t(c.kind === 'perf' ? 'scenPerf' : 'scenario'))}</div>
              <p class="scen">${esc(c.scenario).replace(/\n/g, '<br>')}</p>
              <div class="pills">${tagPills}</div>
              ${c.sopNode ? `<div class="sub">${esc(t('sopNode'))}：${esc(c.sopNode)}</div>` : ''}
              ${caseBlock ? `<div class="case-fields">${caseBlock}</div>` : ''}</div>
            ${c.src && c.src.from === 'rrtp' ? `<div class="cb-part"><div class="cb-h">${esc(U('來自 RRTP 長期追蹤', 'From RRTP long-term tracking'))}</div><div class="sub" style="margin:0">${esc(U('作答明細：', 'Answer details: '))}${(c.src.links || []).map((l) => /^https?:\/\//.test(l.url) ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>` : esc(l.label)).join('　') || '—'}</div></div>` : ''}
            <div class="cb-part"><div class="cb-h">${esc(t(c.kind === 'perf' ? 'membersOnly' : 'members'))}</div><form id="ff" class="msec">${memberCards}</form></div></section>
          ${fillHere ? yourStep(c, step, lastReturn, true) : ''}
        </div>
        <aside class="sidecol">
          ${open ? sideActions(c, step) : ''}
          <section class="box"><h2>${esc(t('log'))}</h2>${logList(d.log)}</section>
        </aside>
      </div>`;
    bindCaseActions(main, c, step);
    // 其他動作：點了才展開原因和確認
    $$('[data-side]', main).forEach((btn) => btn.addEventListener('click', () => {
      const k = btn.dataset.side, f = $('#sideForm', main);
      $$('[data-side]', main).forEach((x) => x.classList.toggle('on', x === btn));
      $$('[data-sfor]', f).forEach((x) => { x.hidden = x.dataset.sfor !== k; });
      f.hidden = false; $('#sideNote', f).focus();
    }));
    if ($('#sideCancel', main)) $('#sideCancel', main).onclick = () => { $('#sideForm', main).hidden = true; $$('[data-side]', main).forEach((x) => x.classList.remove('on')); };
    if ($('#goFill', main)) $('#goFill', main).onclick = () => { const f = $('#ff', main); f.scrollIntoView({ behavior: 'smooth', block: 'start' }); const x = $('textarea, select, input', f); if (x) setTimeout(() => x.focus({ preventScroll: true }), 400); };
    bindMon(main, c, d);
    bindDisputes(main, c);
    bindAppeal(main, c);
  }
  // ───────── Monitor（原型 MonitorUpdate：BPO 多次儲存；MonitorTW：TW 唯讀＋留言）─────────
  const MT = () => DB().MON_TYPES;
  const monSt = (c, mon, mid) => DB().monStatus(c.monitor, mon, mid, Date.now());
  /** 觀察期資訊：第 x 天 / 共 N 天、結束日、最後更新 */
  function monPeriod(c, d) {
    const m = c.monitor; if (!m || !m.startAt) return '';
    const total = Math.max(1, Math.round((m.endAt - m.startAt) / 86400e3));
    const day = Math.min(total, Math.max(1, Math.floor((Date.now() - m.startAt) / 86400e3) + 1));
    const last = [...d.log].reverse().find((l) => l.act === 'mon_update');
    return `<section class="box period"><div><div class="k">${esc(t('mPeriod'))}</div><div class="v">${esc(t('dayOf', { a: day, b: total }))} · ${esc(t('endsOn', { d: fmtD(m.endAt) }))}</div></div>
      <div><div class="k">${esc(t('mLast'))}</div><div class="v">${last ? esc(fmtDT(last.at)) : '—'}</div></div>
      ${m.small ? `<div><span class="pill late">${esc(t('smallSample'))}</span></div>` : ''}${monWaitPill(c, d)}<div class="sub" style="margin:0;flex:1 1 260px">${esc(t('mSaveHint'))}</div></section>`;
  }
  // 測驗成績自動展延（12/15）：每位成員的等待狀態，期限以 db.js 的 monWait 為準
  const monW = (c, d, mid) => DB().monWait(c.monitor, d.mon, mid, Date.now());
  function monWaitPill(c, d) {
    const ws = c.members.filter((m) => m.status !== 'removed').map((m) => monW(c, d, m.id)).filter((w) => w.wait);
    if (!ws.length) return '';
    const ext = Math.max(...ws.map((w) => w.ext));
    return `<div><span class="pill warn">${esc(t('waitTest'))}${ext ? ' · ' + esc(t('extN', { n: ext })) : ''}</span></div>`;
  }
  function tile(it, st) {
    let v = st.label || '—', sub = '';
    if (it.type === 'caselog') sub = st.wj ? `<span class="late-text">${esc(t('wjN', { n: st.wj }))}</span>` : esc(t('wj0'));
    else if (it.type === 'score') { v = scoreText(it, st); sub = esc(t('passAt', { op: '≥', n: it.target })); }
    else if (it.type === 'rate') sub = esc(t('passAt', { op: it.dir === 'le' ? '≤' : '≥', n: it.target })) + (it.type === 'rate' && it.minSample ? ` · n ≥ ${it.minSample}` : '');
    else if (it.type === 'evidence') { v = st.met ? t('done') : '—'; sub = st.link ? `<a href="${esc(st.link)}" target="_blank" rel="noopener">${esc(t('openLink'))}</a>` : ''; }
    else if (it.type === 'daily') sub = esc(t('dailyRule', { op: it.dir === 'le' ? '≤' : '≥', n: it.target, m: it.minDays || 1 })) + (st.missed && st.missed.length ? ` · <span class="late-text">${esc(t('missedN', { n: st.missed.length }))}</span>` : '');
    else if (it.type === 'report') sub = esc(t('timesTarget', { n: it.target }));
    const pct = it.type === 'caselog' || it.type === 'report' ? Math.min(100, Math.round((st.value || 0) / Math.max(1, it.target) * 100)) : null;
    const green = it.type === 'score' ? st.ok : st.met;   // 測驗成績：填滿不等於達標，達標次數夠才標綠
    return `<div class="tile ${green ? 'met' : ''}"><div class="k">${esc(L(it.name))}</div><div class="v">${esc(v)}</div>${pct != null ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}<div class="s">${sub}</div></div>`;
  }
  // ───────── 錯誤註記（12/22）：RRTP 講師註記的錯誤主因，排程帶進來，畫面只顯示 ─────────
  /** 這場考試的作答明細連結：用 RRTP 開單時帶來的網址換場次；不是 RRTP 開的單就沒有 */
  function ansUrl(c, sid, email) {
    const u = sid && (((c.src || {}).links) || []).map((x) => String(x.url || '')).find((x) => /^https:\/\//.test(x));
    return u ? `${u.split('#')[0]}#/xsession/${encodeURIComponent(sid)}?view=grade&by=a&agent=${encodeURIComponent(email)}` : '';
  }
  /** 一次考試下面的註記列；滿分、缺考、手動填的不顯示 */
  function noteRows(d, mid, e) {
    if (!e || !e.sid || e.absent) return '';
    const ns = DB().monNotes(d.mon, mid, e.sid) || [];
    if (!ns.length) return Number(e.value) < 100 ? `<div class="enotes"><div class="soft">${esc(t('errNone'))}</div></div>` : '';
    return `<div class="enotes">${ns.map((n) => `<div class="enote"><span>${esc(t('errQ', { c: n.c, q: n.q }))}${n.qn ? ` ${esc(n.qn)}` : ''}</span><b>${esc(L(n))}</b><span class="enote-t">${esc(n.t || '')}</span></div>`).join('')}</div>`;
  }
  /** 各主因合計：只算格子裡的考試 */
  function errTile(d, mid, slots) {
    const by = {};
    slots.filter((e) => e && e.sid).forEach((e) => (DB().monNotes(d.mon, mid, e.sid) || []).forEach((n) => { (by[n.r] = by[n.r] || { n, c: 0 }).c++; }));
    const all = Object.values(by).sort((a, b) => b.c - a.c);
    return all.length ? `<div class="tile"><div class="k">${esc(t('errSum', { n: all.reduce((a, x) => a + x.c, 0) }))}</div><div class="pills">${all.map((x) => `<span class="pill late">${esc(L(x.n))} ${x.c}</span>`).join('')}</div></div>` : '';
  }
  /** 一格考試（唯讀）：分數、達標、作答明細、註記 */
  function slotRO(c, d, m, it, e, i) {
    const ok = e && Number(e.value) >= it.target, u = e ? ansUrl(c, e.sid, m.email) : '';
    return `<div class="slot ${e ? (ok ? 'pass' : 'fail') : ''}"><span class="sn">${esc(t('slotN', { n: i + 1 }))}</span>
      ${e ? `<span class="sv">${esc(e.date.slice(5).replace('-', '/'))} · ${e.absent ? esc(t('slotAbs')) : `${esc(e.value)}%`}</span><span class="pill ${ok ? 'done' : 'late'}">${esc(t(ok ? 'slotPass' : e.absent ? 'slotAbs' : 'slotFail'))}</span>` : '<span class="sv">—</span>'}
      ${u ? `<a class="slot-a" href="${esc(u)}" target="_blank" rel="noopener">${esc(t('ansLink'))}</a>` : ''}${noteRows(d, m.id, e)}</div>`;
  }
  /** 可以填的成員區塊（輪到我、Monitor 步驟） */
  function monEditCard(c, d, m) {
    const u = CF.users[m.email] || {};
    const st = monSt(c, d.mon, m.id);
    const es = d.mon.filter((e) => e.mid === m.id);
    const today = DB().dayKey(Date.now());
    const blocks = c.monitor.items.map((it) => {
      const mine = es.filter((e) => e.item === it.id);
      const k = `${m.id}|${it.id}`;
      if (it.type === 'caselog') return `<div class="mblk"><h3>${esc(L(it.name))}</h3>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(t('date'))}</th><th>RID</th><th>${esc(t('result'))}</th><th>${esc(t('note'))}</th></tr></thead><tbody data-pend="${k}">
        ${[...mine].reverse().slice(0, 8).map((e) => `<tr><td>${esc(e.date.slice(5).replace('-', '/'))}</td><td class="mono">${esc(e.rid)}</td><td>${e.result === 'wj' ? `<span class="late-text">WJ</span>` : esc(t('correct'))}</td><td>${esc(e.note || '')}</td></tr>`).join('')}
        ${mine.length > 8 ? `<tr><td colspan="4" class="soft">${esc(t('moreEarlier', { n: mine.length - 8 }))}</td></tr>` : ''}
        ${!mine.length ? `<tr class="empty"><td colspan="4" class="soft">—</td></tr>` : ''}</tbody></table></div>
        <div class="addrow" data-cl="${k}"><label>${esc(t('date'))}<input class="in" type="date" data-x="date" value="${today}"></label><label>RID<input class="in mono" data-x="rid" placeholder="Return ID"></label>
          <label>${esc(t('result'))}<select class="in" data-x="result"><option value="ok">${esc(t('correct'))}</option><option value="wj">WJ</option></select></label><label style="flex:1 1 200px">${esc(t('note'))}<input class="in" data-x="note"></label>
          <button class="btn" type="button" data-addcase>${esc(t('addCase'))}</button></div></div>`;
      if (it.type === 'score') {
        // 12/15：X 格，每格一次測驗；已填的格子顯示分數，輸入新分數就是修改
        const s2 = st.items.find((x) => x.it.id === it.id).st;
        const ro = it.auto && !DB().preview;   // 12/21：系統從 RRTP 帶入，不給輸入框（預覽可以填，模擬排程）
        return `<div class="mblk"><div class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('passAt', { op: '≥', n: it.target }))}</span></div>
          <div class="slots">${Array.from({ length: it.times || 1 }, (_, i) => { const e = s2.slots[i]; const ok = e && Number(e.value) >= it.target;
            if (ro) return slotRO(c, d, m, it, e, i);
            return `<div class="slot ${e ? (ok ? 'pass' : 'fail') : ''}"><span class="sn">${esc(t('slotN', { n: i + 1 }))}</span>
              ${e ? `<span class="sv">${esc(e.date.slice(5).replace('-', '/'))} · ${e.absent ? esc(t('slotAbs')) : `${esc(e.value)}%`}</span><span class="pill ${ok ? 'done' : 'late'}">${esc(t(ok ? 'slotPass' : e.absent ? 'slotAbs' : 'slotFail'))}</span>` : ''}
              ${ro ? '' : `<input class="in" type="date" data-mv="${k}|${i + 1}" data-f="date" value="${e ? e.date : today}" style="max-width:170px"><input class="in num" type="number" min="0" max="100" data-mv="${k}|${i + 1}" data-f="value" placeholder="${esc(e ? t('scoreFix') : t('scorePh'))}" style="width:110px">`}${noteRows(d, m.id, e)}</div>`; }).join('')}</div>${ro ? `<div class="sub">${esc(t('autoNote'))}</div>` : ''}</div>`;
      }
      if (it.type === 'rate') return `<div class="mblk"><div class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('passAt', { op: it.dir === 'le' ? '≤' : '≥', n: it.target }))}${it.minSample ? ` · n ≥ ${it.minSample}` : ''}</span></div><div class="row"><input class="in" type="number" data-mv="${k}" data-f="value" style="max-width:140px" placeholder="%"><input class="in" type="number" data-mv="${k}" data-f="sample" style="max-width:140px" placeholder="${esc(t('sampleN'))}"></div></div>`;
      if (it.type === 'evidence') return `<div class="mblk"><div class="fl">${esc(L(it.name))}${st.items.find((x) => x.it.id === it.id).st.met ? ` <span class="pill done">${esc(t('done'))}</span>` : ''}</div><div class="row"><input class="in" data-mv="${k}" data-f="link" placeholder="https://" style="flex:1 1 300px"><input class="in" data-mv="${k}" data-f="note" placeholder="${esc(t('note'))}" style="flex:1 1 200px"></div></div>`;
      if (it.type === 'daily') return `<div class="mblk"><div class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('dailyRule', { op: it.dir === 'le' ? '≤' : '≥', n: it.target, m: it.minDays || 1 }))}</span></div>
        <div class="row"><input class="in" type="date" data-mv="${k}" data-f="date" value="${today}" style="max-width:180px"><input class="in" type="number" data-mv="${k}" data-f="value" style="max-width:140px" placeholder="${esc(t('value'))}"></div>
        ${(() => { const s2 = st.items.find((x) => x.it.id === it.id).st; return s2.missed && s2.missed.length ? `<div class="sub late-text">${esc(t('missedDays'))}${COL()}${s2.missed.map((x) => x.slice(5).replace('-', '/')).join('、')}</div>` : ''; })()}</div>`;
      if (it.type === 'report') return `<div class="mblk"><label class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('timesTarget', { n: it.target }))}</span><textarea class="in" rows="2" data-mv="${k}" data-f="note" placeholder="${esc(t('reportPh'))}"></textarea></label>
        ${mine.length ? `<div class="sub">${esc(t('lastReport'))}${COL()}${esc(mine.at(-1).note)}（${esc(fmtD(mine.at(-1).at))}）</div>` : ''}</div>`;
      return '';
    }).join('');
    return `<section class="box mcard2" data-mon="${m.id}"><div class="mhead"><div><span class="mname">${esc(u.name || m.email)}</span><span class="sub"> · ${esc(t('sup'))} ${esc(uName(u.sup))}</span></div>
        <span class="pill ${st.ok ? 'done' : ''}">${esc(t('metOf', { a: st.okN, b: st.total }))}</span></div>
      <div class="tiles">${st.items.map((x) => tile(x.it, x.st)).join('')}${st.items.filter((x) => x.it.type === 'score').map((x) => errTile(d, m.id, x.st.slots)).join('')}</div>${blocks}${skipBlock(c, d, m)}</section>`;
  }
  /** 自動展延：觀察期過了還有空格，每一天要填分數或勾原因（12/15） */
  function skipBlock(c, d, m) {
    const w = monW(c, d, m.id);
    if (!w.wait) return '';
    const today = DB().dayKey(Date.now());
    if (DB().monAuto(c.monitor) && !DB().preview) return `<div class="mblk skipbox"><div class="sub" style="margin:0">${esc(t('autoWait', { d: w.todo.map((x) => x.slice(5).replace('-', '/')).join('、') || '—' }))}${w.ext ? ' ' + esc(t('extN', { n: w.ext })) : ''}</div></div>`;   // 12/21
    return `<div class="mblk skipbox"><div class="sub" style="margin:0 0 8px">${esc(t('skipH'))}${w.ext ? ' ' + esc(t('extN', { n: w.ext })) : ''}</div>
      ${w.todo.map((x) => `<label class="tg">${esc(x.slice(5).replace('-', '/'))}${x === today ? `（${esc(t('todayL'))}）` : ''}
        <select class="in" data-mv="${m.id}|_skip|${x}" data-f="skip" style="width:auto"><option value="">${esc(t('skipNone'))}</option><option value="leave">${esc(t('skip_leave'))}</option><option value="off">${esc(t('skip_off'))}</option></select></label>`).join('')}</div>`;
  }
  /** TW 唯讀總覽（原型 MonitorTW） */
  function monTable(c, d) {
    const ms = c.members.filter((m) => m.status !== 'removed');
    const lastBy = (mid) => { const e = d.mon.filter((x) => x.mid === mid && x.item !== '_note').at(-1); return e ? e.at : 0; };
    const stale = (CF.conf.settings && CF.conf.settings.monitorStaleDays) || 3;
    // 計畫完成狀態（12/18）：追蹤站的欄位組（完成證據）填完＝已完成；達標結案但沒填完＝提前達標免執行；過了計畫完成日還沒填完＝未完成
    const monStep = c.snap.steps.find((x) => x.action === 'monitor');
    const evG = (monStep && monStep.groups) || [];
    const dueF = c.snap.steps.flatMap((x) => (x.groups || []).flatMap((g) => ((CF.fields[g] || {}).fields || []).filter((f) => f.type === 'date' && f.planDue).map((f) => [g, f.key])))[0];
    const planOf = (m) => {
      const done = evG.length && !DB().missingOf(c, monStep, m.id).length;
      if (done) return ['done', 'done'];
      if (c.status === 'closed' && c.result === 'improved') return ['early', 'done'];
      const due = dueF ? ((((c.fields.m || {})[m.id] || {})[dueF[0]] || {})[dueF[1]]) : '';
      if (due && DB().dayKey(Date.now()) > due) return ['miss', 'late'];
      return ['wip', ''];
    };
    const showPlan = evG.length || dueF;
    return `<div class="tbox"><table class="t"><thead><tr><th>${esc(t('member'))}</th>${c.monitor.items.map((it) => `<th>${esc(L(it.name))}</th>`).join('')}${showPlan ? `<th>${esc(t('planSt'))}</th>` : ''}<th>${esc(t('mLast'))}</th><th>${esc(t('targets'))}</th></tr></thead><tbody>
      ${ms.map((m) => { const st = monSt(c, d.mon, m.id); const lu = lastBy(m.id); const old = lu && (Date.now() - lu) / 86400e3 > stale;
        return `<tr><td><b>${esc(uName(m.email))}</b><div class="sub">${esc(t('sup'))} ${esc(uName((CF.users[m.email] || {}).sup))}</div></td>
        ${st.items.map((x) => `<td>${x.it.type === 'evidence' ? (x.st.met ? esc(t('done')) : '—') : x.it.type === 'score' ? esc(scoreText(x.it, x.st)) : esc(x.st.label || '—')}${x.it.type === 'caselog' && x.st.wj ? `<div class="late-text small">${esc(t('wjN', { n: x.st.wj }))}</div>` : ''}${x.st.met ? (x.it.type === 'score' ? ` <span class="pill ${x.st.ok ? 'done' : 'warn'}">${esc(t(x.st.ok ? 'metShort' : 'filledShort'))}</span>` : ` <span class="pill done">${esc(t('metShort'))}</span>`) : ''}</td>`).join('')}
        ${showPlan ? (() => { const [k, cls] = planOf(m); return `<td><span class="pill ${cls}">${esc(t('plan_' + k))}</span></td>`; })() : ''}
        <td class="${old ? 'late-text' : ''}">${lu ? esc(fmtDT(lu)) : '—'}${old ? `<div class="small">${esc(t('staleN', { n: Math.floor((Date.now() - lu) / 86400e3) }))}</div>` : ''}</td><td>${esc(t('metOf', { a: st.okN, b: st.total }))}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  }
  /** 測驗成績每一格（唯讀，12/16）：讓發起人、審核者也看得到分數，不只達標次數 */
  function monScoresRO(c, d) {
    const its = c.monitor.items.filter((it) => it.type === 'score');
    if (!its.length) return '';
    const ms = c.members.filter((m) => m.status !== 'removed');
    return its.map((it) => `<div class="rosc"><div class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('passAt', { op: '≥', n: it.target }))}</span></div>
      ${ms.map((m) => { const st = monSt(c, d.mon, m.id).items.find((x) => x.it.id === it.id).st;
        // 12/22：從 RRTP 帶入的成績一次一列，下面列錯誤註記；手動填的照舊用小標籤
        if (st.slots.some((e) => e && e.sid)) return `<div class="rosc-m"><div class="rosc-h"><b>${esc(uName(m.email))}</b></div>${errTile(d, m.id, st.slots)}<div class="slots">${Array.from({ length: it.times || 1 }, (_, i) => slotRO(c, d, m, it, st.slots[i], i)).join('')}</div></div>`;
        return `<div class="rosc-row"><b>${esc(uName(m.email))}</b>${Array.from({ length: it.times || 1 }, (_, i) => { const e = st.slots[i]; const ok = e && Number(e.value) >= it.target;
          return `<span class="rchip ${e ? (ok ? 'pass' : 'fail') : ''}">${esc(t('slotN', { n: i + 1 }))}${e ? ` · ${esc(e.date.slice(5).replace('-', '/'))} · ${e.absent ? esc(t('slotAbs')) : `${esc(e.value)}%`}` : ' · —'}</span>`; }).join('')}</div>`; }).join('')}</div>`).join('');
  }
  function monSection(c, d, step, myTurn) {
    if (!c.monitor) return '';
    const atMon = c.status === 'open' && step.action === 'monitor';
    const started = c.monitor.startAt > 0;
    if (!started) return '';
    const editing = atMon && myTurn;
    const comments = d.log.filter((l) => l.act === 'comment');
    const box = `<section class="box"><h2>${esc(t('comments'))} <span class="h-sub">${esc(t('commentsSub'))}</span></h2>
      ${comments.map((l) => `<div class="cmt"><div class="t2">${esc(uName(l.by))} · ${esc(fmtDT(l.at))}</div>${esc(l.note)}</div>`).join('') || '<div class="soft small">—</div>'}
      ${c.status === 'open' ? `<textarea id="cmtText" class="in" rows="2" placeholder="${esc(t('writeComment'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn" type="button" id="cmtBtn">${esc(t('postComment'))}</button></div>` : ''}</section>`;
    const updates = d.log.filter((l) => l.act === 'mon_update');
    const hist = `<section class="box"><h2>${esc(t('mUpdates'))}</h2>${[...updates].reverse().map((l) => `<div class="cmt"><div class="t2">${esc(fmtDT(l.at))} · ${esc(uName(l.by))}</div>${esc(l.note || '')}</div>`).join('') || '<div class="soft small">—</div>'}</section>`;
    if (editing) {
      return `${monPeriod(c, d)}<div class="msec">${c.members.filter((m) => m.status !== 'removed').map((m) => monEditCard(c, d, m)).join('')}</div>`
        + `<div class="monfoot box"><div class="sub" style="margin:0" id="monMissing">${monMissing(c, d)}</div><textarea id="monNote" class="in" rows="2" placeholder="${esc(t('updNote'))}"></textarea>
          <div class="row"><span id="merr2" class="small err-text"></span><span class="spacer"></span><button class="btn" type="button" id="monSave">${esc(t('saveUpdate'))}</button><button class="btn primary" type="button" id="monSend" ${monCanSend(c, d) ? '' : 'disabled'}>${esc(t('sendTW'))}</button></div></div>`
        + box + hist;
    }
    return `<section class="box"><h2>${esc(t('monTitle'))} ${atMon ? `<span class="h-sub">${esc(t('monRO'))}</span>` : ''}</h2>${atMon ? monPeriod(c, d).replace('class="box period"', 'class="period flat"') : ''}${c.monitor.small ? `<div class="banner warn">${esc(t('smallSampleNote'))}</div>` : ''}${c.monitor.noFill ? `<div class="banner warn">${esc(t('noFillBanner', { r: L(c.monitor.noFill) }))}</div>` : ''}${monTable(c, d)}${monScoresRO(c, d)}</section>` + (atMon ? box + hist : (updates.length ? hist : ''));
  }
  const scoreBlanks = (c, d) => c.members.filter((m) => m.status !== 'removed').map((m) => ({ m, st: monSt(c, d.mon, m.id) })).filter((x) => x.st.items.some((y) => y.it.type === 'score' && !y.st.met));
  function monMissing(c, d) {
    const bl = scoreBlanks(c, d);
    if (bl.length) return esc(t('scoreBlank')) + bl.map((x) => `${esc(uName(x.m.email))}${COL()}${x.st.items.filter((y) => y.it.type === 'score' && !y.st.met).map((y) => `${esc(L(y.it.name))} ${y.st.value || 0} / ${y.it.times || 1}`).join('、')}`).join('；');
    const short = c.members.filter((m) => m.status !== 'removed').map((m) => ({ m, st: monSt(c, d.mon, m.id) })).filter((x) => !x.st.met);
    if (!short.length) return esc(t('allMet'));
    return esc(t('sendLocked')) + short.map((x) => `${esc(uName(x.m.email))}${COL()}${x.st.items.filter((y) => !y.st.met && y.it.required !== false).map((y) => esc(L(y.it.name))).join('、')}`).join('；') + esc(t('afterEnd', { d: fmtD(c.monitor.endAt) }));
  }
  // 測驗成績有空格一律不能送（期限到了會自動展延）；其他項目照舊：全部達標，或觀察期滿
  const monCanSend = (c, d) => !scoreBlanks(c, d).length && (Date.now() >= c.monitor.endAt || c.members.filter((m) => m.status !== 'removed').every((m) => monSt(c, d.mon, m.id).met));
  function bindMon(main, c, d) {
    const pend = {};   // 還沒儲存的案件監控（按「儲存更新」才寫入）
    $$('[data-cl]', main).forEach((row) => {
      $('[data-addcase]', row).onclick = () => {
        const v = (x) => $(`[data-x=${x}]`, row).value.trim();
        if (!v('rid')) { toast(t('ridReq')); return; }
        const k = row.dataset.cl; (pend[k] = pend[k] || []).push({ date: v('date'), rid: v('rid'), result: v('result'), note: v('note') });
        const tb = $(`[data-pend="${k}"]`, main); const e0 = $('tr.empty', tb); if (e0) e0.remove();
        tb.insertAdjacentHTML('afterbegin', `<tr class="pending"><td>${esc(v('date').slice(5).replace('-', '/'))}</td><td class="mono">${esc(v('rid'))}</td><td>${v('result') === 'wj' ? '<span class="late-text">WJ</span>' : esc(t('correct'))}</td><td>${esc(v('note'))} <span class="pill warn">${esc(t('unsaved'))}</span></td></tr>`);
        $('[data-x=rid]', row).value = ''; $('[data-x=note]', row).value = ''; $('[data-x=rid]', row).focus();
      };
      $('[data-x=rid]', row).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('[data-addcase]', row).click(); } });
    });
    const collect = () => {
      const out = [];
      Object.entries(pend).forEach(([k, list]) => { const [mid, item] = k.split('|'); list.forEach((x) => out.push(Object.assign({ mid, item }, x))); });
      const byKey = {};
      $$('[data-mv]', main).forEach((el) => { if (el.value.trim() === '' || (el.dataset.f === 'date')) return; (byKey[el.dataset.mv] = byKey[el.dataset.mv] || {})[el.dataset.f] = el.value.trim(); });
      Object.entries(byKey).forEach(([k, v]) => {
        const [mid, item, x3] = k.split('|'); const dt = $(`[data-mv="${k}"][data-f=date]`, main);
        const o = Object.assign({ mid, item, date: dt ? dt.value : '' }, v);
        if (item === '_skip') o.date = x3;          // 自動展延：第三段是日期
        else if (x3) o.slot = Number(x3);           // 測驗成績：第三段是第幾格
        out.push(o);
      });
      return out;
    };
    if ($('#monSave', main)) $('#monSave', main).onclick = async () => {
      $('#monSave', main).disabled = true; $('#merr2', main).textContent = '';
      try { await api('c_mon_save', { id: c.id, entries: collect(), note: $('#monNote', main).value }); toast(t('saved')); viewCase(c.id); }
      catch (e) { $('#merr2', main).textContent = e.message; $('#monSave', main).disabled = false; }
    };
    if ($('#monSend', main)) $('#monSend', main).onclick = async () => {
      $('#monSend', main).disabled = true; $('#merr2', main).textContent = '';
      try {
        const es = collect(); if (es.length || $('#monNote', main).value.trim()) await api('c_mon_save', { id: c.id, entries: es, note: $('#monNote', main).value });
        await api('c_act', { id: c.id, act: 'submit', note: '' }); toast(t('advanced')); viewCase(c.id);
      } catch (e) { $('#merr2', main).textContent = e.message; $('#monSend', main).disabled = false; }
    };
    if ($('#cmtBtn', main)) $('#cmtBtn', main).onclick = async () => {
      $('#cmtBtn', main).disabled = true;
      try { await api('c_act', { id: c.id, act: 'comment', note: $('#cmtText', main).value }); viewCase(c.id); }
      catch (e) { toast(e.message); $('#cmtBtn', main).disabled = false; }
    };
  }

  // ───────── 平反（12/22）─────────
  const AP_T = {
    open: ['平反審核中', 'Appeal under review'], fix: ['平反成立，待改成績', 'Appeal upheld, score to be fixed'], rejected: ['平反已駁回', 'Appeal rejected'], done: ['平反成立，已撤案', 'Appeal upheld, case withdrawn'],
  };
  const apT = (st) => U(...(AP_T[st] || ['', '']));
  /** 第 2 站：先選回覆 RCA 或提出平反 */
  function apChoice(c) {
    const a = c.snap.appeal, s2 = c.snap.steps.find((s) => s.no === c.step) || {};
    return `<section class="box" id="apBox"><h2>${esc(U('你要怎麼回覆？', 'How do you want to respond?'))}</h2>
      <div class="ap-pick"><button type="button" class="on" data-apk="rca" aria-pressed="true"><b>${esc(U('回覆 RCA', 'Reply with RCA'))}</b><span>${esc(U('同意判錯，填寫原因和改善措施', 'You accept the judgement: fill in the cause and the action plan'))}</span></button>
        <button type="button" data-apk="ap" aria-pressed="false"><b>${esc(U('提出平反', 'Appeal'))}</b><span>${esc(U(`認為判斷有誤，由 ${rulePlain(a.decider)} 重新審核，只能提一次`, `You think the judgement is wrong: ${rulePlain(a.decider)} will review it. One appeal only`))}</span></button></div>
      <div id="apForm" hidden>
        <label class="fl2"><span>${esc(U('平反理由', 'Reason'))} <b class="req">*</b></span><textarea id="apWhy" class="in" rows="4" placeholder="${esc(U('說明為什麼判斷有誤，附 SOP 依據', 'Why the judgement is wrong, with the SOP basis'))}"></textarea></label>
        <label class="fl2"><span>${esc(U('證據連結（選填）', 'Evidence link (optional)'))}</span><input id="apLink" class="in" placeholder="https://"></label>
        <div class="banner warn">${esc(U(`送出後先不用寫 RCA。${a.decideDays ? `審核期限 ${a.decideDays} 天；` : ''}駁回的話單子會回到這裡，${s2.due ? `重新給 ${s2.due} 天` : '再'}寫 RCA。`, `No RCA needed for now. ${a.decideDays ? `The review takes up to ${a.decideDays} day(s). ` : ''}If rejected, the case comes back here for the RCA${s2.due ? ` with a new ${s2.due}-day due date` : ''}.`))}</div>
        <div class="row"><span class="err-text small" id="apErr"></span><span class="spacer"></span><button class="btn primary" type="button" data-ap="ap_raise">${esc(U('送出平反', 'Submit appeal'))}</button></div>
      </div></section>`;
  }
  /** 平反內容和結果；輪到我時下面多出審核或改成績的欄位 */
  function apCard(c, step, myTurn) {
    const a = c.ap, live = DB().apLive(c), row = (k, v) => `<div class="ap-r"><span>${esc(k)}</span><div>${v}</div></div>`;
    const txt = (x) => esc(x || '').replace(/\n/g, '<br>'), lk = (u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`, by = (e, at) => `${esc(uName(e))} · ${esc(fmtDT(at))}`;
    const act = !live || !myTurn ? '' : a.st === 'open'
      ? `<div class="ap-act"><label class="fl2"><span>${esc(U('審核說明', 'Review note'))} <b class="req">*</b></span><textarea id="apNote" class="in" rows="3" placeholder="${esc(U('寫下判斷依據，TL 看得到', 'Explain the decision. The TL can see it'))}"></textarea></label>
          <div class="row"><span class="err-text small" id="apErr"></span><span class="spacer"></span><button class="btn" type="button" data-ap="ap_no">${esc(U('駁回，請 TL 寫 RCA', 'Reject, TL writes the RCA'))}</button><button class="btn primary" type="button" data-ap="ap_ok">${esc(U('平反成立', 'Uphold'))}</button></div></div>`
      : `<div class="ap-act"><label class="fl2"><span>${esc(U('修正說明或證據連結', 'Fix note or evidence link'))} <b class="req">*</b></span><textarea id="apNote" class="in" rows="2" placeholder="${esc(U('在原系統改好分數後填寫', 'Fill in after fixing the score in the source system'))}"></textarea></label>
          <label class="fl2"><span>${esc(U('公告連結（選填）', 'Announcement link (optional)'))}</span><input id="apAnn" class="in" placeholder="https://"></label>
          <div class="sub" style="margin:0">${esc(U('RRACT 不會改原系統的分數，要先到原系統改好再按。', 'RRACT does not change the source system. Fix the score there first.'))}</div>
          <div class="row"><span class="err-text small" id="apErr"></span><span class="spacer"></span><button class="btn primary" type="button" data-ap="ap_fix">${esc(U('成績已修正，撤案', 'Score fixed, withdraw the case'))}</button></div></div>`;
    return `<section class="box"><h2>${esc(U('平反', 'Appeal'))} <span class="pill ${live ? 'warn' : a.st === 'done' ? 'done' : ''}">${esc(apT(a.st))}</span></h2>
      ${a.st === 'rejected' && myTurn && c.step === 2 ? `<div class="banner warn"><b>${esc(U('平反已駁回，請填寫 RCA 和改善措施', 'Appeal rejected. Please fill in the RCA and action plan'))}</b><br>${txt(a.decNote)}</div>` : ''}
      ${row(U('平反理由', 'Reason'), txt(a.reason) + (a.link ? `<br>${lk(a.link)}` : ''))}${row(U('提出', 'By'), by(a.by, a.at))}
      ${a.decAt ? row(U('審核', 'Review'), `${esc(a.st === 'rejected' ? U('駁回', 'Rejected') : U('成立', 'Upheld'))} · ${by(a.decBy, a.decAt)}<br>${txt(a.decNote)}`) : ''}
      ${a.corAt ? row(U('改成績', 'Score fix'), `${by(a.corBy, a.corAt)}<br>${txt(a.corNote)}${a.ann ? `<br>${esc(U('公告：', 'Announcement: '))}${lk(a.ann)}` : ''}`) : ''}${act}</section>`;
  }
  function bindAppeal(main, c) {
    $$('[data-apk]', main).forEach((b) => { b.onclick = () => {
      const ap = b.dataset.apk === 'ap';
      $$('[data-apk]', main).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      $('#apForm', main).hidden = !ap; main.classList.toggle('ap-mode', ap);   // 選平反時收起 RCA 的欄位和送出區
      if (ap) $('#apWhy', main).focus();
    }; });
    $$('[data-ap]', main).forEach((b) => { b.onclick = async () => {
      const act = b.dataset.ap, v = (s) => ($(s, main) || {}).value || '';
      $$('[data-ap]', main).forEach((x) => { x.disabled = true; }); $('#apErr', main).textContent = '';
      try { await api('c_act', { id: c.id, act, note: act === 'ap_raise' ? v('#apWhy') : v('#apNote'), link: v('#apLink'), ann: v('#apAnn') }); main.classList.remove('ap-mode'); toast(t('saved')); viewCase(c.id); }
      catch (e) { $('#apErr', main).textContent = e.message; $$('[data-ap]', main).forEach((x) => { x.disabled = false; }); }
    }; });
  }

  // ───────── 爭議與上訴（Spec 4.7）─────────
  const D_LIVE = ['open', 'correcting'];
  const dLabel = (d) => t('ds_' + (d.status === 'open' && d.level === 2 ? 'appeal' : d.status));
  const dPill = (d) => `<span class="pill ${d.status === 'open' || d.status === 'correcting' ? 'late' : d.status === 'done' || d.status === 'upheld' ? 'done' : ''}">${esc(dLabel(d))}</span>`;
  /** 前端判斷能不能提出爭議（後端會再檢查一次） */
  const canRaiseUI = (c, m) => c.status === 'open' && !c.snap.noDispute && (me.isAdmin || (me.email !== c.initiator && (me.email === m.email || me.email === (CF.users[m.email] || {}).sup || me.unit === 'BPO_MGMT' || (c.assignees || []).some((a) => a.email === me.email))));
  const dFor = (c, mid, rid) => (c.disputes || []).filter((x) => x.mid === mid && (x.rid || '') === (rid || ''));
  /** RID 標籤：顯示爭議狀態，可以提出爭議的人旁邊有「爭議」連結 */
  function ridChips(c, m) {
    return m.rids.map((r) => {
      const ds = dFor(c, m.id, r.rid); const last = ds.at(-1);
      const can = !r.removed && !ds.length && canRaiseUI(c, m);
      return `<span class="rid ${r.removed ? 'gone' : last && D_LIVE.includes(last.status) ? 'bad' : ''}">RID ${esc(r.rid)}${r.removed ? ` · ${esc(t('ridRemoved'))}` : last ? ` · ${esc(dLabel(last))}` : ''}${can ? `<button type="button" class="dlink" data-draise="${esc(m.id)}|${esc(r.rid)}">${esc(t('dispute'))}</button>` : ''}</span>`;
    }).join('');
  }
  function memberDisputeBtn(c, m) {
    if (m.rids.length || dFor(c, m.id, '').length || !canRaiseUI(c, m)) return '';
    return `<button type="button" class="btn sm ghost" data-draise="${esc(m.id)}|">${esc(t('disputeMember'))}</button>`;
  }
  function disputeSection(c) {
    const ds = c.disputes || [];
    if (!ds.length) return '';
    const mName = (mid) => uName((c.members.find((x) => x.id === mid) || {}).email);
    const rows = ds.map((d) => {
      const mineDecide = d.status === 'open' && ((d.who || []).includes(me.email) || me.isAdmin);
      const mineCorrect = d.status === 'correcting' && ((d.who || []).includes(me.email) || me.isAdmin);
      const m = c.members.find((x) => x.id === d.mid) || {};
      const canAppeal = c.status === 'open' && c.snap.appealArbiter && d.level === 1 && d.status === 'rejected' && !ds.some((x) => x.parent === d.id) && canRaiseUI(c, m);
      return `<div class="dcard" data-did="${esc(d.id)}"><div class="row"><b>${esc(d.level === 2 ? t('appealN') : t('disputeN'))}</b><span>${esc(mName(d.mid))}${d.rid ? ` · RID ${esc(d.rid)}` : ` · ${esc(t('wholeMember'))}`}</span>${dPill(d)}<span class="spacer"></span><span class="sub" style="margin:0">${esc(uName(d.by))} · ${esc(fmtDT(d.at))}</span></div>
        <div class="dreason">${esc(d.reason)}</div>
        ${d.decision ? `<div class="sub" style="margin:0">${esc(t(d.level === 2 ? 'arbResult' : 'decResult'))}${COL()}<b>${esc(t('dec_' + d.decision))}</b> · ${esc(uName(d.decBy))}${COL()}${esc(d.decNote)}</div>` : ''}
        ${d.corNote ? `<div class="sub" style="margin:0">${esc(t('corDone'))}${COL()}${esc(uName(d.corBy))} · ${esc(d.corNote)}</div>` : ''}
        ${D_LIVE.includes(d.status) && !mineDecide && !mineCorrect ? `<div class="sub" style="margin:0">${esc(t(d.status === 'correcting' ? 'waitCorrect' : 'waitDecide', { who: (d.who || []).map(uName).join('、') }))}</div>` : ''}
        ${mineDecide ? `<div class="dact"><textarea class="in" rows="2" data-dnote placeholder="${esc(t('decNotePh'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn" type="button" data-ddec="rejected">${esc(t('dec_rejected'))}</button><button class="btn primary" type="button" data-ddec="upheld">${esc(t('dec_upheld'))}</button></div></div>` : ''}
        ${mineCorrect ? `<div class="dact"><div class="sub" style="margin:0">${esc(t('corHint'))}</div><textarea class="in" rows="2" data-dnote placeholder="${esc(t('corNotePh'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn primary" type="button" data-dcor>${esc(t('corBtn'))}</button></div></div>` : ''}
        ${canAppeal ? `<div class="dact"><textarea class="in" rows="2" data-dnote placeholder="${esc(t('appealPh'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn" type="button" data-dapp>${esc(t('appealBtn'))}</button></div></div>` : ''}
        <div class="small err-text" data-derr></div></div>`;
    }).join('');
    return `<section class="box"><h2>${esc(t('disputes'))} <span class="h-sub">${esc(t('disputesSub'))}</span></h2>${rows}</section>`;
  }
  function bindDisputes(main, c) {
    $$('[data-draise]', main).forEach((b) => b.addEventListener('click', () => {
      const [mid, rid] = b.dataset.draise.split('|');
      const card = b.closest('.mcard'); const old = $('.dform', card); if (old) old.remove();
      card.insertAdjacentHTML('beforeend', `<div class="dform"><div class="fl">${esc(rid ? t('disputeRid', { r: rid }) : t('disputeMember'))}</div><textarea class="in" rows="3" placeholder="${esc(t('dReasonPh'))}"></textarea>
        <div class="row"><span class="small err-text"></span><span class="spacer"></span><button class="btn" type="button" data-x>${esc(t('cancel'))}</button><button class="btn primary" type="button" data-go>${esc(t('dSubmit'))}</button></div></div>`);
      const f = $('.dform', card);
      $('[data-x]', f).onclick = () => f.remove();
      $('[data-go]', f).onclick = async () => {
        $('[data-go]', f).disabled = true;
        try { await api('d_raise', { id: c.id, mid, rid, reason: $('textarea', f).value }); toast(t('dRaised')); viewCase(c.id); }
        catch (e) { $('.err-text', f).textContent = e.message; $('[data-go]', f).disabled = false; }
      };
    }));
    $$('[data-did]', main).forEach((card) => {
      const did = card.dataset.did, note = () => ($('[data-dnote]', card) || {}).value || '';
      const run = async (action, extra) => { try { await api(action, Object.assign({ id: c.id, did, note: note(), reason: note() }, extra || {})); toast(t('saved')); viewCase(c.id); } catch (e) { $('[data-derr]', card).textContent = e.message; } };
      $$('[data-ddec]', card).forEach((b) => { b.onclick = () => run('d_decide', { decision: b.dataset.ddec }); });
      if ($('[data-dcor]', card)) $('[data-dcor]', card).onclick = () => run('d_correct');
      if ($('[data-dapp]', card)) $('[data-dapp]', card).onclick = () => run('d_appeal');
    });
  }

  function uniqGroups(steps) { const out = []; steps.forEach((s) => (s.groups || []).forEach((g) => { if (!out.includes(g)) out.push(g); })); return out; }
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  /** 橫向流程列（原型）：完成・日期 / 現在・期限 / 下一步 / 之後 */
  /** 步驟卡片（12/15）：每一步下面直接寫處理人和時間，主線一列、處置分支另一列
   *  info(s) 回傳 { cls, k（上排：狀態・時間）, who（處理人）} */
  function stepCards(steps, info, brLabel) {
    const card = (s) => { const x = info(s); return `<div class="sb ${x.cls || ''} ${s.branch ? 'br' : ''}"><div class="k">${esc(x.k)}</div><div class="n">${s.no}. ${esc(L(s.name))}</div><div class="s ${x.whoCls || ''}">${esc(x.who || '—')}</div></div>`; };
    const main = steps.filter((s) => !s.branch), br = steps.filter((s) => s.branch);
    return `<div class="stepbar" style="grid-template-columns:repeat(${main.length},minmax(140px,1fr))">${main.map(card).join('')}</div>`
      + (br.length ? `<div class="sb-brl">${esc(brLabel)}</div><div class="stepbar" style="grid-template-columns:repeat(${main.length},minmax(140px,1fr))">${br.map(card).join('')}</div>` : '');
  }
  const stepDays = (s) => (s.action === 'monitor' ? t('monDaysS', { n: s.due || 0 }) : s.due ? t('days', { n: s.due }) : '');
  /** 案件頁的步驟列：完成的寫完成日和誰做的；目前這步寫期限和處理人（逾期標紅）；之後的寫期限天數和預計處理人 */
  function stepBar(c, log, doneN, plan) {
    const open = c.status === 'open';
    const members = c.members.filter((m) => m.status !== 'removed').length;
    const doneLog = (no) => log.filter((x) => x.step === no && ['create', 'approve', 'submit', 'close', 'resubmit', 'dispose', 'ap_fix'].includes(x.act));
    // 處置分支：還沒轉處置時只顯示主線；轉處置後顯示主線＋分支
    const inBr = c.snap.steps.some((s) => s.branch && s.no <= c.step) || c.result === 'disposed';
    const list = c.snap.steps.filter((s) => !s.branch || inBr);
    const late = open && c.due && c.due < Date.now();
    return stepCards(list, (s) => {
      const ls = doneLog(s.no), last = ls[ls.length - 1];
      if (!open || s.no < c.step) {
        if (!last) return { cls: 'skip', k: t('sbSkip'), who: '' };
        return { cls: 'done', k: `${last.act === 'ap_fix' ? apT('done') : t('sbDone')} · ${fmtDue(last.at)}`, who: [...new Set(ls.map((l) => uName(l.by)))].join('、') };
      }
      if (s.no === c.step) {
        const who = (c.assignees || []).map((a) => uName(a.email) + (a.actingFor ? `（${t('actingFor', { who: uName(a.actingFor) })}）` : ''));
        const prog = ['reply', 'monitor'].includes(s.action) && members > 1 ? `（${t('mDone', { a: doneN, b: members })}）` : '';
        const due = s.action === 'monitor' && c.monitor && c.monitor.endAt ? t('endsOn', { d: fmtD(c.monitor.endAt) }) : c.due ? t('dueOn', { d: fmtDue(c.due, s.action) }) : '';
        return { cls: late ? 'now late' : 'now', k: `${DB().apLive(c) ? apT(c.ap.st) + (late ? ` · ${t('sbLate')}` : '') : late ? t('sbLate') : t('sbNow')}${due ? ' · ' + due : ''}`, who: [...new Set(who)].join('、') + prog };
      }
      const p = (plan || {})[s.no] || [];
      return { cls: s.no === c.step + 1 ? 'next' : 'later', k: `${s.no === c.step + 1 ? t('sbNext') : t('sbLater')}${stepDays(s) ? ' · ' + stepDays(s) : ''}`, who: [...new Set(p.map(uName))].join('、') || rulePlain(s.assignee) };
    }, t('sbBrL'));
  }
  function rulePlain(r) {
    r = String(r || '');
    if (r.startsWith('unit:')) return L(CF.conf.units[r.slice(5)]) || r.slice(5);
    return t('rule_' + r);
  }
  function logList(log) {
    if (!log.length) return '<div class="soft small">—</div>';
    return `<div class="logl">${[...log].reverse().map((l) => `<div class="li"><div class="t2">${esc(fmtDT(l.at))} · ${esc(t('stepNo'))} ${l.step}</div>
      <div><b>${esc(t('act_' + l.act))}</b> · ${esc(uName(l.by))}${l.actingFor ? `（${esc(t('actingFor', { who: uName(l.actingFor) }))}）` : ''}${l.reasonName ? `：［${esc(L(l.reasonName))}］` : ''}${l.note ? `${l.reasonName ? '' : '：'}${esc(l.note)}` : ''}</div></div>`).join('')}</div>`;
  }
  /** 退回原因（12/16）：只在這一步是被退回來的時候顯示；紀錄裡的「→ 2：」是給處理紀錄看的，這裡拿掉 */
  function retBanner(c, lr) {
    if (!lr) return '';
    const m = String(lr.note || '').match(/^→\s*(\d+)[:：]\s*([\s\S]*)$/);
    const to = lr.act === 'correction' ? 1 : m ? Number(m[1]) : 0;
    if (to !== c.step || (c.stepAt && lr.at < c.stepAt - 5000)) return '';
    const why = lr.reasonName ? `${L(lr.reasonName)} · Remark${COL()}` : '';
    return `<div class="banner warn"><b>${esc(t('returnedNote'))}</b>${esc(why)}${esc(m ? m[2] : lr.note || '')}<span class="sub" style="margin:0"> · ${esc(uName(lr.by))}${lr.n ? ' · ' + esc(t('retNth', { n: lr.n })) : ''}</span></div>`;
  }
  /** 這一步實際要填的欄位組：條件欄位（showIf）對所有成員都不成立的組不算（12/16） */
  function liveGroups(c, step) {
    const ms = c.members.filter((m) => m.status !== 'removed');
    return (step.groups || []).filter((g) => CF.fields[g] && CF.fields[g].fields.some((f) => !f.showIf || (f.showIf.g && f.showIf.g !== g ? ms.some((m) => hitIn(f, (((c.fields.m || {})[m.id] || {})[f.showIf.g] || {})[f.showIf.key])) : true)));
  }
  /** 要填欄位的步驟：最上面只說要填什麼，點一下跳到填寫區 */
  function guideBox(c, step, lastReturn) {
    const gs = liveGroups(c, step).map((g) => L(CF.fields[g].name));
    const rn = ((c.retN || {})[c.step]) || 0;
    return `<section class="box yourstep"><h2>${c.step}. ${esc(L(step.name))}${rn ? ` <span class="pill ${rn >= 2 ? 'late' : 'warn'}">${esc(t('retN', { n: rn }))}</span>` : ''}</h2>
      ${retBanner(c, lastReturn)}
      <div class="row"><span><b>Action${COL()}</b>${esc(t('fillBelow', { g: gs.join('、'), btn: t(['review', 'check'].includes(step.action) ? 'approve' : 'submit') }))}</span><span class="spacer"></span><button class="btn primary" type="button" id="goFill">${esc(t('goFill'))}</button></div></section>`;
  }
  /** 處理區（12/15 改）：左邊藍框往下一站（常用），右邊紅框退回或其他結果；各有自己的 Remark */
  function yourStep(c, step, lastReturn, atBottom) {
    const nm = (n) => { const x = c.snap.steps.find((y) => y.no === n); return x ? `${n}. ${L(x.name)}` : ''; };
    const next = c.snap.steps.find((x) => x.no === c.step + 1 && !!x.branch === !!step.branch);
    const ppLeft = step.action === 'reply' && !step.postpone ? (c.snap.postponeDays || 0) - (((c.postponed || {})[c.step]) || 0) : 0;
    // 每站延期設定（12/18）：剩幾次、每次幾天、原因選項
    const ppc = step.action === 'reply' && step.postpone && step.postpone.on ? step.postpone : null;
    const ppLeftN = ppc ? ppc.max - (((c.ppN || {})[c.step]) || 0) : 0;
    const ppBlocked = ppc && ppc.noOnReturn && c.retFlag === c.step;
    const ppOpts = ppc ? ((ppc.reasons && ppc.reasons.length ? ppc.reasons : DB().PP_DEFAULT).filter((o) => !o.off)) : [];
    const pp2 = ppc && ppLeftN > 0 && !ppBlocked ? `<details class="pp"><summary>${esc(t('ppAsk'))}</summary><div class="row"><span class="sub" style="margin:0">${esc(t('ppLeftN', { n: ppLeftN, d: ppc.days }))}</span><select id="ppReason" class="in" style="width:auto"><option value="">${esc(t('ppPick'))}</option>${ppOpts.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select><button class="btn" type="button" data-a="postpone">${esc(t('postponeBtnD', { d: ppc.days }))}</button></div></details>` : '';
    // 延期收在「需要延期？」裡，平常不佔位置
    const pp = ppLeft > 0 ? `<details class="pp"><summary>${esc(t('ppAsk'))}</summary><div class="row"><span class="sub" style="margin:0">${esc(t('ppLeft', { n: ppLeft }))}</span><label class="tg">${esc(t('ppDays'))} <input class="in num" type="number" min="1" max="${ppLeft}" id="ppDays" value="1" style="width:64px"></label><select id="ppReason" title="${esc(t('ppReason'))}"><option value="leave">${esc(t('pp_leave'))}</option><option value="other">${esc(t('pp_other'))}</option></select><button class="btn" type="button" data-a="postpone">${esc(t('postponeBtn'))}</button></div></details>` : '';
    const save = `<button class="btn" type="button" data-a="save">${esc(t('saveDraft'))}</button>`;
    // 往下走的結果選項（12/18）：純分類，有設才出現
    const fos = ['reply', 'review', 'check', 'monitor'].includes(step.action) && c.step !== 1 ? (step.fwdOpts || []).filter((o) => !o.off) : [];
    const fwdSel = fos.length ? `<label class="fl2"><span>${esc(t('fwdOptL'))} <b class="req">*</b></span><select id="fwdOpt" class="in"><option value="">${esc(t('rrPick'))}</option>${fos.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label>` : '';
    let fwdT = '', fwdB = '';
    if (c.step === 1) { fwdT = t('fwdTo', { to: nm(c.returnedFrom || 2) }); fwdB = `<button class="btn primary" type="button" data-a="resubmit">${esc(t('resubmit'))}</button>`; }
    else if (['reply', 'monitor'].includes(step.action)) { fwdT = next ? t('fwdTo', { to: nm(next.no) }) : t('submit'); fwdB = save + `<button class="btn primary" type="button" data-a="submit">${esc(t('submit'))}</button>`; }
    else if (['review', 'check'].includes(step.action)) { fwdT = next ? t('fwdApprove', { to: nm(next.no) }) : t('approve'); fwdB = ((step.groups || []).length ? save : '') + `<button class="btn primary" type="button" data-a="approve">${esc(t('approve'))}</button>`; }
    else if (step.action === 'close' && step.branch) { fwdT = t('closeDisp'); fwdB = `<button class="btn primary" type="button" data-a="close">${esc(t('closeDisp'))}</button>`; }
    else if (step.action === 'close' && (c.snap.steps.some((x) => x.branch) || step.closeOpts)) {   // 有處置分支或結案選項（12/18）：主線結案只有「已改善」，達標才能按
      const co = DB().closeOptsOf(c.snap, step);
      if (co.improved.on) {
        fwdT = `${t('fwdClose')}${COL()}${LB('res_improved')}`;
        fwdB = `${c._monOk === false ? `<div class="sub" style="margin:0">${esc(t('closeNeedOk'))}</div>` : ''}<input type="hidden" id="res" value="improved"><button class="btn primary" type="button" data-a="close" ${c._monOk === false ? 'disabled' : ''}>${esc(L(co.improved))}</button>`;
      } else { fwdT = t('fwdClose'); fwdB = `<span class="sub" style="margin:0">${esc(t('closeNoImproved'))}</span>`; }
    }
    else if (step.action === 'close') { fwdT = t('fwdClose'); fwdB = `<select id="res"><option value="improved">${esc(LB('res_improved'))}</option><option value="not_improved">${esc(LB('res_not_improved'))}</option></select><button class="btn primary" type="button" data-a="close">${esc(t('closeBtn'))}</button>`; }
    // 右邊：退回，以及結案步驟的延長觀察、轉處置
    const rets = step.returnTo || [];
    const rrOpts = (step.retReasons || []).filter((o) => !o.off);
    // 紅框（退回）：標題就是退回到哪一步，下面說明原因、按退回；可退回的步驟不只一個時，標題旁邊選
    const backBox = rets.length ? `<div class="ap back"><div class="ap-h">${rets.length === 1 ? `${esc(t('backTo', { to: nm(rets[0]) }))}<input type="hidden" id="retTo" value="${rets[0]}">`
        : `${esc(t('returnBtn'))} → <select id="retTo" class="in" style="width:auto">${rets.map((n) => `<option value="${n}">${esc(nm(n))}</option>`).join('')}</select>`}</div>
      ${rrOpts.length ? `<label class="fl2"><span>${esc(t('rrLabel'))} <b class="req">*</b></span><select id="retReason" class="in"><option value="">${esc(t('rrPick'))}</option>${rrOpts.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label>` : ''}
      <textarea id="retNote" rows="2" placeholder="${esc(t(rrOpts.length ? 'rrNotePh' : 'retNotePh'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn back-btn" type="button" data-a="return">${esc(t('returnBtn'))}</button></div></div>` : '';
    const back = [];
    const co2 = step.action === 'close' && !step.branch ? DB().closeOptsOf(c.snap, step) : null;
    if (co2 && co2.extend.on && c.monitor && co2.extend.days) back.push(`<div class="oth"><b>${esc(L(co2.extend))}</b><div class="row"><span class="sub" style="margin:0">${esc(t('extDaysFixed', { n: co2.extend.days }))}</span>${c.monitor.items.some((it) => it.type === 'score') ? `<label class="tg">${esc(t('addTimes'))} <input class="in num" type="number" min="0" id="extAdd" value="0" style="width:56px"> ${esc(t('addTimesU'))}</label>` : ''}<span class="spacer"></span><button class="btn" type="button" data-a="extend">${esc(L(co2.extend))}</button></div></div>`);
    else if (co2 && co2.extend.on && c.monitor) back.push(`<div class="oth"><b>${esc(L(co2.extend))}</b><div class="row">${c.monitor.items.some((it) => it.type === 'score') ? `<label class="tg">${esc(t('addTimes'))} <input class="in num" type="number" min="0" id="extAdd" value="0" style="width:56px"> ${esc(t('addTimesU'))}</label>` : ''}<label class="tg">${esc(t('extUntil'))} <input class="in" type="date" id="extDate" style="width:auto"></label><span class="spacer"></span><button class="btn" type="button" data-a="extend">${esc(t('fl_ext'))}</button></div></div>`);
    if (step.action === 'monitor' && c.monitor && c.step !== 1 && !(DB().monAuto(c.monitor) && !DB().preview)) {   // 12/21：系統帶入的路線改由 RRTP 離職標記自動送出
      const nfo = ((step.noFill && step.noFill.length ? step.noFill : DB().NOFILL_DEFAULT)).filter((o) => !o.off);
      back.push(`<div class="oth"><b>${esc(t('noFillT'))}</b><div class="sub" style="margin:0">${esc(t('noFillHint'))}</div><div class="row"><select id="nfReason" class="in" style="width:auto"><option value="">${esc(t('rrPick'))}</option>${nfo.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select><span class="spacer"></span><button class="btn danger" type="button" data-a="nofill">${esc(t('noFillBtn'))}</button></div></div>`);
    }
    if (co2 && co2.dispose.on) back.push(`<div class="oth"><b>${esc(L(co2.dispose))}</b><div class="row"><span class="sub" style="margin:0">${esc(t('dispHint'))}</span><span class="spacer"></span><button class="btn danger" type="button" data-a="dispose">${esc(L(co2.dispose))}</button></div></div>`);
    if (co2 && co2.cancel.on) back.push(`<div class="oth"><b>${esc(L(co2.cancel))}</b><div class="row"><select id="termReason2" class="in" style="width:auto"><option value="">${esc(t('termReason'))}</option>${DB().termReasons(CF.conf).filter((o) => !o.off).map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select><span class="spacer"></span><button class="btn danger" type="button" data-a="cancel">${esc(L(co2.cancel))}</button></div></div>`);
    const rn = ((c.retN || {})[c.step]) || 0;
    return `<section class="box yourstep" id="actBox"><h2>${atBottom ? 'Action' : `${c.step}. ${esc(L(step.name))}`}${rn ? ` <span class="pill ${rn >= 2 ? 'late' : 'warn'}">${esc(t('retN', { n: rn }))}</span>` : ''}</h2>
      ${c.step === 1 ? retBanner(c, lastReturn) : ''}
      ${step.action === 'monitor' && !c.monitor ? `<div class="sub">${esc(t('monitorSoon'))}</div>` : ''}
      <div class="apwrap n${1 + (backBox ? 1 : 0) + (back.length ? 1 : 0)}">
        <div class="ap fwd"><div class="ap-h">${esc(fwdT)}</div>${fwdSel}<textarea id="actNote" rows="2" placeholder="${esc(t('actNotePh'))}"></textarea>
          <div class="row">${pp}${pp2}<span class="spacer"></span>${fwdB}</div></div>
        ${backBox || back.length ? `${backBox}${back.length ? `<div class="ap other"><div class="ap-h">${esc(t('backTitleClose'))}</div><textarea id="othNote" rows="1" placeholder="${esc(t('actNotePh'))}"></textarea>${back.join('')}</div>` : ''}` : ''}
      </div>
      <div id="aerr" class="small err-text"></div></section>`;
  }
  /** 右欄「動作」：要求更正、改派、撤銷（原型 Actions） */
  /** 右欄「其他動作」（12/15 改）：平常只列動作，點了哪一個才展開原因欄和確認按鈕 */
  function sideActions(c, step) {
    const acts = [];
    if (c.step !== 1 && !c.snap.noCorrection && !DB().apLive(c) && (myAssigned(c) || me.isAdmin)) acts.push(['correction', t('correction'), t('correctionHint'), '']);
    if (me.isAdmin) acts.push(['reassign', t('reassign'), t('reassignHint'), '']);
    const tw = DB().termWhoOf(CF.conf);
    if (c.status === 'open' && (me.isAdmin || (tw.initiator && c.initiator === me.email) || (tw.units || []).includes(me.unit))) acts.push(['cancel', t('cancelCase'), t('cancelHint'), 'danger']);
    if (!acts.length) return '';
    const people = Object.entries(CF.users).filter(([, u]) => u.active).map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}</option>`).join('');
    return `<section class="box"><h2>${esc(t('actions'))}</h2><div class="acts">${acts.map(([k, n, h, cls]) => `<button class="act ${cls}" type="button" data-side="${k}">${esc(n)}<div>${esc(h)}</div></button>`).join('')}</div>
      <div id="sideForm" class="sideform" hidden>
        <div class="row" data-sfor="reassign" hidden><label class="tg">${esc(t('reassignTo'))} <select id="rsTo">${people}</select></label></div>
        <div class="row" data-sfor="cancel" hidden><label class="fl2"><span>${esc(t('termReason'))} <b class="req">*</b></span><select id="termReason" class="in"><option value="">${esc(t('rrPick'))}</option>${DB().termReasons(CF.conf).filter((o) => !o.off).map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label></div>
        <textarea id="sideNote" rows="2" placeholder="${esc(t('reasonReq'))}"></textarea>
        <div class="row"><button class="btn sm" type="button" id="sideCancel">${esc(t('cancel'))}</button><span class="spacer"></span>
          ${acts.map(([k, n, , cls]) => `<button class="btn sm ${cls === 'danger' ? 'danger' : 'primary'}" type="button" data-a="${k}" data-sfor="${k}" hidden>${esc(t('confirmX', { x: n }))}</button>`).join('')}</div>
      </div><div id="aerr2" class="small err-text"></div></section>`;
  }
  const myAssigned = (c) => (c.assignees || []).some((a) => a.email === me.email);
  function collectVals(main) {
    const vals = { case: {}, m: {} };
    $$('[name*="|"]', main).forEach((el) => {
      const [mid, g, k] = el.name.split('|');
      const box = mid === 'case' ? vals.case : (vals.m[mid] = vals.m[mid] || {});
      if (el.type === 'checkbox') { const o = (box[g] = box[g] || {}); if (!Array.isArray(o[k])) o[k] = []; if (el.checked) o[k].push(el.value); return; }   // 下拉複選
      (box[g] = box[g] || {})[k] = el.value;
    });
    return vals;
  }
  function bindCaseActions(main, c, step) {
    $$('[data-a]', main).forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.a, note = ((b.closest('.sidecol') ? $('#sideNote', main) : b.closest('.ap.back') ? $('#retNote', main) : b.closest('.ap.other') ? $('#othNote', main) : $('#actNote', main)) || {}).value || '';
      const err = (m) => { const e = b.closest('.sidecol') ? $('#aerr2', main) : $('#aerr', main); if (e) e.textContent = m; else toast(m); };
      if (a === 'cancel' && !confirm(t('cancelAsk', { id: c.id }))) return;
      if (a === 'dispose' && !confirm(t('disposeAsk'))) return;
      $$('[data-a]', main).forEach((x) => { x.disabled = true; });
      try {
        const hasFields = $$('[name*="|"]', main).length > 0;
        // 會重新載入頁面的動作，先把已填的內容存成草稿，避免消失（12/16：申請延期、退回、要求更正）
        if (hasFields && ['save', 'submit', 'approve', 'resubmit', 'postpone', 'return', 'correction'].includes(a)) await api('c_save', { id: c.id, vals: collectVals(main) });
        if (a === 'save') { toast(t('saved')); viewCase(c.id); return; }
        const p = { id: c.id, act: a, note };
        if (a === 'return') { p.to = $('#retTo', main).value; if ($('#retReason', main)) p.reason = $('#retReason', main).value; }
        if (a === 'close' && $('#res', main)) p.result = $('#res', main).value;
        if (a === 'extend') { p.date = $('#extDate', main).value; if ($('#extAdd', main)) p.addTimes = Number($('#extAdd', main).value) || 0; }
        if (a === 'reassign') p.to = $('#rsTo', main).value;
        if (a === 'nofill') p.reason = $('#nfReason', main).value;
        if (a === 'cancel') { const tr = b.closest('.ap.other') ? $('#termReason2', main) : $('#termReason', main); if (tr) p.reason = tr.value; }
        if (['approve', 'submit'].includes(a) && $('#fwdOpt', main)) p.outcome = $('#fwdOpt', main).value;
        if (a === 'postpone') { p.days = $('#ppDays', main) ? Number($('#ppDays', main).value) || 0 : 0; p.reason = $('#ppReason', main).value; }
        const r = await api('c_act', p);
        if (a === 'submit') toast(r.advanced ? t('advanced') : t('submittedPart'));
        viewCase(c.id);
      } catch (e) { err(e.message); $$('[data-a]', main).forEach((x) => { x.disabled = false; }); }
    }));
  }

  // ───────── 公告（Spec 5；原型 Announcement / AnnouncementAdmin / AnnouncementEditor）─────────
  const filled = (v) => v != null && String(v).trim() !== '';
  const LIB = { purify: 'https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js', tuiJs: 'https://uicdn.toast.com/editor/latest/toastui-editor-all.min.js', tuiCss: 'https://uicdn.toast.com/editor/latest/toastui-editor.min.css' };
  const libLoaded = {};
  function loadScript(src) {
    if (!libLoaded[src]) libLoaded[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(U('套件載入失敗：', 'Failed to load: ') + src)); document.head.appendChild(s); });
    return libLoaded[src];
  }
  function loadCss(href) { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); } }
  const needPurify = () => loadScript(LIB.purify);
  const needEditor = () => { loadCss(LIB.tuiCss); return Promise.all([needPurify(), loadScript(LIB.tuiJs)]); };
  const KEY_TITLES = ['key point', 'key points', '重點'];
  // 也接受寫成一段文字的「Key point: ……」或「重點：……」（講師常從 SeaTalk 直接貼過來，前面可能有符號）
  const KEY_INLINE = /^[^A-Za-z\u4e00-\u9fff]*(key\s*points?|重點)\s*[:：]\s*/i;
  const inlineKey = (box) => [...box.querySelectorAll('p')].find((p) => KEY_INLINE.test(p.textContent.trim()));
  const annUrl = (id) => location.origin + location.pathname + '#/ann/' + id;
  const authQ = (sep) => `${sep}authuser=${encodeURIComponent(me.email)}`;
  /** 貼上的 Drive 連結 → 附件：簡報（含起始頁 #slide=id.xxx）或一般檔案 */
  function parseDrive(url) {
    url = String(url || '').trim();
    let m = url.match(/docs\.google\.com\/presentation\/d\/([A-Za-z0-9_-]{10,})/);
    if (m) { const sl = url.match(/#slide=(id\.[A-Za-z0-9_-]+)/); return { kind: 'slides', fileId: m[1], slide: sl ? sl[1] : '' }; }
    m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([A-Za-z0-9_-]{10,})/) || url.match(/docs\.google\.com\/(?:document|spreadsheets)\/d\/([A-Za-z0-9_-]{10,})/);
    return m ? { kind: 'file', fileId: m[1], slide: '' } : null;
  }
  /** 公告內文：過濾 HTML → Key point 框（標題到下一個標題）→ 附件嵌入（過濾之後才由程式產生 iframe） */
  function annBodyHtml(html, atts) {
    const box = document.createElement('div');
    box.innerHTML = window.DOMPurify ? window.DOMPurify.sanitize(html || '') : esc(html || '');
    [...box.querySelectorAll('h1,h2,h3,h4')].forEach((h, i) => {
      h.id = 'sec' + i;
      if (!KEY_TITLES.includes(h.textContent.trim().toLowerCase())) return;
      const k = document.createElement('div'); k.className = 'keypt'; k.id = 'keypt';
      const b = document.createElement('b'); b.textContent = h.textContent.trim(); k.appendChild(b);
      let n = h.nextElementSibling;
      while (n && !/^H[1-6]$/.test(n.tagName)) { const mv = n; n = n.nextElementSibling; k.appendChild(mv); }
      h.replaceWith(k);
    });
    if (!box.querySelector('#keypt')) {
      const p = inlineKey(box);
      if (p) {
        const k = document.createElement('div'); k.className = 'keypt'; k.id = 'keypt';
        const b = document.createElement('b'); b.textContent = (p.textContent.trim().match(KEY_INLINE) || [])[1] || 'Key point';
        // 拿掉段落開頭的符號和「Key point:」字樣（可能被包在 <strong> 裡）
        const html2 = p.innerHTML.replace(/^\s*(<[^>]+>)*[^A-Za-z\u4e00-\u9fff<]*(<[^>]+>)*\s*(key\s*points?|重點)\s*[:：]?\s*(<\/[^>]+>)*\s*[:：]?\s*/i, '');
        const body = document.createElement('p'); body.innerHTML = html2;
        k.append(b, body); p.replaceWith(k);
      }
    }
    box.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
    const embeds = (atts || []).map((t2) => {
      const view = `https://drive.google.com/file/d/${encodeURIComponent(t2.fileId)}/view${authQ('?')}`;
      const frame = t2.kind === 'slides'
        ? `<div class="slide-wrap"><iframe src="https://docs.google.com/presentation/d/${encodeURIComponent(t2.fileId)}/embed?start=false&loop=false&rm=minimal${t2.slide ? '&slide=' + encodeURIComponent(t2.slide) : ''}${authQ('&')}" loading="lazy"></iframe><div class="slide-lock"></div></div>`
        : `<div class="file-wrap"><iframe src="https://drive.google.com/file/d/${encodeURIComponent(t2.fileId)}/preview${authQ('?')}" loading="lazy"></iframe></div>`;
      return `<figure class="att">${frame}<figcaption>${t2.caption ? esc(t2.caption) + ' · ' : ''}<a href="${view}" target="_blank" rel="noopener">${esc(U('在 Drive 開啟', 'Open in Drive'))}</a></figcaption></figure>`;
    }).join('');
    return box.innerHTML + embeds;
  }
  /** SeaTalk 文字：標題 + Key point + 連結 */
  function keyPointText(html) {
    const box = document.createElement('div'); box.innerHTML = window.DOMPurify ? window.DOMPurify.sanitize(html || '') : '';
    const h = [...box.querySelectorAll('h1,h2,h3,h4')].find((x) => KEY_TITLES.includes(x.textContent.trim().toLowerCase()));
    if (!h) { const p = inlineKey(box); return p ? p.textContent.trim().replace(KEY_INLINE, '') : ''; }
    const out = []; let n = h.nextElementSibling;
    while (n && !/^H[1-6]$/.test(n.tagName)) { out.push(n.tagName === 'UL' || n.tagName === 'OL' ? [...n.querySelectorAll(':scope > li')].map((li) => '- ' + li.textContent.trim()).join('\n') : n.textContent.trim()); n = n.nextElementSibling; }
    return out.filter(Boolean).join('\n');
  }
  const natureName = (n) => (n === 'reminder' ? U('提醒', 'Reminder') : U('新知識', 'New knowledge'));
  const annTitle = (a, l) => { const tt = (a.cur || a.draft || a).title || {}; return (l === 'en' ? tt.en || tt.zh : tt.zh || tt.en) || '—'; };
  const pickLang = (langs) => (langs.includes(lang) ? lang : langs[0] || 'zh');
  /** 專員對這則公告的狀態 */
  function myAnnState(a, mine) {
    const x = (mine.items || {})[a.id] || {};
    if (x.passedMajor && x.passedMajor >= a.major) return 'done';
    if (x.passedMajor && x.passedMajor < a.major) return 'reack';
    return x.open ? 'opened' : 'new';
  }
  const stName = { done: U('已確認', 'Acknowledged'), reack: U('改版了，需重新確認', 'Updated, re-acknowledge'), opened: U('已打開，未通過', 'Opened, not passed'), new: U('待確認', 'To acknowledge') };

  async function viewAnnList() {
    const main = shell('ann', spinBox());
    let d; try { d = await api('a_list'); } catch (e) { showError(e, main); return; }
    const anns = d.anns.sort((a, b) => (b.publishedAt || b.updatedAt || 0) - (a.publishedAt || a.updatedAt || 0));
    if (!me.internal) {
      // 專員：自己要確認的公告，未完成的排前面
      const rows = anns.map((a) => ({ a, st: myAnnState(a, d.mine) })).sort((x, y) => (x.st === 'done') - (y.st === 'done'));
      main.innerHTML = `<div class="pagehead"><div><h1>${esc(U('公告', 'Announcements'))}</h1><p class="lead">${esc(U('讀完並答對確認題，才算讀過。', 'An announcement counts as read once you answer its questions correctly.'))}</p></div></div>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(U('公告', 'Announcement'))}</th><th style="width:14%">${esc(U('性質', 'Type'))}</th><th style="width:12%">${esc(U('確認期限', 'Due'))}</th><th style="width:20%">${esc(U('狀態', 'Status'))}</th></tr></thead><tbody>
        ${rows.map(({ a, st }) => `<tr class="click" data-ann="${esc(a.id)}"><td><div class="ttl">${esc(annTitle(a, lang))}</div><div class="sub">${esc(a.id)} · v${esc(a.ver)}</div></td><td>${esc(natureName(a.nature))}</td><td>${esc(a.due || '—')}</td>
          <td><span class="pill ${st === 'done' ? 'done' : st === 'reack' || (a.due && st !== 'done' && new Date(a.due + 'T23:59:59') < new Date()) ? 'late' : 'mine'}">${esc(stName[st])}</span></td></tr>`).join('') || `<tr><td colspan="4" class="soft">${esc(U('目前沒有公告', 'No announcements'))}</td></tr>`}</tbody></table></div>`;
    } else {
      const stPill = (a) => (a.status === 'draft' ? `<span class="pill">${esc(U('草稿', 'Draft'))}</span>` : a.status === 'archived' ? `<span class="pill">${esc(U('已下架', 'Unpublished'))}</span>` : `<span class="pill done">${esc(U('已發布', 'Published'))}</span>${a.hasDraft ? ` <span class="pill warn">${esc(U('有未發布的修改', 'Unpublished edits'))}</span>` : ''}`);
      main.innerHTML = `<div class="pagehead"><div><h1>${esc(U('公告', 'Announcements'))}</h1><p class="lead">${esc(U('專員讀完並答對確認題才算讀過。點進公告可以看每個人的閱讀狀況。', 'An agent counts as read only after answering correctly. Open an announcement to see read status.'))}</p></div><a class="btn primary" href="#/ann-edit/new">${esc(U('新增公告', 'New announcement'))}</a></div>
        <div class="tbox"><table class="t"><thead><tr><th style="width:36%">${esc(U('公告', 'Announcement'))}</th><th style="width:12%">${esc(U('性質', 'Type'))}</th><th style="width:14%">L2</th><th style="width:10%">${esc(U('對象', 'Audience'))}</th><th style="width:10%">${esc(U('確認期限', 'Due'))}</th><th>${esc(U('狀態', 'Status'))}</th></tr></thead><tbody>
        ${anns.map((a) => `<tr class="click" data-ann="${esc(a.id)}"><td><div class="ttl">${esc(annTitle(a, lang))}</div><div class="sub">${esc(a.id)}${a.ver ? ' · v' + esc(a.ver) : ''} · ${esc(uName(a.publisher))}</div></td><td>${esc(natureName(a.nature))}</td><td>${(a.l2 || []).map(esc).join('、') || '—'}</td>
          <td>${a.targets.length ? esc(U(`${a.targets.length} 人`, `${a.targets.length} people`)) : '—'}</td><td>${esc(a.due || '—')}</td><td>${stPill(a)}</td></tr>`).join('') || `<tr><td colspan="6" class="soft">${esc(U('還沒有公告', 'No announcements yet'))}</td></tr>`}</tbody></table></div>`;
    }
    $$('[data-ann]', main).forEach((tr) => tr.addEventListener('click', () => { const a = anns.find((x) => x.id === tr.dataset.ann); location.hash = (a.status === 'draft' ? '#/ann-edit/' : '#/ann/') + a.id; }));
  }

  // 選項順序隨機（同一個人看同一題順序固定，重新整理也一樣）
  function shuffleIdx(n, seed) { const idx = [...Array(n).keys()]; let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0; for (let i = n - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx; }

  async function viewAnn(id, opt) {
    const main = shell('ann', spinBox());
    let d; try { await needPurify(); d = await api('a_get', { id }); } catch (e) { showError(e, main); return; }
    const a = d.a;
    if (!a.cur) { location.hash = '#/ann-edit/' + id; return; }
    const isTarget = (a.targets || []).includes(me.email);
    if (isTarget && a.status === 'published') api('a_open', { id }).catch(() => {});
    let L2 = pickLang(a.cur.langs);
    const read = d.read || {};
    const passed = read.passedMajor && read.passedMajor >= a.major;
    const tab = (opt && opt.tab) || 'content';
    const draw = () => {
      const c = a.cur;
      const qs = c.qs[L2] || [];
      const tags = (a.l2 || []).map((x) => `<span class="pill mine">${esc(tagName(x))}</span>`).join('');
      const vers = (a.versions || []);
      const head = `<div><a href="#/ann" class="small">${esc(U('返回公告', 'All announcements'))}</a></div>
        <div class="annhead"><div class="pills"><span class="pill">${esc(natureName(a.nature))}</span>${tags}${a.status === 'archived' ? `<span class="pill late">${esc(U('已下架', 'Unpublished'))}</span>` : ''}</div>
          <div class="sub" style="margin:0">${esc(a.id)} · v${esc(a.ver)} · ${esc(U('發布', 'Published'))} ${esc(fmtD(a.publishedAt))}${a.effective ? ` · ${esc(U('生效', 'Effective'))} ${esc(a.effective)}` : ''}${a.due ? ` · ${esc(U('確認期限', 'Acknowledge by'))} ${esc(a.due)}` : ''}</div></div>`;
      const langBtns = c.langs.length > 1 ? `<div class="seg">${c.langs.map((l) => `<button type="button" data-al="${l}" class="${L2 === l ? 'on' : ''}">${l === 'zh' ? '中文' : 'English'}</button>`).join('')}</div>` : '';
      const adminBar = me.internal ? `<div class="utabs" id="atabs"><button type="button" data-at="content" class="${tab === 'content' ? 'on' : ''}">${esc(U('內容', 'Content'))}</button><button type="button" data-at="stats" class="${tab === 'stats' ? 'on' : ''}">${esc(U('閱讀狀況', 'Read status'))}</button>
        <span class="spacer"></span><a class="btn sm" href="#/ann-edit/${esc(a.id)}">${esc(U('修改（建立新版本）', 'Edit (new version)'))}</a>${a.status === 'published' ? `<button class="btn sm ghost danger" type="button" id="unpub">${esc(U('下架', 'Unpublish'))}</button>` : ''}</div>` : '';
      if (tab === 'stats' && me.internal) { main.innerHTML = head + adminBar + `<div id="stats">${spinBox()}</div>`; bindTop(); annStats(a, $('#stats', main)); return; }
      const changed = vers.length > 1 && c.changeNote ? `<div class="changes"><b>${esc(U(`v${vers[vers.length - 2].v} 之後的修改`, `Changes from v${vers[vers.length - 2].v}`))}</b>${c.type === 'major' ? ` <span class="pill late">${esc(U('需要重新確認', 'Re-acknowledge required'))}</span>` : ''}<div>${esc(c.changeNote)}</div></div>` : '';
      const seed = me.email + a.id + a.major;
      const quiz = !qs.length ? '' : passed ? `<section class="box quiz"><div class="banner ok">${esc(U(`已確認（v${read.passedV}）。你的作答和時間已記錄。`, `Acknowledged (v${read.passedV}). Your answers and time are recorded.`))}</div></section>`
        : !isTarget && !me.internal ? '' : `<section class="box quiz"><div class="row"><h2>${esc(U('確認理解', 'Check your understanding'))}</h2><span class="spacer"></span><span class="sub" style="margin:0">${esc(U(`全部答對才算讀過 · 第 ${((read.attempts || []).filter((x) => x.major === a.major).length) + 1} 次作答`, `Answer all correctly to acknowledge · Attempt ${((read.attempts || []).filter((x) => x.major === a.major).length) + 1}`))}</span></div>
          ${!isTarget ? `<div class="sub" style="margin:0">${esc(U('你不在發送對象裡，這裡只能預覽題目。', 'You are not in the audience; preview only.'))}</div>` : ''}
          ${qs.map((q, qi) => `<fieldset class="qf" data-q="${qi}"><legend>${qi + 1}. ${esc(q.text)}</legend>${shuffleIdx(q.opts.length, seed + qi).filter((oi) => filled(q.opts[oi])).map((oi) => `<label class="opt"><input type="radio" name="q${qi}" value="${oi}"> <span>${esc(q.opts[oi])}</span></label>`).join('')}<div class="qwrong" hidden>${esc(U('答錯了，請重讀上面標示的段落再作答。', 'Not correct. Re-read the highlighted part above and try again.'))}</div></fieldset>`).join('')}
          ${isTarget && a.status === 'published' ? `<div class="row"><span id="qerr" class="small err-text"></span><span class="spacer"></span><button class="btn primary" type="button" id="qgo">${esc(U('送出答案', 'Submit answers'))}</button></div>` : ''}</section>`;
      const hist = vers.length > 1 ? `<details class="box vhist"><summary>${esc(U('版本紀錄', 'Version history'))}（${vers.length}）</summary>${[...vers].reverse().map((v) => `<div class="vrow"><b>v${esc(v.v)}</b> · ${esc(fmtDT(v.at))} · ${esc(uName(v.by))} · ${esc(v.type === 'minor' ? U('小修正', 'Minor fix') : U('實質修改', 'Material change'))}${v.note ? `<div class="sub" style="margin:0">${esc(v.note)}</div>` : ''}${v.v !== a.ver ? ` <button type="button" class="btn sm ghost" data-oldv="${esc(v.v)}">${esc(U('查看這版', 'View'))}</button>` : ''}</div>`).join('')}<div id="oldv"></div></details>` : '';
      main.innerHTML = head + adminBar + `<div class="annwrap"><article class="box annbody"><div class="row"><h1 class="anntitle">${esc(c.title[L2] || c.title.zh || c.title.en)}</h1><span class="spacer"></span>${langBtns}</div>${changed}<div class="annhtml" id="annhtml">${annBodyHtml(c.html[L2], c.atts)}</div></article>${quiz}${hist}</div>`;
      bindTop();
      $$('[data-al]', main).forEach((b) => { b.onclick = () => { L2 = b.dataset.al; draw(); }; });
      $$('[data-oldv]', main).forEach((b) => { b.onclick = async () => { const v = await api('a_version', { id, v: b.dataset.oldv }); const l = pickLang(v.langs); $('#oldv', main).innerHTML = `<div class="oldv"><div class="sub" style="margin:0">v${esc(v.v)}</div><h3>${esc(v.title[l])}</h3>${annBodyHtml(v.html[l], v.atts)}</div>`; }; });
      if ($('#qgo', main)) $('#qgo', main).onclick = async () => {
        const answers = qs.map((q, qi) => { const x = $(`input[name=q${qi}]:checked`, main); return x ? Number(x.value) : NaN; });
        if (answers.some((x) => Number.isNaN(x))) { $('#qerr', main).textContent = U('每一題都要作答', 'Answer every question'); return; }
        $('#qgo', main).disabled = true;
        try {
          const r = await api('a_attempt', { id, lang: L2, answers });
          if (r.ok) { toast(U('已確認', 'Acknowledged')); viewAnn(id); return; }
          // 答錯：標出答錯的題目，並把題目對應的段落（沒指定就是 Key point）標黃
          r.res.forEach((x) => { const f = $(`[data-q="${x.q}"]`, main); f.classList.toggle('wrong', !x.ok); $('.qwrong', f).hidden = x.ok; });
          $$('.hl', main).forEach((x) => x.classList.remove('hl'));
          r.res.filter((x) => !x.ok).forEach((x) => { const ref = qs[x.q].ref; const target = (ref && [...$$('#annhtml h1, #annhtml h2, #annhtml h3, #annhtml h4', main)].find((h) => h.textContent.trim() === ref)) || $('#keypt', main); if (target) target.classList.add('hl'); });
          const first = $('.hl', main); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('#qgo', main).disabled = false;
          read.attempts = (read.attempts || []).concat([{ major: a.major }]);
        } catch (e) { $('#qerr', main).textContent = e.message; $('#qgo', main).disabled = false; }
      };
    };
    function bindTop() {
      $$('[data-at]', main).forEach((b) => { b.onclick = () => viewAnn(id, { tab: b.dataset.at }); });
      if ($('#unpub', main)) $('#unpub', main).onclick = async () => { if (!confirm(U('確定下架這則公告？專員將看不到。', 'Unpublish? Agents will no longer see it.'))) return; await api('a_unpublish', { id }); viewAnn(id); };
    }    try { draw(); } catch (e) { showError(e, main); }
  }

  /** 管理頁：閱讀狀況、每題答對率、依 TL 分組的未完成名單、手動發提醒 */
  async function annStats(a, box) {
    let s; try { s = await api('a_stats', { id: a.id }); } catch (e) { showError(e, box); return; }
    const tg = s.targets, R = s.reads;
    const passed = tg.filter((e) => R[e] && R[e].passedMajor >= a.major);
    const opened = tg.filter((e) => R[e] && R[e].firstOpenAt && !passed.includes(e));
    const none = tg.filter((e) => !R[e] || !R[e].firstOpenAt);
    const firsts = tg.map((e) => ((R[e] && R[e].attempts) || []).find((x) => x.major === a.major)).filter(Boolean);
    const pct = (n, d) => (d ? Math.round(n / d * 100) + '%' : '—');
    const ftRate = pct(firsts.filter((x) => x.ok).length, firsts.length);
    const tile = (k, v) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${v}</div></div>`;
    const byQ = ['zh', 'en'].flatMap((l) => (a.cur.qs[l] || []).map((q, qi) => {
      const fs = firsts.filter((x) => x.lang === l).map((x) => x.res[qi]).filter(Boolean);
      const wrong = {}; fs.filter((x) => !x.ok).forEach((x) => { wrong[x.sel] = (wrong[x.sel] || 0) + 1; });
      const top = Object.entries(wrong).sort((x, y) => y[1] - x[1])[0];
      return `<tr><td>${esc(q.text)}<div class="sub">${l === 'zh' ? '中文' : 'English'}</div></td><td>${pct(fs.filter((x) => x.ok).length, fs.length)}</td><td>${top ? esc(q.opts[top[0]] || '') + ` (${top[1]})` : '—'}</td></tr>`;
    })).join('');
    const byTl = {};
    tg.filter((e) => !passed.includes(e)).forEach((e) => { const tl = (CF.users[e] || {}).sup || ''; (byTl[tl] = byTl[tl] || []).push(e); });
    const groups = Object.entries(CF.conf.seatalkGroups || {});
    box.innerHTML = `<div class="stats4">${tile(U('已通過', 'PASSED'), passed.length)}${tile(U('打開了但未通過', 'OPENED, NOT PASSED'), opened.length)}${tile(U('還沒打開', 'NOT OPENED'), none.length)}${tile(U('第一次就答對', 'FIRST-TRY CORRECT'), ftRate)}</div>
      <div class="cols" style="margin-top:20px"><div class="maincol">
        <section class="box"><h2>${esc(U('每一題', 'By question'))}</h2><div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(U('題目', 'Question'))}</th><th style="width:16%">${esc(U('第一次答對', 'First-try correct'))}</th><th style="width:30%">${esc(U('最常選的錯誤選項', 'Most picked wrong'))}</th></tr></thead><tbody>${byQ}</tbody></table></div>
          <p class="note2">${esc(U('第一次答對率低，通常代表內文寫得不清楚或觀念比較難。', 'A low first-try rate points to unclear wording or a hard concept.'))}</p></section>
        <section class="box"><h2>${esc(U('還沒通過，依 TL 分組', 'Not yet passed, by team lead'))}</h2>
          ${Object.entries(byTl).map(([tl, es]) => `<div class="tlrow"><b>${esc(uName(tl) || U('（沒有主管）', '(no supervisor)'))}</b> · ${es.map((e) => `${esc(uName(e))}（${esc(R[e] && R[e].firstOpenAt ? U(`已打開，${(R[e].attempts || []).filter((x) => x.major === a.major).length} 次作答`, `opened, ${(R[e].attempts || []).filter((x) => x.major === a.major).length} attempts`) : U('沒打開', 'not opened'))}）`).join('、')}</div>`).join('') || `<div class="soft small">${esc(U('全部都通過了', 'Everyone has passed'))}</div>`}</section></div>
        <aside class="sidecol"><section class="box"><h2>${esc(U('發 SeaTalk 提醒', 'Send SeaTalk reminder'))}</h2>
          ${groups.map(([k, g]) => `<label class="ck"><input type="checkbox" data-rg="${esc(k)}"> ${esc(L(g))}</label>`).join('') || `<div class="soft small">${esc(U('設定頁還沒有 SeaTalk 群組', 'No SeaTalk groups in Settings'))}</div>`}
          <div class="sub" style="margin:0">${esc(U('按下後立即送到 SeaTalk，請到群組確認有沒有收到。', 'Sent to SeaTalk right away; check the group.'))}</div>
          <div class="row"><span id="rerr3" class="small err-text"></span><span class="spacer"></span><button class="btn" type="button" id="remind">${esc(U('送出提醒', 'Send reminder'))}</button></div></section></aside></div>`;
    $('#remind', box).onclick = async () => {
      try { const r = await api('a_remind', { id: a.id, groups: $$('[data-rg]', box).filter((x) => x.checked).map((x) => x.dataset.rg), text: `[${U('提醒', 'Reminder')}] ${annTitle(a, 'en')}\n${annUrl(a.id)}` }); toast(stResult(r)); }
      catch (e) { $('#rerr3', box).textContent = e.message; }
    };
  }

  // ───────── 公告編輯（原型 AnnouncementEditor）─────────
  const TPL = {
    zh: '<p>簡短說明改了什麼、什麼時候生效。</p><h2>更新章節</h2><ul><li>章節名稱：連結</li></ul><h2>改了什麼</h2><ol><li><strong>項目：</strong>說明</li></ol><h2>重點</h2><p>專員一定要記住的一兩句話。</p>',
    en: '<p>Short summary of what changed and when it takes effect.</p><h2>Updated section</h2><ul><li>Section name: link</li></ul><h2>What changed</h2><ol><li><strong>Item:</strong> detail</li></ol><h2>Key point</h2><p>One or two sentences agents must remember.</p>',
  };
  async function viewAnnEdit(id) {
    const main = shell('ann', spinBox());
    let a = null;
    try { await needEditor(); if (id !== 'new') a = (await api('a_get', { id })).a; } catch (e) { showError(e, main); return; }
    const cf = CF.conf;
    const base = a ? (a.draft || a.cur) : null;
    const st = {
      nature: a ? a.nature : 'new', l2: a ? [...(a.l2 || [])] : [], related: a ? (a.related || []).join(', ') : '', audience: a ? JSON.parse(JSON.stringify(a.audience || {})) : { units: [], roles: ['agent'], tls: [] },
      effective: a ? a.effective : '', due: a ? a.due : '',
      title: base ? Object.assign({}, base.title) : { zh: '', en: '' }, atts: base ? JSON.parse(JSON.stringify(base.atts || [])) : [],
      qs: base ? JSON.parse(JSON.stringify(base.qs || { zh: [], en: [] })) : { zh: [], en: [] },
    };
    const published = a && a.status === 'published';
    let L3 = lang === 'en' ? 'en' : 'zh', view = 'edit';
    // 先打開有內容的語言（例如只寫了英文版，就從英文開始）
    if (base && base.html && !filled((base.html[L3] || '').replace(/<[^>]+>/g, '')) && filled((base.html[L3 === 'zh' ? 'en' : 'zh'] || '').replace(/<[^>]+>/g, ''))) L3 = L3 === 'zh' ? 'en' : 'zh';
    // TL 名單：有專員掛在他底下的人（角色不再分 TL，12/15）
    const supOf = new Set(Object.values(CF.users).filter((u) => u.active && u.role === 'agent').map((u) => u.sup).filter(Boolean));
    const tls = Object.entries(CF.users).filter(([e, u]) => u.active && supOf.has(e)).sort((x, y) => x[1].name.localeCompare(y[1].name));
    const ck = (name, val, on, label) => `<label class="ck"><input type="checkbox" data-au="${name}" value="${esc(val)}" ${on ? 'checked' : ''}> ${esc(label)}</label>`;
    main.innerHTML = `<div class="pagehead"><div><a href="#/ann" class="small">${esc(U('返回公告', 'Back to announcements'))}</a><h1 style="margin-top:8px">${esc(a ? `${a.id}${a.ver ? ' · v' + a.ver : ''}` : U('新增公告', 'New announcement'))} <span class="h-sub" id="savedAt"></span></h1></div>
        <div class="row">${a && a.status === 'draft' ? `<button class="btn ghost danger" type="button" id="delDraft">${esc(U('刪除草稿', 'Delete draft'))}</button>` : ''}<button class="btn" type="button" id="saveDraft">${esc(U('儲存草稿', 'Save draft'))}</button><button class="btn primary" type="button" id="goPub">${esc(published ? U('發布新版本', 'Publish new version') : U('發布', 'Publish'))}</button></div></div>
      <section class="box"><div class="g3">
        <label class="fl">${esc(U('公告性質', 'Type'))}<select class="in" id="eNat"><option value="new">${esc(U('新知識', 'New knowledge'))}</option><option value="reminder">${esc(U('提醒（有人犯錯才需要再提醒）', 'Reminder (after errors)'))}</option></select></label>
        <label class="fl">${esc(U('生效日', 'Effective'))}<input class="in" type="date" id="eEff" value="${esc(st.effective)}"></label>
        <label class="fl">${esc(U('確認期限', 'Acknowledge by'))}<input class="in" type="date" id="eDue" value="${esc(st.due)}"></label></div>
        <div class="fl">${esc(U('L2 分類', 'L2 tags'))} <span class="h-sub" id="l2need"></span><div class="tagrow" id="eTags"></div></div>
        <label class="fl" id="relBox">${esc(U('相關輔導案件（提醒用，用逗號分隔）', 'Related cases (comma separated)'))}<input class="in" id="eRel" value="${esc(st.related)}" placeholder="ACT-2612-001"></label>
        <div class="fl">${esc(U('發送對象', 'Audience'))} <span class="h-sub">${esc(U('沒勾的條件不限制；三個條件都有勾時取交集', 'Unchecked groups are not limited; checked groups combine'))}</span>
          <div class="aurow"><span class="lab">${esc(U('單位', 'Unit'))}</span>${Object.entries(cf.units).map(([k, x]) => ck('units', k, (st.audience.units || []).includes(k), L(x))).join('')}</div>
          <div class="aurow"><span class="lab">${esc(U('角色', 'Role'))}</span>${['agent', 'staff'].map((r) => ck('roles', r, (st.audience.roles || []).includes(r), t('role_' + r))).join('')}</div>
          <div class="aurow"><span class="lab">${esc(U('組別（TL）', 'Team (TL)'))}</span>${tls.map(([e, u]) => ck('tls', e, (st.audience.tls || []).includes(e), u.name)).join('') || '<span class="soft">—</span>'}</div>
          <div class="sub" style="margin:0" id="auCount"></div></div></section>
      <div class="utabs"><button type="button" data-v="edit" class="on">${esc(U('編輯', 'Edit'))}</button><button type="button" data-v="preview">${esc(U('以專員身分預覽', 'Preview as agent'))}</button><span class="spacer"></span>
        <div class="seg" id="eLang"><button type="button" data-l="zh" class="${L3 === 'zh' ? 'on' : ''}">中文版</button><button type="button" data-l="en" class="${L3 === 'en' ? 'on' : ''}">English</button></div></div>
      <div id="paneEdit">
        <section class="box"><label class="fl">${esc(U('標題', 'Title'))}<input class="in" id="eTitle"></label>
          <div class="row"><span class="fl" style="margin:0">${esc(U('內文', 'Content'))}</span><span class="h-sub">${esc(U('標題為「重點」或「Key point」的段落會顯示成黃色重點框，並放進 SeaTalk 通知', 'A "Key point" heading becomes the yellow box and goes into the SeaTalk notice'))}</span><span class="spacer"></span><button class="btn sm" type="button" id="tpl">${esc(U('套用 SOP Update 範本', 'Use SOP Update template'))}</button></div>
          <div id="edZh"></div><div id="edEn" hidden></div></section>
        <section class="box"><h2>${esc(U('附件', 'Attachments'))} <span class="h-sub">${esc(U('兩個語言共用；請確認 BPO 有這個檔案的檢視權限', 'Shared by both languages. Make sure BPO can view the file'))}</span></h2>
          <div id="attList"></div>
          <div class="row"><input class="in" id="attUrl" placeholder="${esc(U('貼上 Google 簡報或 Drive 連結（簡報停在要顯示的那一頁再複製網址）', 'Paste a Google Slides or Drive link (copy Slides URL while on the slide to show)'))}" style="flex:2 1 360px"><input class="in" id="attCap" placeholder="${esc(U('說明（選填）', 'Caption (optional)'))}" style="flex:1 1 200px"><button class="btn" type="button" id="attAdd">${esc(U('加入', 'Add'))}</button></div><div id="attErr" class="small err-text"></div></section>
        <section class="box"><div class="row"><h2>${esc(U('確認題', 'Acknowledgement questions'))} <span class="h-sub" id="qLangL"></span></h2><span class="spacer"></span><button class="btn sm" type="button" id="qAdd">${esc(U('＋ 題目', '+ Question'))}</button></div>
          <p class="note2">${esc(U('每個語言 1–2 題情境選擇題，答對才算讀過；選項順序會隨機。答錯時會把「對應段落」標黃請專員重讀，沒指定就標重點框。', '1–2 scenario questions per language. Options are shuffled. When wrong, the linked section (or the key point) is highlighted.'))}</p><div id="qList"></div></section>
      </div>
      <div id="panePreview" hidden><article class="box annbody"><h1 class="anntitle" id="pvTitle"></h1><div class="annhtml" id="pvBody"></div></article></div>
      <section class="box" id="pubBox"><h2>${esc(U('發布', 'Publish'))}</h2>
        ${published ? `<fieldset class="vtype"><legend class="fl">${esc(U('這次修改屬於', 'This change is'))}</legend>
          <label class="ck"><input type="radio" name="vt" value="minor"> ${esc(U(`小修正（錯字、排版）→ v${a.major}.${(a.minor || 0) + 1}，不用重新答題、不重發 SeaTalk`, `Minor fix (typo, layout) → v${a.major}.${(a.minor || 0) + 1}; no re-acknowledge, no SeaTalk`))}</label>
          <label class="ck"><input type="radio" name="vt" value="major" checked> ${esc(U(`實質修改（流程、代碼、判斷規則）→ v${a.major + 1}，所有人重新答題、重發 SeaTalk`, `Material change (flow, codes, rules) → v${a.major + 1}; everyone re-acknowledges, SeaTalk resent`))}</label></fieldset>
          <label class="fl">${esc(U(`這次改了什麼（必填，會顯示在公告最上方）`, 'What changed (required, shown at the top)'))}<textarea class="in" id="vNote" rows="2"></textarea></label>` : ''}
        <div class="fl">${esc(U('SeaTalk 通知', 'SeaTalk notice'))} <span class="h-sub">${esc(U('發布時立即送出（小修正不送），請到群組確認', 'Sent on publish (not for minor fixes); check the group'))}</span>
          <div class="aurow">${Object.entries(cf.seatalkGroups || {}).map(([k, g]) => `<label class="ck"><input type="checkbox" data-sg="${esc(k)}"> ${esc(L(g))}</label>`).join('') || `<span class="soft">${esc(U('設定頁還沒有群組', 'No groups in Settings'))}</span>`}</div>
          <pre class="stmsg" id="stMsg"></pre></div>
        <div id="pubErr" class="small err-text"></div></section>`;
    // 兩個語言各一個編輯器（TOAST UI，所見即所得）
    const mk = (el, html) => new window.toastui.Editor({ el, height: '460px', initialEditType: 'wysiwyg', previewStyle: 'tab', hideModeSwitch: true, usageStatistics: false, toolbarItems: [['heading', 'bold', 'italic'], ['ul', 'ol'], ['code', 'link']], initialValue: '', events: { change: () => { drawMsg(); } } });
    const ED = { zh: mk($('#edZh', main)), en: mk($('#edEn', main)) };
    ['zh', 'en'].forEach((l) => { const h = base && base.html ? base.html[l] : ''; if (h) ED[l].setHTML(h); });
    $('#edZh', main).hidden = L3 !== 'zh'; $('#edEn', main).hidden = L3 !== 'en';
    $('#eNat', main).value = st.nature;
    const drawTags = () => {
      const active = Object.entries(cf.tags).filter(([k, x]) => x.active && !st.l2.includes(k));
      $('#eTags', main).innerHTML = st.l2.map((k) => `<span class="tagon">${esc(tagName(k))}<button type="button" data-rm="${esc(k)}">×</button></span>`).join('')
        + `<select class="tagadd" id="tagAdd2"><option value="">${esc(t('addTag'))}</option>${Object.keys(cf.l1).sort().map((l1) => { const xs = active.filter(([, x]) => x.l1 === l1); return xs.length ? `<optgroup label="${esc(l1)} ${esc(L(cf.l1[l1]))}">${xs.map(([k, x]) => `<option value="${esc(k)}">${esc(k)} ${esc(L(x))}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
      $$('[data-rm]', main).forEach((b) => { b.onclick = () => { st.l2 = st.l2.filter((x) => x !== b.dataset.rm); drawTags(); }; });
      $('#tagAdd2', main).onchange = (e) => { if (e.target.value) { st.l2.push(e.target.value); drawTags(); } };
      const rem = $('#eNat', main).value === 'reminder';
      $('#l2need', main).textContent = rem ? U('提醒公告必填', 'required for reminders') : U('新知識的分類方式待決定，可先不選', 'optional for new knowledge (dictionary TBD)');
      $('#relBox', main).hidden = !rem;
    };
    $('#eNat', main).onchange = drawTags;
    const readAud = () => { const au = { units: [], roles: [], tls: [] }; $$('[data-au]', main).forEach((x) => { if (x.checked) au[x.dataset.au].push(x.value); }); return au; };
    let auSeq = 0;
    const drawAud = async () => {
      st.audience = readAud(); const my = ++auSeq;
      const r = await api('a_audience', { audience: st.audience }); if (my !== auSeq) return;
      $('#auCount', main).textContent = U(`共 ${r.emails.length} 人：`, `${r.emails.length} people: `) + r.emails.slice(0, 8).map(uName).join('、') + (r.emails.length > 8 ? '…' : '');
      // 依對象預先勾選 SeaTalk 群組：對象有 BPO 就勾 BPO 群組，有 TW 就勾 TW 群組（可以再改）
      if (!$$('[data-sg]', main).some((x) => x.dataset.touched)) {
        const ext = (e) => DB().unitExt(CF.conf, (CF.users[e] || {}).unit);
        const bpo = r.emails.some(ext), tw = r.emails.some((e) => !ext(e));
        $$('[data-sg]', main).forEach((x) => { x.checked = (/^BPO/.test(x.dataset.sg) && bpo && (/ALL/.test(x.dataset.sg) || (st.audience.roles || []).map(DB().roleOf).includes('staff'))) || (/^TW/.test(x.dataset.sg) && tw); });
      }
    };
    $$('[data-au]', main).forEach((x) => x.addEventListener('change', drawAud));
    $$('[data-sg]', main).forEach((x) => x.addEventListener('change', () => { x.dataset.touched = '1'; }));
    const drawAtts = () => {
      $('#attList', main).innerHTML = st.atts.map((t2, i) => `<div class="attrow"><span class="pill">${t2.kind === 'slides' ? U('簡報', 'Slides') : U('檔案', 'File')}</span><span class="mono small">${esc(t2.fileId.slice(0, 12))}…${t2.slide ? ' · ' + esc(t2.slide) : ''}</span><input class="in" data-cap="${i}" value="${esc(t2.caption)}" placeholder="${esc(U('說明', 'Caption'))}"><button class="btn sm ghost danger" type="button" data-arm="${i}">${esc(t('remove'))}</button></div>`).join('') || `<div class="soft small">${esc(U('沒有附件', 'No attachments'))}</div>`;
      $$('[data-arm]', main).forEach((b) => { b.onclick = () => { st.atts.splice(Number(b.dataset.arm), 1); drawAtts(); }; });
      $$('[data-cap]', main).forEach((x) => x.addEventListener('input', () => { st.atts[Number(x.dataset.cap)].caption = x.value; }));
    };
    $('#attAdd', main).onclick = () => {
      const p = parseDrive($('#attUrl', main).value);
      $('#attErr', main).textContent = '';
      if (!p) { $('#attErr', main).textContent = U('看不懂這個連結，請貼 Google 簡報或 Drive 檔案的網址', 'Paste a Google Slides or Drive file link'); return; }
      if (p.kind === 'slides' && !p.slide) $('#attErr', main).textContent = U('這個簡報連結沒有指定頁面，會從第一頁開始顯示。要指定頁面，請停在那一頁再複製網址。', 'No slide in this link; it will start at slide 1.');
      st.atts.push(Object.assign(p, { caption: $('#attCap', main).value.trim() })); $('#attUrl', main).value = ''; $('#attCap', main).value = ''; drawAtts();
    };
    // 確認題（依目前語言）
    const headingsOf = (l) => { const d2 = document.createElement('div'); d2.innerHTML = window.DOMPurify.sanitize(ED[l].getHTML()); return [...d2.querySelectorAll('h1,h2,h3,h4')].map((h) => h.textContent.trim()).filter((x) => !KEY_TITLES.includes(x.toLowerCase())); };
    const readQs = () => { st.qs[L3] = $$('[data-qi]', main).map((qb) => ({ text: $('[data-qt]', qb).value, opts: $$('[data-qo]', qb).map((x) => x.value), ans: Number(($('[data-qa]:checked', qb) || {}).value || 0), ref: $('[data-qr]', qb).value })); };
    const drawQs = () => {
      const hs = headingsOf(L3);
      $('#qLangL', main).textContent = L3 === 'zh' ? '中文版' : 'English';
      $('#qList', main).innerHTML = (st.qs[L3] || []).map((q, i) => `<div class="qedit" data-qi="${i}"><div class="row"><b>Q${i + 1}</b><input class="in" data-qt value="${esc(q.text)}" placeholder="${esc(U('情境題目', 'Scenario question'))}" style="flex:1 1 400px"><button class="btn sm ghost danger" type="button" data-qx>${esc(t('remove'))}</button></div>
        ${[0, 1, 2, 3].map((oi) => `<label class="optedit"><input type="radio" name="qa${i}" data-qa value="${oi}" ${q.ans === oi ? 'checked' : ''} title="${esc(U('正確答案', 'Correct answer'))}"><input class="in" data-qo value="${esc((q.opts || [])[oi] || '')}" placeholder="${esc(U(`選項 ${oi + 1}${oi > 1 ? '（選填）' : ''}`, `Option ${oi + 1}${oi > 1 ? ' (optional)' : ''}`))}"></label>`).join('')}
        <div class="row"><span class="sub" style="margin:0">${esc(U('圓圈選正確答案 · 答錯時標黃的段落', 'Radio = correct answer · Section to highlight when wrong'))}</span><select class="in" data-qr style="width:auto"><option value="">${esc(U('重點框', 'Key point'))}</option>${hs.map((h) => `<option ${q.ref === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></div></div>`).join('') || `<div class="soft small">${esc(U('還沒有題目', 'No questions yet'))}</div>`;
      $$('[data-qx]', main).forEach((b) => { b.onclick = () => { readQs(); st.qs[L3].splice(Number(b.closest('[data-qi]').dataset.qi), 1); drawQs(); }; });
      $('#qAdd', main).disabled = (st.qs[L3] || []).length >= 2;
    };
    $('#qAdd', main).onclick = () => { readQs(); (st.qs[L3] = st.qs[L3] || []).push({ text: '', opts: ['', '', '', ''], ans: 0, ref: '' }); drawQs(); };
    const setLang = (l) => {
      st.title[L3] = $('#eTitle', main).value; readQs();
      L3 = l; $$('#eLang button', main).forEach((b) => b.classList.toggle('on', b.dataset.l === l));
      $('#edZh', main).hidden = l !== 'zh'; $('#edEn', main).hidden = l !== 'en';
      $('#eTitle', main).value = st.title[l] || ''; drawQs(); drawPreview(); drawMsg();
    };
    $$('#eLang button', main).forEach((b) => { b.onclick = () => setLang(b.dataset.l); });
    $('#eTitle', main).value = st.title[L3] || '';
    $('#eTitle', main).addEventListener('input', () => { st.title[L3] = $('#eTitle', main).value; drawMsg(); });
    $('#tpl', main).onclick = () => { if (ED[L3].getHTML().replace(/<[^>]+>/g, '').trim() && !confirm(U('套用範本會取代目前的內文，確定嗎？', 'Replace the current content with the template?'))) return; ED[L3].setHTML(TPL[L3]); drawQs(); };
    const drawPreview = () => { $('#pvTitle', main).textContent = st.title[L3] || ''; $('#pvBody', main).innerHTML = annBodyHtml(ED[L3].getHTML(), st.atts); };
    $$('.utabs [data-v]', main).forEach((b) => { b.onclick = () => { view = b.dataset.v; $$('.utabs [data-v]', main).forEach((x) => x.classList.toggle('on', x === b)); $('#paneEdit', main).hidden = view !== 'edit'; $('#panePreview', main).hidden = view !== 'preview'; if (view === 'preview') { readQs(); drawPreview(); } }; });
    function drawMsg() {
      const l = $$('[data-sg]', main).length ? 'en' : L3;
      const tl = st.title.en || st.title.zh || '', kp = keyPointText(ED[st.title.en ? 'en' : 'zh'].getHTML());
      $('#stMsg', main).textContent = `[${$('#eNat', main).value === 'reminder' ? 'Reminder' : 'Announcement'}] ${tl}\n${kp}\nRead and acknowledge: ${annUrl(a ? a.id : 'ANN-…')}`;
      void l;
    }
    const collect = () => {
      st.title[L3] = $('#eTitle', main).value; readQs();
      return { nature: $('#eNat', main).value, l2: st.l2, related: $('#eRel', main).value.split(/[\s,，、]+/).filter(Boolean), audience: readAud(), effective: $('#eEff', main).value, due: $('#eDue', main).value,
        title: st.title, html: { zh: window.DOMPurify.sanitize(ED.zh.getHTML()), en: window.DOMPurify.sanitize(ED.en.getHTML()) }, atts: st.atts, qs: st.qs };
    };
    // 新公告第一次儲存後就記住編號，之後再按儲存或發布都存回同一則（避免發布失敗重按時多出好幾份草稿）
    let curId = a ? a.id : '';
    const save = async () => { const r = await api('a_save', { id: curId, ann: collect() }); curId = r.id; $('#savedAt', main).textContent = U(`· 草稿已儲存 ${fmtDT(Date.now()).slice(11)}`, `· Draft saved ${fmtDT(Date.now()).slice(11)}`); return r.id; };
    $('#saveDraft', main).onclick = async () => { try { const nid = await save(); if (!a) { history.replaceState(null, '', '#/ann-edit/' + nid); toast(t('saved')); } else toast(t('saved')); } catch (e) { $('#pubErr', main).textContent = e.message; } };
    $('#goPub', main).onclick = async () => {
      $('#goPub', main).disabled = true; $('#pubErr', main).textContent = '';
      try {
        const nid = await save();
        const r = await api('a_publish', { id: nid, type: ($('input[name=vt]:checked', main) || {}).value, note: ($('#vNote', main) || {}).value || '', groups: $$('[data-sg]', main).filter((x) => x.checked).map((x) => x.dataset.sg), text: $('#stMsg', main).textContent.replace('ANN-…', nid) });
        toast(U(`已發布 v${r.v}`, `Published v${r.v}`) + ((r.sent || []).length || (r.failed || []).length ? '，' + stResult(r) : '')); location.hash = '#/ann/' + nid;
      } catch (e) { $('#pubErr', main).textContent = e.message; $('#goPub', main).disabled = false; }
    };
    if ($('#delDraft', main)) $('#delDraft', main).onclick = async () => { if (!confirm(U('確定刪除這份草稿？', 'Delete this draft?'))) return; try { await api('a_delete', { id: a.id }); location.hash = '#/ann'; } catch (e) { $('#pubErr', main).textContent = e.message; } };
    drawTags(); drawAtts(); drawQs(); drawAud(); drawMsg();
  }

  // ───────── 設定（原型 RouteConfig：路徑、欄位組、L1/L2、使用者）─────────
  // 12/13：路徑、L1/L2 由管理員直接在這裡改；使用者基本資料來自名單同步，RRACT 欄位在這裡改
  let cfgTab = 'routes', cfgRoute = '';
  function ruleOptions(sel, allowEmpty) {
    const opts = ['initiator', 'initiator_sup', 'member', 'member_tl'].map((r) => [r, t('rule_' + r)])
      .concat(Object.entries(CF.conf.units).map(([k, u]) => ['unit:' + k, `${t('unit')}${COL()}${L(u)}`]));
    return (allowEmpty ? `<option value="">${esc(t('none'))}</option>` : '') + opts.map(([v, n]) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
  function viewConfig() {
    const main = shell('config', `<div class="pagehead"><div><h1>${esc(t('navConfig'))}</h1><p class="lead">${esc(me.isAdmin ? t('cfgLeadAdmin') : t('cfgLead'))}</p></div>
        <div class="row">${DB().preview ? `<label class="btn" style="display:inline-flex;align-items:center">${esc(t('cfgImport'))}<input type="file" id="cfgImp" accept=".json,application/json" hidden></label><button class="btn" id="reset" type="button">${esc(t('previewReset'))}</button>`
          : me.isAdmin ? `<button class="btn" id="cfgExp" type="button" title="${esc(t('cfgExportHint'))}">${esc(t('cfgExport'))}</button>` : ''}</div></div>
      <div class="utabs" id="ctabs">${['routes', 'fields', 'tags', 'units', 'users', 'groups', 'labels', 'calendar'].map((k) => `<button type="button" data-ct="${k}" class="${cfgTab === k ? 'on' : ''}">${esc(t('ct_' + k))}</button>`).join('')}</div>
      <div id="cbody" class="cbody"></div>`);
    $$('[data-ct]', main).forEach((b) => b.addEventListener('click', () => { cfgTab = b.dataset.ct; viewConfig(); }));
    if ($('#reset', main)) $('#reset', main).onclick = async () => { await api('dev_reset'); CF = await api('cfg'); toast('OK'); viewConfig(); };
    // 匯出／匯入設定（12/15）：正式站下載 JSON → 預覽模式匯入，用正式的路徑測試
    if ($('#cfgExp', main)) $('#cfgExp', main).onclick = async () => {
      try {
        const r = await api('cfg_export');
        const blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `rract-config-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
        toast(t('cfgExported'));
      } catch (e) { toast(e.message); }
    };
    if ($('#cfgImp', main)) $('#cfgImp', main).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const r = await api('dev_import_conf', { data: JSON.parse(await f.text()) });
        CF = await api('cfg'); toast(t('cfgImported', { n: r.routes }) + (r.missing.length ? t('cfgImpMissing', { u: r.missing.join('、') }) : '')); viewConfig();
      } catch (err) { toast(err.message); }
    };
    const body = $('#cbody', main);
    if (cfgTab === 'routes') cfgRoutes(body, false);
    else if (cfgTab === 'fields') cfgFields(body);
    else if (cfgTab === 'tags') cfgTags(body, false);
    else if (cfgTab === 'groups') cfgGroups(body).catch((e) => showError(e, body));
    else if (cfgTab === 'units') cfgUnits(body);
    else if (cfgTab === 'labels') cfgLabels(body);
    else if (cfgTab === 'calendar') cfgCalendar(body);
    else cfgUsers(body);
  }
  async function reloadCfg() { CF = await api('cfg'); }
  // ───────── 假日表（12/18）：台灣工作天用；一行一個日期＋放假／補班，整份貼上取代 ─────────
  function cfgCalendar(body) {
    const h = CF.conf.holidays || { off: [], on: [] };
    const text = h.off.map((d) => `${d} 放假`).concat(h.on.map((d) => `${d} 補班`)).sort().join('\n');
    const yrs = {}; h.off.forEach((d) => { yrs[d.slice(0, 4)] = (yrs[d.slice(0, 4)] || 0) + 1; });
    body.innerHTML = `<p class="note2">${esc(t('calLead'))}</p>
      <div class="sub" style="margin:0 0 8px">${Object.keys(yrs).length ? Object.entries(yrs).map(([y, n]) => esc(t('calYear', { y, n }))).join(' · ') + ` · ${esc(t('calOn', { n: h.on.length }))}` : esc(t('calNone'))}</div>
      <textarea id="calText" class="in mono" rows="14" ${me.isAdmin ? '' : 'disabled'} placeholder="2027-01-01 放假&#10;2027-02-06 補班">${esc(text)}</textarea>
      ${me.isAdmin ? `<div class="row" style="margin-top:8px"><span id="calErr" class="small err-text"></span><span class="spacer"></span><button class="btn primary" type="button" id="calSave">${esc(t('save'))}</button></div>` : ''}`;
    if (!me.isAdmin) return;
    $('#calSave', body).onclick = async () => {
      try { const r = await api('cfg_holidays_save', { text: $('#calText', body).value }); await reloadCfg(); toast(t('calSaved', { a: r.off, b: r.on })); cfgCalendar(body); }
      catch (e) { $('#calErr', body).textContent = e.message; }
    };
  }
  // ───────── 顯示名稱（12/18）：結果、標籤的中英文字，以及終止原因；全系統共用，只改文字 ─────────
  function cfgLabels(body, draftIn) {
    const LBS = DB().labelsOf(CF.conf);
    const keys = ['res_improved', 'res_disposed', 'res_cancelled', 'res_withdrawn', 'tag_returned', 'tag_extended', 'tag_disp'];
    const d = draftIn || { labels: JSON.parse(JSON.stringify(LBS)), term: DB().termReasons(CF.conf).map((o) => Object.assign({ old: true }, o)), who: JSON.parse(JSON.stringify(DB().termWhoOf(CF.conf))) };
    const ed = me.isAdmin;
    const inp = (v, attrs) => (ed ? `<input class="in" ${attrs} value="${esc(v)}">` : esc(v));
    body.innerHTML = `<p class="note2">${esc(t('lbLead'))}</p>
      <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:10%">${esc(t('lbKind'))}</th><th style="width:30%">${esc(t('lbWhen'))}</th><th>中文</th><th>English</th></tr></thead><tbody>
      ${keys.map((k) => `<tr data-lb="${k}"><td>${esc(t(k.startsWith('res_') ? 'lbRes' : 'lbTag'))}</td><td class="small">${esc(t('lbw_' + k))}</td><td>${inp(d.labels[k].zh, 'data-l="zh"')}</td><td>${inp(d.labels[k].en, 'data-l="en"')}</td></tr>`).join('')}
      </tbody></table></div>
      <h3 style="margin:18px 0 4px">${esc(t('termReason'))}</h3><p class="note2">${esc(t('lbTermLead'))}</p>
      <div class="rr-box">${d.term.map((o, j) => `<div class="rr-row" data-tr="${j}">${inp(o.zh, 'data-o="zh" placeholder="中文"')}${inp(o.en, 'data-o="en" placeholder="English"')}<input type="hidden" data-o="k" value="${esc(o.k)}">
        ${ed ? (o.old ? `<label class="ck"><input type="checkbox" data-o="off" ${o.off ? 'checked' : ''}> ${esc(t('feOff'))}</label>` : `<button class="btn sm ghost danger" type="button" data-trdel="${j}">${esc(t('remove'))}</button>`) : (o.off ? `<span class="pill">${esc(t('feOff'))}</span>` : '')}</div>`).join('')}
        ${ed ? `<button class="btn sm" type="button" id="trAdd">${esc(t('feAddOpt'))}</button>` : ''}</div>
      <h3 style="margin:18px 0 4px">${esc(t('termWho'))}</h3><p class="note2">${esc(t('termWhoLead'))}</p>
      <div class="row" style="gap:6px 18px"><label class="ck"><input type="checkbox" id="twInit" ${d.who.initiator ? 'checked' : ''} ${ed ? '' : 'disabled'}> ${esc(t('termWhoInit'))}</label>
        ${Object.entries(CF.conf.units).map(([k, u]) => `<label class="ck"><input type="checkbox" data-twu="${esc(k)}" ${(d.who.units || []).includes(k) ? 'checked' : ''} ${ed ? '' : 'disabled'}> ${esc(L(u))}</label>`).join('')}</div>
      ${ed ? `<div class="row" style="margin-top:12px"><span id="lbErr" class="small err-text"></span><span class="spacer"></span><button class="btn" type="button" id="lbReset">${esc(t('lbRestore'))}</button><button class="btn primary" type="button" id="lbSave">${esc(t('save'))}</button></div>` : ''}`;
    if (!ed) return;
    const read = () => {
      keys.forEach((k) => { const tr = $(`[data-lb="${k}"]`, body); d.labels[k] = { zh: $('[data-l=zh]', tr).value, en: $('[data-l=en]', tr).value }; });
      d.who = { initiator: $('#twInit', body).checked, units: $$('[data-twu]', body).filter((x) => x.checked).map((x) => x.dataset.twu) };
      d.term = $$('[data-tr]', body).map((x) => { const o = d.term[Number(x.dataset.tr)]; const off = $('[data-o=off]', x); return { k: $('[data-o=k]', x).value, zh: $('[data-o=zh]', x).value, en: $('[data-o=en]', x).value, off: off ? off.checked : false, old: o.old }; });
      return d;
    };
    $('#trAdd', body).onclick = () => { read(); d.term.push({ k: 't_' + Date.now().toString(36).slice(-5), zh: '', en: '', off: false }); cfgLabels(body, d); };
    $$('[data-trdel]', body).forEach((b) => { b.onclick = () => { read(); d.term.splice(Number(b.dataset.trdel), 1); cfgLabels(body, d); }; });
    $('#lbReset', body).onclick = async () => {
      if (!confirm(t('lbRestoreAsk'))) return;
      try { await api('cfg_labels_save', { reset: true }); await reloadCfg(); toast(t('saved')); cfgLabels(body); } catch (e) { $('#lbErr', body).textContent = e.message; }
    };
    $('#lbSave', body).onclick = async () => {
      read();
      try { await api('cfg_labels_save', { labels: d.labels, termReasons: d.term, termWho: d.who }); await reloadCfg(); toast(t('saved')); cfgLabels(body); } catch (e) { $('#lbErr', body).textContent = e.message; }
    };
  }

  // ───────── 路徑流程圖（12/15）：照路徑設定自動畫，不寫死步驟 ─────────
  // 主線＝步驟順序；虛線＝「可退回到」和結案的「延長觀察」，依跨度分層排開避免疊在一起
  const txtPx = (str, fs) => { let u = 0; for (const ch of String(str)) u += ch.charCodeAt(0) > 255 ? 1.05 : 0.62; return Math.ceil(u * fs); };
  const fitPx = (str, max, fs) => { str = String(str ?? ''); if (txtPx(str, fs) <= max) return str; let o = ''; for (const ch of str) { if (txtPx(o + ch + '…', fs) > max) break; o += ch; } return o + '…'; };
  const FL_TAG = { create: ['#F1F2F4', '#16191D'], reply: ['#E5E6F5', '#000184'], review: ['#E5E6F5', '#000184'], check: ['#E5E6F5', '#000184'], monitor: ['#E3F3E8', '#14632F'], close: ['#E3F3E8', '#14632F'], disp: ['#FDECEC', '#B42318'] };
  const FL_C = { main: '#000184', loop: '#B4410A', ok: '#14632F', disp: '#B42318' };
  function flowSvg(r) {
    const steps = r.steps || [];
    if (!steps.length) return `<div class="soft small">${esc(t('fl_empty'))}</div>`;
    const COLW = 220, W = 184, H = 92, EW = 120, PX = 12, LANE = 28, GAP = 36;
    // 平反旁支（12/22）：開了才在主線上面多一列
    const ap = r.appeal && r.appeal.on && steps.length > 1 ? r.appeal : null, APG = 50, TOP = 12 + (ap ? H + APG : 0);
    // 主線一列；處置分支（12/15）放第二列，從主線結案的正下方開始
    const bk = steps.findIndex((s) => s.branch);
    const main = bk >= 0 ? steps.slice(0, bk) : steps, br = bk >= 0 ? steps.slice(bk) : [];
    const mainEnd = main.length && main[main.length - 1].action === 'close';
    const brEnd = br.length && br[br.length - 1].action === 'close';
    // 迴圈：from、to 都是第幾步（1 起算）；分層：跨度小的放上層，同一層的區間不能重疊
    const loopsOf = (list, off) => {
      const out = [];
      list.forEach((s, j) => { const i = off + j; (s.returnTo || []).map(Number).filter((n) => n >= off + 1 && n <= i).forEach((n) => out.push({ from: i + 1, to: n, kind: 'ret' })); });
      return out;
    };
    const lanesOf = (loops) => {
      loops.sort((a, b) => (a.from - a.to) - (b.from - b.to) || a.from - b.from);
      const lanes = [];
      loops.forEach((lp) => { let k = 0; while ((lanes[k] || []).some((x) => !(lp.from < x.to || lp.to > x.from))) k++; (lanes[k] = lanes[k] || []).push(lp); lp.lane = k; });
      return lanes.length;
    };
    const mLoops = loopsOf(main, 0);
    const monIdx = main.findIndex((s) => s.action === 'monitor');
    if (mainEnd && monIdx >= 0 && r.monitorItems && r.monitorItems.length) mLoops.push({ from: main.length, to: monIdx + 1, kind: 'ext' });
    const bLoops = loopsOf(br, bk);
    const mLanes = lanesOf(mLoops), bLanes = lanesOf(bLoops);
    // 位置：第 n 步在哪一欄、哪一列
    const pos = (no) => (bk >= 0 && no > bk ? { col: bk - 1 + (no - bk - 1), row: 1 } : { col: no - 1, row: 0 });
    const row0 = TOP, row1 = TOP + H + (mLanes ? 24 + mLanes * LANE : 0) + GAP;
    const ny = (row) => (row ? row1 : row0);
    const nx = (col) => PX + col * COLW;
    const lastCol = Math.max(main.length - 1 + (mainEnd ? 1 : 0), br.length ? bk - 1 + br.length - 1 + (brEnd ? 1 : 0) : 0, ap ? 4 : 0);
    const width = PX * 2 + lastCol * COLW + W;
    const height = (br.length ? row1 + H + (bLanes ? 24 + bLanes * LANE : 16) : row0 + H + (mLanes ? 24 + mLanes * LANE : 16));
    const pill = (x, y, label, c) => { const w = txtPx(label, 12) + 18; return `<rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10" fill="#fff" stroke="${c}" stroke-opacity=".35"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="${c}">${esc(label)}</text>`; };
    const arrow = (k) => `<marker id="fl_${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${FL_C[k]}"/></marker>`;
    const line = (x1, y, x2, k, tip) => `<path d="M ${x1} ${y} L ${x2} ${y}" stroke="${FL_C[k]}" stroke-width="1.8" fill="none" marker-end="url(#fl_${k})">${tip ? `<title>${esc(tip)}</title>` : ''}</path>`;
    let edges = '';
    // 主線、分支的直線
    [[main, 0, 'main'], [br, bk, 'disp']].forEach(([list, off, k]) => list.slice(0, -1).forEach((s, j) => {
      const a = pos(off + j + 1), b2 = pos(off + j + 2), y = ny(a.row) + H / 2;
      edges += line(nx(a.col) + W, y, nx(b2.col) - 6, k, t('fl_go_' + s.action));
    }));
    if (mainEnd) { const a = pos(main.length); edges += line(nx(a.col) + W, row0 + H / 2, nx(a.col + 1) - 6, 'ok'); }
    if (brEnd) { const a = pos(steps.length); edges += line(nx(a.col) + W, row1 + H / 2, nx(a.col + 1) - 6, 'disp'); }
    // 結案 → 處置分支（往下）
    if (br.length) {
      const a = pos(bk), x = nx(a.col) + W * 0.86, y1 = row0 + H, y2 = row1 - 6;
      edges += `<path d="M ${x} ${y1} L ${x} ${y2}" stroke="${FL_C.disp}" stroke-width="1.8" fill="none" marker-end="url(#fl_disp)"/>${pill(x, row1 - GAP / 2 - 4, t('fl_dispGo'), FL_C.disp)}`;
    }
    // 迴圈（虛線，從下方繞回）
    const loopSvg = (lp) => {
      const a = pos(lp.from), b2 = pos(lp.to), yB = ny(a.row) + H, yb = yB + 24 + lp.lane * LANE;
      const x1 = nx(a.col) + W * 0.3 - lp.lane * 12, x2 = nx(b2.col) + W * 0.7 + lp.lane * 12;
      const d = `M ${x1} ${yB} L ${x1} ${yb - 6} Q ${x1} ${yb} ${x1 - 6} ${yb} L ${x2 + 6} ${yb} Q ${x2} ${yb} ${x2} ${yb - 6} L ${x2} ${yB + 6}`;
      return `<path d="${d}" stroke="${FL_C.loop}" stroke-width="1.6" stroke-dasharray="5 3" fill="none" marker-end="url(#fl_loop)"/>${pill((x1 + x2) / 2, yb, t(lp.kind === 'ext' ? 'fl_ext' : 'fl_ret'), FL_C.loop)}`;
    };
    edges += mLoops.concat(bLoops).map(loopSvg).join('');
    let apN = '';
    if (ap) {
      const y0 = 12, ym = y0 + H / 2, xu = nx(1) + W * 0.25, xd = nx(1) + W * 0.75, xr = nx(2) + W * 0.5, yg = y0 + H + APG / 2;
      const seg = (d, dash) => `<path d="${d}" stroke="${FL_C.loop}" stroke-width="1.8" ${dash ? 'stroke-dasharray="5 3"' : ''} fill="none" marker-end="url(#fl_loop)"/>`;
      edges += seg(`M ${xu} ${row0} L ${xu} ${ym + 6} Q ${xu} ${ym} ${xu + 6} ${ym} L ${nx(2) - 6} ${ym}`) + pill(xu + 62, ym, U('提出平反', 'Appeal'), FL_C.loop)
        + seg(`M ${xr} ${y0 + H} L ${xr} ${yg - 6} Q ${xr} ${yg} ${xr - 6} ${yg} L ${xd + 6} ${yg} Q ${xd} ${yg} ${xd} ${yg + 6} L ${xd} ${row0 - 6}`, true) + pill((xr + xd) / 2, yg, U('駁回，回寫 RCA', 'Rejected, write RCA'), FL_C.loop)
        + seg(`M ${nx(2) + W} ${ym} L ${nx(3) - 6} ${ym}`) + seg(`M ${nx(3) + W} ${ym} L ${nx(4) - 6} ${ym}`);
      const nd = (col, tag, name, who, d) => { const tw = txtPx(tag, 12) + 16; return `<g transform="translate(${nx(col)}, ${y0})"><rect width="${W}" height="${H}" rx="8" fill="#fff" stroke="#CDD2D9" stroke-width="1.2"/>
        <rect x="10" y="9" width="${tw}" height="20" rx="10" fill="#FDEBDD"/><text x="${10 + tw / 2}" y="23" text-anchor="middle" font-size="12" font-weight="600" fill="#8A3108">${esc(tag)}</text>
        ${d ? `<text x="${W - 10}" y="23" text-anchor="end" font-size="12" font-weight="600" fill="#5A6270">${esc(t('days', { n: d }))}</text>` : ''}
        <text x="10" y="47" font-size="13" font-weight="700" fill="#16191D">${esc(fitPx(name, W - 20, 13))}</text><text x="10" y="65" font-size="12" fill="#5A6270">${esc(fitPx(who, W - 20, 12))}</text></g>`; };
      apN = nd(2, U('平反審核', 'Appeal'), U('審核平反', 'Review the appeal'), ap.decider ? rulePlain(ap.decider) : '—', ap.decideDays) + nd(3, U('改成績', 'Score fix'), U('成立，改成績', 'Upheld, fix the score'), ap.correct ? rulePlain(ap.correct) : '—', ap.correctDays);
    }
    // 方塊
    const nodes = steps.map((s, i) => {
      const [bg, fg] = s.branch ? FL_TAG.disp : FL_TAG[s.action] || FL_TAG.create;
      const tag = `${i + 1}. ${s.branch ? t('fl_dispTag') + ' · ' : ''}${t('a_' + s.action)}`, tw = txtPx(tag, 12) + 16;
      const name = L(s.name) || '—', who = rulePlain(s.assignee);
      const extra = s.action === 'monitor' ? t('fl_items', { n: (r.monitorItems || []).length }) : (s.groups || []).filter((g) => CF.fields[g]).map((g) => L(CF.fields[g].name)).join('、') || (s.action === 'create' ? '' : t('fl_noGroups'));
      const p0 = pos(i + 1);
      return `<g class="fl-node" data-fl="${i}" transform="translate(${nx(p0.col)}, ${ny(p0.row)})"><title>${esc(name)}｜${esc(who)}${extra ? '｜' + esc(extra) : ''}</title>
        <rect class="fl-rect" width="${W}" height="${H}" rx="8" fill="#fff" stroke="#CDD2D9" stroke-width="1.2"/>
        <rect x="10" y="9" width="${tw}" height="20" rx="10" fill="${bg}"/><text x="${10 + tw / 2}" y="23" text-anchor="middle" font-size="12" font-weight="600" fill="${fg}">${esc(tag)}</text>
        ${s.due ? `<text x="${W - 10}" y="23" text-anchor="end" font-size="12" font-weight="600" fill="#5A6270">${esc(t('days', { n: s.due }))}</text>` : ''}
        <text x="10" y="47" font-size="13" font-weight="700" fill="#16191D">${esc(fitPx(name, W - 20, 13))}</text>
        <text x="10" y="65" font-size="12" fill="#5A6270">${esc(fitPx(who, W - 20, 12))}</text>
        <text x="10" y="82" font-size="11" fill="#8A919C">${esc(fitPx(extra, W - 20, 11))}</text></g>`;
    }).join('');
    const endNode = (col, y, label, color) => `<g transform="translate(${nx(col)}, ${y})"><rect width="${EW}" height="${H}" rx="20" fill="#F6F7F9" stroke="#8A919C" stroke-width="1.2" stroke-dasharray="4 2"/>
        <text x="${EW / 2}" y="${H / 2 + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="${color}">${esc(label)}</text></g>`;
    const ends = (mainEnd ? endNode(pos(main.length).col + 1, row0, t(br.length ? 'fl_doneOk' : 'fl_done'), FL_C.ok) : '') + (brEnd ? endNode(pos(steps.length).col + 1, row1, t('fl_doneDisp'), FL_C.disp) : '');
    if (ap) apN += endNode(4, 12, U('平反撤案', 'Withdrawn'), FL_C.loop);
    return `<svg class="fl-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${['main', 'loop', 'ok', 'disp'].map(arrow).join('')}</defs>${edges}${nodes}${apN}${ends}</svg>`;
  }
  function flowBox(r) {
    return `<section class="box"><div class="row"><h2>${esc(t('fl_title'))}</h2>
        <div class="fl-legend"><span><i class="fl-l-main"></i>${esc(t('fl_main'))}</span><span><i class="fl-l-loop"></i>${esc(t('fl_loop'))}</span><span><i class="fl-l-ok"></i>${esc(t('fl_endL'))}</span>${(r.steps || []).some((s) => s.branch) ? `<span><i class="fl-l-disp"></i>${esc(t('fl_dispL'))}</span>` : ''}</div>
        <span class="spacer"></span><span class="sub" style="margin:0">${esc(t('fl_hint'))}</span></div>
      <div class="fl-wrap" id="flowBox">${flowSvg(r)}</div><p class="note2">${esc(t(r.noCorrection ? 'fl_noCorr' : 'fl_corr'))}<br>${esc(r.appeal && r.appeal.on ? U('平反：第 2 站的處理人可以改提平反，一張單一次；成立就改成績、撤案，駁回就回第 2 站寫 RCA。', 'Appeal: the step 2 handler can appeal once per case. Upheld: fix the score and withdraw. Rejected: back to step 2 for the RCA.') : t(r.noDispute ? 'fl_noDisp' : 'fl_disp'))}</p>
      ${(r.steps || []).length ? '<div class="stp" id="stPv"></div>' : ''}</section>`;
  }
  /** 點流程圖方塊（12/21 改）：下方站別預覽換成那一站；要改設定按預覽上的「跳到這站的設定」 */
  function bindFlow(body, r) {
    stpCss();
    if (r) pvRoute = r;
    $$('[data-fl]', body).forEach((g) => {
      g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
      const pick = () => { pvNo = Number(g.dataset.fl) + 1; pvMsg = ''; renderPv(body); const b = $('#stPv', body); if (b) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
    renderPv(body);
  }

  // ───────── 站別預覽（12/21）：點流程圖的一站，下方顯示那站的規則和處理人在案件頁看到的畫面 ─────────
  // 畫面直接用案件頁的元件（groupBlock、yourStep），用路徑設定組一張示意的單；按鈕不送出，只說明會去哪
  let pvNo = 1, pvLang = '', pvDemo = {}, pvRoute = null, pvMsg = '';
  const STP_CSS = `.stp{border:1.5px solid #000184;border-radius:12px;overflow:hidden;background:#fff;margin-top:12px}
.stp-h{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 16px;background:#E5E6F5;border-bottom:1px solid #B3B5E3}
.stp-h h3{margin:0;font-size:15px;color:#000184}
.stp-b{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr)}
.stp-sum{padding:14px 16px;border-right:1px solid #E3E6EB;font-size:13px}
.stp-sum dl{margin:0}.stp-sum dt{font-size:12px;color:#5A6270;font-weight:600;margin-top:10px}.stp-sum dt:first-child{margin-top:0}
.stp-sum dd{margin:2px 0 0}.stp-sum ul{margin:2px 0 0;padding-left:18px}.stp-sum .sub{display:block;margin:0}
.stp-go div{padding:3px 8px;border-left:3px solid #000184;background:#F7F7FC;border-radius:4px;margin-top:3px}
.stp-go .r{border-left-color:#B4410A;background:#FFF8F3}.stp-go .x{border-left-color:#B42318;background:#FFF7F7}.stp-go .k{border-left-color:#14632F;background:#F4FAF6}
.stp-scr{padding:12px 16px 16px;background:#F4F5F7;display:flex;flex-direction:column;gap:10px}
.stp-cap{font-size:12px;color:#8A919C;font-weight:600}
.stp-demo{background:#fff;border:1px dashed #CDD2D9;border-radius:8px;padding:6px 10px;display:flex;gap:6px 10px;align-items:center;flex-wrap:wrap;font-size:13px}
.stp-demo select{width:auto}
.stp-mem{background:#fff;border:1px solid #E3E6EB;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}
.stp-res{font-size:13px;background:#fff;border:1px solid #B3B5E3;border-left:4px solid #000184;border-radius:8px;padding:8px 12px}
.fl-node.sel .fl-rect{stroke:#000184;stroke-width:2.6;fill:#F5F5FC}
@media(max-width:900px){.stp-b{grid-template-columns:1fr}.stp-sum{border-right:0;border-bottom:1px solid #E3E6EB}}`;
  function stpCss() { if ($('#stpCss')) return; const s = document.createElement('style'); s.id = 'stpCss'; s.textContent = STP_CSS; document.head.appendChild(s); }
  const inLang = (l, fn) => { const o = lang; lang = l; try { return fn(); } finally { lang = o; } };
  /** 路徑（含編輯中的草稿）→ 每站補上 no，可退回只留前面的站 */
  const pvSteps = (r) => (r.steps || []).map((s, i) => Object.assign({}, s, { no: i + 1, branch: s.branch || '', returnTo: (s.returnTo || []).map(Number).filter((n) => n >= 1 && n <= i) }));
  const pvNext = (steps, s) => steps.find((x) => x.no === s.no + 1 && !!x.branch === !!s.branch);
  const pvNm = (steps, n) => { const x = steps.find((y) => y.no === n); return x ? `${n}. ${L(x.name) || '—'}` : ''; };
  const pvDue = (s) => (s.due ? t('pv_dueN', { n: s.due, u: t(s.dueUnit === 'work' ? 'unitWork' : 'unitCal') }) : t('pv_dueNone'));
  /** 這一站的欄位依賴其他欄位組（showIf.g）時，示意要選的值 */
  function pvDeps(s) {
    const out = [];
    (s.groups || []).forEach((g) => ((CF.fields[g] || {}).fields || []).forEach((f) => {
      if (!f.showIf || !f.showIf.g || f.showIf.g === g || !CF.fields[f.showIf.g]) return;
      const src = CF.fields[f.showIf.g].fields.find((x) => x.key === f.showIf.key);
      const id = `${f.showIf.g}.${f.showIf.key}`;
      if (src && !out.some((d) => d.id === id)) out.push({ id, g: f.showIf.g, key: f.showIf.key, src, def: f.showIf.in[0] });
    }));
    return out;
  }
  function pvSummary(r, steps, s) {
    const snap = Object.assign({}, r, { steps });
    const fills = (s.groups || []).filter((g) => CF.fields[g]).map((g) => {
      const fs = CF.fields[g].fields.filter((f) => !DB().fieldOff(r, g, f)), cond = fs.filter((f) => f.showIf).length;
      const lv = new Set(fs.map((f) => f.lv));
      return `<li>${esc(L(CF.fields[g].name))}${COL()}${esc(t('pv_fc', { n: fs.length, r: fs.filter((f) => f.req).length }))}${cond ? esc(t('pv_cond', { n: cond })) : ''} · ${esc(t(lv.size === 2 ? 'lvBoth' : lv.has('case') ? 'lvCase' : 'lvMember'))}</li>`;
    });
    const mItems = r.monitorItems || [];
    let fill = fills.length ? `<ul>${fills.join('')}</ul>` : '';
    if (s.action === 'monitor') fill += mItems.length ? `<ul>${mItems.map((it) => `<li>${esc(L(it.name) || it.id)} · ${esc(L(MT()[it.type]))}${it.type === 'score' ? ` · ${esc(t('timesV', { n: it.times || 1 }))} · ≥ ${it.target}${it.auto ? ` · ${esc(t('pv_auto'))}` : ''}` : it.type === 'evidence' ? '' : ` · ${it.target}`}</li>`).join('')}</ul>` : esc(t('pv_noItems'));
    if (!fill) fill = esc(t('pv_noFill'));
    const due = s.action === 'monitor' ? t('pv_dueMon', { n: s.due || 0, adj: r.monDaysMin != null && r.monDaysMin !== '' && r.monDaysMax != null && r.monDaysMax !== '' ? t('pv_adj', { a: r.monDaysMin, b: r.monDaysMax }) : '' }) : s.action === 'create' ? t('pv_dueNone') : pvDue(s);
    const rules = [];
    if (s.action === 'reply' && s.postpone && s.postpone.on) rules.push(t('pv_pp', { m: s.postpone.max, d: s.postpone.days }) + (s.postpone.noOnReturn ? t('pv_ppNoRet') : ''));
    const fo = (s.fwdOpts || []).filter((o) => !o.off);
    if (fo.length && ['reply', 'review', 'check', 'monitor'].includes(s.action) && s.no !== 1) rules.push(t('pv_fwdOpts', { o: fo.map(L).join(' / ') }));
    if (['check', 'close'].includes(s.action)) rules.push(t('pv_sod'));
    if (s.action === 'monitor' && s.autoClose) rules.push(t('pv_autoClose'));
    // 往哪走
    const out = [], nx = pvNext(steps, s), nxN = nx ? pvNm(steps, nx.no) : '';
    const firstBr = steps.find((x) => x.branch), monS = steps.find((x) => x.action === 'monitor' && !x.branch);
    if (s.action === 'create') out.push(['', t('pv_o_submit', { to: pvNm(steps, 2) })]);
    else if (['reply'].includes(s.action) && nx) out.push(['', t('pv_o_submit', { to: nxN })]);
    else if (['review', 'check'].includes(s.action) && nx) out.push(['', t('pv_o_approve', { to: nxN })]);
    else if (s.action === 'monitor' && nx) out.push(['', t(DB().monAuto({ items: mItems }) ? 'pv_o_monAuto' : 'pv_o_submit', { to: nxN })]);
    else if (s.action === 'close' && s.branch) out.push(['k', t('pv_o_end', { x: t('closeDisp') })]);
    else if (s.action === 'close') {
      const co = DB().closeOptsOf(snap, s);
      if (!steps.some((x) => x.branch) && !s.closeOpts) out.push(['k', t('pv_o_end', { x: t('closeBtn') })]);
      else {
        if (co.improved.on) out.push(['k', t('pv_o_end', { x: L(co.improved) })]);
        if (co.extend.on && monS) out.push(['r', t('pv_o_ext', { x: L(co.extend), to: pvNm(steps, monS.no) }) + (co.extend.days ? t('pv_extD', { d: co.extend.days }) : '') + (co.extend.max != null ? t('pv_extM', { m: co.extend.max }) : '')]);
        if (co.dispose.on && firstBr) out.push(['x', t('pv_o_to', { x: L(co.dispose), to: pvNm(steps, firstBr.no) })]);
        if (co.cancel.on) out.push(['x', t('pv_o_end', { x: L(co.cancel) })]);
        if (co.extend.on && (co.extend.avgMin != null || co.extend.gainMin != null)) rules.push(t('pv_extThr', { a: co.extend.avgMin ?? '—', g: co.extend.gainMin ?? '—' }));
      }
    } else if (!nx) out.push(['', t('pv_o_submit', { to: '—' })]);
    if (r.appeal && r.appeal.on && s.no === 2) out.push(['r', U(`提出平反 → ${rulePlain(r.appeal.decider)} 審核（${r.appeal.decideDays || 0} 天）；成立 → 改成績後撤案；駁回 → 回到這一站`, `Appeal → reviewed by ${rulePlain(r.appeal.decider)} (${r.appeal.decideDays || 0} days); upheld → score fixed, withdrawn; rejected → back to this step`)]);
    s.returnTo.forEach((n) => out.push(['r', t('pv_o_ret', { to: pvNm(steps, n) }) + t((s.retReasons || []).some((o) => !o.off) ? 'pv_o_retR' : 'pv_o_retN')]));
    if (s.action === 'monitor' && r.monitorItems && r.monitorItems.length && nx) out.push(['x', t(DB().monAuto({ items: mItems }) ? 'pv_o_nofillAuto' : 'pv_o_nofill', { to: nxN })]);
    if (s.no > 1 && !r.noCorrection) out.push(['r', t('pv_o_corr', { to: pvNm(steps, 1) })]);
    // 從哪來
    const inc = [];
    if (s.no === 1) inc.push(t('pv_i_create'));
    const prev = steps.find((x) => x.no === s.no - 1 && !!x.branch === !!s.branch);
    if (prev) inc.push(t('pv_i_prev', { from: pvNm(steps, prev.no) }));
    if (firstBr && s.no === firstBr.no) { const mc = steps.find((x) => x.action === 'close' && !x.branch); if (mc) inc.push(t('pv_i_disp', { from: pvNm(steps, mc.no) })); }
    steps.filter((x) => x.returnTo.includes(s.no)).forEach((x) => inc.push(t('pv_i_ret', { from: pvNm(steps, x.no) })));
    if (monS && s.no === monS.no) steps.filter((x) => x.action === 'close' && !x.branch && DB().closeOptsOf(snap, x).extend.on).forEach((x) => inc.push(t('pv_i_ext', { from: pvNm(steps, x.no) })));
    if (s.no === 1 && !r.noCorrection) inc.push(t('pv_i_corr'));
    return `<dl><dt>${esc(t('pv_who'))}</dt><dd><b>${esc(rulePlain(s.assignee))}</b><span class="sub">${esc(t('pv_whoNote'))}</span></dd>
      <dt>${esc(t('pv_due'))}</dt><dd>${esc(due)}</dd>
      <dt>${esc(t('pv_fill'))}</dt><dd>${fill}</dd>
      ${rules.length ? `<dt>${esc(t('pv_rules'))}</dt><dd><ul>${rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd>` : ''}
      <dt>${esc(t('pv_out'))}</dt><dd><div class="stp-go">${out.map(([c, x]) => `<div class="${c}">${esc(x)}</div>`).join('')}</div></dd>
      <dt>${esc(t('pv_in'))}</dt><dd><ul>${[...new Set(inc)].map((x) => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul></dd></dl>`;
  }
  /** 處理人畫面（用 pvLang 的語言畫） */
  function pvScreen(r, steps, s) {
    const snap = Object.assign({}, r, { steps });
    vSnap = r;
    const deps = pvDeps(s), all = {};
    deps.forEach((d) => { all[d.g] = Object.assign(all[d.g] || {}, { [d.key]: pvDemo[d.id] ?? d.def }); });
    const blocks = (lv, prefix) => (s.groups || []).filter((g) => CF.fields[g]).map((g) => groupBlock(g, lv, {}, true, prefix, Object.assign({}, all, { [g]: {} }))).join('');
    const caseB = blocks('case', 'pvcase'), memB = blocks('member', 'pvm');
    const gs = (s.groups || []).filter((g) => CF.fields[g]).map((g) => L(CF.fields[g].name));
    const items = r.monitorItems || [];
    const mon = items.length ? { items: items.map((it) => Object.assign({}, it)), days: (steps.find((x) => x.action === 'monitor') || {}).due || 0, startAt: 0, endAt: 0, autoItems: items.filter((it) => it.type === 'score' && it.auto).map((it) => it.id) } : null;
    const c = { id: 'ACT-DEMO', status: 'open', step: s.no, snap, members: [{ id: 'pv', email: '', status: 'active' }], fields: { m: {} }, postponed: {}, ppN: {}, retN: {}, monitor: ['monitor', 'close'].includes(s.action) ? mon : null, _monOk: pvDemo.met !== false };
    const monBox = s.action === 'monitor' && mon ? `<div class="stp-mem">${mon.items.map((it) => `<div><b>${esc(L(it.name) || it.id)}</b> <span class="sub" style="display:inline">${esc(L(MT()[it.type]))}${it.type === 'score' ? ` · ${esc(t('timesV', { n: it.times || 1 }))} · ≥ ${it.target}` : ''}</span></div>${it.type === 'score' && it.auto ? `<div class="sub" style="margin:0">${esc(t('autoNote'))}</div>` : ''}`).join('')}</div>` : '';
    return `${r.appeal && r.appeal.on && s.no === 2 ? `<div class="banner warn">${esc(U('這一站會先讓處理人選「回覆 RCA」或「提出平反」；下面是選回覆 RCA 時的畫面。', 'The handler first chooses to reply with the RCA or to appeal. Below is the RCA screen.'))}</div>` : ''}${s.no === 1 ? `<div class="banner info">${esc(t('pv_createNote'))}</div>` : ''}
      ${gs.length && s.action !== 'create' ? `<div class="banner info"><b>Action${COL()}</b>${esc(t('fillBelow', { g: gs.join(lang === 'en' ? ', ' : '、'), btn: t(['review', 'check'].includes(s.action) ? 'approve' : 'submit') }))}</div>` : ''}
      ${monBox}
      ${caseB ? `<div class="stp-mem"><b>${esc(t('pv_case'))}</b>${caseB}</div>` : ''}
      ${memB ? `<div class="stp-mem"><b>${esc(t('pv_member'))}</b>${memB}</div>` : ''}
      ${gs.length && !caseB && !memB ? `<div class="banner info">${esc(t('pv_noneShown'))}</div>` : ''}
      ${yourStep(c, s, null, false)}`;
  }
  function pvDemoBar(s, steps) {
    const parts = pvDeps(s).map((d) => `<label class="row" style="gap:6px">${esc(t('pv_demoDep', { g: L(CF.fields[d.g].name), f: L(d.src.name) }))}<select class="in" data-pvd="${esc(d.id)}">${(d.src.opts || []).map((o) => `<option value="${esc(o)}" ${(pvDemo[d.id] ?? d.def) === o ? 'selected' : ''}>${esc(L(CF.opts[o]) || o)}</option>`).join('')}</select></label>`);
    if (s.action === 'close' && !s.branch && (steps.some((x) => x.branch) || s.closeOpts)) parts.push(`<span>${esc(t('pv_demoMon'))}</span><div class="seg"><button type="button" data-pvm="1" class="${pvDemo.met !== false ? 'on' : ''}">${esc(t('pv_met'))}</button><button type="button" data-pvm="0" class="${pvDemo.met === false ? 'on' : ''}">${esc(t('pv_notMet'))}</button></div>`);
    if ((s.groups || []).some((g) => CF.fields[g] && CF.fields[g].fields.some((f) => f.showIf && (!f.showIf.g || f.showIf.g === g)))) parts.push(`<span class="sub" style="margin:0">${esc(t('pv_tryCond'))}</span>`);
    return parts.length ? `<div class="stp-demo"><b class="sub" style="margin:0">${esc(t('pv_demo'))}</b>${parts.join('')}</div>` : '';
  }
  function pvHtml() {
    const r = pvRoute; if (!r) return '';
    const steps = pvSteps(r);
    if (!steps.length) return '';
    pvNo = Math.max(1, Math.min(pvNo, steps.length));
    if (!pvLang) pvLang = lang === 'en' ? 'en' : 'zh';
    const s = steps[pvNo - 1];
    const scr = inLang(pvLang, () => pvScreen(r, steps, s));
    return `<div class="stp-h"><h3>${esc(t('pv_title'))} · ${esc(pvNm(steps, s.no))}</h3><span class="pill mine">${esc(t('a_' + s.action))}</span>${s.branch ? ` <span class="pill late">${esc(t('br_disp'))}</span>` : ''}
        <span class="spacer"></span><span class="sub" style="margin:0">${esc(t('pv_lang'))}</span><div class="seg"><button type="button" data-pvl="zh" class="${pvLang === 'zh' ? 'on' : ''}">中文</button><button type="button" data-pvl="en" class="${pvLang === 'en' ? 'on' : ''}">EN</button></div>
        <button class="btn sm" type="button" data-pvgo="-1" ${pvNo > 1 ? '' : 'disabled'}>${esc(t('pv_prev'))}</button><button class="btn sm" type="button" data-pvgo="1" ${pvNo < steps.length ? '' : 'disabled'}>${esc(t('pv_next'))}</button>
        <button class="btn sm" type="button" data-pvset>${esc(t('pv_toSet'))}</button></div>
      <div class="stp-b"><div class="stp-sum">${pvSummary(r, steps, s)}</div>
        <div class="stp-scr"><div class="stp-cap">${esc(t('pv_screen', { who: rulePlain(s.assignee) }))}</div>${pvDemoBar(s, steps)}${scr}
          <div class="stp-res">${pvMsg || esc(t('pv_resNone'))}</div></div></div>`;
  }
  /** 按下示意畫面的按鈕：說明案件會去哪 */
  function pvExplain(box, a) {
    const r = pvRoute, steps = pvSteps(r), s = steps[pvNo - 1];
    const go = (n) => { const x = steps.find((y) => y.no === n); return x ? t('pv_r_next', { to: pvNm(steps, n), who: rulePlain(x.assignee), due: x.due ? t('pv_r_dueN', { n: x.due }) : '' }) : t('pv_r_close'); };
    const nx = pvNext(steps, s), firstBr = steps.find((x) => x.branch), monS = steps.find((x) => x.action === 'monitor' && !x.branch);
    if (a === 'save') return t('pv_r_save');
    if (a === 'submit' || a === 'approve' || a === 'nofill') return nx ? go(nx.no) : t('pv_r_close');
    if (a === 'resubmit') return t('pv_r_resub');
    if (a === 'postpone') return t('pv_r_pp');
    if (a === 'return') { const n = Number(($('#retTo', box) || {}).value) || s.returnTo[0]; const x = steps.find((y) => y.no === n); return t('pv_r_ret', { to: pvNm(steps, n), who: x ? rulePlain(x.assignee) : '—' }); }
    if (a === 'extend') return monS ? t('pv_r_ext', { to: pvNm(steps, monS.no) }) : '';
    if (a === 'dispose') return firstBr ? go(firstBr.no) : '';
    if (a === 'cancel') return t('pv_r_cancel');
    if (a === 'close') return t('pv_r_close');
    return '';
  }
  function renderPv(body) {
    const box = $('#stPv', body); if (!box) return;
    box.innerHTML = pvHtml();
    $$('[data-fl]', body).forEach((g) => g.classList.toggle('sel', Number(g.dataset.fl) === pvNo - 1));
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.pvl) { pvLang = b.dataset.pvl; pvMsg = ''; renderPv(body); return; }
      if (b.dataset.pvgo) { pvNo += Number(b.dataset.pvgo); pvMsg = ''; renderPv(body); return; }
      if (b.dataset.pvm) { pvDemo.met = b.dataset.pvm === '1'; pvMsg = ''; renderPv(body); return; }
      if (b.dataset.pvset != null) { pvJump(body); return; }
      if (b.dataset.a) { e.preventDefault(); pvMsg = `<b>${esc(t('pv_res', { b: b.textContent.trim() }))}</b>${esc(pvExplain(box, b.dataset.a))}`; $('.stp-res', box).innerHTML = pvMsg; }
    };
    box.onchange = (e) => { const d = e.target.dataset && e.target.dataset.pvd; if (d) { pvDemo[d] = e.target.value; pvMsg = ''; renderPv(body); } };
  }
  /** 跳到這站的設定：檢視時捲到表格那一列；編輯時打開那一站的設定面板 */
  function pvJump(body) {
    const i = pvNo - 1;
    const sel = $(`[data-sel="${i}"]`, body);
    if (sel) { sel.click(); setTimeout(() => { const p = $('.spanel', document); if (p) p.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 0); return; }
    const tr = $(`[data-si="${i}"]`, body) || $(`[data-row="${i}"]`, body);
    if (!tr) return;
    $$('tr.hl', body).forEach((x) => x.classList.remove('hl'));
    tr.classList.add('hl');
    tr.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function cfgRoutes(body, editing, draftIn) {
    const cf = CF.conf;
    const keys = Object.keys(cf.routes);
    if (!cfgRoute || !cf.routes[cfgRoute]) cfgRoute = keys[0] || '';
    const isNew = draftIn && draftIn.isNew;
    const r = draftIn || JSON.parse(JSON.stringify(cf.routes[cfgRoute] || { type: Object.keys(cf.caseTypes)[0], name: { zh: '', en: '' }, version: 1, active: true, steps: [] }));
    if (!draftIn) (r.steps || []).forEach((st) => {
      // 已儲存的選項只能停用，不能刪
      [st.retReasons, st.fwdOpts, st.noFill, st.postpone && st.postpone.reasons].forEach((l) => (l || []).forEach((o) => { o.old = true; }));
      if (st.action === 'monitor' && !(st.noFill || []).length) st.noFill = DB().NOFILL_DEFAULT.map((o) => Object.assign({}, o));
      // 舊路徑升級成每站設定（12/18）：延期原本是整條路徑的天數上限、延長次數也是路徑設定
      if (st.action === 'reply' && st.postpone === undefined) st.postpone = r.postponeDays ? { on: true, max: r.postponeDays, days: 1, noOnReturn: false, reasons: DB().PP_DEFAULT.map((o) => Object.assign({}, o)) } : null;
      if (st.action === 'close' && !st.branch && !st.closeOpts) st.closeOpts = JSON.parse(JSON.stringify(DB().closeOptsOf(r, st)));
    });
    const typeName = (x) => L(cf.caseTypes[x.type] && cf.caseTypes[x.type].name);
    const pills = keys.map((k) => { const x = cf.routes[k]; return `<button type="button" class="rpill ${k === cfgRoute && !isNew ? 'on' : ''}" data-rk="${esc(k)}">${esc(typeName(x))} · ${esc(L(x.name))} · v${x.version}${x.active ? '' : ` · ${esc(t('inactive'))}`}</button>`; }).join('');
    const actName = (a) => t('a_' + a);
    const grpNames = (gs) => (gs || []).map((g) => L(CF.fields[g].name)).join('、') || '—';
    const lvOf = (gs) => { const lv = new Set(); (gs || []).forEach((g) => CF.fields[g].fields.forEach((f) => lv.add(f.lv))); return lv.size === 2 ? t('lvBoth') : lv.has('case') ? t('lvCase') : lv.has('member') ? t('lvMember') : '—'; };
    // 退回原因選項（12/18）：有設定「可退回到」的步驟才出現；不設選項就只寫 Remark
    const retReasonRow = (s, i) => ((s.returnTo || []).length ? `<tr data-rr="${i}"><td></td><td colspan="7"><div class="rr-box"><div class="sub" style="margin:0 0 4px">${esc(t('rrLead'))}</div>
        ${(s.retReasons || []).map((o, j) => `<div class="rr-row" data-ro="${j}"><input class="in" data-o="zh" value="${esc(o.zh)}" placeholder="中文"><input class="in" data-o="en" value="${esc(o.en)}" placeholder="English"><input type="hidden" data-o="k" value="${esc(o.k)}">
          ${o.old ? `<label class="ck"><input type="checkbox" data-o="off" ${o.off ? 'checked' : ''}> ${esc(t('feOff'))}</label>` : `<button class="btn sm ghost danger" type="button" data-rodel="${j}">${esc(t('remove'))}</button>`}</div>`).join('')}
        <button class="btn sm" type="button" data-roadd="${i}">${esc(t('feAddOpt'))}</button></div></td></tr>` : '');
    // ───── 每站設定面板（12/18）：左邊站點清單，右邊這一站的設定 ─────
    const PFX = { fwd: 'f_', ret: 'r_', pp: 'p_', nf: 'n_' };
    const optEd = (key, list, lead) => `<div class="rr-box" data-ol="${key}"><div class="sub" style="margin:0 0 4px">${esc(lead)}</div>
        ${(list || []).map((o, j) => `<div class="rr-row" data-oi="${j}"><input class="in" data-o="zh" value="${esc(o.zh)}" placeholder="中文"><input class="in" data-o="en" value="${esc(o.en)}" placeholder="English"><input type="hidden" data-o="k" value="${esc(o.k)}"><input type="hidden" data-o="old" value="${o.old ? 1 : ''}">
          ${o.old ? `<label class="ck"><input type="checkbox" data-o="off" ${o.off ? 'checked' : ''}> ${esc(t('feOff'))}</label>` : `<button class="btn sm ghost danger" type="button" data-oldel="${key}|${j}">${esc(t('remove'))}</button>`}</div>`).join('')}
        <button class="btn sm" type="button" data-oladd="${key}">${esc(t('feAddOpt'))}</button></div>`;
    const selI = Math.max(0, Math.min(r._sel || 0, r.steps.length - 1));
    const stepEditor = () => {
      const s = r.steps[selI] || { name: { zh: '', en: '' } };
      const unitTxt = (x) => t(x.dueUnit === 'work' ? 'unitWork' : 'unitCal');
      const list = r.steps.map((x, i) => `<button type="button" class="sitem ${i === selI ? 'on' : ''} ${x.branch ? 'br' : ''}" data-sel="${i}"><b>${i + 1}. ${esc(L(x.name) || '—')}</b><span class="sub">${esc(actName(x.action))} · ${esc(rulePlain(x.assignee))} · ${x.due || 0} ${esc(unitTxt(x))}</span></button>`).join('');
      const blk = (title, inner, isNew) => `<div class="pblk"><h4>${esc(title)}${isNew ? '' : ''}</h4>${inner}</div>`;
      const basic = `<div class="pgrid">
          <label>${esc(t('nameZh'))}<input class="in" data-p="zh" value="${esc(s.name.zh)}"></label><label>${esc(t('nameEn'))}<input class="in" data-p="en" value="${esc(s.name.en)}"></label>
          <label>${esc(t('action'))}<select class="in" data-p="action">${['create', 'review', 'reply', 'check', 'monitor', 'close'].map((a) => `<option value="${a}" ${s.action === a ? 'selected' : ''}>${esc(actName(a))}</option>`).join('')}</select></label>
          <label>${esc(t('assignee'))}<select class="in" data-p="assignee">${ruleOptions(s.assignee)}</select></label>
          <label>${esc(t('branchL'))}<select class="in" data-p="branch"><option value="">${esc(t('br_main'))}</option><option value="disp" ${s.branch ? 'selected' : ''}>${esc(t('br_disp'))}</option></select></label>
          <label>${esc(t('dueDays'))}<span class="row" style="flex-wrap:nowrap"><input class="in num" type="number" min="0" data-p="due" value="${s.due || 0}"><select class="in" data-p="dueUnit" style="width:auto"><option value="">${esc(t('unitCal'))}</option><option value="work" ${s.dueUnit === 'work' ? 'selected' : ''}>${esc(t('unitWork'))}</option></select></span></label></div>`;
      const groups = `<div class="row" style="gap:4px 16px">${Object.entries(CF.fields).map(([g, d]) => `<label class="ck"><input type="checkbox" data-g="${g}" ${(s.groups || []).includes(g) ? 'checked' : ''}> ${esc(L(d.name))}</label>`).join('')}</div>${s.action === 'monitor' ? `<div class="sub">${esc(t('monInCell', { n: (r.monitorItems || []).length }))}</div>` : ''}`;
      const fwd = ['reply', 'review', 'check', 'monitor'].includes(s.action) ? blk(t('pFwd'), optEd('fwd', s.fwdOpts, t('pFwdLead'))) : '';
      const prev = r.steps.slice(0, selI).map((x, i) => ({ n: i + 1, x }));
      const ret = selI > 0 && s.action !== 'create' ? blk(t('pRet'), `<div class="row" style="gap:4px 16px"><span class="fl" style="margin:0">${esc(t('retTo'))}</span>${prev.map(({ n, x }) => `<label class="ck"><input type="checkbox" data-ret="${n}" ${(s.returnTo || []).map(Number).includes(n) ? 'checked' : ''}> ${n}. ${esc(L(x.name) || '—')}</label>`).join('')}</div>
          ${(s.returnTo || []).length ? optEd('ret', s.retReasons, t('rrLead')) : ''}`) : '';
      const ppo = s.postpone || null;
      const pp = s.action === 'reply' ? blk(t('pPp'), `<div class="row"><label class="ck"><input type="checkbox" data-p="ppOn" ${ppo && ppo.on ? 'checked' : ''}> ${esc(t('ppOnL'))}</label>
          ${ppo && ppo.on ? `<span class="fl" style="margin:0">${esc(t('ppMax'))}</span><input class="in num" type="number" min="1" data-p="ppMax" value="${ppo.max || 1}"><span>${esc(t('ppMaxU'))}</span><input class="in num" type="number" min="1" data-p="ppDays" value="${ppo.days || 1}"><span>${esc(t('ppDaysU'))}</span>
          <label class="ck"><input type="checkbox" data-p="ppNoRet" ${ppo.noOnReturn ? 'checked' : ''}> ${esc(t('ppNoRet'))}</label>` : ''}</div>
          ${ppo && ppo.on ? optEd('pp', ppo.reasons, t('ppReasonsLead')) : ''}`) : '';
      const mon = s.action === 'monitor' ? blk(t('pMon'), `<label class="ck"><input type="checkbox" data-p="autoClose" ${s.autoClose ? 'checked' : ''}> ${esc(t('autoCloseL'))}</label>
          ${optEd('nf', s.noFill, t('noFillLead'))}`) : '';
      const baseOpts = Object.entries(CF.fields).flatMap(([g, d]) => d.fields.filter((f) => ['line', 'int'].includes(f.type)).map((f) => [`${g}|${f.key}`, `${L(d.name)} · ${L(f.name)}`]));
      const co = s.closeOpts;
      const coRow = (k) => `<div class="corow" data-co="${k}"><label class="ck"><input type="checkbox" data-c="on" ${co[k].on ? 'checked' : ''}> ${esc(t('co_' + k))}</label><input class="in" data-c="zh" value="${esc(co[k].zh)}"><input class="in" data-c="en" value="${esc(co[k].en)}"></div>`;
      const close = s.action === 'close' && !s.branch && co ? blk(t('pClose'), `<div class="sub" style="margin:0 0 6px">${esc(t('pCloseLead'))}</div>${coRow('improved')}${coRow('extend')}
          <div class="cothr"><span>${esc(t('coMax'))}</span><input class="in num" type="number" min="0" data-x="max" value="${co.extend.max ?? ''}" placeholder="${esc(t('noLimit'))}"><span>${esc(t('coMaxU'))}</span>
            <span>${esc(t('coDays'))}</span><input class="in num" type="number" min="1" data-x="days" value="${co.extend.days ?? ''}" placeholder="${esc(t('coDaysPh'))}"><span>${esc(t('coDaysU'))}</span></div>
          <div class="cothr"><span>${esc(t('coThr'))}</span><input class="in num" type="number" data-x="avgMin" value="${co.extend.avgMin ?? ''}" placeholder="—"><span>${esc(t('coThr2'))}</span><input class="in num" type="number" data-x="gainMin" value="${co.extend.gainMin ?? ''}" placeholder="—"><span>${esc(t('coThr3'))}</span>
            <select class="in" data-x="base" style="width:auto"><option value="">${esc(t('coBasePick'))}</option>${baseOpts.map(([v, n]) => `<option value="${esc(v)}" ${co.extend.base === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
          ${coRow('dispose')}${coRow('cancel')}<div class="sub">${esc(t('coCancelNote'))}</div>`) : '';
      const panel = `<div class="spanel"><div class="ph"><h3>${selI + 1}. ${esc(L(s.name) || '—')}</h3><span class="spacer"></span><button class="btn sm ghost" type="button" data-mv="-1" ${selI ? '' : 'disabled'}>${esc(t('moveUp'))}</button><button class="btn sm ghost" type="button" data-mv="1" ${selI < r.steps.length - 1 ? '' : 'disabled'}>${esc(t('moveDown'))}</button><button class="btn sm ghost danger" type="button" data-del>${esc(t('delStep'))}</button></div>
        ${blk(t('pBasic'), basic)}${blk(t('groups'), groups)}${fwd}${ret}${pp}${mon}${close}</div>`;
      return `<div class="slayout" id="stepTbl"><div class="slist">${list}</div>${panel}</div>`;
    };
    const rows = r.steps.map((s, i) => editing ? `<tr data-si="${i}">
        <td>${i + 1}</td>
        <td><input class="in" data-f="zh" value="${esc(s.name.zh)}" placeholder="中文"><input class="in" data-f="en" value="${esc(s.name.en)}" placeholder="English">
          <select class="in" data-f="branch"><option value="">${esc(t('br_main'))}</option><option value="disp" ${s.branch ? 'selected' : ''}>${esc(t('br_disp'))}</option></select></td>
        <td><select class="in" data-f="action">${['create', 'review', 'reply', 'check', 'monitor', 'close'].map((a) => `<option value="${a}" ${s.action === a ? 'selected' : ''}>${esc(actName(a))}</option>`).join('')}</select></td>
        <td><select class="in" data-f="assignee">${ruleOptions(s.assignee)}</select></td>
        <td>${s.action === 'monitor' ? `<div class="sub" style="margin:0">${esc(t('monInCell', { n: (r.monitorItems || []).length }))}</div>`
          : Object.entries(CF.fields).filter(([g]) => g !== 'MONITOR' || (s.groups || []).includes(g)).map(([g, d]) => `<label class="ck"><input type="checkbox" data-g="${g}" ${(s.groups || []).includes(g) ? 'checked' : ''}> ${esc(L(d.name))}</label>`).join('')}</td>
        <td><input class="in num" type="number" min="0" data-f="due" value="${s.due || 0}"></td>
        <td><input class="in" data-f="ret" value="${esc((s.returnTo || []).join(', '))}" placeholder="1, 3"></td>
        <td class="nowrap"><button class="btn sm ghost" type="button" data-mv="-1">↑</button><button class="btn sm ghost" type="button" data-mv="1">↓</button><button class="btn sm ghost danger" type="button" data-del>${esc(t('remove'))}</button></td></tr>${retReasonRow(s, i)}`
      : `<tr data-row="${i}"><td>${s.no}</td><td>${esc(L(s.name))}${s.branch ? ` <span class="pill late">${esc(t('br_disp'))}</span>` : ''}</td><td>${esc(actName(s.action))}${['check', 'close'].includes(s.action) ? ` <span class="pill">${esc(t('sod'))}</span>` : ''}</td><td>${esc(rulePlain(s.assignee))}</td><td>${s.action === 'monitor' ? esc(t('monInCellV', { n: (r.monitorItems || []).length })) : esc(grpNames(s.groups))}</td><td>${s.action === 'monitor' ? esc(t('lvMember')) : esc(lvOf(s.groups))}</td><td>${s.due || '—'}</td><td>${(s.returnTo || []).length ? esc(t('stepN', { n: s.returnTo.join(t('or')) })) + ((s.retReasons || []).filter((o) => !o.off).length ? `<div class="sub" style="margin:0">${esc(t('rrCount', { n: s.retReasons.filter((o) => !o.off).length }))}</div>` : '') : '—'}</td></tr>`).join('');
    const head = editing ? `<th style="width:4%">#</th><th style="width:18%">${esc(t('stepName'))}</th><th style="width:11%">${esc(t('action'))}</th><th style="width:17%">${esc(t('assignee'))}</th><th style="width:20%">${esc(t('groups'))}</th><th style="width:7%">${esc(t('dueDays'))}</th><th style="width:9%">${esc(t('retTo'))}</th><th></th>`
      : `<th style="width:6%">${esc(t('stepNo'))}</th><th style="width:16%">${esc(t('stepName'))}</th><th style="width:11%">${esc(t('action'))}</th><th style="width:20%">${esc(t('assignee'))}</th><th style="width:20%">${esc(t('groups'))}</th><th style="width:9%">${esc(t('level'))}</th><th style="width:8%">${esc(t('dueDays'))}</th><th style="width:10%">${esc(t('retTo'))}</th>`;
    const meta = editing ? `<section class="box"><div class="fgrid">
        <label>${esc(t('routeCode'))}<input class="in" id="rKey" value="${esc(isNew ? '' : cfgRoute)}" ${isNew ? '' : 'disabled'} placeholder="WJ_REPEAT"></label>
        <label>${esc(t('type'))}<select class="in" id="rType">${Object.entries(cf.caseTypes).map(([k, x]) => `<option value="${esc(k)}" ${r.type === k ? 'selected' : ''}>${esc(L(x.name))}</option>`).join('')}</select></label>
        <label>${esc(t('routeName'))}（中文）<input class="in" id="rZh" value="${esc(r.name.zh)}"></label>
        <label>${esc(t('routeName'))}（English）<input class="in" id="rEn" value="${esc(r.name.en)}"></label>
        <label class="ck"><input type="checkbox" id="rAct" ${r.active ? 'checked' : ''}> ${esc(t('activeRoute'))}</label></div></section>` : '';
    const disputes = `<section class="box"><h2>${esc(t('disputesTitle'))}</h2>
      <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(t('route'))}</th><th>${esc(t('decidedBy'))}</th><th>${esc(t('arbiter'))}</th><th>${esc(t('correctionOwner'))}</th></tr></thead><tbody>
      ${editing ? `<tr><td>${esc(L(r.name) || '—')}</td><td><select class="in" id="dDec">${ruleOptions(r.disputeDecider, true)}</select></td><td><select class="in" id="dArb">${ruleOptions(r.appealArbiter, true)}</select></td><td><select class="in" id="dCor">${ruleOptions(r.correctionOwner, true)}</select></td></tr>`
        : keys.map((k) => { const x = cf.routes[k]; const v = (q) => (q ? esc(rulePlain(q)) : `<span class="soft">${esc(t('none'))}</span>`); return `<tr><td>${esc(typeName(x))} · ${esc(L(x.name))}</td><td>${v(x.disputeDecider)}</td><td>${v(x.appealArbiter)}</td><td>${v(x.correctionOwner)}</td></tr>`; }).join('')}
      </tbody></table></div><p class="note2">${esc(t('disputesNote'))}</p></section>`;
    // 觀察項目（Spec 4.6）：類型固定，路徑只設定名稱、目標、起案人可調整的範圍
    const mItems = r.monitorItems || [];
    const typeOpts = (sel) => Object.entries(MT()).map(([k, x]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(L(x))}</option>`).join('');
    const rng = (a, b) => (a != null && b != null ? `（${t('adjShort')} ${a}–${b}）` : '');
    const extra = (it) => (it.type === 'daily' ? t('minDaysV', { n: it.minDays || 1 }) + rng(it.extraMin, it.extraMax) : it.type === 'rate' ? t('minSampleV', { n: it.minSample || 0 }) + rng(it.extraMin, it.extraMax) : it.type === 'evidence' ? (it.evidenceReq !== false ? t('linkReq') : '') : it.type === 'score' ? t('timesV', { n: it.times || 1 }) + rng(it.extraMin, it.extraMax) : '');
    const monStepR = (r.steps || []).find((s) => s.action === 'monitor');
    const periodRow = monStepR ? (editing
      ? `<div class="micard"><div class="mirow"><span class="lab">${esc(t('periodL'))}</span><span class="sent">${esc(t('p_def', { n: monStepR.due || 0 }))}</span></div>
          <div class="mirow"><span class="lab">${esc(t('r_adj'))}</span><span class="sent">${esc(t('p_adj'))} <input class="in num" type="number" id="pdMin" value="${r.monDaysMin ?? ''}" placeholder="${esc(t('lowest'))}"> ${esc(t('to'))} <input class="in num" type="number" id="pdMax" value="${r.monDaysMax ?? ''}" placeholder="${esc(t('highest'))}"> ${esc(t('dayUnit'))} <span class="soft">${esc(t('r_blankFixed'))}</span></span></div></div>`
      : `<div class="sub" style="margin:0">${esc(t('periodL'))}${COL()}${esc(t('days', { n: monStepR.due || 0 }))}${esc(rng(r.monDaysMin, r.monDaysMax))}</div>`) : '';
    // 編輯：每個觀察項目一張卡片，條件寫成一句話（12/13 改版，原本表格太擠看不懂）
    const nIn = (k, v, ph) => `<input class="in num" type="number" data-k="${k}" value="${v ?? ''}" placeholder="${esc(ph || '')}">`;
    const dirSel = (it) => `<select class="in dir" data-k="dir"><option value="ge" ${it.dir !== 'le' ? 'selected' : ''}>${esc(t('opGe'))}</option><option value="le" ${it.dir === 'le' ? 'selected' : ''}>${esc(t('opLe'))}</option></select>`;
    const ruleLine = (it) => {
      const u = L(MT()[it.type].unit);
      if (it.type === 'caselog') return `${esc(t('r_case1'))} ${nIn('target', it.target)} ${esc(u)}${esc(t('r_case2'))}`;
      if (it.type === 'score') return `${esc(t('r_score'))} ≥ ${nIn('target', it.target)} %，${esc(t('xScore'))} ${nIn('extra', it.times || 1)} ${esc(t('r_times'))}
        <span class="gap"></span>${esc(t('judgeL'))} <select class="in" data-k="judge" style="width:auto">${['count', 'each', 'avg'].map((j) => `<option value="${j}" ${(it.judge || 'count') === j ? 'selected' : ''}>${esc(t('judge_' + j))}</option>`).join('')}</select>
        ${it.judge === 'avg' ? `${esc(t('judgeN'))} ${nIn('n', it.n || 3)} ${esc(t('judgeNU'))}` : ''}
        <label class="ck" style="margin-left:12px"><input type="checkbox" data-k="auto" ${it.auto ? 'checked' : ''}> ${esc(t('autoL'))}</label>`;
      if (it.type === 'report') return `${esc(t('r_report'))} ${nIn('target', it.target)} ${esc(u)}`;
      if (it.type === 'evidence') return `${esc(t('r_evidence'))}<label class="ck" style="margin-left:12px"><input type="checkbox" data-k="evreq" ${it.evidenceReq !== false ? 'checked' : ''}> ${esc(t('r_evLink'))}</label>`;
      if (it.type === 'daily') return `${esc(t('r_daily1'))} ${dirSel(it)} ${nIn('target', it.target)}${esc(t('r_daily2'))} ${nIn('extra', it.minDays || 1)} ${esc(t('r_daily3'))}`;
      if (it.type === 'rate') return `${esc(t('r_rate1'))} ${dirSel(it)} ${nIn('target', it.target)} %${esc(t('r_rate2'))} ${nIn('extra', it.minSample || 0)} ${esc(t('r_rate3'))}`;
      return '';
    };
    const adjLine = (it) => {
      if (it.type === 'evidence') return `<span class="soft">${esc(t('r_noAdj'))}</span>`;
      let h = `${esc(t('r_adjTarget'))} ${nIn('min', it.min, t('lowest'))} ${esc(t('to'))} ${nIn('max', it.max, t('highest'))}`;
      if (it.type === 'daily') h += `<span class="gap"></span>${esc(t('r_adjDays'))} ${nIn('exMin', it.extraMin, t('lowest'))} ${esc(t('to'))} ${nIn('exMax', it.extraMax, t('highest'))}`;
      if (it.type === 'score') h += `<span class="gap"></span>${esc(t('r_adjTimes'))} ${nIn('exMin', it.extraMin, t('lowest'))} ${esc(t('to'))} ${nIn('exMax', it.extraMax, t('highest'))}`;
      if (it.type === 'rate') h += `<span class="gap"></span>${esc(t('r_adjSample'))} ${nIn('exMin', it.extraMin, t('lowest'))} ${esc(t('to'))} ${nIn('exMax', it.extraMax, t('highest'))}`;
      return h + ` <span class="soft">${esc(t('r_blankFixed'))}</span>`;
    };
    const miCards = mItems.map((it, i) => `<div class="micard" data-mi2="${i}"><input type="hidden" data-k="id" value="${esc(it.id)}">
        <div class="mihead"><b>${esc(t('itemN', { n: i + 1 }))}</b><input class="in" data-k="zh" value="${esc(it.name.zh)}" placeholder="${esc(t('nameZh'))}"><input class="in" data-k="en" value="${esc(it.name.en)}" placeholder="${esc(t('nameEn'))}">
          <label class="ck" title="${esc(t('mustHint'))}"><input type="checkbox" data-k="req" ${it.required !== false ? 'checked' : ''}> ${esc(t('mustWatch'))}</label><button class="btn sm ghost danger" type="button" data-mdel>${esc(t('remove'))}</button></div>
        <div class="mirow"><span class="lab">${esc(t('itemType'))}</span><select class="in" data-k="type" style="width:auto">${typeOpts(it.type)}</select><span class="sub" style="margin:0">${esc(t('th_' + it.type))}</span></div>
        <div class="mirow"><span class="lab">${esc(t('r_rule'))}</span><span class="sent">${ruleLine(it)}</span></div>
        <div class="mirow"><span class="lab">${esc(t('r_adj'))}</span><span class="sent">${adjLine(it)}</span></div></div>`).join('');
    // 觀察項目屬於動作是「追蹤」的那一步（12/15）：沒有追蹤步驟就不顯示
    const monIdxR = (r.steps || []).findIndex((s) => s.action === 'monitor');
    const monHead = monIdxR < 0 ? '' : `${esc(t('monitorTitle'))} <span class="h-sub">${esc(t('monOfStep', { n: monIdxR + 1, name: L(r.steps[monIdxR].name) || '—' }))}</span>`;
    const monitor = editing ? `<section class="box"><h2>${monHead}</h2>${periodRow}
      ${miCards || `<div class="soft small">${esc(t('noItems'))}</div>`}
      <div class="row"><button class="btn sm" type="button" id="addItem">${esc(t('addItem'))}</button></div>
      <div class="explain"><div>${esc(t('typeGuide'))}</div><div>${esc(t('adjExplain2'))}</div></div></section>`
      : `<section class="box"><h2>${monHead}</h2>${periodRow}
      <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:12%">${esc(t('itemCode'))}</th><th style="width:22%">${esc(t('itemName'))}</th><th style="width:14%">${esc(t('itemType'))}</th><th style="width:10%">${esc(t('target'))}</th><th style="width:16%">${esc(t('adjRange'))}</th><th style="width:14%">${esc(t('itemExtra'))}</th><th>${esc(t('mustCol'))}</th>${editing ? '<th></th>' : ''}</tr></thead><tbody>
      ${mItems.map((it, i) => editing ? `<tr data-mi2="${i}"><td><input class="in" data-k="id" value="${esc(it.id)}"></td><td><input class="in" data-k="zh" value="${esc(it.name.zh)}" placeholder="中文"><input class="in" data-k="en" value="${esc(it.name.en)}" placeholder="English"></td>
          <td><select class="in" data-k="type">${typeOpts(it.type)}</select><div class="sub">${esc(t('th_' + it.type))}</div></td>
          <td>${['daily', 'rate'].includes(it.type) ? `<select class="in" data-k="dir" style="margin-bottom:6px"><option value="ge" ${it.dir !== 'le' ? 'selected' : ''}>${esc(t('dirGe'))}</option><option value="le" ${it.dir === 'le' ? 'selected' : ''}>${esc(t('dirLe'))}</option></select>` : ''}${it.type === 'evidence' ? '<span class="soft">—</span>' : `<input class="in num" type="number" data-k="target" value="${it.target}">`}</td>
          <td class="nowrap">${it.type === 'evidence' ? '<span class="soft">—</span>' : `<input class="in num" type="number" data-k="min" value="${it.min ?? ''}" placeholder="${esc(t('lowest'))}"> – <input class="in num" type="number" data-k="max" value="${it.max ?? ''}" placeholder="${esc(t('highest'))}">`}</td>
          <td>${['daily', 'rate'].includes(it.type) ? `<label class="xl">${esc(t(it.type === 'daily' ? 'xDaily' : 'xRate'))}<input class="in num" type="number" min="0" data-k="extra" value="${it.type === 'daily' ? it.minDays || 1 : it.minSample || 0}"></label>
              <label class="xl">${esc(t('xRange'))}<span class="nowrap"><input class="in num" type="number" data-k="exMin" value="${it.extraMin ?? ''}" placeholder="${esc(t('lowest'))}"> – <input class="in num" type="number" data-k="exMax" value="${it.extraMax ?? ''}" placeholder="${esc(t('highest'))}"></span></label>` : '<span class="soft">—</span>'}</td>
          <td><label class="ck"><input type="checkbox" data-k="req" ${it.required !== false ? 'checked' : ''}> ${esc(t('yes'))}</label></td><td><button class="btn sm ghost danger" type="button" data-mdel>${esc(t('remove'))}</button></td></tr>`
        : `<tr><td class="mono">${esc(it.id)}</td><td>${esc(L(it.name))}</td><td>${esc(L(MT()[it.type]))}</td><td>${it.type === 'evidence' ? '—' : `${['daily', 'rate'].includes(it.type) ? (it.dir === 'le' ? '≤ ' : '≥ ') : ''}${it.target}${esc(L(MT()[it.type].unit))}`}</td><td>${it.min == null ? `<span class="soft">${esc(t('fixed'))}</span>` : `${it.min} – ${it.max}`}</td><td>${esc(extra(it)) || '—'}</td><td>${it.required !== false ? esc(t('mustShort')) : `<span class="soft">${esc(t('optShort'))}</span>`}</td></tr>`).join('') || `<tr><td colspan="8" class="soft">${esc(t('noItems'))}</td></tr>`}
      </tbody></table></div>${editing ? `<div class="row"><button class="btn sm" type="button" id="addItem">${esc(t('addItem'))}</button></div>
      <div class="explain"><div>${esc(t('typeGuide'))}</div><div><b>${esc(t('adjRange'))}</b>${COL()}${esc(t('adjExplain'))}</div><div><b>${esc(t('itemExtra'))}</b>${COL()}${esc(t('extraExplain'))}</div></div>` : ''}<p class="note2">${esc(t('monItemsNote'))}</p></section>`;
    const bar = me.isAdmin ? (editing ? `<div class="row"><button class="btn sm" type="button" id="addStep">${esc(t('addStep'))}</button><span class="spacer"></span><span id="rerr" class="small err-text"></span><button class="btn" type="button" id="rCancel">${esc(t('cancel'))}</button><button class="btn primary" type="button" id="rSave">${esc(t('saveRoute'))}</button></div>`
      : `<div class="row"><span id="tplBox" class="row"></span><span class="spacer"></span><button class="btn danger" type="button" id="rDel">${esc(t('delRoute'))}</button><button class="btn" type="button" id="rNew">${esc(t('newRoute'))}</button><button class="btn primary" type="button" id="rEdit">${esc(t('editRoute'))}</button></div>`) : '';
    body.innerHTML = `${editing ? '' : `<section class="box" id="typesBox">${typesHtml(null)}</section>`}<div class="rpills"><span class="sub" style="margin:0">${esc(t('typeRoute'))}</span>${pills}${isNew ? `<span class="rpill on">${esc(t('newRoute'))}</span>` : ''}</div>
      ${meta}
      ${flowBox(r)}
      ${editing ? `<section class="box"><h2>${esc(t('ruleTitle'))}</h2><div class="row" style="gap:24px">
          <label class="ck"><input type="checkbox" id="rNoD" ${r.noDispute ? 'checked' : ''}> ${esc(t('noDispute'))}</label>
          <label class="ck"><input type="checkbox" id="rNoC" ${r.noCorrection ? 'checked' : ''}> ${esc(t('noCorrection'))}</label>
          <span class="sub" style="margin:0">${esc(t('ruleMoved'))}</span></div>
          <div class="row" style="gap:8px 14px;margin-top:8px"><label class="ck"><input type="checkbox" id="apOn" ${(r.appeal || {}).on ? 'checked' : ''}> ${esc(U('第 2 站開放平反（取代爭議）', 'Allow an appeal at step 2 (replaces disputes)'))}</label>
            ${(r.appeal || {}).on ? `<label class="tg">${esc(U('審核', 'Review'))} <select class="in" id="apDec" style="width:auto">${ruleOptions(r.appeal.decider || '', true)}</select></label><label class="tg"><input class="in num" type="number" min="0" id="apDecD" value="${r.appeal.decideDays ?? 2}" style="width:64px"> ${esc(U('天', 'days'))}</label>
            <label class="tg">${esc(U('改成績', 'Score fix'))} <select class="in" id="apCor" style="width:auto">${ruleOptions(r.appeal.correct || '', true)}</select></label><label class="tg"><input class="in num" type="number" min="0" id="apCorD" value="${r.appeal.correctDays ?? 2}" style="width:64px"> ${esc(U('天', 'days'))}</label>
            <span class="sub" style="margin:0;flex-basis:100%">${esc(U('開了以後，這條路徑一位專員、一筆 RID 開一張單，也不問「是否同意 QA 判斷」。啟案人和專員的主管不能審核。', 'With this on, the route opens one case per agent and RID, and the "Agree with QA judgement" field is hidden. The initiator and the agent\'s supervisor cannot review.'))}</span>` : ''}</div></section>`
        : `<div class="sub" style="margin:0">${esc(t('ruleTitle'))}${COL()}${esc(r.appeal && r.appeal.on ? U('第 2 站開放平反', 'Appeal at step 2') + '・' : r.noDispute ? t('disputeOff') + '・' : '')}${esc(r.noCorrection ? t('correctionOff') + '・' : '')}${esc(r.extendMax != null ? t('extendLim', { n: r.extendMax }) : t('extendNoLim'))}・${esc(r.postponeDays ? t('postponeOn', { n: r.postponeDays }) : t('postponeOff'))}</div>`}
      ${editing ? stepEditor() : `<div class="tbox" id="stepTbl"><table class="t"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`}
      ${bar}
      ${editing ? `<p class="note2">${esc(t('routeEditNote'))}</p>` : ''}
      ${monIdxR < 0 ? (editing ? `<section class="box"><h2>${esc(t('monitorTitle'))}</h2><div class="sub" style="margin:0">${esc(t('monNoStep'))}</div></section>` : '') : monitor}${disputes}
      <p class="note2">${esc(t('actionsFixed'))}</p>`;
    $$('[data-rk]', body).forEach((b) => b.addEventListener('click', () => { cfgRoute = b.dataset.rk; pvNo = 1; pvDemo = {}; pvMsg = ''; cfgRoutes(body, false); }));
    bindFlow(body, r);
    if (!editing) bindTypes($('#typesBox', body), () => cfgRoutes(body, false));
    if (!me.isAdmin) return;
    if (!editing) {
      // 範本路徑（12/15）：正式設定還沒有的示範路徑，一鍵加入
      api('cfg_templates').then((list) => {
        if (!list.length || !$('#tplBox', body)) return;
        $('#tplBox', body).innerHTML = `<select class="in" id="tplSel" style="width:auto">${list.map((x) => `<option value="${esc(x.key)}">${esc(L(x.typeName))} · ${esc(L(x.name))}</option>`).join('')}</select><button class="btn" type="button" id="tplAdd">${esc(t('tplAdd'))}</button>`;
        $('#tplAdd', body).onclick = async () => {
          $('#tplAdd', body).disabled = true;
          try { const r2 = await api('cfg_seed_template', { key: $('#tplSel', body).value }); await reloadCfg(); cfgRoute = r2.key; toast(t('tplDone')); cfgRoutes(body, false); }
          catch (e) { toast(e.message); $('#tplAdd', body).disabled = false; }
        };
      }).catch(() => {});
      $('#rEdit', body).onclick = () => cfgRoutes(body, true);
      $('#rDel', body).onclick = async () => {
        if (!confirm(t('delRouteAsk', { n: `${typeName(cf.routes[cfgRoute])} · ${L(cf.routes[cfgRoute].name)}` }))) return;
        try { await api('cfg_route_delete', { key: cfgRoute }); await reloadCfg(); cfgRoute = ''; toast(t('delRouteDone')); cfgRoutes(body, false); }
        catch (e) { toast(e.message); }
      };
      $('#rNew', body).onclick = () => cfgRoutes(body, true, Object.assign(JSON.parse(JSON.stringify(cf.routes[cfgRoute])), { isNew: true, name: { zh: '', en: '' }, version: 1 }));
      return;
    }
    // 編輯模式：先把畫面上的值收回 draft，再做增刪移動
    const read = () => {
      r.type = $('#rType', body).value; r.name = { zh: $('#rZh', body).value, en: $('#rEn', body).value }; r.active = $('#rAct', body).checked;
      r.disputeDecider = $('#dDec', body).value; r.appealArbiter = $('#dArb', body).value; r.correctionOwner = $('#dCor', body).value;
      { const on = $('#apOn', body).checked, a = r.appeal || {}; r.appeal = $('#apDec', body) ? { on, decider: $('#apDec', body).value, decideDays: $('#apDecD', body).value, correct: $('#apCor', body).value, correctDays: $('#apCorD', body).value } : on || a.decider ? Object.assign({ decideDays: 2, correctDays: 2 }, a, { on }) : undefined; }
      r.noDispute = $('#rNoD', body).checked; r.noCorrection = $('#rNoC', body).checked;
      // 這一站的面板 → draft（其他站沒打開，維持 draft 原樣）
      const st = r.steps[selI], pn = $('.spanel', body);
      if (st && pn) {
        const P = (k) => $(`[data-p=${k}]`, pn);
        const readOl = (key) => { const box = $(`[data-ol=${key}]`, pn); if (!box) return null;
          return $$('[data-oi]', box).map((x) => { const off = $('[data-o=off]', x); return { k: $('[data-o=k]', x).value, zh: $('[data-o=zh]', x).value, en: $('[data-o=en]', x).value, off: off ? off.checked : false, old: !!$('[data-o=old]', x).value }; }); };
        st.name = { zh: P('zh').value, en: P('en').value }; st.action = P('action').value; st.assignee = P('assignee').value; st.branch = P('branch').value;
        st.due = Number(P('due').value) || 0; st.dueUnit = P('dueUnit').value;
        st.groups = $$('[data-g]', pn).filter((x) => x.checked).map((x) => x.dataset.g);
        if ($('[data-ret]', pn)) st.returnTo = $$('[data-ret]', pn).filter((x) => x.checked).map((x) => Number(x.dataset.ret));
        const fw = readOl('fwd'); if (fw) st.fwdOpts = fw;
        const rr = readOl('ret'); if (rr) st.retReasons = rr;
        const nf = readOl('nf'); if (nf) st.noFill = nf;
        if (P('autoClose')) st.autoClose = P('autoClose').checked;
        if (P('ppOn')) {
          if (!P('ppOn').checked) st.postpone = Object.assign({}, st.postpone || {}, { on: false });
          else { const was = st.postpone && st.postpone.on;
            st.postpone = Object.assign({ reasons: DB().PP_DEFAULT.map((o) => Object.assign({}, o)) }, st.postpone || {}, { on: true });
            if (was && P('ppMax')) { st.postpone.max = Number(P('ppMax').value) || 1; st.postpone.days = Number(P('ppDays').value) || 1; st.postpone.noOnReturn = P('ppNoRet').checked; }
            else { st.postpone.max = st.postpone.max || 2; st.postpone.days = st.postpone.days || 1; }
            const pr = readOl('pp'); if (pr) st.postpone.reasons = pr; }
        }
        if ($('[data-co]', pn)) {
          $$('[data-co]', pn).forEach((x) => { const k = x.dataset.co; st.closeOpts[k] = Object.assign({}, st.closeOpts[k], { on: $('[data-c=on]', x).checked, zh: $('[data-c=zh]', x).value, en: $('[data-c=en]', x).value }); });
          const X = (k) => { const v = $(`[data-x=${k}]`, pn).value; return v === '' ? null : Number(v); };
          st.closeOpts.extend.max = X('max'); st.closeOpts.extend.days = X('days'); st.closeOpts.extend.avgMin = X('avgMin'); st.closeOpts.extend.gainMin = X('gainMin'); st.closeOpts.extend.base = $('[data-x=base]', pn).value;
        }
        if (st.action === 'close' && !st.branch && !st.closeOpts) st.closeOpts = JSON.parse(JSON.stringify(DB().closeOptsOf(r, st)));
      }
      // 延長次數、延期改成每站設定：路徑層級的舊設定清掉，避免兩邊打架
      const mc = r.steps.find((x) => x.action === 'close' && !x.branch && x.closeOpts);
      r.extendMax = mc ? mc.closeOpts.extend.max : r.extendMax; r.postponeDays = 0;
      if (isNew) r.newKey = $('#rKey', body).value;
      if ($('#pdMin', body)) { r.monDaysMin = $('#pdMin', body).value; r.monDaysMax = $('#pdMax', body).value; }
      if ($('#addItem', body)) r.monitorItems = $$('[data-mi2]', body).map((tr) => {
        const g = (k) => $(`[data-k=${k}]`, tr); const type = g('type').value;
        const x = { id: g('id').value.trim(), type, evidenceReq: g('evreq') ? g('evreq').checked : undefined, name: { zh: g('zh').value, en: g('en').value }, target: g('target') ? Number(g('target').value) || 0 : 1, dir: g('dir') ? g('dir').value : 'ge', min: !g('min') || g('min').value === '' ? null : Number(g('min').value), max: !g('max') || g('max').value === '' ? null : Number(g('max').value), required: g('req').checked };
        if (type === 'daily') x.minDays = g('extra') ? Number(g('extra').value) || 1 : 1;
        if (type === 'rate') x.minSample = g('extra') ? Number(g('extra').value) || 0 : 0;
        if (type === 'score') { x.times = g('extra') ? Number(g('extra').value) || 1 : 1; x.judge = g('judge') ? g('judge').value : 'count'; if (g('n')) x.n = Number(g('n').value) || 3; else if (x.judge === 'avg') x.n = 3; x.auto = !!(g('auto') && g('auto').checked); }
        if (g('exMin')) { x.extraMin = g('exMin').value === '' ? null : Number(g('exMin').value); x.extraMax = g('exMax').value === '' ? null : Number(g('exMax').value); }
        return x;
      });
      return r;
    };
    const redraw = () => cfgRoutes(body, true, Object.assign(r, { isNew, }));
    const pn = $('.spanel', body);
    $('#apOn', body).addEventListener('change', () => { read(); redraw(); });
    $$('[data-sel]', body).forEach((b) => { b.onclick = () => { read(); r._sel = Number(b.dataset.sel); redraw(); }; });
    if (pn) {
      ['action', 'branch', 'ppOn'].forEach((k) => { const el = $(`[data-p=${k}]`, pn); if (el) el.addEventListener('change', () => { read(); redraw(); }); });
      $$('[data-ret]', pn).forEach((el) => el.addEventListener('change', () => { read(); redraw(); }));
      $$('[data-oladd]', pn).forEach((b) => { b.onclick = () => { read(); const st = r.steps[selI], key = b.dataset.oladd;
        const o = { k: PFX[key] + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4), zh: '', en: '', off: false };
        if (key === 'fwd') st.fwdOpts = (st.fwdOpts || []).concat([o]); else if (key === 'ret') st.retReasons = (st.retReasons || []).concat([o]); else if (key === 'nf') st.noFill = (st.noFill || []).concat([o]); else st.postpone.reasons = (st.postpone.reasons || []).concat([o]); redraw(); }; });
      $$('[data-oldel]', pn).forEach((b) => { b.onclick = () => { read(); const st = r.steps[selI]; const [key, j] = b.dataset.oldel.split('|');
        const l = key === 'fwd' ? st.fwdOpts : key === 'ret' ? st.retReasons : key === 'nf' ? st.noFill : st.postpone.reasons; l.splice(Number(j), 1); redraw(); }; });
      $('[data-del]', pn).onclick = () => { read(); r.steps.splice(selI, 1); r._sel = Math.max(0, selI - 1); redraw(); };
      $$('[data-mv]', pn).forEach((b) => { b.onclick = () => { read(); const j = selI + Number(b.dataset.mv); if (j < 0 || j >= r.steps.length) return; [r.steps[selI], r.steps[j]] = [r.steps[j], r.steps[selI]]; r._sel = j; redraw(); }; });
    }
    // 編輯時流程圖即時更新：只重畫圖，不重畫面板（避免游標跑掉）
    const liveFlow = () => { read(); $('#flowBox', body).innerHTML = flowSvg(r); bindFlow(body, r); };   // 站別預覽也跟著更新（12/21）
    ['input', 'change'].forEach((ev) => $('#stepTbl', body).addEventListener(ev, liveFlow));
    if (isNew && r.newKey) $('#rKey', body).value = r.newKey;
    $$('[data-mi2] [data-k=type], [data-mi2] [data-k=judge]', body).forEach((sel) => sel.addEventListener('change', () => { read(); redraw(); }));
    $$('[data-mi2]', body).forEach((tr) => { $('[data-mdel]', tr).onclick = () => { read(); r.monitorItems.splice(Number(tr.dataset.mi2), 1); redraw(); }; });
    if ($('#addItem', body)) $('#addItem', body).onclick = () => { read(); let n = r.monitorItems.length + 1; while (r.monitorItems.some((x) => x.id === 'item' + n)) n++; r.monitorItems.push({ id: 'item' + n, type: 'caselog', name: { zh: '', en: '' }, target: 10, min: null, max: null, required: true }); redraw(); };
    $('#addStep', body).onclick = () => { read(); const at = Math.max(r.steps.length - 1, 0); r.steps.splice(at, 0, { name: { zh: '', en: '' }, action: 'reply', assignee: 'member_tl', groups: [], due: 3, returnTo: [], postpone: null }); r._sel = at; redraw(); };
    $('#rCancel', body).onclick = () => cfgRoutes(body, false);
    $('#rSave', body).onclick = async () => {
      read(); $('#rSave', body).disabled = true; $('#rerr', body).textContent = '';
      try {
        const res = await api('cfg_route_save', { key: isNew ? r.newKey : cfgRoute, route: r });
        await reloadCfg(); cfgRoute = res.key; toast(t('savedV', { v: res.version })); cfgRoutes(body, false);
      } catch (e) { $('#rerr', body).textContent = e.message; $('#rSave', body).disabled = false; }
    };
  }

  // 案件類型（12/13）：類別（錯誤改善／績效輔導）決定建立頁顯示哪些欄位
  const SHOWK = ['source', 'sopNode', 'l2', 'rids'];
  function typesHtml(editKey) {
    const cf = CF.conf;
    const rows = Object.entries(cf.caseTypes).concat(editKey === '+' ? [['', { name: { zh: '', en: '' }, active: true, kind: 'perf', show: DB().KIND_DEFAULT.perf }]] : []);
    return `<div class="row"><h2>${esc(t('typesTitle'))}</h2><span class="spacer"></span>${me.isAdmin && !editKey ? `<button class="btn sm" type="button" data-tadd>${esc(t('addType'))}</button>` : ''}</div>
      <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:14%">${esc(t('typeCode'))}</th><th style="width:26%">${esc(t('itemName'))}</th><th style="width:13%">${esc(t('kindL'))}</th><th>${esc(t('showL'))}</th><th style="width:17%">${esc(t('splitCol'))}</th><th style="width:9%">${esc(t('colStatus'))}</th><th style="width:10%"></th></tr></thead><tbody>
      ${rows.map(([k, x]) => { const sh = DB().typeShow(x); const ed = editKey === (k || '+');
        return ed ? `<tr data-tedit="${esc(k)}"><td>${k ? `<b class="mono">${esc(k)}</b>` : `<input class="in" data-tk="key" placeholder="PERF">`}</td>
          <td><input class="in" data-tk="zh" value="${esc(x.name.zh)}" placeholder="${esc(t('nameZh'))}"><input class="in" data-tk="en" value="${esc(x.name.en)}" placeholder="${esc(t('nameEn'))}"></td>
          <td><select class="in" data-tk="kind"><option value="error" ${x.kind !== 'perf' ? 'selected' : ''}>${esc(t('kind_error'))}</option><option value="perf" ${x.kind === 'perf' ? 'selected' : ''}>${esc(t('kind_perf'))}</option></select></td>
          <td>${SHOWK.map((f) => `<label class="ck" style="display:inline-flex;margin-right:12px"><input type="checkbox" data-ts="${f}" ${sh[f] ? 'checked' : ''}> ${esc(t('sh_' + f))}</label>`).join('')}</td>
          <td><select class="in" data-tk="split"><option value="0" ${x.split ? '' : 'selected'}>${esc(t('splitNo'))}</option><option value="1" ${x.split ? 'selected' : ''}>${esc(t('splitL'))}</option></select></td>
          <td><label class="ck"><input type="checkbox" data-tk="active" ${x.active !== false ? 'checked' : ''}> ${esc(t('enabled'))}</label></td>
          <td class="nowrap"><button class="btn sm" type="button" data-tcancel>${esc(t('cancel'))}</button> <button class="btn sm primary" type="button" data-tsave>${esc(t('save'))}</button></td></tr>`
        : `<tr><td class="mono">${esc(k)}</td><td>${esc(L(x.name))}</td><td>${esc(t('kind_' + (x.kind || 'error')))}</td><td>${SHOWK.filter((f) => sh[f]).map((f) => esc(t('sh_' + f))).join('、') || '<span class="soft">—</span>'}</td><td>${x.split ? `<span class="pill mine">${esc(t('splitL'))}</span>` : `<span class="soft">${esc(t('splitNo'))}</span>`}</td>
          <td>${x.active !== false ? `<span class="pill done">${esc(t('enabled'))}</span>` : `<span class="pill">${esc(t('disabled'))}</span>`}</td><td>${me.isAdmin && !editKey ? `<button class="btn sm ghost" type="button" data-tedit-btn="${esc(k)}">${esc(t('edit'))}</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div><span id="terr2" class="small err-text"></span><p class="note2">${esc(t('typesNote'))}</p>`;
  }
  function bindTypes(box, done) {
    if (!box) return;
    const open = (k) => { box.innerHTML = typesHtml(k); bindTypes(box, done); };
    $$('[data-tedit-btn]', box).forEach((b) => { b.onclick = () => open(b.dataset.teditBtn); });
    if ($('[data-tadd]', box)) $('[data-tadd]', box).onclick = () => open('+');
    const tr = $('[data-tedit]', box); if (!tr) return;
    // 切換類別時，帶入該類別的預設欄位
    $('[data-tk=kind]', tr).onchange = (e) => { const d = DB().KIND_DEFAULT[e.target.value]; SHOWK.forEach((f) => { $(`[data-ts=${f}]`, tr).checked = d[f]; }); };
    $('[data-tcancel]', tr).onclick = () => { box.innerHTML = typesHtml(null); bindTypes(box, done); };
    $('[data-tsave]', tr).onclick = async () => {
      const key = tr.dataset.tedit || $('[data-tk=key]', tr).value;
      const show = {}; SHOWK.forEach((f) => { show[f] = $(`[data-ts=${f}]`, tr).checked; });
      try {
        await api('cfg_type_save', { key, type: { name: { zh: $('[data-tk=zh]', tr).value, en: $('[data-tk=en]', tr).value }, kind: $('[data-tk=kind]', tr).value, show, active: $('[data-tk=active]', tr).checked, split: $('[data-tk=split]', tr).value === '1' } });
        await reloadCfg(); toast(t('saved')); done();
      } catch (e) { $('#terr2', box).textContent = e.message; }
    };
  }

  // SeaTalk 發送結果：no-cors 讀不到回應，只能說「已送出」，請到群組確認
  function stResult(r) {
    const name = (k) => L((CF.conf.seatalkGroups || {})[k] || { zh: k, en: k });
    const ok = (r.sent || []).map(name), bad = (r.failed || []).map(name);
    return [ok.length ? U(`SeaTalk 已送出：${ok.join('、')}（請到群組確認）`, `SeaTalk sent: ${ok.join(', ')} (check the group)`) : '',
      bad.length ? U(`送出失敗：${bad.join('、')}（請檢查 webhook 或網路）`, `Failed: ${bad.join(', ')}`) : ''].filter(Boolean).join('；');
  }

  // SeaTalk 群組（12/14）：代碼、名稱、webhook；webhook 只有管理員在這裡看得到，另存在只有 TW 讀得到的地方
  // 單位（12/15）：新增、改名、內部或外部（BPO）；有人或路徑在用就不能刪
  function cfgUnits(body, editKey) {
    const cf = CF.conf;
    const cnt = (k) => Object.values(CF.users).filter((u) => u.unit === k).length;
    const rows = Object.entries(cf.units).sort((a, b) => a[0].localeCompare(b[0])).concat(editKey === '+' ? [['', { zh: '', en: '', ext: true }]] : []);
    body.innerHTML = `<p class="note2">${esc(t('unitsLead'))}</p>
      ${me.isAdmin && !editKey ? `<div class="row"><span class="spacer"></span><button class="btn" type="button" id="unNew">${esc(t('unitAdd'))}</button></div>` : ''}
      <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:16%">${esc(t('unitCode'))}</th><th style="width:22%">中文</th><th style="width:22%">English</th><th style="width:16%">${esc(t('unitKind'))}</th><th style="width:8%">${esc(t('unitUsers'))}</th><th></th></tr></thead><tbody>
      ${rows.map(([k, x]) => { const isExt = k ? DB().unitExt(cf, k) : x.ext;
        return editKey === (k || '+') ? `<tr data-unedit="${esc(k)}"><td>${k ? `<b class="mono">${esc(k)}</b>` : `<input class="in" data-uk="key" placeholder="BPO_QA">`}</td>
          <td><input class="in" data-uk="zh" value="${esc(x.zh)}"></td><td><input class="in" data-uk="en" value="${esc(x.en)}"></td>
          <td><select class="in" data-uk="ext"><option value="0" ${isExt ? '' : 'selected'}>${esc(t('unitInt'))}</option><option value="1" ${isExt ? 'selected' : ''}>${esc(t('unitExt'))}</option></select></td>
          <td>${k ? cnt(k) : '—'}</td><td class="nowrap"><span id="unErr" class="small err-text"></span> <button class="btn sm" type="button" data-uncancel>${esc(t('cancel'))}</button> <button class="btn sm primary" type="button" data-unsave>${esc(t('save'))}</button></td></tr>`
        : `<tr><td class="mono">${esc(k)}</td><td>${esc(x.zh)}</td><td>${esc(x.en)}</td><td>${isExt ? `<span class="pill late">${esc(t('unitExt'))}</span>` : `<span class="pill">${esc(t('unitInt'))}</span>`}</td><td>${cnt(k)}</td>
          <td class="nowrap">${me.isAdmin && !editKey ? `<button class="btn sm ghost" type="button" data-unedit-btn="${esc(k)}">${esc(t('edit'))}</button> <button class="btn sm ghost danger" type="button" data-undel="${esc(k)}">${esc(t('remove'))}</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    if (!me.isAdmin) return;
    if ($('#unNew', body)) $('#unNew', body).onclick = () => cfgUnits(body, '+');
    $$('[data-unedit-btn]', body).forEach((b) => { b.onclick = () => cfgUnits(body, b.dataset.uneditBtn); });
    $$('[data-undel]', body).forEach((b) => { b.onclick = async () => {
      const k = b.dataset.undel; if (!confirm(t('unitDelAsk', { n: `${k} ${L(cf.units[k])}` }))) return;
      try { await api('cfg_unit_delete', { key: k }); await reloadCfg(); toast(t('unitDelDone')); cfgUnits(body); } catch (e) { toast(e.message); }
    }; });
    const tr = $('[data-unedit]', body);
    if (!tr) return;
    $('[data-uncancel]', tr).onclick = () => cfgUnits(body);
    $('[data-unsave]', tr).onclick = async () => {
      const g = (k) => $(`[data-uk=${k}]`, tr);
      const isNew = !tr.dataset.unedit, key = isNew ? g('key').value : tr.dataset.unedit, ext = g('ext').value === '1';
      if (!isNew && DB().unitExt(cf, key) && !ext && !confirm(t('unitExtWarn'))) return;
      $('[data-unsave]', tr).disabled = true;
      try {
        const r = await api('cfg_unit_save', { key, isNew, unit: { zh: g('zh').value, en: g('en').value, ext } });
        await reloadCfg(); toast(r.moved ? t('unitMoved', { n: r.moved }) : t('unitSaved')); cfgUnits(body);
      } catch (e) { $('#unErr', tr).textContent = e.message; $('[data-unsave]', tr).disabled = false; }
    };
  }

  async function cfgGroups(body) {
    const hooks = me.isAdmin ? (await api('cfg_hooks', {})).groups : {};
    const list = Object.entries(CF.conf.seatalkGroups || {}).map(([code, g]) => ({ code, zh: g.zh, en: g.en, lang: g.lang, hook: hooks[code] || '' }));
    const draw = () => {
      body.innerHTML = `<p class="note2">${esc(U('公告發布和提醒時可以選這些群組，發布後由瀏覽器直接送到 SeaTalk。webhook 只有管理員在這頁看得到，BPO 讀不到；外流時到 SeaTalk 重新產生一組，貼回這裡儲存即可。', 'Groups to pick when publishing or reminding; messages are sent from the browser. Only admins see webhooks here and BPO cannot read them. If one leaks, regenerate it in SeaTalk and paste it here.'))}</p>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:16%">${esc(U('代碼', 'Code'))}</th><th style="width:16%">${esc(U('名稱（中文）', 'Name (zh)'))}</th><th style="width:16%">${esc(U('名稱（英文）', 'Name (en)'))}</th><th style="width:10%">${esc(U('語言', 'Language'))}</th>${me.isAdmin ? `<th>Webhook</th><th style="width:8%"></th>` : ''}</tr></thead><tbody>
        ${list.map((g, i) => me.isAdmin ? `<tr data-gi="${i}"><td><input class="in" data-g="code" value="${esc(g.code)}"></td><td><input class="in" data-g="zh" value="${esc(g.zh)}"></td><td><input class="in" data-g="en" value="${esc(g.en)}"></td><td><select class="in" data-g="lang"><option value="en" ${g.lang !== 'zh' ? 'selected' : ''}>English</option><option value="zh" ${g.lang === 'zh' ? 'selected' : ''}>中文</option></select></td><td><input class="in mono" data-g="hook" value="${esc(g.hook)}" placeholder="https://openapi.seatalk.io/webhook/group/…"></td><td><button class="btn sm ghost danger" type="button" data-gx>${esc(t('remove'))}</button></td></tr>`
          : `<tr><td class="mono">${esc(g.code)}</td><td>${esc(g.zh)}</td><td>${esc(g.en)}</td><td>${g.lang === 'zh' ? '中文' : 'English'}</td></tr>`).join('') || `<tr><td colspan="6" class="soft">${esc(U('還沒有群組', 'No groups yet'))}</td></tr>`}</tbody></table></div>
        ${me.isAdmin ? `<div class="row"><button class="btn sm" type="button" id="gAdd">${esc(U('＋ 群組', '+ Group'))}</button><span class="spacer"></span><span id="gErr" class="small err-text"></span><button class="btn primary" type="button" id="gSave">${esc(t('save'))}</button></div>` : ''}`;
      if (!me.isAdmin) return;
      const read = () => $$('[data-gi]', body).forEach((tr) => { const g = list[Number(tr.dataset.gi)]; ['code', 'zh', 'en', 'lang', 'hook'].forEach((k) => { g[k] = $(`[data-g=${k}]`, tr).value; }); });
      $$('[data-gx]', body).forEach((b) => { b.onclick = () => { read(); list.splice(Number(b.closest('[data-gi]').dataset.gi), 1); draw(); }; });
      $('#gAdd', body).onclick = () => { read(); list.push({ code: '', zh: '', en: '', lang: 'en', hook: '' }); draw(); };
      $('#gSave', body).onclick = async () => { read(); try { await api('cfg_groups_save', { groups: list }); await reloadCfg(); toast(t('saved')); } catch (e) { $('#gErr', body).textContent = e.message; } };
    };
    draw();
  }

  // ───────── 欄位組編輯器（12/16）：程式裡的是預設值，在這裡改過的以設定為準 ─────────
  const FT = ['text', 'line', 'int', 'select', 'multi', 'date', 'person', 'link'];
  const rid = (p) => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
  function cfgFields(body, editKey, draftIn) {
    const cf = CF.conf, base = new Set(CF.fieldsBase || []);
    const usedBy = (g) => Object.entries(cf.routes).filter(([, r]) => (r.steps || []).some((s) => (s.groups || []).includes(g))).map(([, r]) => `${L((cf.caseTypes[r.type] || {}).name) || r.type} · ${L(r.name)}`);
    const optLabel = (k) => L(CF.opts[k]) || k;
    if (!editKey) {
      body.innerHTML = `<p class="note2">${esc(t('feLead'))}</p>
        ${me.isAdmin ? `<div class="row"><span class="spacer"></span><button class="btn" type="button" id="feNew">${esc(t('feAdd'))}</button></div>` : ''}
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:14%">${esc(t('feCode'))}</th><th style="width:20%">${esc(t('feName'))}</th><th>${esc(t('feFields'))}</th><th style="width:20%">${esc(t('feUsed'))}</th><th style="width:9%">${esc(t('colStatus'))}</th><th style="width:14%"></th></tr></thead><tbody>
        ${Object.entries(CF.fields).map(([g, d]) => { const changed = !!(cf.fields || {})[g], own = !base.has(g);
          return `<tr><td class="mono">${esc(g)}</td><td><b>${esc(L(d.name))}</b></td>
            <td>${d.fields.map((f) => `<div class="small">${esc(L(f.name))}<span class="soft"> · ${esc(t('ft_' + f.type))}${f.lv === 'case' ? ' · ' + esc(t('lvCase')) : ''}${f.req ? ' · ' + esc(t('reqShort')) : ''}${f.showIf ? ' · ' + esc(t('feCondShort')) : ''}</span></div>`).join('')}</td>
            <td class="small">${usedBy(g).map(esc).join('<br>') || '<span class="soft">—</span>'}</td>
            <td>${own ? `<span class="pill mine">${esc(t('feOwn'))}</span>` : changed ? `<span class="pill warn">${esc(t('feChanged'))}</span>` : `<span class="pill">${esc(t('feBase'))}</span>`}</td>
            <td class="nowrap">${me.isAdmin ? `<button class="btn sm ghost" type="button" data-feedit="${esc(g)}">${esc(t('edit'))}</button>${own ? ` <button class="btn sm ghost danger" type="button" data-fereset="${esc(g)}">${esc(t('remove'))}</button>` : changed ? ` <button class="btn sm ghost" type="button" data-fereset="${esc(g)}">${esc(t('feRestore'))}</button>` : ''}` : ''}</td></tr>`; }).join('')}
        </tbody></table></div>`;
      if (!me.isAdmin) return;
      $('#feNew', body).onclick = () => cfgFields(body, '+');
      $$('[data-feedit]', body).forEach((b) => { b.onclick = () => cfgFields(body, b.dataset.feedit); });
      $$('[data-fereset]', body).forEach((b) => { b.onclick = async () => {
        const g = b.dataset.fereset;
        if (!confirm(t(base.has(g) ? 'feRestoreAsk' : 'feDelAsk', { n: L(CF.fields[g].name) }))) return;
        try { await api('cfg_fields_reset', { key: g }); await reloadCfg(); toast(t('saved')); cfgFields(body); } catch (e) { toast(e.message); }
      }; });
      return;
    }
    // 編輯：草稿放在 d，結構改變（加欄位、加選項、改類型）就先讀畫面再重畫
    const isNew = editKey === '+';
    const src = isNew ? { name: { zh: '', en: '' }, fields: [] } : CF.fields[editKey];
    const d = draftIn || { key: isNew ? '' : editKey, name: Object.assign({}, src.name), fields: src.fields.map((f) => ({
      key: f.key, name: Object.assign({}, f.name), type: f.type, lv: f.lv, req: !!f.req, old: true,
      min: f.min, max: f.max, units: (f.units || []).slice(), notMember: !!f.notMember, dMin: f.dMin || '', dMax: f.dMax || (f.noFuture ? 'today' : ''), planDue: !!f.planDue,
      opts: (f.opts || []).map((k) => ({ k, zh: (CF.opts[k] || {}).zh || k, en: (CF.opts[k] || {}).en || k, off: (f.optOff || []).includes(k), old: true })),
      showIf: f.showIf ? { g: f.showIf.g || '', key: f.showIf.key, in: f.showIf.in.slice() } : null })) };
    // 條件可以選的下拉欄位：這一組的（草稿）＋其他組的
    const condSrc = () => d.fields.filter((f) => ['select', 'multi'].includes(f.type)).map((f) => ({ id: `|${f.key}`, glabel: t('feThisGroup'), label: f.name.zh || f.key, g: '', key: f.key, opts: f.opts.map((o) => ({ k: o.k, label: o.zh || o.k })) }))
      .concat(Object.entries(CF.fields).filter(([g]) => g !== editKey).flatMap(([g, gd]) => gd.fields.filter((f) => ['select', 'multi'].includes(f.type)).map((f) => ({ id: `${g}|${f.key}`, glabel: L(gd.name), label: L(f.name), g, key: f.key, opts: f.opts.map((k) => ({ k, label: optLabel(k) })) }))));
    const cs = condSrc();
    const fieldCard = (f, i) => {
      const ci = f.showIf ? `${f.showIf.g || ''}|${f.showIf.key}` : '';
      const cur = cs.find((x) => x.id === ci);
      return `<div class="micard" data-fi="${i}"><div class="row"><b>${esc(t('feFieldN', { n: i + 1 }))}</b><span class="sub mono" style="margin:0">${esc(f.key)}</span><span class="spacer"></span>
          <button class="btn sm ghost" type="button" data-fmv="${i}|-1" ${i ? '' : 'disabled'}>${esc(t('moveUp'))}</button><button class="btn sm ghost" type="button" data-fmv="${i}|1" ${i < d.fields.length - 1 ? '' : 'disabled'}>${esc(t('moveDown'))}</button><button class="btn sm ghost danger" type="button" data-fdel="${i}">${esc(t('remove'))}</button></div>
        <div class="row"><input class="in" data-k="zh" value="${esc(f.name.zh)}" placeholder="中文名稱"><input class="in" data-k="en" value="${esc(f.name.en)}" placeholder="English name"></div>
        <div class="row"><label class="tg">${esc(t('feType'))} <select class="in" data-k="type" style="width:auto">${FT.map((x) => `<option value="${x}" ${f.type === x ? 'selected' : ''}>${esc(t('ft_' + x))}</option>`).join('')}</select></label>
          <label class="tg">${esc(t('level'))} <select class="in" data-k="lv" style="width:auto"><option value="member" ${f.lv !== 'case' ? 'selected' : ''}>${esc(t('lvMember'))}</option><option value="case" ${f.lv === 'case' ? 'selected' : ''}>${esc(t('lvCase'))}</option></select></label>
          <label class="ck"><input type="checkbox" data-k="req" ${f.req ? 'checked' : ''}> ${esc(t('reqShort'))}</label></div>
        ${f.type === 'int' ? `<div class="row"><span class="fl" style="margin:0">${esc(t('feMin'))}</span><input class="in num" type="number" data-k="min" value="${f.min ?? ''}" placeholder="—"><span class="fl" style="margin:0">${esc(t('feMax'))}</span><input class="in num" type="number" data-k="max" value="${f.max ?? ''}" placeholder="${esc(t('noLimit'))}"></div>` : ''}
        ${f.type === 'person' ? `<div class="row" style="gap:4px 16px"><span class="fl" style="margin:0">${esc(t('feUnits'))}</span>${Object.entries(CF.conf.units).map(([k, u]) => `<label class="ck"><input type="checkbox" data-pu="${esc(k)}" ${(f.units || []).includes(k) ? 'checked' : ''}> ${esc(L(u))}</label>`).join('')}<label class="ck"><input type="checkbox" data-k="notMember" ${f.notMember ? 'checked' : ''}> ${esc(t('feNotMember'))}</label></div>` : ''}
        ${f.type === 'date' ? `<div class="row"><span class="fl" style="margin:0">${esc(t('feDMin'))}</span><select class="in" data-k="dMin" style="width:auto"><option value="">${esc(t('noLimit'))}</option><option value="submit" ${f.dMin === 'submit' ? 'selected' : ''}>${esc(t('feDSubmit'))}</option></select>
          <span class="fl" style="margin:0">${esc(t('feDMax'))}</span><select class="in" data-k="dMax" style="width:auto"><option value="">${esc(t('noLimit'))}</option><option value="today" ${f.dMax === 'today' ? 'selected' : ''}>${esc(t('feDToday'))}</option><option value="monEnd" ${f.dMax === 'monEnd' ? 'selected' : ''}>${esc(t('feDMonEnd'))}</option></select>
          <label class="ck"><input type="checkbox" data-k="planDue" ${f.planDue ? 'checked' : ''}> ${esc(t('fePlanDue'))}</label></div>` : ''}
        ${['select', 'multi'].includes(f.type) ? `<div class="feopts"><div class="sub" style="margin:0">${esc(t('feOpts'))}</div>${f.opts.map((o, j) => `<div class="row" data-oi="${j}"><input class="in" data-o="zh" value="${esc(o.zh)}" placeholder="中文"><input class="in" data-o="en" value="${esc(o.en)}" placeholder="English">
            ${o.old ? `<label class="ck"><input type="checkbox" data-o="off" ${o.off ? 'checked' : ''}> ${esc(t('feOff'))}</label>` : `<button class="btn sm ghost danger" type="button" data-odel="${j}">${esc(t('remove'))}</button>`}</div>`).join('')}
            <button class="btn sm" type="button" data-oadd>${esc(t('feAddOpt'))}</button></div>` : ''}
        <div class="row"><label class="tg">${esc(t('feCond'))} <select class="in" data-k="cmode" style="width:auto"><option value="">${esc(t('feAlways'))}</option><option value="on" ${f.showIf ? 'selected' : ''}>${esc(t('feCondOn'))}</option></select></label></div>
        ${f.showIf ? (() => { const avail = cs.filter((x) => !(x.g === '' && x.key === f.key)); const grp = {}; avail.forEach((x) => { (grp[x.glabel] = grp[x.glabel] || []).push(x); });
          return `<div class="fecond"><div class="row" style="flex-wrap:wrap"><span>${esc(t('feWhen'))}</span><select class="in" data-k="cond" style="width:auto">${Object.entries(grp).map(([gl, xs]) => `<optgroup label="${esc(gl)}">${xs.map((x) => `<option value="${esc(x.id)}" ${x.id === ci ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>`).join('')}</select><span>${esc(t('feChose'))}</span></div>
            <div class="row" style="flex-wrap:wrap;gap:4px 16px">${cur ? cur.opts.map((o) => `<label class="ck"><input type="checkbox" data-cin="${esc(o.k)}" ${f.showIf.in.includes(o.k) ? 'checked' : ''}> ${esc(o.label)}</label>`).join('') : ''}</div>
            <div class="sub" style="margin:0">${esc(t('feCondHint'))}</div></div>`; })() : ''}</div></div>`;
    };
    body.innerHTML = `<section class="box"><h2>${esc(isNew ? t('feAdd') : t('feEditT', { n: L(src.name) }))}</h2>
        <div class="row">${isNew ? `<label class="tg">${esc(t('feCode'))} <input class="in" id="feKey" value="${esc(d.key)}" placeholder="QUIZ_FIX" style="width:160px"></label>` : `<span class="mono">${esc(editKey)}</span>`}
          <input class="in" id="feZh" value="${esc(d.name.zh)}" placeholder="中文名稱"><input class="in" id="feEn" value="${esc(d.name.en)}" placeholder="English name"></div>
        <p class="note2">${esc(t('feEditNote'))}</p></section>
      ${d.fields.map(fieldCard).join('')}
      <div class="row"><button class="btn" type="button" id="feAddF">${esc(t('feAddField'))}</button><span class="spacer"></span><span id="feErr" class="small err-text"></span>
        <button class="btn" type="button" id="feCancel">${esc(t('cancel'))}</button><button class="btn primary" type="button" id="feSave">${esc(t('save'))}</button></div>`;
    const read = () => {
      if ($('#feKey', body)) d.key = $('#feKey', body).value;
      d.name = { zh: $('#feZh', body).value, en: $('#feEn', body).value };
      $$('[data-fi]', body).forEach((card) => {
        const f = d.fields[Number(card.dataset.fi)]; const g = (k) => $(`[data-k=${k}]`, card);
        f.name = { zh: g('zh').value, en: g('en').value }; f.type = g('type').value; f.lv = g('lv').value; f.req = g('req').checked;
        if (g('min')) { f.min = g('min').value; f.max = g('max').value; }
        if ($('[data-pu]', card)) { f.units = $$('[data-pu]', card).filter((x) => x.checked).map((x) => x.dataset.pu); f.notMember = g('notMember').checked; }
        if (g('dMin')) { f.dMin = g('dMin').value; f.dMax = g('dMax').value; f.planDue = g('planDue').checked; }
        $$('[data-oi]', card).forEach((r) => { const o = f.opts[Number(r.dataset.oi)]; o.zh = $('[data-o=zh]', r).value; o.en = $('[data-o=en]', r).value; const off = $('[data-o=off]', r); if (off) o.off = off.checked; });
        const cm = g('cmode').value, cel = g('cond');
        const first = cs.find((x) => !(x.g === '' && x.key === f.key));
        const cv = !cm ? '' : cel ? cel.value : first ? first.id : '';
        if (!cv) f.showIf = null;
        else { const [cg, ck] = cv.split('|'); const same = f.showIf && `${f.showIf.g || ''}|${f.showIf.key}` === cv;
          f.showIf = { g: cg, key: ck, in: same ? $$('[data-cin]', card).filter((x) => x.checked).map((x) => x.dataset.cin) : [] }; }
      });
      return d;
    };
    const redraw = () => cfgFields(body, editKey, read());
    $('#feAddF', body).onclick = () => { read(); d.fields.push({ key: rid('f'), name: { zh: '', en: '' }, type: 'line', lv: 'member', req: false, opts: [], showIf: null }); cfgFields(body, editKey, d); };
    $$('[data-fdel]', body).forEach((b) => { b.onclick = () => { read(); d.fields.splice(Number(b.dataset.fdel), 1); cfgFields(body, editKey, d); }; });
    $$('[data-fmv]', body).forEach((b) => { b.onclick = () => { read(); const [i, dir] = b.dataset.fmv.split('|').map(Number); const [x] = d.fields.splice(i, 1); d.fields.splice(i + dir, 0, x); cfgFields(body, editKey, d); }; });
    $$('[data-fi]', body).forEach((card) => {
      const f = () => d.fields[Number(card.dataset.fi)];
      ['type', 'cond', 'cmode'].forEach((k) => { const el = $(`[data-k=${k}]`, card); if (el) el.addEventListener('change', redraw); });
      const oa = $('[data-oadd]', card); if (oa) oa.onclick = () => { read(); f().opts.push({ k: rid('o_'), zh: '', en: '', off: false }); cfgFields(body, editKey, d); };
      $$('[data-odel]', card).forEach((b) => { b.onclick = () => { read(); f().opts.splice(Number(b.dataset.odel), 1); cfgFields(body, editKey, d); }; });
    });
    $('#feCancel', body).onclick = () => cfgFields(body);
    $('#feSave', body).onclick = async () => {
      read();
      const bad = d.fields.findIndex((f) => f.showIf && !f.showIf.in.length);
      if (bad >= 0) { $('#feErr', body).textContent = t('feCondEmpty', { n: bad + 1 }); return; }
      $('#feSave', body).disabled = true;
      try {
        const r = await api('cfg_fields_save', { key: d.key, isNew, group: { name: d.name, fields: d.fields } });
        await reloadCfg(); toast(t('saved')); cfgFields(body);
      } catch (e) { $('#feErr', body).textContent = e.message; $('#feSave', body).disabled = false; }
    };
  }

  function cfgTags(body, editing, draftIn) {
    const cf = CF.conf;
    const d = draftIn || { l1: Object.entries(cf.l1).map(([code, x]) => ({ code, zh: x.zh, en: x.en, old: true })), tags: Object.entries(cf.tags).map(([code, x]) => ({ code, l1: x.l1, zh: x.zh, en: x.en, active: x.active !== false, old: true })) };
    d.l1.sort((a, b) => a.code.localeCompare(b.code)); d.tags.sort((a, b) => a.code.localeCompare(b.code));
    const l1Opts = (sel) => d.l1.map((x) => `<option value="${esc(x.code)}" ${sel === x.code ? 'selected' : ''}>${esc(x.code)} ${esc(L(x))}</option>`).join('');
    const block = d.l1.map((g) => {
      const list = d.tags.filter((x) => x.l1 === g.code);
      return `<section class="box"><div class="row">${editing ? `<b class="mono">${esc(g.code)}</b><input class="in" data-l1zh="${esc(g.code)}" value="${esc(g.zh)}"><input class="in" data-l1en="${esc(g.code)}" value="${esc(g.en)}">` : `<h2>${esc(g.code)} ${esc(L(g))}</h2><span class="sub" style="margin:0">${esc(lang === 'en' ? g.zh : g.en)}</span>`}</div>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:10%">L2</th><th style="width:38%">中文</th><th style="width:38%">English</th><th>${esc(t('colStatus'))}</th></tr></thead><tbody>
        ${list.map((x) => editing ? `<tr data-tag="${esc(x.code)}"><td>${x.old ? `<b class="mono">${esc(x.code)}</b>` : `<input class="in num" data-k="code" value="${esc(x.code)}">`}</td><td><input class="in" data-k="zh" value="${esc(x.zh)}"></td><td><input class="in" data-k="en" value="${esc(x.en)}"></td><td><label class="ck"><input type="checkbox" data-k="active" ${x.active ? 'checked' : ''}> ${esc(t('enabled'))}</label>${x.old ? '' : `<select class="in" data-k="l1">${l1Opts(x.l1)}</select>`}</td></tr>`
          : `<tr><td class="mono">${esc(x.code)}</td><td>${esc(x.zh)}</td><td>${esc(x.en)}</td><td>${x.active ? `<span class="pill done">${esc(t('enabled'))}</span>` : `<span class="pill">${esc(t('disabled'))}</span>`}</td></tr>`).join('') || `<tr><td colspan="4" class="soft">—</td></tr>`}
        </tbody></table></div></section>`;
    }).join('');
    const bar = me.isAdmin ? (editing ? `<div class="row"><button class="btn sm" type="button" id="addL1">${esc(t('addL1'))}</button><button class="btn sm" type="button" id="addL2">${esc(t('addL2'))}</button><span class="spacer"></span><span id="terr" class="small err-text"></span><button class="btn" type="button" id="tCancel">${esc(t('cancel'))}</button><button class="btn primary" type="button" id="tSave">${esc(t('save'))}</button></div>`
      : `<div class="row"><span class="spacer"></span><button class="btn primary" type="button" id="tEdit">${esc(t('editTags'))}</button></div>`) : '';
    body.innerHTML = `<p class="note2">${esc(t('tagsNote'))}</p>${bar}${block}`;
    if (!me.isAdmin) return;
    if (!editing) { $('#tEdit', body).onclick = () => cfgTags(body, true); return; }
    const read = () => {
      d.l1.forEach((g) => { const z = $(`[data-l1zh="${g.code}"]`, body); if (z) { g.zh = z.value; g.en = $(`[data-l1en="${g.code}"]`, body).value; } });
      $$('[data-tag]', body).forEach((tr) => {
        const x = d.tags.find((y) => y.code === tr.dataset.tag); if (!x) return;
        if (!x.old) { x.code = $('[data-k=code]', tr).value.trim(); x.l1 = $('[data-k=l1]', tr).value; }
        x.zh = $('[data-k=zh]', tr).value; x.en = $('[data-k=en]', tr).value; x.active = $('[data-k=active]', tr).checked;
        tr.dataset.tag = x.code;
      });
    };
    $('#addL1', body).onclick = () => { read(); const n = String(Math.max(0, ...d.l1.map((x) => Number(x.code))) + 1).padStart(2, '0'); d.l1.push({ code: n, zh: '', en: '' }); cfgTags(body, true, d); };
    $('#addL2', body).onclick = () => { read(); const l1 = (d.l1[0] || {}).code || '01'; const n = l1 + String(Math.max(0, ...d.tags.filter((x) => x.l1 === l1).map((x) => Number(x.code.slice(2)))) + 1).padStart(2, '0'); d.tags.push({ code: n, l1, zh: '', en: '', active: true }); cfgTags(body, true, d); };
    $('#tCancel', body).onclick = () => cfgTags(body, false);
    $('#tSave', body).onclick = async () => {
      read(); $('#tSave', body).disabled = true; $('#terr', body).textContent = '';
      try { await api('cfg_tags_save', { l1: d.l1, tags: d.tags }); await reloadCfg(); toast(t('saved')); cfgTags(body, false); }
      catch (e) { $('#terr', body).textContent = e.message; $('#tSave', body).disabled = false; }
    };
  }

  function cfgUsers(body) {
    const cf = CF.conf;
    const list = Object.entries(CF.users).sort((a, b) => (a[1].unit + a[1].name).localeCompare(b[1].unit + b[1].name));
    const fmtLeave = (lv) => (lv && lv.from ? `${fmtD(lv.from)}–${fmtD(lv.to)}` : '—');
    body.innerHTML = `<p class="note2">${esc(t('usersNote'))}</p>
      <div class="row"><input type="search" id="uq" class="in" style="width:280px" placeholder="${esc(t('searchUser'))}"><span class="spacer"></span>${me.isAdmin ? `<button class="btn" type="button" id="uNew">${esc(t('addUser'))}</button>` : ''}</div>
      <div id="uEdit"></div>
      <div class="tbox"><table class="t"><thead><tr><th style="width:24%">${esc(t('users'))}</th><th style="width:12%">${esc(t('unit'))}</th><th style="width:10%">${esc(t('role'))}</th><th style="width:15%">${esc(t('sup'))}</th><th style="width:19%">${esc(t('delegates'))}</th><th style="width:10%">${esc(t('leave'))}</th><th>${esc(t('source'))}</th></tr></thead><tbody id="ub"></tbody></table></div>`;
    const draw = () => {
      const q = $('#uq', body).value.trim().toLowerCase();
      $('#ub', body).innerHTML = list.filter(([e, u]) => !q || (e + ' ' + u.name).toLowerCase().includes(q)).map(([e, u]) => `<tr class="${me.isAdmin ? 'click' : ''}" data-u="${esc(e)}">
        <td><div class="ttl">${esc(u.name)}${u.active ? '' : ` <span class="pill">${esc(t('inactiveU'))}</span>`}</div><div class="sub">${esc(e)}</div></td>
        <td>${esc(L(cf.units[u.unit]) || u.unit)}</td><td>${esc(t('role_' + DB().roleOf(u.role)))}</td><td>${esc(uName(u.sup) || '—')}</td>
        <td>${(u.delegates || []).map((x, i) => `${i + 1}. ${esc(uName(x))}`).join('<br>') || '<span class="soft">—</span>'}</td><td>${esc(fmtLeave(u.leave))}</td>
        <td><span class="pill">${esc(t('src_' + (u.src || 'manual')))}</span></td></tr>`).join('');
      if (me.isAdmin) $$('[data-u]', body).forEach((tr) => tr.addEventListener('click', () => editUser(tr.dataset.u)));
    };
    $('#uq', body).addEventListener('input', draw);
    if ($('#uNew', body)) $('#uNew', body).onclick = () => editUser('');
    draw();

    function editUser(email) {
      const u = email ? CF.users[email] : { name: '', unit: Object.keys(cf.units)[0], role: 'agent', sup: '', active: true, src: 'manual', delegates: [], leave: null, lang: 'en' };
      const synced = email && u.src && u.src !== 'manual';
      const people = Object.entries(CF.users).filter(([e2, x]) => e2 !== email && x.active).sort((a, b) => a[1].name.localeCompare(b[1].name));
      const pick = (id, sel) => `<select class="in" id="${id}"><option value="">${esc(t('none'))}</option>${people.map(([e2, x]) => `<option value="${esc(e2)}" ${sel === e2 ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
      const dIso = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '');
      const box = $('#uEdit', body);
      box.innerHTML = `<section class="box uedit"><h2>${esc(email ? u.name : t('addUser'))} ${email ? `<span class="h-sub">${esc(email)}</span>` : ''}</h2>
        ${synced ? `<div class="sub" style="margin:0">${esc(t('syncedNote', { src: t('src_' + u.src) }))}</div>` : ''}
        <div class="sub" style="margin:0">${esc(t('roleHint'))}</div>
        <div class="fgrid">
          ${email ? '' : `<label>Email<input class="in" id="ueEmail" placeholder="name@shopeemobile-external.com"></label>`}
          <label>${esc(t('name'))}<input class="in" id="ueName" value="${esc(u.name)}" ${synced ? 'disabled' : ''}></label>
          <label>${esc(t('unit'))}<select class="in" id="ueUnit" ${synced ? 'disabled' : ''}>${Object.entries(cf.units).map(([k, x]) => `<option value="${esc(k)}" ${u.unit === k ? 'selected' : ''}>${esc(L(x))}</option>`).join('')}</select></label>
          <label>${esc(t('sup'))}${synced ? `<input class="in" value="${esc(uName(u.sup) || '—')}" disabled>` : pick('ueSup', u.sup)}</label>
          <label>${esc(t('role'))}<select class="in" id="ueRole">${['agent', 'staff', 'admin'].map((r) => `<option value="${r}" ${DB().roleOf(u.role) === r ? 'selected' : ''}>${esc(t('role_' + r))}</option>`).join('')}</select></label>
          <label>${esc(t('langL'))}<select class="in" id="ueLang"><option value="zh" ${u.lang !== 'en' ? 'selected' : ''}>中文</option><option value="en" ${u.lang === 'en' ? 'selected' : ''}>English</option></select></label>
          <label>${esc(t('delegateN', { n: 1 }))}${pick('ueD1', (u.delegates || [])[0])}</label>
          <label>${esc(t('delegateN', { n: 2 }))}${pick('ueD2', (u.delegates || [])[1])}</label>
          <label>${esc(t('delegateN', { n: 3 }))}${pick('ueD3', (u.delegates || [])[2])}</label>
          <label>${esc(t('leaveFrom'))}<input class="in" type="date" id="ueLf" value="${dIso(u.leave && u.leave.from)}"></label>
          <label>${esc(t('leaveTo'))}<input class="in" type="date" id="ueLt" value="${dIso(u.leave && u.leave.to)}"></label>
          ${synced ? '' : `<label class="ck"><input type="checkbox" id="ueAct" ${u.active ? 'checked' : ''}> ${esc(t('activeU'))}</label>`}
        </div>
        <div class="row"><span class="spacer"></span><span id="uerr" class="small err-text"></span><button class="btn" type="button" id="ueCancel">${esc(t('cancel'))}</button><button class="btn primary" type="button" id="ueSave">${esc(t('save'))}</button></div></section>`;
      box.scrollIntoView({ block: 'nearest' });
      $('#ueCancel', box).onclick = () => { box.innerHTML = ''; };
      $('#ueSave', box).onclick = async () => {
        $('#ueSave', box).disabled = true; $('#uerr', box).textContent = '';
        try {
          await api('user_save', { email: email || $('#ueEmail', box).value, user: {
            name: $('#ueName', box).value, unit: $('#ueUnit', box).value, sup: $('#ueSup', box) ? $('#ueSup', box).value : u.sup, role: $('#ueRole', box).value, lang: $('#ueLang', box).value,
            delegates: ['#ueD1', '#ueD2', '#ueD3'].map((id) => $(id, box).value), leaveFrom: $('#ueLf', box).value, leaveTo: $('#ueLt', box).value, active: $('#ueAct', box) ? $('#ueAct', box).checked : true } });
          await reloadCfg(); toast(t('saved')); cfgUsers(body);
        } catch (e) { $('#uerr', box).textContent = e.message; $('#ueSave', box).disabled = false; }
      };
    }
  }

  // ───────── 啟動 ─────────
  function start() {
    if (!DB()) return;
    if (DB().error) { authKnown = true; renderLogin(); return; }
    DB().onAuth((u) => { auth = u; authKnown = true; me = null; CF = null; route(); });
  }
  if (window.RRACT_DB) start(); else window.addEventListener('rract-db-ready', start, { once: true });
})();
