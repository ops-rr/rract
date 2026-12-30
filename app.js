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
      searchL: '搜尋', allTypes: '全部類型', allTags: '全部分類', allSrc: '線上＋線下', tab_mine: '我的待辦', tab_dep: '代理', tab_open: '全部進行中', tab_done: '已結束',
      stMine: '等我處理', stMineSub: '其中 {n} 張逾期', stLate: '逾期', stLateSub: '超過步驟期限', stOpen: '進行中', stOpenSub: '共 {n} 位成員', stClosed: '本月結案', stClosedSub: '{n} 張已改善',
      role_admin: '管理員', role_staff: '非專員', role_lead: '非專員', role_tl: '非專員', role_mgmt: '非專員', role_agent: '專員',
      replyDone: '已完成回覆', yourReply: '待你回覆', waiting: '等待回覆', opened: '{d} 由 {who} 建立', routeLocked: '路徑 v{v} 已鎖定',
      factsSub: '整張單共用', membersSub: '每位成員分開填寫', membersOnly: '成員', sbLater: '之後', sbDone: '完成', sbNow: '目前', sbNext: '下一步', dueOn: '期限 {d}', mDone: '{a} / {b} 位成員完成',
      rule_initiator: '啟案人', rule_initiator_sup: '啟案人的主管', rule_member: '成員本人', rule_member_tl: '成員的 TL', rule_pic: '這張單的 PIC', kind_item: '事項（文件、工具等，沒有專員）', act_setpic: '更換 PIC', setpic: '更換 PIC', setpicHint: '改由其他人負責；期限不重算，要寫原因', setpicTo: '新的 PIC', pic2: '副 PIC', clsL: '分類', suggestL: '建議更改作法', shotsL: '截圖', plusL: '也遇到的人', aiL: 'AI 摘要', subj: '對象', subjName: '名稱', subjNamePh: '例如 Flow B 講義', subjLoc: '位置', subjLocPh: '例如 第 12 頁', subjUrl: '連結', afterPic: '選 PIC 後顯示', secItem: '要處理的事', scenItem: '說明',
      saveDraft: '儲存草稿', replyHint: '可以先儲存草稿，之後再回來填；按送出後才算完成。', actions: '其他動作', cancelHint: '專員離職、異動或立案誤判時，整張單不再處理；要選原因',
      cfgLead: '路徑、L1/L2 由管理員維護；使用者基本資料來自 TW、BPO 名單同步。', cfgLeadAdmin: '路徑、L1/L2 可以直接修改，改了只影響新開的單；使用者基本資料來自 TW、BPO 名單同步，RRACT 角色、代理人、休假在這裡設定。',
      ct_routes: '路徑', ct_fields: '欄位組', ct_tags: 'L1 / L2', ct_users: '使用者與權限', ct_units: '單位', ct_sop: 'SOP 回報', typeRoute: '案件類型與路徑', inactive: '停用', none: '無',
      a_create: '建立', a_review: '審核', a_reply: '回覆', a_check: '複核', a_monitor: '追蹤', a_close: '結案', lvCase: '整張單', lvMember: '每位成員', lvBoth: '整張單＋成員',
      dueDays: '期限（天）', level: '填寫層級', stepN: '步驟 {n}', or: ' 或 ', routeCode: '路徑代碼', routeName: '路徑名稱', activeRoute: '啟用（建立案件時可選）',
      disputesTitle: '各路徑的爭議設定', decidedBy: '爭議裁決', arbiter: '上訴仲裁（選填）', correctionOwner: '成績修正（選填）',
      disputesNote: '啟案人、成員和成員的直屬主管一律不能擔任裁決者；最多上訴一次。爭議成立時，有設定成績修正的話，先由負責人在原系統修正成績並在這裡確認，該筆 RID 才移出案件。',
      monitorTitle: 'Monitor 觀察項目', monitorNext: '觀察項目（案件監控、成績、證據、定期報告、每日指標、比率）下一輪做，目前追蹤步驟先用文字回報。',
      addStep: '＋ 步驟', saveRoute: '儲存路徑', newRoute: '複製成新路徑', editRoute: '編輯這條路徑', savedV: '已儲存（v{v}）',
      xScore: '測驗次數', r_times: '次，每次照實填分數', r_adjTimes: '次數', slotN: '第 {n} 次', slotPass: '達標', slotFail: '未達標', slotAbs: '缺考', scoreFill: '已填 {a} / {b} · 達標 {p} / {n}', scoreAvg: '已填 {a} / {b} · 近 {n} 次平均 {avg}（{k} 次）', scorePh: '分數', scoreFix: '修改分數',
      waitTest: '等待測驗', extN: '已自動展延 {n} 天', skipH: '觀察期已過，測驗成績還沒填滿。每一天填上那天的分數，或勾選沒考試的原因，就會自動展延 1 天；有一天沒處理，隔天起算逾期。', skipNone: '有考試請填上面的分數', skip_leave: '休假', skip_off: '沒排班', todayL: '今天',
      autoNote: '分數、缺考和錯誤註記由系統每小時從 RRTP 帶入，這裡不用填。', errSum: '錯誤主因（{n} 題）', errNone: '還沒有錯誤註記', errQ: '案件 {c} · Q{q}', ansLink: '作答明細', autoWait: '觀察期已過，還在等 RRTP 帶入這幾天的成績：{d}。講師還沒標缺考原因的那天會停在這裡。', autoL: '分數由系統從 RRTP 帶入（人不能填）', noFillBanner: '追蹤未完成：{r}',
      scoreBlank: '測驗成績要填滿才能送出，還差：', addTimes: '追加測驗', addTimesU: '次',
      fl_dispGo: '未達標，轉處置', fl_dispTag: '處置', fl_dispL: '處置分支', fl_doneOk: '已改善', fl_doneDisp: '轉處置', br_main: '主線', br_disp: '處置分支', disposeBtn: '未達標，轉處置', disposeAsk: '確定轉處置？案件會交給處置分支的第一步。', act_dispose: '轉處置', res_disposed: '已處置', closeDisp: '確認處置完成並結案',
      ruleTitle: '路徑規則', noDispute: '不開放爭議（例如測驗類，分數客觀）', extendMax: '延長觀察最多', extendMaxU: '次（空白＝不限）', postponeDays: '回覆步驟可自行延期，每步最多', postponeDaysU: '天（0＝不開放）', disputeOff: '不開放爭議', extendLim: '延長觀察 {n} 次為限', extendNoLim: '延長觀察不限次數', postponeOn: '回覆可自行延期 {n} 天', postponeOff: '回覆不能自行延期',
      postponeBtn: '申請延期', ppDays: '延幾天', ppReason: '原因', pp_leave: '專員休假', pp_other: '其他（寫在備註）', ppLeft: '這一步還可以延 {n} 天', act_postpone: '延期', retN: '已退回 {n} 次',
      fl_noDisp: '這條路徑不開放爭議。', fl_corr: '要求更正不在流程線上：第 2 步以後的處理人發現單子本身寫錯（開錯人、資料填錯），都可以退回啟案人修正，修好後回到原本那一步。', fl_noCorr: '這條路徑不開放要求更正。', noCorrection: '不開放要求更正（單子寫錯只能由啟案人撤銷重開）', correctionOff: '不開放要求更正',
      filledShort: '未達標', monSendRuleScore: '測驗成績要填滿才能送回 TW（沒達標也照實填，結案時判定）；觀察期滿還沒填滿會自動展延，每天要填分數或勾沒考試的原因。', chainDisp: '｜未達標轉處置：',
      unitsLead: '流程每一步由誰處理，是用「單位」或「成員的 TL」決定；角色只分專員、非專員、管理員。新增的內部單位預設沒有任何權限，要到「使用者與權限」開；外部（BPO）單位的人只看得到跟自己有關的單。', unitCode: '單位代碼', unitKind: '類型', unitInt: '內部（TW）', unitExt: '外部（BPO）', unitUsers: '人數', unitAdd: '新增單位', unitSaved: '已儲存單位', unitMoved: '已儲存，{n} 位使用者的內外部一起更新', unitDelAsk: '確定刪除單位「{n}」？', unitDelDone: '已刪除單位', unitExtWarn: '改成內部後，這個單位會照「使用者與權限」的名單看得到案件。確定嗎？', roleHint: '專員：可以被加進案件；非專員：TL、主管、TW 人員；管理員：看得到全部，可以改設定',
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
      smallSampleNote: '觀察期滿但目標未全部達成（樣本不足），請決定結案、延長觀察或退回。', allMet: '所有成員都達標了，可以送回 TW。', sendLocked: '全部目標達成才能送回 TW。還差：', afterEnd: '。{d} 觀察期滿後也可以送出，會標記「樣本不足」。', monNeed: '還差：', monAfter: '。追蹤到 {d} 期滿；期滿而且都填完，才會往下一步。',
      ridReq: '請填 RID', unsaved: '未儲存', extendBtn: '延長觀察到', monItemsRoute: '這條路徑的 Monitor 觀察項目', monItemsSub: '每位成員分開計算，目標可在範圍內調整', optional: '選填', target: '目標', fixed: '固定',
      monSendRule: '全部目標達成就能送回 TW；觀察期滿還沒達成也可以送，但會標記「樣本不足」由 TW 決定。', minDaysV: '至少 {n} 天', minSampleV: '樣本 ≥ {n}', linkReq: '需附連結',
      itemCode: '代碼', itemName: '項目名稱', itemType: '類型', adjRange: '起案時可調整的範圍', itemExtra: '額外條件', extraTitle: '每日指標：至少幾天達標；比率：最少樣本數', noItems: '這條路徑沒有觀察項目', addItem: '＋ 觀察項目',
      monItemsNote: '類型固定在程式裡：案件監控、測驗成績、完成證據、定期回報、每日指標、比率。數值全部手動填寫，沒填的日子顯示為漏填。只有目標數字不同就用可調整範圍，項目不同才開新路徑。',
      act_mon_update: '更新 Monitor', act_comment: '留言', act_agent: '確認專員', act_extend: '延長觀察',
      lowest: '最低', highest: '最高', xDaily: '至少幾天達標', xRate: '最少樣本數',
      adjExplain: '起案人開單時可以在這個範圍內改目標，例如目標 10 筆、範圍 8–15，嚴重的單可以調高到 15。兩格都留空＝目標固定，起案人不能改。',
      extraExplain: '只有兩種類型需要：「每日指標」要填至少幾天達標（例如觀察 10 天、至少 8 天達標）；「比率」要填最少樣本數（例如至少看 20 筆才算數）。這個數字也可以設可調整範圍，觀察期天數也一樣，起案時依案件調整，不用為了數字不同開新路徑。',
      xRange: '起案時可調整', adjShort: '可調', periodL: '觀察期', periodDef: '預設為 Monitor 步驟的期限', dayUnit: '天',
      dirGe: '≥ 越高越好', dirLe: '≤ 越低越好',
      th_caselog: '抽看之後的案件，逐筆登記 RID、對或錯，達到 N 筆；也可以只登記 RID，之後同一個 RID 被 QA 評為 WJ 會標記', th_wjcount: '追蹤期內 QA 評為 WJ 的次數，由系統從 QASA 帶入；追蹤期滿判定', th_score: '之後 X 次測驗照實填分數，填滿才能送出，結案時看達標幾次', th_evidence: '做完一件事附連結，例如輔導紀錄', th_report: '主管寫文字回報，達到 N 次',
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
      appealPh: '上訴理由（必填），上訴只能一次', appealBtn: '提出上訴', res_withdrawn: '平反成立',
      act_d_raise: '提出爭議', act_d_decide: '裁決爭議', act_d_arbitrate: '仲裁上訴', act_d_appeal: '提出上訴', act_d_correct: '確認成績已修正', act_d_remove: '移除 RID', act_d_member_out: '成員退出',
      ct_groups: 'SeaTalk 群組',
      appSub: 'RR 輔導追蹤平台', signIn: '請使用公司 Google 帳號登入', signInGoogle: '使用 Google 帳號登入', signOut: '登出', loading: '載入中…',
      reassignHint: '換人處理這一步（管理員）', confirmX: '確定{x}',
      submitBox: '填好了就送出',
      feLead: '欄位組是每一步要填的表單。程式內建的是預設值，在這裡改過會標「已調整」，可以隨時還原；也可以新增自己的欄位組，再到路徑的步驟裡勾選。', feAdd: '新增欄位組', feCode: '代碼', feName: '名稱', feFields: '欄位', feUsed: '使用中的路徑', feOwn: '自訂', feChanged: '已調整', feBase: '預設', feRestore: '還原預設', feRestoreAsk: '確定把「{n}」還原成程式預設？在這裡改過的都會清掉。', feDelAsk: '確定刪除欄位組「{n}」？', feCondShort: '有條件', reqShort: '必填', lvCase: '整張單', feEditT: '編輯欄位組：{n}', feEditNote: '欄位和選項的代碼建立後不會改，已填的資料靠它對應；用過的選項不能刪，只能停用（舊案件照樣顯示，新填的看不到）。', feFieldN: '欄位 {n}', feType: '類型', feOpts: '下拉選項', feOff: '停用', feAddOpt: '＋ 選項', feCond: '顯示條件', feAlways: '一律顯示', feCondOn: '依其他欄位的答案決定', feWhen: '當', feChose: '選了以下任一項時，才顯示這個欄位：', feCondHint: '沒勾到的情況下這個欄位會隱藏，也不用填；顯示時是否必填，依上面的「必填」。', feCondEmpty: '欄位 {n}：顯示條件請至少勾一個選項', feThisGroup: '本組', feAddField: '＋ 欄位', moveUp: '上移', moveDown: '下移',
      fillBelowI: '請在下方填寫：{g}，填完在最下面按「{btn}」。', fillBelow: '請在下方成員區填寫：{g}，填完在最下面按「{btn}」。', goFill: '前往填寫', actNotePh: 'Remark（選填，會記在處理紀錄）', retNotePh: 'Remark（退回必填：說明原因）', fwdTo: '送出到 → {to}', fwdApprove: '通過，送到 → {to}', fwdClose: '結案', backTo: '退回 → {to}', backTitle: '退回', backTitleClose: '未改善的處理', dispHint: '交給處置分支，處置完成才結案', extUntil: '觀察到', ppAsk: '需要延期？',
      batchOf: '同批 {n} 張', nCases: '{n} 張', batchGo: '批次處理', batchTitle: '批次處理', batchNone: '這一步已經沒有等你處理的單了', batchOne: '單張處理', batchDetail: '展開內容', batchDone: '已處理 {n} 張', batchPart: '已處理 {a} / {b} 張，其餘請看錯誤訊息',
      splitCol: '開單方式', splitNo: '一張單多位成員',
      splitL: '每位成員各開一張單', splitNote: '這個案件類型每位專員各開一張單：送出後會建立 {n} 張，標題和輔導原因共用，下面各自的資料分別帶入。', createdN: '已建立 {n} 張：{ids}',
      brNote: '結案時若未達標，可以轉處置（另外 {n} 步），轉處置後才會出現在案件上。',
      sbSkip: '未經過', sbLate: '逾期', sbBrL: '未達標轉處置時', sbCreateNow: '建立（你）', monDaysS: '觀察 {n} 天',
      cfgExport: '匯出設定', cfgExportHint: '下載目前的路徑、案件類型、單位、L1/L2，給預覽模式匯入測試', cfgExported: '已下載設定檔，到預覽模式的設定頁按「匯入正式設定」', cfgImport: '匯入正式設定', cfgImported: '已匯入 {n} 條路徑', cfgImpMissing: '；這些單位沒有示範使用者，相關步驟會找不到處理人：{u}（可以在「使用者與角色」新增）',
      ct_labels: '顯示名稱', lbLead: '案件結果和清單上小標籤的文字。全系統共用；只改顯示的文字，什麼時候出現由系統判斷。', lbKind: '類別', lbWhen: '什麼時候出現', lbRes: '結果', lbTag: '標籤', lbw_res_improved: '主線結案（達標）', lbw_res_withdrawn: '平反或爭議成立，整張單撤案', lbw_res_disposed: '處置分支走完結案', lbw_res_cancelled: '按「終止案件」', lbw_tag_returned: '這一步是被退回來的（有按鈕文字時顯示按鈕文字，沒有才用這裡）', lbw_tag_extended: '在追蹤步驟且延長觀察過', lbw_tag_disp: '已轉處置、還在處置分支', lbTermLead: '終止案件時要選的原因。用過的只能停用。', lbRestore: '還原預設', lbRestoreAsk: '確定把顯示名稱和終止原因還原成預設？',
      feMin: '最小', feMax: '最大', feUnits: '從哪些單位選', feNotMember: '不能選成員本人', feDMin: '最早', feDMax: '最晚', feDSubmit: '送出當天之後', feDToday: '今天', feDMonEnd: '追蹤期結束日', fePlanDue: '這是計畫完成日', ft_int: '整數', ft_person: '選人', ct_dict: '翻譯字典', ct_calendar: '假日表', calLead: '時限設成「台灣工作天」的步驟會跳過週末和這裡的放假日；補班日照常算工作天。一行一個日期，後面寫「放假」或「補班」，整份貼上後儲存（會取代原本的）。', calYear: '{y} 年放假 {n} 天', calOn: '補班 {n} 天', calNone: '還沒有假日資料，現在只跳過週末', calSaved: '已儲存：放假 {a} 天、補班 {b} 天', planSt: '計畫', plan_done: '已完成', plan_early: '提前達標，免繼續執行', plan_miss: '未完成', plan_wip: '進行中',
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
      todoEmpty: '目前沒有輪到你處理的案件', cases: '案件', tabOpen: '進行中', tabClosed: '已結束', tabAll: '全部', search: '單號、RID、人名或任何關鍵字',
      colCase: '案件', colStep: '目前步驟', colWho: '處理人', colDue: '期限', colMembers: '成員', colSubj: '對象', colStatus: '狀態', empty: '沒有案件',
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
      act_ap_raise: '提出平反', act_ap_ok: '平反成立', act_ap_no: '駁回平反', act_ap_fix: '確認成績已修正，平反結案',
      act_create: '建立', act_approve: '通過', act_return: '退回', act_submit: '送出', act_close: '結案', act_cancel: '終止', act_correction: '要求更正', act_resubmit: '修正後重送', act_reassign: '改派',
      actingFor: '代理 {who}', returnedNote: '退回原因：', missingN: '還有 {n} 個必填欄位', doneTag: '已送出', sod: '職責分離',
      monitorSoon: 'Monitor 的觀察項目（案件監控、成績、每日指標等）下一輪做，現在先用文字回報追蹤結果。',
      // 設定
      users: '使用者', unit: '單位', role: '角色', sup: '直屬主管',
      stepNo: '步驟', stepName: '名稱', action: '動作', assignee: '執行者', groups: '欄位組', due: '期限', days: '{n} 天', retTo: '可退回',
    },
    en: {
      myTurn: 'My turn', me: 'Me', nMembers: '{a} agents / {r} RIDs', stepOf: '{n} of {m}', casesLead: 'Coaching and improvement cases you start, review, reply to or follow.',
      searchL: 'Search', allTypes: 'All types', allTags: 'All tags', allSrc: 'Online + Offline', tab_mine: 'My tasks', tab_dep: 'Acting for others', tab_open: 'All open', tab_done: 'Closed',
      stMine: 'WAITING ON ME', stMineSub: '{n} overdue', stLate: 'OVERDUE', stLateSub: 'Past the step due date', stOpen: 'OPEN', stOpenSub: '{n} members in total', stClosed: 'CLOSED THIS MONTH', stClosedSub: '{n} improved',
      role_admin: 'Admin', role_staff: 'Non-agent', role_lead: 'Non-agent', role_tl: 'Non-agent', role_mgmt: 'Non-agent', role_agent: 'Agent',
      replyDone: 'Reply complete', yourReply: 'Your reply', waiting: 'Waiting', opened: 'Opened {d} by {who}', routeLocked: 'Route v{v} locked',
      factsSub: 'filled once for the whole case', membersSub: 'each member is filled separately', membersOnly: 'Members', sbLater: 'LATER', sbDone: 'DONE', sbNow: 'NOW', sbNext: 'NEXT', dueOn: 'due {d}', mDone: '{a} of {b} members done',
      rule_initiator: 'Initiator', rule_initiator_sup: "Initiator's supervisor", rule_member: 'Member', rule_member_tl: "Member's TL", rule_pic: 'PIC of this case', kind_item: 'Item (document, tool; no agent)', act_setpic: 'PIC changed', setpic: 'Change PIC', setpicHint: 'Hand over to someone else. The due date stays; a reason is required', setpicTo: 'New PIC', pic2: 'Second PIC', clsL: 'Category', suggestL: 'Suggested change', shotsL: 'Screenshots', plusL: 'Also affected', aiL: 'AI summary', subj: 'Subject', subjName: 'Name', subjNamePh: 'e.g. Flow B handout', subjLoc: 'Location', subjLocPh: 'e.g. slide 12', subjUrl: 'Link', afterPic: 'shown after choosing a PIC', secItem: 'What needs to be done', scenItem: 'Details',
      saveDraft: 'Save draft', replyHint: 'You can save a draft and come back later. It only counts once you submit.', actions: 'Actions', cancelHint: 'Stop the case when the agent left, moved or it was filed in error. Pick a reason',
      cfgLead: 'Routes and L1/L2 are maintained by admins; user basics are synced from the TW and BPO rosters.', cfgLeadAdmin: 'Edit routes and L1/L2 here; changes apply to new cases only. User basics are synced from the TW and BPO rosters; set RRACT roles, delegates and leave here.',
      ct_routes: 'Routes', ct_fields: 'Field groups', ct_tags: 'Tags (L1 / L2)', ct_users: 'Users and access', ct_units: 'Units', ct_sop: 'SOP reports', typeRoute: 'Case type and route', inactive: 'inactive', none: 'None',
      a_create: 'Create', a_review: 'Review', a_reply: 'Reply', a_check: 'Check', a_monitor: 'Monitor', a_close: 'Close', lvCase: 'Case', lvMember: 'Member', lvBoth: 'Case + member',
      dueDays: 'Due days', level: 'Level', stepN: 'Step {n}', or: ' or ', routeCode: 'Route code', routeName: 'Route name', activeRoute: 'Active (selectable when creating cases)',
      disputesTitle: 'Disputes by route', decidedBy: 'Decided by', arbiter: 'Appeal arbiter (optional)', correctionOwner: 'Score correction (optional)',
      disputesNote: 'The initiator, members and their direct supervisors are always excluded as deciders. One appeal at most. If upheld and a score correction owner is set, they fix the score in the source system and confirm here before the RID leaves the case.',
      monitorTitle: 'Monitor items', monitorNext: 'Monitor items (case log, score, evidence, periodic report, daily metric, rate) come next round. For now the Monitor step uses a text report.',
      addStep: '+ Step', saveRoute: 'Save route', newRoute: 'Copy as new route', editRoute: 'Edit this route', savedV: 'Saved (v{v})',
      xScore: 'Tests', r_times: ' tests, enter every score as taken', r_adjTimes: 'Tests', slotN: 'Test {n}', slotPass: 'Pass', slotFail: 'Below', slotAbs: 'Absent', scoreFill: '{a} / {b} entered · {p} / {n} passed', scoreAvg: '{a} / {b} entered · last {n} avg {avg} ({k} taken)', scorePh: 'Score', scoreFix: 'Correct score',
      waitTest: 'Waiting for tests', extN: 'auto-extended {n} day(s)', skipH: 'The period has ended but score slots are not full. For each day, enter that day\'s score or choose why there was no test, and the deadline moves 1 day. A day left blank becomes overdue the next day.', skipNone: 'Took a test: enter the score above', skip_leave: 'On leave', skip_off: 'Not scheduled', todayL: 'today',
      autoNote: 'Scores, absences and error notes come from RRTP every hour. Nothing to enter here.', errSum: 'Error causes ({n})', errNone: 'No error notes yet', errQ: 'Case {c} · Q{q}', ansLink: 'Answers', autoWait: 'The period has ended. Still waiting for RRTP scores for: {d}. A day stays here until the trainer marks the absence reason.', autoL: 'Scores come from RRTP (no manual entry)', noFillBanner: 'Monitoring not completed: {r}',
      scoreBlank: 'All score slots must be filled before sending. Still needed: ', addTimes: 'Add tests', addTimesU: '',
      fl_dispGo: 'Not met → dispose', fl_dispTag: 'Disp.', fl_dispL: 'Disposition', fl_doneOk: 'Improved', fl_doneDisp: 'Referred', br_main: 'Main', br_disp: 'Disposition', disposeBtn: 'Not met, dispose', disposeAsk: 'Send this case to the disposition steps?', act_dispose: 'Sent to disposition', res_disposed: 'Disposed', closeDisp: 'Confirm and close',
      ruleTitle: 'Route rules', noDispute: 'No disputes (e.g. quizzes with objective scores)', extendMax: 'Extend monitoring at most', extendMaxU: 'times (empty = no limit)', postponeDays: 'Reply steps can be postponed by up to', postponeDaysU: 'days per step (0 = off)', disputeOff: 'No disputes', extendLim: 'Extend up to {n} time(s)', extendNoLim: 'No extension limit', postponeOn: 'Replies can be postponed up to {n} days', postponeOff: 'No postponing',
      postponeBtn: 'Postpone', ppDays: 'Days', ppReason: 'Reason', pp_leave: 'Agent on leave', pp_other: 'Other (explain in note)', ppLeft: 'Up to {n} more day(s) for this step', act_postpone: 'Postponed', retN: 'Returned {n} time(s)',
      fl_noDisp: 'Disputes are not open on this route.', fl_corr: 'Correction requests are not on the flow lines: from step 2 on, whoever handles a step can send the case back to the initiator if the case itself is wrong (wrong agent, wrong details); it then returns to that step.', fl_noCorr: 'Correction requests are off on this route.', noCorrection: 'No correction requests (a wrong case can only be cancelled and reopened by the initiator)', correctionOff: 'No correction requests',
      filledShort: 'not met', monSendRuleScore: 'All score slots must be filled before sending to TW (enter every score as taken; TW judges at close). If the period ends first it extends automatically: each day needs a score or a reason for no test.', chainDisp: '| if not met, dispose: ',
      unitsLead: 'Who handles each step is set by unit or by the member\'s TL; roles are only Agent, Non-agent and Admin. A new internal unit has no access until you add it in Users and access; people in external (BPO) units only see cases related to them.', unitCode: 'Unit code', unitKind: 'Type', unitInt: 'Internal (TW)', unitExt: 'External (BPO)', unitUsers: 'Users', unitAdd: 'Add unit', unitSaved: 'Unit saved', unitMoved: 'Saved; {n} user(s) updated', unitDelAsk: 'Delete unit "{n}"?', unitDelDone: 'Unit deleted', unitExtWarn: 'Once internal, this unit gets whatever Users and access lists allow. Continue?', roleHint: 'Agent: can be added to cases; Non-agent: TL, leads, TW staff; Admin: can change settings',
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
      smallSampleNote: 'The period ended before all targets were met (sample too small). Close, extend or return.', allMet: 'All members are on target. You can send to TW.', sendLocked: 'Send to TW unlocks when every target is met. Still needed: ', afterEnd: '. After {d} it can be sent and is marked "Sample too small".', monNeed: 'Still needed: ', monAfter: '. The period ends on {d}. The case moves on once it has ended and everything is filled in.',
      ridReq: 'RID required', unsaved: 'unsaved', extendBtn: 'Extend monitoring to', monItemsRoute: 'Monitor items for this route', monItemsSub: 'per member, targets adjustable within range', optional: 'Optional', target: 'Target', fixed: 'fixed',
      monSendRule: 'Can send to TW when all targets are met. If the period ends first, it can still be sent but is marked "Sample too small" for TW to decide.', minDaysV: 'at least {n} days', minSampleV: 'sample ≥ {n}', linkReq: 'link required',
      itemCode: 'Code', itemName: 'Item', itemType: 'Item type', adjRange: 'Initiator can adjust', itemExtra: 'Extra rule', extraTitle: 'Daily metric: days to meet; Rate: minimum sample', noItems: 'No monitor items on this route', addItem: '+ Monitor item',
      monItemsNote: 'Item types are fixed in code: Case log, Score, Evidence, Periodic report, Daily metric, Rate. All values are entered manually; a missed day shows as missing. Use the adjustable range for different numbers; new route only when the items differ.',
      act_mon_update: 'Monitor update', act_comment: 'Comment', act_agent: 'Agent confirmed', act_extend: 'Monitoring extended',
      lowest: 'Min', highest: 'Max', xDaily: 'Days to meet', xRate: 'Min sample',
      adjExplain: 'When opening a case, the initiator can change the target within this range (e.g. target 10, range 8–15). Leave both empty to keep the target fixed.',
      extraExplain: 'Only two types need it: Daily metric = how many days must meet the target (e.g. 8 of 10 days); Rate = minimum sample size (e.g. at least 20 cases). It can have an adjustable range too, as can the monitoring period, so different numbers never need a new route.',
      xRange: 'Initiator can adjust', adjShort: 'adjustable', periodL: 'Monitoring period', periodDef: 'defaults to the Monitor step due days', dayUnit: 'days',
      dirGe: '≥ higher', dirLe: '≤ lower',
      th_caselog: 'Log each later case (RID, correct or WJ) until N cases; or RID only, flagged if QA later marks it WJ', th_wjcount: 'WJ given by QA within the period, from QASA; judged when the period ends', th_score: 'Enter the next X test scores as taken; send when all are filled, TW judges at close', th_evidence: 'Attach a link once done, e.g. coaching record', th_report: 'Supervisor writes a text update, N times',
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
      appealPh: 'Appeal reason (required). One appeal only', appealBtn: 'Appeal', res_withdrawn: 'Appeal upheld',
      act_d_raise: 'Dispute raised', act_d_decide: 'Dispute decided', act_d_arbitrate: 'Appeal decided', act_d_appeal: 'Appeal raised', act_d_correct: 'Score correction confirmed', act_d_remove: 'RID removed', act_d_member_out: 'Member left the case',
      ct_groups: 'SeaTalk groups',
      appSub: 'RR Coaching & Tracking', signIn: 'Sign in with your company Google account', signInGoogle: 'Sign in with Google', signOut: 'Sign out', loading: 'Loading…',
      reassignHint: 'Give this step to someone else (admin)', confirmX: 'Confirm: {x}',
      submitBox: 'Done? Submit',
      feLead: 'Field groups are the forms filled at each step. Built-in groups are defaults: changes made here show as Changed and can be restored. You can also add your own groups and tick them on a route step.', feAdd: 'Add field group', feCode: 'Code', feName: 'Name', feFields: 'Fields', feUsed: 'Used by routes', feOwn: 'Custom', feChanged: 'Changed', feBase: 'Default', feRestore: 'Restore default', feRestoreAsk: 'Restore "{n}" to the built-in default? Changes made here will be cleared.', feDelAsk: 'Delete field group "{n}"?', feCondShort: 'conditional', reqShort: 'Required', lvCase: 'Whole case', feEditT: 'Edit field group: {n}', feEditNote: 'Field and option codes never change once created, because saved answers rely on them. Used options cannot be deleted, only turned off (old cases still show them; new entries cannot pick them).', feFieldN: 'Field {n}', feType: 'Type', feOpts: 'Options', feOff: 'Off', feAddOpt: '+ Option', feCond: 'Show', feAlways: 'Always', feCondOn: 'Depending on another answer', feWhen: 'When', feChose: 'is one of these, show this field:', feCondHint: 'Otherwise the field is hidden and not needed. When shown, Required above applies.', feCondEmpty: 'Field {n}: tick at least one option for the condition', feThisGroup: 'This group', feAddField: '+ Field', moveUp: 'Up', moveDown: 'Down',
      fillBelowI: 'Fill in below: {g}. Then press "{btn}" at the bottom.', fillBelow: 'Fill in {g} for each member below, then click {btn} at the bottom.', goFill: 'Go to form', actNotePh: 'Remark (optional, saved in the log)', retNotePh: 'Remark (required to return: why)', fwdTo: 'Send to → {to}', fwdApprove: 'Approve, send to → {to}', fwdClose: 'Close', backTo: 'Return → {to}', backTitle: 'Return', backTitleClose: 'If not improved', dispHint: 'Goes to the disposition steps; closes when done', extUntil: 'until', ppAsk: 'Need more time?',
      batchOf: 'Batch of {n}', nCases: '{n} cases', batchGo: 'Batch process', batchTitle: 'Batch processing', batchNone: 'No cases are waiting for you at this step', batchOne: 'Open case', batchDetail: 'Details', batchDone: '{n} cases done', batchPart: '{a} of {b} done; see errors for the rest',
      splitCol: 'Cases per member', splitNo: 'One case, many members',
      splitL: 'One case per member', splitNote: 'This case type opens one case per agent: {n} cases will be created with the same title and reason, each with its own details below.', createdN: '{n} cases created: {ids}',
      brNote: 'If not met at close, the case can go to disposition ({n} more steps); they appear on the case only after that.',
      sbSkip: 'Skipped', sbLate: 'Overdue', sbBrL: 'If not met, disposition', sbCreateNow: 'Create (you)', monDaysS: 'monitor {n} days',
      cfgExport: 'Export settings', cfgExportHint: 'Download routes, case types, units and L1/L2 to import into preview mode', cfgExported: 'Settings file downloaded. In preview mode, open Settings and click Import live settings', cfgImport: 'Import live settings', cfgImported: '{n} route(s) imported', cfgImpMissing: '; no demo users in these units, so their steps have no assignee: {u} (add users under Users and roles)',
      ct_labels: 'Display names', lbLead: 'Wording for case results and the small tags in the case list. Shared by the whole system; only the text changes, the system still decides when each one appears.', lbKind: 'Kind', lbWhen: 'When it appears', lbRes: 'Result', lbTag: 'Tag', lbw_res_withdrawn: 'Appeal or dispute upheld, case withdrawn', lbw_res_improved: 'Closed on the main line (target met)', lbw_res_disposed: 'Closed after the disposition branch', lbw_res_cancelled: 'Terminate case', lbw_tag_returned: 'This step was returned (shows the button text when there is one)', lbw_tag_extended: 'In the tracking step after an extension', lbw_tag_disp: 'Referred, still in the disposition branch', lbTermLead: 'Reasons to choose when terminating a case. Used ones can only be turned off.', lbRestore: 'Restore defaults', lbRestoreAsk: 'Restore the display names and termination reasons to the defaults?',
      feMin: 'Min', feMax: 'Max', feUnits: 'Pick from units', feNotMember: 'Not the member', feDMin: 'Earliest', feDMax: 'Latest', feDSubmit: 'From the day sent', feDToday: 'Today', feDMonEnd: 'End of tracking', fePlanDue: 'This is the plan due date', ft_int: 'Whole number', ft_person: 'Person', ct_dict: 'Translation terms', ct_calendar: 'Holidays', calLead: 'Steps timed in TW working days skip weekends and the days off listed here; make-up workdays count as working days. One date per line followed by 放假 (off) or 補班 (workday). Pasting replaces the whole list.', calYear: '{y}: {n} days off', calOn: '{n} make-up workdays', calNone: 'No holidays yet; only weekends are skipped', calSaved: 'Saved: {a} days off, {b} make-up workdays', planSt: 'Plan', plan_done: 'Completed', plan_early: 'Not needed, target met early', plan_miss: 'Not completed', plan_wip: 'In progress',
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
      todoEmpty: 'Nothing is waiting for you', cases: 'Cases', tabOpen: 'Open', tabClosed: 'Finished', tabAll: 'All', search: 'Case no., RID, name or any keyword',
      colCase: 'Case', colStep: 'Current step', colWho: 'With', colDue: 'Due', colMembers: 'Members', colSubj: 'Subject', colStatus: 'Status', empty: 'No cases',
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
      act_ap_raise: 'Appeal submitted', act_ap_ok: 'Appeal upheld', act_ap_no: 'Appeal rejected', act_ap_fix: 'Score fixed, appeal case closed',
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
  const uName = (e) => (CF && CF.users[e] ? CF.users[e].name : CF && String(e).startsWith('unit:') ? L((CF.conf.units || {})[e.slice(5)]) || e.slice(5) : e);     // 啟案人可能是單位（12/25）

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
  // ───────── 管理員「代為處理」開關（12/23）─────────
  const adm = () => !!me && me.isAdmin && DB().override() > 0;
  const ovrBar = () => (adm() ? `<div class="ovrbar" role="status"><b>${esc(U('代為處理中', 'Acting for others'))}</b><span>${esc(U('現在可以填寫、送出別人的站，紀錄會寫「管理員代為處理」。30 分鐘沒有操作會自動關閉。', 'You can now edit and submit steps assigned to others. The history will say so. Turns off after 30 minutes without activity.'))}</span><button class="btn sm" type="button" data-ovr="off">${esc(U('關閉', 'Turn off'))}</button></div>` : '');
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ovr]'); if (!b) return;
    DB().override(b.dataset.ovr === 'on'); route();
  });
  ['input', 'click'].forEach((k) => document.addEventListener(k, () => { if (adm()) DB().override('touch'); }));
  setInterval(() => {     // 時間到只收起提示，不重畫畫面（還沒送出的內容不會不見）
    const bar = $('.ovrbar'); if (!bar || adm()) return;
    bar.remove(); const b = $('[data-ovr]'); if (b) { b.dataset.ovr = 'on'; b.classList.remove('on'); b.textContent = U('代為處理：關', 'Act for others: off'); }
    toast(U('「代為處理」已自動關閉', '"Act for others" was turned off automatically'));
  }, 15000);
  function shell(active, inner) {
    const a = (k, href, label) => `<a href="${href}" class="${active === k ? 'on' : ''}">${esc(label)}</a>`;
    const nav = `<nav class="nav">${seeCases() ? a('cases', '#/cases', t('navCases')) : ''}${seeAnn() ? a('ann', '#/ann', t('navAnn')) : ''}${myTools().length ? a('tools', '#/tools', U('工具', 'Tools')) : ''}${me.isAdmin || me.menu.menu_dash ? `<span title="${esc(t('soon'))}">${esc(t('navDash'))}</span>` : ''}${me.can.cfg_view ? a('config', '#/config', t('navConfig')) : ''}</nav>`;
    const unit = CF && CF.conf.units[me.unit] ? L(CF.conf.units[me.unit]) : me.unit;
    app().innerHTML = `<header class="top">
        <div class="brandmark">RRACT${DB().preview ? `<span class="pill warn">${esc(t('previewTag'))}</span>` : ''}</div>
        ${nav}
        <div class="right">${me.isAdmin ? `<button class="btn sm ghost ovr ${adm() ? 'on' : ''}" type="button" data-ovr="${adm() ? 'off' : 'on'}">${esc(adm() ? U('代為處理：開', 'Act for others: on') : U('代為處理：關', 'Act for others: off'))}</button>` : ''}${langSeg()}<span class="who hide-sm">${esc(me.email)} · ${esc(unit)} · ${esc(t('role_' + me.role))}</span><button class="btn sm ghost" data-signout type="button">${esc(t('signOut'))}</button></div>
      </header>${ovrBar()}<main id="main">${inner}</main>`;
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
  // 代理人（12/23）：處理人的代理人隨時可以代為處理；和自己的待辦分開列
  const isAsk = (s) => s.status === 'open' && !!s.ridAsk && (DB().isIni(s) || (me.role !== 'agent' && (CF.conf.routes[s.route] || {}).autoBy === 'unit:' + me.unit));   // QASA 上的專員改了，等我或我的單位決定（12/25）
  const isDep = (s) => s.status === 'open' && !isMine(s) && (s.dlg || []).includes(me.email);
  const depFor = (s) => t('actingFor', { who: (s.dlg || []).map((e, i) => (e === me.email ? s.dlgFor[i] : '')).filter(Boolean).join('、') });
  // 結果與標籤的顯示名稱（12/18）：設定頁「顯示名稱」可改，沒改用程式預設
  const LB = (k) => L(DB().labelsOf(CF.conf)[k]) || k;
  // 測驗成績的摘要文字（12/18）：平均模式顯示近 N 次平均
  const scoreText = (it, st) => (it.judge === 'avg' ? t('scoreAvg', { a: st.value || 0, b: it.times || 1, avg: st.avg == null ? '—' : st.avg, k: st.avgN || 0, n: it.n || 3 }) : t('scoreFill', { a: st.value || 0, b: it.times || 1, p: st.pass || 0, n: st.need || it.times || 1 }));
  /** 事項的單（12/24）：結果寫「已完成」「不處理」，不是已改善、已處置 */
  const ITEM_RES = { improved: ['已完成', 'Completed'], disposed: ['不處理', 'No action'], not_improved: ['未完成', 'Not completed'] };
  const resName = (s) => (s.kind === 'item' && s.status !== 'cancelled' && ITEM_RES[s.result] ? U(...ITEM_RES[s.result]) : s.status === 'cancelled' ? LB('res_cancelled') : s.result ? LB('res_' + s.result) : t('st_closed'));
  const U = (zh, en) => (lang === 'en' ? en : zh);
  const AT = (s) => (lang === 'en' ? DB().quizEn(s) : s);     // 測驗單自動組的句子，英文介面換成英文（12/28）
  /** 人填的文字（12/31）：和介面語言不同時顯示譯文，可以看原文；還沒翻好、翻不出來就顯示原文 */
  let trAt = 0;     // 這張單最後更新的時間：剛更新的才顯示「翻譯中」
  const br = (s) => esc(s).replace(/\n/g, '<br>');
  function TX(v) {
    const s = String(v == null ? '' : v), to = lang === 'en' ? 'en' : 'zh';
    if (DB().trTo(s) !== to || AT(s) !== s) return br(AT(s));
    const x = DB().trText(s, to);
    if (x) return `<span class="trx">${br(x)}<span class="tr-m">${esc(U('自動翻譯', 'Auto-translated'))} <button type="button" data-trx aria-expanded="false">${esc(U('查看原文', 'View original'))}</button></span><span class="tr-o" hidden>${br(s)}</span></span>`;
    const st = DB().trBad(s, to) ? U('翻譯失敗，顯示原文', 'Translation failed, original shown') : Date.now() - trAt < 600000 ? U('翻譯中，先顯示原文', 'Translating, original shown') : '';
    return br(s) + (st ? `<span class="tr-m">${esc(st)}</span>` : '');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-trx]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const o = b.closest('.trx').querySelector('.tr-o'); o.hidden = !o.hidden;
    b.setAttribute('aria-expanded', !o.hidden); b.textContent = o.hidden ? U('查看原文', 'View original') : U('收起原文', 'Hide original');
  }, true);
  /** 狀態標籤（照原型）：逾期、輪到我、進行中、已改善、轉處置、終止 */
  function statusPill(s) {
    if (me && isAsk(s)) return `<span class="pill late">${esc(U('專員待確認', 'Confirm agent'))}</span>`;
    if (s.status === 'open') {
      if (isOverdue(s)) return `<span class="pill late">${esc(t('overdue'))}</span>`;
      if (isMine(s)) return `<span class="pill mine">${esc(t('myTurn'))}</span>`;
      if (isDep(s)) return `<span class="pill warn">${esc(depFor(s))}</span>`;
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
      await loadHas();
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
    if (page === 'new' && me.open.length) return viewNew();
    if (page === 'intake' && arg && me.internal) return viewIntake(decodeURIComponent(arg));
    if (page === 'ann' && arg) return viewAnn(decodeURIComponent(arg));
    if (page === 'ann') return viewAnnList();
    if (page === 'ann-edit' && arg && me.can.ann_edit) return viewAnnEdit(decodeURIComponent(arg));
    if (page === 'config' && me.can.cfg_view) return viewConfig();
    if (page === 'batch' && arg) return viewBatch(decodeURIComponent(arg));
    if (page === 'tools') return viewTools();
    if (!seeCases()) return myTools().length || !seeAnn() ? viewTools() : viewAnnList();     // 看不到「案件」的人，首頁改成工具或公告
    return viewCases(page === 'todo' ? 'mine' : '');
  }
  window.addEventListener('hashchange', route);

  // ───────── 選單（12/26）：照「選單顯示」的名單，不在名單的人有相關內容才顯示 ─────────
  const hasRoute = () => me.isAdmin || me.seeAll || me.see.length > 0 || me.open.length > 0;
  const seeCases = () => hasRoute() || me.menu.menu_cases || me.hasCase;
  const seeAnn = () => hasRoute() || me.can.ann_edit || me.menu.menu_ann || me.hasAnn;
  /** 不在名單的人才需要查有沒有相關案件、公告 */
  async function loadHas() {
    if (!seeCases()) me.hasCase = (await api('c_list')).length > 0;
    if (!seeAnn()) me.hasAnn = (await api('a_list')).anns.some((a) => a.status === 'published' && (a.targets || []).includes(me.email));
  }
  const TOOLS = [
    { k: 'qa_tag', name: { zh: 'QA 標籤', en: 'QA tags' }, text: { zh: '選 L1／L2 標籤、輸入評語，複製後貼到 DMS 的 Overall comment。', en: 'Pick L1/L2 tags, write the comment, then paste it into the DMS overall comment.' }, url: 'qatag.html' },
    { k: 'sop_report', name: { zh: 'SOP 回報', en: 'SOP report' }, text: { zh: '在 Google 簡報打開 RR Helper 側邊欄，就能回報 SOP 問題。', en: 'Open the RR Helper side panel in Google Slides to report an SOP issue.' } },
  ];
  const myTools = () => TOOLS.filter((x) => me.can[x.k]);
  function viewTools() {
    const l = myTools();
    shell('tools', `<div class="pagehead"><div><h1>${esc(U('工具', 'Tools'))}</h1></div></div>
      ${l.map((x) => `<section class="box toolrow"><div><b>${esc(L(x.name))}</b><div class="sub">${esc(L(x.text))}</div></div>${x.url ? `<a class="btn primary" href="${x.url}" target="_blank" rel="noopener">${esc(U('打開', 'Open'))}</a>` : ''}</section>`).join('') || `<div class="empty-state">${esc(U('目前沒有開放任何功能，請聯絡管理員。', 'No features are open to you yet. Please contact the admin.'))}</div>`}`);
  }

  // ───────── 案件清單（原型 Main：統計卡、分頁、篩選、表格）─────────
  function caseRows(rows) {
    if (!rows.length) return `<div class="empty-state">${esc(t('empty'))}</div>`;
    return `<table class="t"><thead><tr><th style="width:11%">${esc(t('colCase'))}</th><th style="width:25%">${esc(t('title'))}</th><th style="width:11%">${esc(t('type'))}</th><th style="width:15%">${esc(t('colSubj'))}</th><th style="width:15%">${esc(t('colStep'))}</th><th style="width:11%">${esc(t('colWho'))}</th><th style="width:6%">${esc(t('colDue'))}</th><th style="width:6%">${esc(t('colStatus'))}</th></tr></thead><tbody>
      ${rows.map((s) => {
        const total = DB().mainLine(CF.conf.routes[s.route] || { steps: [] }).length || '?';
        const [tt, sb] = DB().listCells(s, CF.conf.routes[s.route], CF.users, CF.conf, lang === 'en'), lines = (l, c) => l.map((x, i) => `<div class="${i ? 'sub' : c}">${esc(x)}</div>`).join('');   // 顯示什麼照路徑設定（12/26）
        const who = s.status !== 'open' ? '<span class="soft">—</span>' : isMine(s) ? esc(t('me')) : (s.assignees.length > 2 ? ((w) => `<span${tipAttr(w)}>${esc(w.txt)}</span>`)(whoOf(s.assignees, s.assigneeNames)) : s.assigneeNames.map(esc).join('<br>')) + (isDep(s) ? `<div class="sub">${esc(U('你是代理人', 'You are the delegate'))}</div>` : '');
        return `<tr class="click" data-case="${esc(s.id)}">
        <td><a href="#/case/${esc(s.id)}" class="cid">${esc(s.id)}</a></td>
        <td>${lines(tt, 'ttl')}</td>
        <td>${esc(L(CF.conf.caseTypes[s.type] && CF.conf.caseTypes[s.type].name))}<div class="sub">${s.source ? esc(t('src_' + s.source)) + '・' : ''}${esc(t('sev_' + s.severity))}</div></td>
        <td>${lines(sb, '')}</td>
        <td>${s.status === 'open' ? `${s.step <= total ? esc(t('stepOf', { n: s.step, m: total })) + ' · ' : ''}${esc(L(s.stepName))}${stepTags(s)}` : '<span class="soft">—</span>'}</td>
        <td>${who}</td><td>${dueText(s)}</td><td>${statusPill(s)}</td></tr>`;
      }).join('')}</tbody></table>`;
  }
  /** 目前步驟旁的小標籤（12/18）：退回重寫、延長觀察中、處置分支 */
  function stepTags(s) {
    const out = [];
    if (s.retN) out.push(`<span class="pill red">${esc(L(s.retL || (s.last || {}).label) || LB('tag_returned'))} · ${esc(t('nthTime', { n: s.retN }))}</span>`);
    if (s.extN && s.action === 'monitor') out.push(`<span class="pill late">${esc(LB('tag_extended'))}</span>`);
    if (s.inBr) out.push(`<span class="pill mine">${esc(LB('tag_disp'))}</span>`);
    return out.length ? `<div class="tags">${out.join('')}</div>` : '';
  }
  function bindRows(box) { $$('[data-case]', box).forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.closest('a')) return; location.hash = '#/case/' + tr.dataset.case; })); }

  // ───────── 批次處理（12/15）：同一條路徑、停在同一步的審核或結案，可以一次處理 ─────────
  const batchIds = (c) => { const m = String(c.batch).match(/^(ACT-\d{4}-)(\d+)$/); if (!m) return [c.id]; return Array.from({ length: c.batchN || 1 }, (_, i) => m[1] + String(Number(m[2]) + i).padStart(3, '0')); };
  /** 站別有開放批次、而且有 2 張以上輪到我的（12/26）。這裡看最新的路徑設定；每張單是不是真的能批次，進去後再逐張確認 */
  function batchGroups(mine) {
    const g = {}, st = (s) => (((CF.conf.routes[s.route] || {}).steps) || []).find((x) => x.no === s.step);
    mine.filter((s) => { const x = st(s); return x && x.batch && x.action === s.action && !(s.dWho || []).includes(me.email); }).forEach((s) => { const k = `${s.route}~${s.step}`; (g[k] = g[k] || []).push(s); });
    return Object.entries(g).filter(([, list]) => list.length >= 2);
  }
  function batchBanner(mine) {
    const gs = batchGroups(mine);
    if (!gs.length) return '';
    return `<div class="batchbar">${gs.map(([k, list]) => `<div class="bb"><div><b>${esc(L(list[0].stepName))}</b><span class="sub" style="margin:0"> · ${esc(L(CF.conf.caseTypes[list[0].type] && CF.conf.caseTypes[list[0].type].name))} · ${esc(t('nCases', { n: list.length }))}</span></div>
      <a class="btn sm primary" href="#/batch/${encodeURIComponent(k)}">${esc(t('batchGo'))}</a></div>`).join('')}</div>`;
  }
  /** 批次頁展開的內容：照站別設定的項目，一行一個；沒設用預設 */
  function batchDetail(d, bt, step) {
    const c = d.c, r = CF.conf.routes[c.route] || c.snap, ct = CF.conf.caseTypes[c.type], ms = c.members.filter((m) => m.status !== 'removed'), names = new Map(DB().batchFields(r, ct));
    const row = (n, v) => `<span>${esc(n)}</span><div>${v || '<span class="soft">—</span>'}</div>`, txt = (v) => esc(v || '').replace(/\n/g, '<br>');
    const each = (fn) => (ms.length > 1 ? ms.map((m) => `<div><b>${esc(uName(m.email))}</b>${COL()}${fn(m) || '—'}</div>`).join('') : ms.length ? fn(ms[0]) : '');
    const k0 = c.cls || {}, info = {
      scen: () => txt(lang === 'en' && c.src && c.src.from === 'qasa' && c.src.cmtEn && c.scenario === String(c.src.cmt).trim() ? c.src.cmtEn : AT(c.scenario)), suggest: () => txt(c.suggest),
      subj: () => esc([(c.subj || {}).name, (c.subj || {}).loc].filter(Boolean).join(' ')), cls: () => esc([k0.prio, k0.flow, k0.scope, k0.type].filter(Boolean).join(' · ')),
      l2: () => (c.l2 || []).map((x) => esc(tagName(x))).join('<br>'), rid: () => each((m) => esc((m.rids || []).filter((x) => !x.removed).map((x) => x.rid).join('、'))), sup: () => each((m) => esc(uName((CF.users[m.email] || {}).sup) || '')),
      mon: () => each((m) => DB().monStatus(c.monitor, d.mon, m.id, Date.now()).items.map((x) => `<span class="pill ${x.it.type === 'score' ? (x.st.ok ? 'done' : 'late') : x.st.met || x.skip ? 'done' : 'late'}">${esc(L(x.it.name))}${COL()}${esc(x.skip ? U('不用填', 'Not needed') : x.it.type === 'score' ? scoreText(x.it, x.st) : x.it.type === 'evidence' ? (x.st.met ? t('done') : '—') : x.st.label || '—')}</span>`).join(' ')),
    };
    const field = (ref) => {     // 前面站填過的欄位；條件不成立、沒有填的條件欄位不列
      const [g, k] = ref.split('.'), f = ((CF.fields[g] || {}).fields || []).find((x) => x.key === k); if (!f) return '';
      const get = (box) => { const all = box || {}, v = (all[g] || {})[k]; if (f.showIf && !hitIn(f, (all[f.showIf.g || g] || {})[f.showIf.key])) return ''; return Array.isArray(v) ? (v.length ? fieldShow(f, v) : '—') : v == null || String(v).trim() === '' ? '—' : fieldShow(f, v); };
      const v = f.lv === 'case' ? get((c.fields || {}).case) : ms.some((m) => get(((c.fields || {}).m || {})[m.id])) ? each((m) => get(((c.fields || {}).m || {})[m.id])) : '';
      return v ? row(L(f.name), v) : '';
    };
    const def = step.action === 'close' && c.monitor ? ['mon'] : ['scen'].concat([...names.keys()].filter((k) => k !== 'scen'), uniqGroups(c.snap.steps.filter((x) => x.no < c.step)).flatMap((g) => ((CF.fields[g] || {}).fields || []).filter((f) => !f.off).map((f) => `${g}.${f.key}`)));
    if (!bt.show.length) Object.keys(info).forEach((k) => { const f = info[k]; info[k] = () => f() || null; });     // 用預設時，沒資料的案件資料不列
    return `<div class="bkv">${(bt.show.length ? bt.show : def).map((k) => (k.includes('.') ? field(k) : k === 'mon' ? (c.monitor ? row(U('觀察結果', 'Monitoring'), info.mon()) : '') : names.has(k) ? ((v) => (v === null ? '' : row(U(...names.get(k)), v)))(info[k]()) : '')).join('')}</div>`;
  }
  async function viewBatch(key) {
    const [rk, sno] = key.split('~');
    const main = shell('cases', `<div><a href="#/todo" class="small">${esc(t('back'))}</a><h1 style="margin-top:8px">${esc(t('batchTitle'))}</h1><p class="lead" id="bLead"></p></div><div id="bBox">${spinBox()}</div>`);
    try {
      const rows = (await api('c_list')).filter((s) => isMine(s) && s.route === rk && String(s.step) === sno);
      const all = await Promise.all(rows.map((s) => api('c_get', { id: s.id })));
      const ds = all.map((d) => Object.assign(d, { bt: DB().batchCfg(CF.conf, d.c) })).filter((d) => d.bt), other = all.length - ds.length;
      if (!ds.length) { $('#bBox', main).innerHTML = `<div class="empty-state">${esc(all.length ? U('這一站沒有開放批次處理，請一張一張處理', 'Batch processing is off for this step. Open each case instead.') : t('batchNone'))}</div>`; return; }
      const stepOf = (d) => d.c.snap.steps.find((x) => x.no === d.c.step), step = stepOf(ds[0]), btn = ds[0].bt.btn, need = btn.remark === 'req', bOpts = (btn.opts || []).filter((o) => !o.off);
      ds.forEach((d) => { d.why = d.canAct ? DB().btnWhy(d.c, stepOf(d), d.bt.btn, d.mon || [], CF.users) : U('現在不是你處理', 'Not your turn'); });
      const can = ds.filter((d) => !d.why).length;
      $('#bLead', main).textContent = `${L(step.name)} · ${U('看過沒問題的再勾選，有問題的點「單張處理」', 'Tick the cases that are fine; open a case on its own if something is wrong')}`;
      $('#bBox', main).innerHTML = `<section class="box"><div class="row"><label class="ck"><input type="checkbox" id="bAll" ${can ? '' : 'disabled'}> ${esc(U('全選', 'Select all'))}</label><span class="spacer"></span><button class="btn sm" type="button" id="bExp"></button></div>
        ${ds.map((d, i) => `<div class="brow"><label class="ck"><input type="checkbox" data-bid="${esc(d.c.id)}" ${d.why ? 'disabled' : ''}> <b class="mono">${esc(d.c.id)}</b></label>
          <span class="sub" style="margin:0">${esc(AT(d.c.title))}${d.c.due ? ` · ${esc(t('colDue'))} ${fmtDue(d.c.due, step.action)}` : ''}</span>${d.why ? `<span class="pill late" style="white-space:normal">${esc(half2(d.why))}</span>` : ''}<span class="spacer"></span><a href="#/case/${esc(d.c.id)}" class="small">${esc(t('batchOne'))}</a>
          <details ${i ? '' : 'open'}><summary class="small">${esc(t('batchDetail'))}</summary>${batchDetail(d, d.bt, step)}</details></div>`).join('')}
        ${other ? `<div class="sub" style="margin:0">${esc(U(`另外 ${other} 張是舊版路徑開的，請單張處理。`, `${other} more case(s) were opened on an older route version; open them one by one.`))}</div>` : ''}
        ${bOpts.length ? `<label class="fl2"><span>${esc(t('fwdOptL'))} <b class="req">*</b></span><select id="bOut" class="in"><option value="">${esc(t('rrPick'))}</option>${bOpts.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label>` : ''}
        ${btn.remark === 'none' ? '' : `<label class="fl"><span>Remark${need ? ' <b class="req">*</b>' : ''}</span><textarea id="bNote" class="in" rows="2" style="width:100%"></textarea></label><div class="sub" id="bHint" style="margin:0"></div>`}
        <div class="row"><span class="spacer"></span><span id="bErr" class="small err-text"></span><button class="btn primary" type="button" id="bGo"></button></div></section>`;
      const boxes = $$('[data-bid]', main).filter((x) => !x.disabled), dets = $$('.brow details', main), go = $('#bGo', main);
      const sel = () => boxes.filter((x) => x.checked).map((x) => x.dataset.bid);
      const label = () => {
        const n = sel().length; go.textContent = U(`${L(btn.label)}（${n} 張）`, `${L(btn.label)} (${n})`); go.disabled = !n; $('#bAll', main).checked = !!n && n === boxes.length;
        if ($('#bHint', main)) $('#bHint', main).textContent = n > 1 ? U(`這段 Remark 會寫進選取的 ${n} 張單。`, `This remark is saved on all ${n} selected cases.`) : U('Remark 會寫進每一張選取的單。', 'The remark is saved on every selected case.');
      };
      const exp = () => { $('#bExp', main).textContent = dets.every((x) => x.open) ? U('全部收合', 'Collapse all') : U('全部展開', 'Expand all'); };
      boxes.forEach((x) => x.addEventListener('change', label)); label(); exp();
      $('#bAll', main).onchange = (e) => { boxes.forEach((x) => { x.checked = e.target.checked; }); label(); };
      dets.forEach((x) => x.addEventListener('toggle', exp));
      $('#bExp', main).onclick = () => { const o = !dets.every((x) => x.open); dets.forEach((x) => { x.open = o; }); exp(); };
      go.onclick = async () => {
        const ids = sel(), note = $('#bNote', main) ? $('#bNote', main).value.trim() : ''; if (!ids.length) return;
        const stop = (m) => { $('#bErr', main).textContent = m; go.disabled = false; };
        go.disabled = true; $('#bErr', main).textContent = '';
        if ($('#bOut', main) && !$('#bOut', main).value) return stop(t('pickOutcome'));
        if (need && !note) return stop(U('請填 Remark', 'Remark required'));
        try {
          const r = await api('c_batch', { ids, step: Number(sno), note, outcome: $('#bOut', main) ? $('#bOut', main).value : '' });
          if (r.bad.length) { $('#bErr', main).innerHTML = r.bad.map((x) => `${esc(x.id)}${COL()}${esc(half2(x.msg))}`).join('<br>'); toast(t('batchPart', { a: r.ok.length, b: ids.length })); setTimeout(() => viewBatch(key), 4000); }
          else { toast(t('batchDone', { n: r.ok.length })); location.hash = '#/todo'; }
        } catch (e) { stop(half2(e.message)); }
      };
    } catch (e) { showError(e, $('#bBox', main)); }
  }

  async function viewCases(startTab) {
    const cf = CF.conf;
    const main = shell('cases', `<div class="pagehead"><div><h1>${esc(t('cases'))}</h1><p class="lead">${esc(t('casesLead'))}</p></div>
        <div class="row">${adm() ? `<button class="btn" type="button" id="delMode">${esc(U('刪除案件', 'Delete cases'))}</button>` : ''}${me.open.length ? `<a class="btn primary" href="#/new">${esc(t('newCase'))}</a>` : ''}</div></div>
      <div class="stats4" id="stats">${spinBox()}</div>
      <div class="utabs" id="tabs"></div>
      <div class="filters">
        <label>${esc(t('searchL'))}<input type="search" id="q" placeholder="${esc(t('search'))}"></label>
        <label>${esc(t('type'))}<select id="fType"><option value="">${esc(t('allTypes'))}</option>${Object.entries(cf.caseTypes).map(([k, x]) => `<option value="${esc(k)}">${esc(L(x.name))}</option>`).join('')}</select></label>
        <span id="fMore"></span>
      </div>
      <div class="tbox" id="box">${spinBox()}</div>`);
    let rows = [], tab = startTab || 'mine', card = '', del = null;   // del：刪除模式，記勾選的單號（只有管理員）
    const TABS = { mine: (s) => isMine(s) || isAsk(s), dep: (s) => isDep(s), open: (s) => s.status === 'open', done: (s) => s.status !== 'open' };
    // 上面四張卡片（12/30）：點了切到對應的分頁、只列那一類；數字永遠算全部，不受案件類型和搜尋影響
    const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    const CARDS = { mine: ['mine', TABS.mine], late: ['open', isOverdue], open: ['open', TABS.open], done: ['done', (s) => s.status === 'closed' && s.closedAt >= m0.getTime()] };
    const pick = (k) => {
      card = card === k ? '' : k;
      if (card) { tab = CARDS[k][0]; $('#q', main).value = ''; $('#fType', main).value = ''; drawMore(); }
      draw();
    };
    // 搜尋（12/26）：清單上看得到的字都找得到，加上沒顯示的標題、成員、RID、L1／L2；空格隔開＝都要符合
    const hay = new Map(), textOf = (s) => {
      if (!hay.has(s.id)) {
        const x = document.createElement('template'), tag = (c) => { const g = CF.conf.tags[c] || {}, g1 = CF.conf.l1[g.l1] || {}; return [c, g.zh, g.en, g.l1, g1.zh, g1.en]; };
        x.innerHTML = caseRows([s]).replace(/^[\s\S]*<\/thead>/, '').replace(/</g, ' <');
        hay.set(s.id, [x.content.textContent, s.title, AT(s.title)].concat(s.memberNames, s.members, s.rids || [], (s.l2 || []).flatMap(tag), s.assigneeNames, s.kind === 'item' ? [s.subj.name, s.subj.loc, s.picName, s.cls.flow, s.cls.scope, s.cls.type] : []).join(' ').toLowerCase());
      }
      return hay.get(s.id);
    };
    // 篩選（12/26）：選了案件類型，才出現這個類型用得到的
    const drawMore = () => {
      const ty = $('#fType', main).value, ct = ty && cf.caseTypes[ty], sel = (k, n, all, os) => `<label>${esc(n)}<select data-fk="${k}"><option value="">${esc(all)}</option>${os.map(([v, x]) => `<option value="${esc(v)}">${esc(x)}</option>`).join('')}</select></label>`;
      const vals = (k) => [...new Set(rows.filter((s) => s.type === ty).map((s) => (s.cls || {})[k]).filter(Boolean))].sort().map((x) => [x, x]);
      $('#fMore', main).innerHTML = !ct ? '' : DB().isItem(ct) ? [['flow', U('流程', 'Flow')], ['scope', U('適用範圍', 'Scope')], ['type', U('問題類型', 'Issue type')]].map(([k, n]) => [k, n, vals(k)]).filter((x) => x[2].length).map(([k, n, o]) => sel(k, n, U('全部', 'All'), o)).join('')
        : DB().typeShow(ct).source ? sel('source', t('source'), t('allSrc'), ['online', 'offline'].map((x) => [x, t('src_' + x)])) : '';
      $$('[data-fk]', main).forEach((el) => el.addEventListener('input', draw));
    };
    const draw = () => {
      const q = $('#q', main).value.trim().toLowerCase().split(/\s+/).filter(Boolean), ty = $('#fType', main).value, more = $$('[data-fk]', main).filter((el) => el.value).map((el) => [el.dataset.fk, el.value]);
      const n = (k) => rows.filter(TABS[k]).length;
      $('#tabs', main).innerHTML = ['mine'].concat(n('dep') || tab === 'dep' ? ['dep'] : [], 'open', 'done').map((k) => `<button type="button" data-tab="${k}" class="${tab === k ? 'on' : ''}">${esc(t('tab_' + k))}${k === 'done' ? '' : ` (${n(k)})`}</button>`).join('');
      $$('#tabs button', main).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; card = ''; draw(); }));
      $$('[data-card]', main).forEach((b) => { b.classList.toggle('on', b.dataset.card === card); b.setAttribute('aria-pressed', b.dataset.card === card); });
      const list = rows.filter(card ? CARDS[card][1] : TABS[tab]).filter((s) => (!ty || s.type === ty) && more.every(([k, v]) => (k === 'source' ? s.source : (s.cls || {})[k]) === v))
        .filter((s) => { const x = q.length ? textOf(s) : ''; return q.every((k) => x.includes(k)); });
      if (['mine', 'dep'].includes(tab)) list.sort((a, b) => (a.due || 9e15) - (b.due || 9e15));
      if (del) { drawDel(list); return; }
      $('#box', main).innerHTML = (tab === 'mine' ? batchBanner(rows.filter(isMine)) : '') + (tab === 'mine' && !list.length && !q.length && !more.length && !ty ? `<div class="empty-state">${esc(t('todoEmpty'))}</div>` : caseRows(list));
      bindRows(main);
    };
    /** 刪除模式：勾選、輸入 DELETE 才能刪；刪了救不回來 */
    const drawDel = (list) => {
      const shown = new Set(list.map((s) => s.id)); [...del].forEach((id) => { if (!shown.has(id)) del.delete(id); });   // 只刪畫面上看得到的
      $('#box', main).innerHTML = `<div class="delbar"><b>${esc(U('刪除案件', 'Delete cases'))}</b><span class="sub" style="margin:0">${esc(U('連同處理紀錄、追蹤成績、還沒發的通知一起永久刪除，無法復原。', 'Removes the case with its history, tracking records and pending notifications. This cannot be undone.'))}</span></div>
        <table class="t" style="min-width:0"><thead><tr><th style="width:44px"><input type="checkbox" id="dAll" aria-label="${esc(U('全選', 'Select all'))}" ${list.length && list.every((s) => del.has(s.id)) ? 'checked' : ''}></th><th style="width:16%">${esc(U('單號', 'Case'))}</th><th>${esc(U('標題', 'Title'))}</th><th style="width:20%">${esc(U('成員', 'Members'))}</th><th style="width:20%">${esc(U('目前', 'Status'))}</th><th style="width:15%">${esc(U('建立時間', 'Created'))}</th></tr></thead><tbody>
        ${list.map((s) => `<tr><td><input type="checkbox" data-del="${esc(s.id)}" aria-label="${esc(s.id)}" ${del.has(s.id) ? 'checked' : ''}></td><td class="mono">${esc(s.id)}</td><td>${esc(AT(s.title))}</td><td>${esc(s.memberNames.join('、'))}</td><td>${esc(s.status === 'open' ? `${s.step}. ${L(s.stepName)}` : s.status === 'cancelled' ? U('已終止', 'Terminated') : U('已結案', 'Closed'))}</td><td>${esc(fmtDT(s.createdAt))}</td></tr>`).join('') || `<tr><td colspan="6" class="soft">${esc(U('沒有案件', 'No cases'))}</td></tr>`}</tbody></table>
        <div class="delbar"><span id="dN"></span><span class="spacer"></span><label class="row" style="gap:8px">${esc(U('輸入 DELETE 確認', 'Type DELETE to confirm'))}<input class="in" id="dOk" autocomplete="off" style="width:120px"></label><button class="btn" type="button" id="dNo">${esc(U('取消', 'Cancel'))}</button><button class="btn danger" type="button" id="dGo">${esc(U('永久刪除', 'Delete permanently'))}</button></div><div class="err-text small" id="dErr" role="alert"></div>`;
      const upd = () => { $('#dN', main).textContent = U(`已選 ${del.size} 張`, `${del.size} selected`); $('#dGo', main).disabled = !del.size || $('#dOk', main).value.trim() !== 'DELETE'; };
      $$('[data-del]', main).forEach((x) => { x.onchange = () => { if (x.checked) del.add(x.dataset.del); else del.delete(x.dataset.del); upd(); }; });
      $('#dAll', main).onchange = (e) => { $$('[data-del]', main).forEach((x) => { x.checked = e.target.checked; x.onchange(); }); };
      $('#dOk', main).oninput = upd; $('#dNo', main).onclick = () => { del = null; draw(); };
      $('#dGo', main).onclick = async () => {
        $('#dGo', main).disabled = true; $('#dGo', main).textContent = U('刪除中', 'Deleting');
        try {
          const r = await api('c_delete', { ids: [...del] });
          rows = rows.filter((s) => !r.ok.includes(s.id)); toast(U(`已刪除 ${r.ok.length} 張`, `${r.ok.length} deleted`));
          if (r.bad.length) { del = new Set(r.bad.map((x) => x.id)); draw(); $('#dErr', main).textContent = r.bad.map((x) => `${x.id}：${half2(x.msg)}`).join('；'); } else viewCases(tab);
        } catch (e) { $('#dErr', main).textContent = half2(e.message); upd(); $('#dGo', main).textContent = U('永久刪除', 'Delete permanently'); }
      };
      upd();
    };
    if ($('#delMode', main)) $('#delMode', main).onclick = () => { del = del ? null : new Set(); draw(); };
    $('#q', main).addEventListener('input', draw); $('#fType', main).addEventListener('input', () => { drawMore(); draw(); });
    try {
      rows = await api('c_list'); hay.clear(); drawMore();
      const [mine, late, open, closedM] = ['mine', 'late', 'open', 'done'].map((k) => rows.filter(CARDS[k][1]));
      const tile = (id, k, v, sub, cls) => `<button type="button" class="stat" data-card="${id}" aria-pressed="false"><span class="k">${esc(k)}</span><span class="v ${cls || ''}">${v}</span><span class="s">${esc(sub)}</span></button>`;
      $('#stats', main).innerHTML = tile('mine', t('stMine'), mine.length, t('stMineSub', { n: mine.filter(isOverdue).length }))
        + tile('late', t('stLate'), late.length, t('stLateSub'), late.length ? 'late-text' : '')
        + tile('open', t('stOpen'), open.length, t('stOpenSub', { n: open.reduce((a, s) => a + s.members.length, 0) }))
        + tile('done', t('stClosed'), closedM.length, t('stClosedSub', { n: closedM.filter((s) => s.result === 'improved').length }));
      $$('[data-card]', main).forEach((b) => b.addEventListener('click', () => pick(b.dataset.card)));
      if (tab === 'mine' && !mine.length && open.length) tab = rows.some(isDep) ? 'dep' : 'open';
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
        ${row(U('標題', 'Title'), esc(AT(d.title)))}
        ${row(U('成員', 'Member'), esc(d.member ? d.member.name : x.email) + (d.member && d.member.sup ? `<span class="soft">${esc(U(`（直屬主管 ${d.member.sup}）`, ` (TL ${d.member.sup})`))}</span>` : ''))}
        ${row(U('輔導原因與期望', 'Reason and goal'), esc(AT(d.scenario)))}
        ${row(U('近期平均', 'Recent average'), esc(q.recent))}
        ${q.q1 || q.q2 ? row(U('Q1／Q2 正確率', 'Q1 / Q2 accuracy'), esc([q.q1 ? 'Q1 ' + q.q1 : '', q.q2 ? 'Q2 ' + q.q2 : ''].filter(Boolean).join(' · '))) : ''}
        ${row(U('達標標準', 'Pass standard'), esc(AT(q.std)))}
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

  /** RR Helper 帶進來的資料（12/24）：分類、+1、截圖、AI 摘要；手動開的單沒有就不顯示 */
  function itemMore(c) {
    const k = c.cls || {}, rep = !!k.flow, row = (n, v) => (v ? `<div class="in-row"><div class="in-k">${esc(n)}</div><div class="in-v">${v}</div></div>` : ''), id = (x) => encodeURIComponent(x), text = (v) => (v ? `<div class="in-text">${TX(v)}</div>` : '');
    const url = /^https:\/\//.test(c.subj.url || '') ? c.subj.url : '', line = (n, v) => (v ? `<div class="cls-l"><span>${esc(n)}</span><b>${esc(v)}</b></div>` : '');
    const prio = k.prio ? `<span class="pill ${{ P1: 'red', P2: 'warn' }[k.prio] || ''}">${esc(k.prio)}</span>` : '';
    return `<section class="box"><h2>${esc(rep ? U('待修改內容', 'Change request') : t('subj'))} ${prio}</h2>`
      + row(rep ? U('講義名稱', 'Deck') : t('subjName'), (url ? `<a href="${esc(url)}" target="_blank" rel="noopener" style="white-space:normal">${esc(c.subj.name)}</a>` : esc(c.subj.name)) + (rep && c.subj.loc ? `<div class="sub" style="margin:2px 0 0">${esc(c.subj.loc)}${url ? `　<a href="${esc(url)}" target="_blank" rel="noopener">${esc(U('前往該頁', 'Open slide'))}</a>` : ''}</div>` : ''))
      + (rep ? '' : row(t('subjLoc'), esc(c.subj.loc)))
      + row(U('主要 PIC', 'Main PIC'), `${esc(uName(c.pic) || '—')}${c.pic2 ? `<span class="soft">（${esc(t('pic2'))} ${esc(uName(c.pic2))}）</span>` : ''}`)
      + (rep ? row(t('clsL'), line(U('問題流程', 'Flow'), k.flow) + line(U('修改範圍', 'Scope'), k.scope) + line(U('問題類型', 'Issue type'), k.type)) : '')
      + row(rep ? U('問題說明', 'Issue') : t('scenItem'), text(c.scenario)) + row(t('suggestL'), text(c.suggest))
      + row(t('shotsL'), (c.shots || []).length ? `<div class="shots" data-shots="${esc(c.id)}">${c.shots.map((x, i) => `<a href="https://drive.google.com/file/d/${id(x)}/view" target="_blank" rel="noopener" data-n="${i + 1}"><span class="shot-ph">${esc(U('讀取中…', 'Loading…'))}</span></a>`).join('')}</div>` : '')
      + (c.ai ? row(t('aiL'), `<details open><summary>${esc(U('收起／展開', 'Hide / show'))}</summary><div class="in-text">${esc(c.ai)}</div></details>`) : '')
      + row(t('plusL'), esc((c.plus || []).map(uName).join('、'))) + '</section>';
  }
  /** 截圖縮圖：滑過（或用鍵盤移到）放大到畫面的 80%，點一下開 Drive 原圖；沒有小圖的舊單改成文字連結 */
  async function loadShots(main) {
    const boxes = $$('[data-shots]', main); if (!boxes.length) return;
    const imgs = (await api('s_shots', { id: boxes[0].dataset.shots }).catch(() => ({ imgs: {} }))).imgs;
    const hide = () => $$('.shot-big').forEach((x) => x.remove());
    boxes.flatMap((box) => $$('[data-n]', box)).forEach((a) => {
      const src = imgs[a.dataset.n], no = a.dataset.i || a.dataset.n; let wait = 0;
      if (!src) { a.textContent = U(`第 ${no} 張（在 Google Drive 看）`, `Image ${no} (open in Google Drive)`); return; }
      a.innerHTML = ''; a.append(Object.assign(new Image(), { src, alt: `${t('shotsL')} ${no}` }));
      const show = () => { hide(); const d = document.createElement('div'); d.className = 'shot-big'; d.append(Object.assign(new Image(), { src, alt: '' })); document.body.append(d); };
      a.onmouseenter = () => { wait = setTimeout(show, 150); }; a.onfocus = () => { if (a.matches(':focus-visible')) show(); };
      a.onmouseleave = a.onblur = a.onclick = () => { clearTimeout(wait); hide(); };
    });
  }
  /** 某一次處理附的截圖 */
  const shotThumbs = (id, l) => (l && l.length ? `<div class="shots sm" data-shots="${esc(id)}">${l.map((x, i) => `<a href="https://drive.google.com/file/d/${encodeURIComponent(x.f)}/view" target="_blank" rel="noopener" data-n="${esc(x.k)}" data-i="${i + 1}">…</a>`).join('')}</div>` : '');
  /** 貼截圖的框：Ctrl+V 或選檔案；圖先留在畫面上，按送出才上傳 */
  const shotDir = (c) => { const sop = CF.conf.sop || {}; return (sop.type === c.type && sop.folder) || ((upDirs(c) || {}).case || {}).folder || ''; };
  const shotBox = (ok) => `<div class="shbox" data-shot tabindex="0">${ok ? `<div class="row"><span class="sub" style="margin:0">${esc(U(`在這裡或 Remark 按 Ctrl+V 貼上截圖，最多 ${DB().SHOT_MAX} 張`, `Paste screenshots here or in the Remark (Ctrl+V), up to ${DB().SHOT_MAX}`))}</span><span class="spacer"></span><button class="btn sm" type="button" data-shpick>${esc(U('選圖片', 'Choose'))}</button><input type="file" accept="image/*" multiple hidden></div><div class="shots sm"></div>` : `<span class="sub" style="margin:0">${esc(U('這個單位還沒設定上傳資料夾，不能附截圖。請管理員到 設定 → 單位 填寫。', 'No upload folder is set for this unit, so screenshots cannot be attached. Ask an admin to set it in Settings > Units.'))}</span>`}</div>`;
  function shotDraw(bx) {
    const l = bx._shots || [];
    $('.shots', bx).innerHTML = l.map((x, i) => `<span class="shd"><img src="${x.img}" alt="${esc(t('shotsL'))} ${i + 1}"><button type="button" data-shdel="${i}" aria-label="${esc(t('remove'))} ${i + 1}">×</button></span>`).join('');
    $$('[data-shdel]', bx).forEach((b) => { b.onclick = () => { l.splice(Number(b.dataset.shdel), 1); shotDraw(bx); }; });
  }
  async function shotAdd(bx, files) {
    bx._shots = bx._shots || [];
    const left = DB().SHOT_MAX - bx._shots.length; if (files.length > left) toast(U(`最多 ${DB().SHOT_MAX} 張`, `Up to ${DB().SHOT_MAX}`));
    for (const f of files.slice(0, left)) { try { bx._shots.push(await DB().shotFrom(f)); } catch (e) { toast(half2(e.message)); } }
    shotDraw(bx);
  }
  function bindShots(main) {
    $$('[data-shpick]', main).forEach((b) => { const bx = b.closest('[data-shot]'), inp = $('input[type=file]', bx); b.onclick = () => inp.click(); inp.onchange = () => { const l = [...inp.files]; inp.value = ''; shotAdd(bx, l); }; });
  }
  // 貼在哪個按鈕的框，就算哪個按鈕的；畫面上只有一個可以貼的框時，貼在別處也算它的
  document.addEventListener('paste', (e) => {
    const f = [...((e.clipboardData || {}).items || [])].filter((x) => x.type.startsWith('image/')).map((x) => x.getAsFile()).filter(Boolean); if (!f.length) return;
    const own = e.target.closest && e.target.closest('[data-bx], .ap'), all = $$('#main [data-shot]').filter((x) => $('[data-shpick]', x)), bx = own ? all.find((x) => own.contains(x)) : all.length === 1 ? all[0] : null;
    if (!bx) return; e.preventDefault(); shotAdd(bx, f);
  });
  window.addEventListener('hashchange', () => document.querySelectorAll('.shot-big').forEach((x) => x.remove()));
  /** 可以當 PIC 的人：在職、不是專員 */
  const picOpts = (not) => Object.entries(CF.users).filter(([e, u]) => u.active && u.role !== 'agent' && e !== not).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}（${esc(L(CF.conf.units[u.unit]) || u.unit)}）</option>`).join('');
  async function viewNew() {
    const cf = CF.conf;
    const types = Object.entries(cf.caseTypes).filter(([k, x]) => x.active && (me.isAdmin || me.open.some((r) => cf.routes[r].type === k)));     // 只列可以開單的
    const agents = Object.entries(CF.users).filter(([, u]) => u.active && u.role === 'agent').sort((a, b) => a[1].name.localeCompare(b[1].name));
    const st = { type: types.length ? types[0][0] : '', route: '', l2: [], members: [], src: 'online', sev: 'medium' };
    let pv = { steps: [], ridUsed: {}, ridNote: {} }, past = [], drawing = false;
    const main = shell('cases', `<div><a href="#/cases" class="small">${esc(t('back'))}</a><h1 style="margin-top:8px">${esc(t('newCase'))}</h1></div>
      <div class="cols">
        <div class="maincol">
          <section class="box"><h2>${esc(t('secRoute'))}</h2>
            <div class="g2"><label class="fl">${esc(t('type'))}<select class="in" id="nType">${types.map(([k, x]) => `<option value="${esc(k)}">${esc(L(x.name))}</option>`).join('')}</select></label>
              <label class="fl">${esc(t('route'))}<select class="in" id="nRoute"></select></label></div>
            <div class="sub" style="margin:0">${esc(t('routeLockNote'))}</div>
            <div class="stepbar-wrap flat" id="chain"></div>
            <div id="monbox"></div></section>
          <section class="box" id="qaBox" hidden><h2>${esc(U('QA 評分資料', 'QA result'))}</h2>
            <div class="fl"><label for="qRid">RID</label><div class="row"><input class="in mono" id="qRid" placeholder="Return ID" style="max-width:300px"><button class="btn" type="button" id="qGet">${esc(U('帶入資料', 'Fill in'))}</button><span class="sub" id="qMsg" role="status" style="margin:0;flex:1 1 220px">${esc(U('QASA 有評分的話，專員、QA、日期、扣分內容會自動帶入。', 'If QASA has a result, the agent, QA, dates and comments are filled in.'))}</span></div></div>
            <div id="qMany" class="sub" hidden>${esc(U('有多筆 RID：每張單各自帶入 QASA 的評分資料；QASA 沒有的，請一筆一筆開才能手填。', 'Several RIDs: each case takes its own QASA result. To enter it by hand, open them one at a time.'))}</div>
            <div class="g2" id="qF"><label class="fl">Case Type<input class="in" data-q="flow" maxlength="40"></label>
              <label class="fl">QA Agent<select class="in" data-q="qa"><option value="">—</option>${Object.entries(CF.users).filter(([, x]) => x.active && x.role !== 'agent' && !x.ext).sort((a, b) => (b[1].unit === 'TWQA') - (a[1].unit === 'TWQA') || a[1].name.localeCompare(b[1].name)).map(([e, x]) => `<option value="${esc(e)}">${esc(x.name)}</option>`).join('')}</select></label>
              <label class="fl">QA Create Date<input class="in" type="date" data-q="qaAt"></label><label class="fl">QA Complete Date<input class="in" type="date" data-q="doneAt"></label></div></section>
          <section class="box"><h2 id="secWhat">${esc(t('secWhat'))}</h2>
            <label class="fl">${esc(t('title'))}<input class="in" id="nTitle" maxlength="80"></label>
            <label class="fl"><span id="scenL">${esc(t('scenario'))}</span><textarea class="in" id="nScen" rows="4"></textarea></label>
            <div id="s1f" class="casefields"></div>
            <div class="g3"><label class="fl" data-show="source">${esc(t('source'))}<select class="in" id="nSrc"><option value="online">${esc(t('src_online'))}</option><option value="offline">${esc(t('src_offline'))}</option></select></label>
              <label class="fl">${esc(t('severity'))}<select class="in" id="nSev"><option value="high">${esc(t('sev_high'))}</option><option value="medium" selected>${esc(t('sev_medium'))}</option><option value="low">${esc(t('sev_low'))}</option></select></label>
              <label class="fl" data-show="sopNode">${esc(t('sopNode'))}<input class="in" id="nSop" maxlength="40"></label></div>
            <div class="fl" data-show="l2">${esc(t('l2'))} <span class="h-sub">${esc(t('l2Hint'))}</span>
              <div class="tagrow" id="tags"></div><div class="sub" id="l1line" style="margin:0"></div></div></section>
          <section class="box" id="itemBox" hidden><h2>${esc(t('subj'))}</h2>
            <div class="g2"><label class="fl"><span>${esc(t('subjName'))} <span class="req">*</span></span><input class="in" id="sjName" maxlength="120" placeholder="${esc(t('subjNamePh'))}"></label><label class="fl">${esc(t('subjLoc'))}<input class="in" id="sjLoc" maxlength="120" placeholder="${esc(t('subjLocPh'))}"></label></div>
            <label class="fl">${esc(t('subjUrl'))}<input class="in" id="sjUrl" placeholder="https://"></label>
            <label class="fl"><span>PIC <span class="req">*</span></span><select class="in" id="nPic" style="max-width:360px"><option value="">${esc(t('rrPick'))}</option>${picOpts('')}</select></label>
            <label class="fl">${esc(t('pic2'))}<select class="in" id="nPic2" style="max-width:360px"><option value="">${esc(t('none'))}</option>${picOpts('')}</select></label></section>
          <section class="box" id="memBox"><div class="row"><h2 id="memH">${esc(t('members'))}</h2><span class="spacer"></span><span class="sub" id="mcount" style="margin:0"></span></div>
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
    const isItemNow = () => (cf.caseTypes[st.type] || {}).kind === 'item';
    const typeShowNow = () => DB().typeShow(cf.caseTypes[st.type]);
    const applyType = () => {
      const sh = typeShowNow(), perf = (cf.caseTypes[st.type] || {}).kind === 'perf', item = isItemNow();
      $('#itemBox', main).hidden = !item; $('#memBox', main).hidden = item; $('#histH', main).closest('.sidecol').hidden = item;
      if (item) { st.members = []; st.l2 = []; }
      $$('[data-show]', main).forEach((el) => { el.hidden = !sh[el.dataset.show]; });
      $('#secWhat', main).textContent = t(item ? 'secItem' : perf ? 'secWhy' : 'secWhat');
      $('#scenL', main).textContent = t(item ? 'scenItem' : perf ? 'scenPerf' : 'scenario');
      $('#nScen', main).placeholder = perf ? t('scenPerfPh') : '';
      $('#memH', main).textContent = t(sh.rids ? 'members' : 'membersOnly');
      $('#histH', main).textContent = t(sh.l2 ? 'tagHistory' : 'memberHistory');
      drawHist();
      if (!sh.l2) { st.l2 = []; drawTags(); }
      drawMembers();
    };
    const fillRoutes = () => {
      const rs = Object.entries(cf.routes).filter(([k, r]) => r.active && r.type === st.type && me.open.includes(k));
      $('#nRoute', main).innerHTML = rs.map(([k, r]) => `<option value="${esc(k)}">${esc(L(r.name))} · v${r.version}</option>`).join('');
      st.route = rs.length ? rs[0][0] : '';
      drawChain(); drawMon(); refresh();
    };
    // Monitor 觀察項目：目標值可在路徑設定的範圍內調整（原型 CaseCreate）
    const depText = (it, items) => { const dp = DB().depOf(it, items), u = dp && items.find((y) => y.id === dp.item); return u ? ' · ' + esc(L(DB().depWord({ dep: dp, up: { it: u } })) + U('時才要填', ' only')) : ''; };
    const drawMon = () => {
      const r = cf.routes[st.route]; const items = (r && r.monitorItems) || [];
      st.monTargets = {}; st.monExtras = {}; st.monDays = null; st.monOff = [];
      const ms = r ? r.steps.find((x) => x.action === 'monitor') : null;
      $('#monbox', main).innerHTML = items.length ? `<div class="monbox"><div class="fl">${esc(t('monItemsRoute'))} <span class="h-sub">${esc(t('monItemsSub'))}</span></div>
        <div class="tiles">${items.map((it) => `<div class="tile2" data-tile="${esc(it.id)}"><div class="n">${it.required === false ? `<label class="ck"><input type="checkbox" data-mon-on="${esc(it.id)}" checked> ${esc(L(it.name))}</label>` : `${esc(L(it.name))} <span class="pill" style="font-weight:400">${esc(t('mustShort'))}</span>`}</div><div class="sub" style="margin:0">${esc(L(MT()[it.type]))}${depText(it, items)}</div>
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
      const line = DB().mainLine(r), brN = r.steps.length - line.length;
      $('#chain', main).innerHTML = stepCards(r.steps.filter((s) => line.includes(s.no)), (s) => {
        if (s.no === 1) return { cls: 'now', k: t('sbCreateNow'), who: me.name || me.email };
        const p = (pv.route === st.route ? pv.steps : []).find((x) => x.no === s.no);
        const who = !p ? '…' : p.waitMembers ? t(isItemNow() ? 'afterPic' : 'afterMembers') : p.ok ? [...new Set(p.who.map((w) => w.name + (w.actingFor ? `（${t('actingFor', { who: uName(w.actingFor) })}）` : '')))].join('、') : p.err;
        return { cls: 'later', k: `${t('a_' + s.action)}${stepDays(s) ? ' · ' + stepDays(s) : ''}`, who, whoCls: p && !p.ok ? 'err-text' : p && p.waitMembers ? 'soft' : '' };
      }, t('sbBrL')) + (brN ? `<div class="sub" style="margin:10px 0 0">${esc(U(`另外有 ${brN} 站（例如平反、處置），走到時才會出現。`, `${brN} more step(s), such as appeals or disposition, appear only when needed.`))}</div>` : '');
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
      vSnap = cf.routes[st.route] || null; vUp = { id: '', dir: {} };
      keepMvals();
      $('#mcount', main).textContent = typeShowNow().rids ? t('nMembers', { a: st.members.length, r: st.members.reduce((n, m) => n + m.rids.length, 0) }) : t('nPeople', { a: st.members.length });
      drawing = true;   // 重畫時輸入框會被移除並觸發 blur，這段期間不要再加 RID
      $('#mlist', main).innerHTML = st.members.map((m, i) => {
        const usedBy = (r) => pv.ridUsed[m.email + '|' + r], dup = m.rids.filter(usedBy);
        const note = m.rids.flatMap((r) => ((pv.ridNote || {})[m.email + '|' + r] || []).map((x) => [r, x]));     // 只提示，不擋（12/25）
        return `<div class="mrow2 ${dup.length ? 'dup' : ''}" data-mi="${i}"><div class="mrow2-in">
          <div class="who2"><div class="mname">${esc(u(m.email).name || m.email)}</div><div class="sub">${esc(L(cf.units[u(m.email).unit]) || '')} · ${esc(t('sup'))} ${esc(uName(u(m.email).sup) || '—')}</div></div>
          <div class="ridbox" ${typeShowNow().rids ? '' : 'hidden'}>${m.rids.map((r) => `<span class="rid ${usedBy(r) ? 'bad' : ''}">RID ${esc(r)}<button type="button" data-rr="${esc(r)}" aria-label="remove">×</button></span>`).join('')}<input class="ridin" placeholder="${esc(t('addRid'))}"></div>
          <button class="btn sm ghost" type="button" data-mx>${esc(t('remove'))}</button></div>
          ${dup.map((r) => `<div class="duptext">${esc(t('ridInOpen', { r }))} <a href="#/case/${esc(usedBy(r))}">${esc(usedBy(r))}</a>${esc(t('ridInOpen2'))}</div>`).join('')}
          ${note.map(([r, x]) => `<div class="sub" style="margin:6px 0 0">RID ${esc(r)} ${esc(x.same ? U('在這條路徑開過，已結案：', 'had a case on this route, now closed: ') : x.open ? U('在別條路徑有進行中的單：', 'has an open case on another route: ') : U('在別條路徑開過，已結案：', 'had a case on another route, now closed: '))}<a href="#/case/${esc(x.id)}">${esc(x.id)}</a>（${esc([L(x.routeName), x.names.join('、')].filter(Boolean).join(' · '))}）${esc(U('，仍可開單', '. You can still open this one.'))}</div>`).join('')}
          ${s1MemberGroups().length ? `<div class="mfields">${s1MemberGroups().map((g) => groupBlock(g, 'member', ((st.mvals[m.email] || {})[g]) || {}, true, 'mem:' + m.email)).join('')}</div>` : ''}</div>`;
      }).join('') || `<div class="sub" style="margin:0">${esc(t('noMembers'))}</div>`;
      const ct = cf.caseTypes[st.type] || {};
      const nR = (cf.routes[st.route] || {}).oneRid ? st.members.reduce((n, m) => n + Math.max(1, m.rids.length), 0) : 0;
      if (nR > 1) $('#mlist', main).insertAdjacentHTML('beforeend', `<div class="banner info" style="margin-top:4px">${esc(U(`這條路徑一位專員、一筆 RID 開一張單：送出後會建立 ${nR} 張，標題和內容說明共用。`, `This route opens one case per agent and RID: ${nR} cases will be created with the same title and description.`))}</div>`);
      else if (!nR && ct.split && st.members.length > 1) $('#mlist', main).insertAdjacentHTML('beforeend', `<div class="banner info" style="margin-top:4px">${esc(t('splitNote', { n: st.members.length }))}</div>`);
      drawing = false; drawQa();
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
    // QA 評分資料（12/24）：接 QASA 的路徑才有。填 RID 就查 QASA，有就帶入，沒有就自己填
    const qaOn = () => (cf.routes[st.route] || {}).auto === 'qasa' && typeShowNow().rids;
    const drawQa = () => {
      $('#qaBox', main).hidden = !qaOn(); if (!qaOn()) return;
      const many = st.members.reduce((n, m) => n + m.rids.length, 0) > 1;
      $('#qMany', main).hidden = !many; $('#qF', main).hidden = many;
    };
    const qMsg = (s, bad) => { const el = $('#qMsg', main); el.textContent = s; el.className = bad ? 'late-text small' : 'sub'; };
    // 只蓋掉空白的，或上次自動帶入、之後沒改過的
    const auto = {}, put = (sel, v) => { const el = $(sel, main); if (el.value.trim() && el.value !== auto[sel]) return; el.value = v || ''; auto[sel] = el.value; };
    const qaLock = (x) => { $$('[data-q]', main).forEach((el) => { el.disabled = !!x; }); };
    let qSeq = 0;
    const qaFind = async () => {
      const rid = $('#qRid', main).value.trim(), my = ++qSeq; if (!rid) { qMsg(t('ridReq'), true); return; }
      $('#qGet', main).disabled = true; qMsg(U('查詢中', 'Looking up'));
      let x = null, er = '';
      try { x = (await api('qa_get', { rid })).x; } catch (e) { er = e.message; }
      if (my !== qSeq) return;
      $('#qGet', main).disabled = false;
      if (st.qRid && st.qRid !== rid) st.members = st.members.map((m) => Object.assign(m, { rids: m.rids.filter((r) => r !== st.qRid) })).filter((m) => m.rids.length || m.email !== st.qMem);   // 換了一筆 RID：上一筆帶進來的拿掉
      st.qRid = rid; st.qMem = '';
      const f = x || {}, known = x && CF.users[x.agent];
      const q = $('[data-q=qa]', main); if (x && x.qa && ![...q.options].some((o) => o.value === x.qa)) q.add(new Option(uName(x.qa), x.qa));
      put('[data-q=flow]', f.flow); put('[data-q=qa]', f.qa); put('[data-q=qaAt]', String(f.qaAt || '').slice(0, 10)); put('[data-q=doneAt]', String(f.doneAt || '').slice(0, 10)); qaLock(x);
      if (x) $$('[data-q]', main).forEach((el) => { const k = el.dataset.q; el.value = k === 'qaAt' || k === 'doneAt' ? String(f[k] || '').slice(0, 10) : f[k] || ''; auto[`[data-q=${k}]`] = el.value; });
      put('#nTitle', known ? `WJ · ${uName(x.agent)} · ${rid}` : ''); put('#nScen', f.cmt); if ((f.l2 || []).length && !st.l2.length && typeShowNow().l2) { st.l2 = f.l2.slice(); drawTags(); drawHist(); } if (typeShowNow().sopNode) put('#nSop', f.node);
      if (known) {
        const m = st.members.find((y) => y.email === x.agent); if (m) { if (!m.rids.includes(rid)) m.rids.push(rid); } else { st.members.push({ email: x.agent, rids: [rid] }); st.qMem = x.agent; }
      } else if (!x && st.members.length === 1 && !st.members[0].rids.includes(rid)) st.members[0].rids.push(rid);
      else if (!x && !st.members.length) st.ridWait = rid;
      drawMembers(); refresh();
      if (er) qMsg(half2(er), true);
      else if (!x) qMsg(/^\d{10,}$/.test(rid) ? U('RRACT 還沒收到這筆 QASA 評分。可以先自己填，再到下面選專員；之後收到會自動補上。', 'RRACT has not received this QASA result yet. Fill in the fields and choose the agent below; it is updated once received.') : U('這看起來不是 Return ID（應該是一串數字），請再確認。', 'This does not look like a Return ID (digits only).'), true);
      else if (!known) qMsg(U(`專員 ${x.agent} 不在使用者名單，請先到設定新增。`, `Agent ${x.agent} is not on the user list.`), true);
      else if (x.wj === false) qMsg(U(`已帶入，但 QASA 上這件不是 WJ（${x.score} 分）。`, `Filled in, but this case is not WJ in QASA (${x.score}).`), true);
      else qMsg((f.l2 || []).length ? U('已從 QASA 帶入，L2 照 QA 的標籤選好了。', 'Filled in from QASA, including the L2 tags set by QA.') : U('已從 QASA 帶入，請選 L2 錯誤分類。', 'Filled in from QASA. Choose the L2 tag.'));
    };
    $('#qGet', main).onclick = qaFind;
    $('#qRid', main).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); qaFind(); } });
    $('#qRid', main).addEventListener('change', () => { if ($('#qRid', main).value.trim() !== st.qRid) qaFind(); });
    const addMember = () => {
      const v = $('#mAdd', main).value.trim().toLowerCase();
      const hit = CF.users[v] ? v : (agents.find(([, x]) => x.name.toLowerCase() === v) || [])[0];
      $('#merr', main).textContent = '';
      if (!hit) { $('#merr', main).textContent = t('notOnList'); return; }
      if (st.members.some((m) => m.email === hit)) { $('#merr', main).textContent = t('dupMember'); return; }
      st.members.push({ email: hit, rids: st.ridWait ? [st.ridWait] : [] }); st.ridWait = ''; $('#mAdd', main).value = ''; drawMembers(); refresh();
    };
    function drawHist() {
      const box = $('#hist', main);
      if (!typeShowNow().l2) {
        // 沒有 L2 的類型（績效輔導）：列出這些成員過去的輔導案件
        const ms = st.members.map((m) => m.email);
        if (!ms.length) { box.innerHTML = `<div class="soft">${esc(t('memberHistEmpty'))}</div>`; return; }
        const rows = past.filter((s) => s.members.some((e) => ms.includes(e))).slice(0, 10);
        box.innerHTML = rows.map((s) => `<div class="hrow"><a href="#/case/${esc(s.id)}">${esc(s.id)}</a> · ${esc(s.memberNames.join('、'))} · ${esc(AT(s.title))} · ${s.status === 'open' ? esc(t('st_open')) : esc(s.result ? t('res_' + s.result) : t('st_' + s.status))}</div>`).join('') || `<div class="soft">${esc(t('noPast'))}</div>`;
        return;
      }
      if (!st.l2.length) { box.innerHTML = `<div class="soft">${esc(t('histEmpty'))}</div>`; return; }
      const rows = past.filter((s) => (s.l2 || []).some((x) => st.l2.includes(x))).slice(0, 8);
      const ms = st.members.map((m) => m.email);
      const repeat = ms.filter((e) => past.some((s) => (s.l2 || []).some((x) => st.l2.includes(x)) && s.members.includes(e)));
      box.innerHTML = `${repeat.length ? `<div class="warnbox">${esc(t('repeatWarn', { who: repeat.map(uName).join('、') }))}</div>` : ''}
        <div class="fl" style="margin-top:6px">${esc(t('pastCases'))}</div>
        ${rows.map((s) => `<div class="hrow"><a href="#/case/${esc(s.id)}">${esc(s.id)}</a> · ${esc(AT(s.title))} · ${s.status === 'open' ? esc(t('st_open')) : esc(s.result ? t('res_' + s.result) : t('st_' + s.status))}</div>`).join('') || `<div class="soft">—</div>`}
        <div class="sub">${esc(t('annLater'))}</div>`;
    }
    let seq = 0;
    async function refresh() {
      const my = ++seq;
      if (!st.route) { drawChain(); return; }
      try {
        pv = await api('c_preview', { route: st.route, members: st.members, pic: isItemNow() ? $('#nPic', main).value : '' });
        if (my !== seq) return;
        const r = cf.routes[st.route];
        pv.route = st.route; drawChain();
        drawMembers(); drawHist();
      } catch (e) { toast(e.message); }
    }
    $('#nType', main).onchange = (e) => { st.type = e.target.value; applyType(); fillRoutes(); };
    $('#nRoute', main).onchange = (e) => { st.route = e.target.value; drawChain(); drawMon(); refresh(); };
    $('#nPic', main).onchange = refresh;
    $('#mAddBtn', main).onclick = addMember;
    $('#mAdd', main).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addMember(); } });
    drawTags(); drawMembers(); applyType(); fillRoutes();
    api('c_list').then((rows) => { past = rows; drawHist(); }).catch(() => {});
    $('#go', main).onclick = async () => {
      $('#go', main).disabled = true; $('#nerr', main).textContent = '';
      try {
        const r = await api('c_create', { type: st.type, route: st.route, title: $('#nTitle', main).value, scenario: $('#nScen', main).value, l2: st.l2,
          severity: $('#nSev', main).value, source: $('#nSrc', main).value, sopNode: $('#nSop', main).value, members: st.members, ...(qaOn() && !$('#qF', main).hidden ? { qa: Object.fromEntries($$('[data-q]', main).map((el) => [el.dataset.q, el.value.trim()])) } : {}), ...(isItemNow() ? { subj: { name: $('#sjName', main).value, loc: $('#sjLoc', main).value, url: $('#sjUrl', main).value }, pic: $('#nPic', main).value, pic2: $('#nPic2', main).value } : {}), monTargets: st.monTargets, monExtras: st.monExtras, monDays: st.monDays, monOff: st.monOff, vals: (keepMvals(), { case: collectVals($('#s1f', main)).case, m: st.mvals }) });
        if ((r.ids || []).length > 1) { toast(t('createdN', { n: r.ids.length, ids: r.ids.join('、') })); location.hash = '#/cases'; }
        else { toast(t('created', { id: r.id })); location.hash = '#/case/' + r.id; }
      } catch (e) { $('#nerr', main).textContent = e.message; $('#go', main).disabled = false; }
    };
  }

  // ───────── 案件詳情 ─────────
  // 下拉複選（12/18）：值存成陣列；舊的單選值當成勾一項
  const asList = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
  const hitIn = (f, v) => asList(v).some((x) => f.showIf.in.includes(x));
  // ───────── 連結元件（12/23）：貼多個連結、上傳照片和 PDF；欄位、完成證據、按鈕共用 ─────────
  // 值放在隱藏欄位（JSON），畫面上的列都從它畫；上傳的檔案存進專員所屬單位的資料夾（設定 → 單位）
  let vUp = { id: '', dir: {} };   // 目前案件：單號、每位成員的上傳資料夾
  const upDirs = (c) => { if (!CF) return {}; const ms = c.members.filter((m) => m.status !== 'removed'), of = (m) => { const u = CF.users[m.email] || {}; return { folder: (CF.conf.units[u.unit] || {}).folder || '', who: u.name || '' }; }; const d = Object.fromEntries(ms.map((m) => [m.id, of(m)])); d.case = DB().isItem(c) ? { folder: (CF.conf.units[(CF.users[c.pic] || {}).unit] || {}).folder || '', who: '' } : ms[0] ? { folder: of(ms[0]).folder, who: '' } : null; return d; };
  function linkKind(u) {
    if (!u) return ''; if (!/^https:\/\/\S+$/.test(u)) return U('連結要以 https:// 開頭', 'The link must start with https://');
    const m = [[/drive\.google\.com\/.*folders/, 'Google Drive 資料夾', 'Google Drive folder'], [/drive\.google\.com/, 'Google Drive 檔案', 'Google Drive file'], [/docs\.google\.com\/document/, 'Google 文件', 'Google Docs'], [/docs\.google\.com\/spreadsheets/, 'Google 試算表', 'Google Sheets'], [/docs\.google\.com\/presentation/, 'Google 簡報', 'Google Slides']].find((x) => x[0].test(u));
    if (m) return U(m[1], m[2]); try { return new URL(u).hostname; } catch (_) { return ''; }
  }
  function linkBox(v, cfg, attrs, mid) {
    const c = DB().linkCfg(cfg), d = (vUp.dir || {})[mid] || (vUp.dir || {}).case || {}, l = DB().linksOf(v), js = esc(JSON.stringify(l));
    return `<div class="lkb" data-many="${c.many ? 1 : ''}" data-max="${c.max}" data-folder="${esc(c.upload ? d.folder || '' : '')}" data-pre="${esc([vUp.id, d.who].filter(Boolean).join('_'))}"><input type="hidden" ${attrs} data-links data-orig="${js}" value="${js}"><div class="lkrows">${linkRows(l, c.many, c.max, c.upload && d.folder)}</div></div>`;
  }
  function linkRows(list, many, max, up, err) {
    const l = list.length ? list : [{ url: '' }], full = l.length >= max;
    return `${l.map((x, i) => { const k = linkKind(x.url), bad = x.url && !/^https:/.test(x.url); return `<div class="lkr" data-i="${i}">${x.file ? `<div><div class="lkf">${esc(x.file)}</div><div class="lkk">${x.up ? `<span data-upping>${esc(U('上傳中', 'Uploading'))}</span>` : esc(U('已上傳', 'Uploaded'))}</div></div>`
        : `<div><input class="in" type="text" data-lk="url" value="${esc(x.url)}" placeholder="https://" aria-label="${esc(U('連結', 'Link'))} ${i + 1}"><div class="lkk ${bad ? 'bad' : ''}">${esc(k)}</div></div>`}
        <input class="in" type="text" data-lk="rm" value="${esc(x.rm || '')}" maxlength="200" placeholder="${esc(U('Remark，例如面談紀錄', 'Remark, e.g. interview notes'))}" aria-label="Remark ${i + 1}">
        <button class="btn sm ghost danger" type="button" data-lkdel ${list.length || l.length > 1 ? '' : 'disabled'}>${esc(t('remove'))}</button></div>`; }).join('')}
      <div class="row">${many ? `<button class="btn sm" type="button" data-lkadd ${full ? 'disabled' : ''}>${esc(U('貼連結', 'Add link'))}</button>` : ''}${up ? `<button class="btn sm" type="button" data-lkup ${full && l.every((x) => x.url || x.file) ? 'disabled' : ''}>${esc(U('上傳檔案', 'Upload file'))}</button><input type="file" accept="image/*,application/pdf" ${many ? 'multiple' : ''} hidden>` : ''}
        <span class="sub" style="margin:0">${esc((up ? U('Google 試算表、簡報、文件：貼連結。照片、PDF：上傳檔案。', 'Google Sheets, Slides, Docs: add a link. Photos and PDF: upload.') : U('貼上 Google 試算表、簡報、文件或檔案的連結。', 'Paste a link to the file.')) + (many ? U(`最多 ${max} 個。`, ` Up to ${max}.`) : ''))}</span></div>
      ${err ? `<div class="row"><span class="err-text small" role="alert">${esc(half2(err.message))}</span>${err.files ? `<button class="btn sm primary" type="button" data-lkallow>${esc(U('允許並上傳', 'Allow and upload'))}</button>` : ''}</div>` : ''}`;
  }
  const lkGet = (b) => JSON.parse($('[data-links]', b).value || '[]');
  function lkSet(b, l, err) { $('[data-links]', b).value = JSON.stringify(l); $('.lkrows', b).innerHTML = linkRows(l, !!b.dataset.many, Number(b.dataset.max), b.dataset.folder, err); }
  /** 上傳：先列出檔名，一個一個傳；沒授權時留著檔案，等他按「允許並上傳」 */
  async function lkUpload(b, files) {
    if (b.dataset.folder === 'PREVIEW') { toast(U('這是預覽，不會真的上傳。', 'Preview only.')); return; }
    const max = Number(b.dataset.max), keep = lkGet(b).filter((x) => x.url || x.file), fs = files.slice(0, max - keep.length);
    if (fs.length < files.length) toast(U(`最多 ${max} 個，只上傳前 ${fs.length} 個`, `Up to ${max}; uploading the first ${fs.length}`));
    const add = fs.map((f) => ({ url: '', rm: '', file: f.name, up: Math.random().toString(36).slice(2) }));
    lkSet(b, keep.concat(add));
    for (let i = 0; i < fs.length; i++) {
      const upd = (fn) => fn(lkGet(b).findIndex((x) => x.up === add[i].up), lkGet(b));   // 上傳時可能同時改了別列，每次重新讀
      try {
        const r = await DB().driveUpload(fs[i], b.dataset.folder, [b.dataset.pre, fs[i].name].filter(Boolean).join('_'));
        upd((at, l) => { if (at >= 0) { l[at].url = r.url; delete l[at].up; lkSet(b, l); } });
      } catch (e) {
        const left = add.slice(i).map((x) => x.up); b._files = e.needAllow ? fs.slice(i) : null;
        lkSet(b, lkGet(b).filter((x) => !left.includes(x.up)), { message: e.message, files: !!e.needAllow }); return;
      }
    }
  }
  /** 存檔用的值：只有一個連結、沒有 Remark、不是上傳的，照以前存成網址字串 */
  function lkPack(el) {
    const l = JSON.parse(el.value || '[]'); if (l.some((x) => x.up)) throw new Error(U('檔案還在上傳，請稍等', 'Files are still uploading, please wait'));
    const c = DB().linksOf(l); return !c.length ? '' : c.length === 1 && !c[0].rm && !c[0].file ? c[0].url : c.map((x) => Object.fromEntries(Object.entries(x).filter(([, y]) => y)));
  }
  /** 唯讀：有 Remark 用 Remark 當名稱，再來是檔名；以前只有網址的照樣顯示網址 */
  /** Google 連結帶上登入 RRACT 的 email，同時登入多個帳號時才不會用錯帳號開（12/23） */
  function gUrl(u) {
    if (!/^https:\/\/(drive|docs|sheets|slides)\.google\.com\//.test(u || '')) return u;
    try { const x = new URL(u); x.searchParams.set('authuser', me.email); x.pathname = x.pathname.replace(/\/u\/\d+(?=\/|$)/, ''); return x.href; } catch (_) { return u; }
  }
  function linksShow(v) {
    const l = DB().linksOf(v); if (!Array.isArray(v)) return l.length ? (/^https?:\/\//.test(l[0].url) ? `<a href="${esc(gUrl(l[0].url))}" target="_blank" rel="noopener">${esc(l[0].url)}</a>` : esc(l[0].url)) : '';
    return `<ul class="lkl">${l.map((x, i) => { const n = esc(x.rm || x.file || U(`連結 ${i + 1}`, `Link ${i + 1}`)); return `<li>${/^https?:\/\//.test(x.url) ? `<a href="${esc(gUrl(x.url))}" target="_blank" rel="noopener">${n}</a>` : n}<span class="lkk">${esc(x.file ? U('上傳的檔案', 'Uploaded file') : linkKind(x.url))}</span></li>`; }).join('')}</ul>`;
  }
  document.addEventListener('input', (e) => {
    const el = e.target, b = el.dataset && el.dataset.lk && el.closest('.lkb'); if (!b) return;
    const l = lkGet(b), i = Number(el.closest('.lkr').dataset.i); l[i] = l[i] || { url: '', rm: '' }; l[i][el.dataset.lk] = el.value.trim(); $('[data-links]', b).value = JSON.stringify(l);
    if (el.dataset.lk === 'url') { const k = $('.lkk', el.parentNode); k.textContent = linkKind(l[i].url); k.classList.toggle('bad', !!l[i].url && !/^https:/.test(l[i].url)); }
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-lkadd],[data-lkdel],[data-lkup],[data-lkallow]'), b = el && el.closest('.lkb'); if (!b) return;
    const l = lkGet(b);
    if (el.dataset.lkadd !== undefined) { if (!l.length) l.push({ url: '' }); l.push({ url: '' }); lkSet(b, l); [...b.querySelectorAll('[data-lk=url]')].pop().focus(); }
    else if (el.dataset.lkdel !== undefined) { l.splice(Number(el.closest('.lkr').dataset.i), 1); lkSet(b, l); }
    else if (el.dataset.lkup !== undefined) $('input[type=file]', b).click();
    else if (b._files) lkUpload(b, b._files);
  });
  document.addEventListener('change', (e) => { const b = e.target.type === 'file' && e.target.closest('.lkb'); if (b && e.target.files.length) lkUpload(b, [...e.target.files]); });
  document.addEventListener('paste', (e) => {   // 一次貼多行連結：自動分開
    const el = e.target, b = el.dataset && el.dataset.lk === 'url' && el.closest('.lkb'); if (!b || !b.dataset.many) return;
    const us = (e.clipboardData.getData('text') || '').split(/\s+/).filter((x) => /^https?:\/\//.test(x)); if (us.length < 2) return;
    e.preventDefault(); const l = lkGet(b), i = Number(el.closest('.lkr').dataset.i), rm = (l[i] || {}).rm || '', max = Number(b.dataset.max), room = max - Math.max(0, l.length - 1), put = us.slice(0, room);
    l.splice(i, 1, ...put.map((u, j) => ({ url: u, rm: j ? '' : rm }))); lkSet(b, l); if (put.length < us.length) toast(U(`最多 ${max} 個，只放進前 ${put.length} 個`, `Up to ${max}; added the first ${put.length}`));
  });

  function fieldInput(f, v, name) {
    if (f.type === 'link') return linkBox(v, f, `name="${name}"`, String(name).split('|')[0]);
    if (f.type === 'multi') { const vs = asList(v);
      return `<div class="msel">${f.opts.filter((o) => !(f.optOff || []).includes(o) || vs.includes(o)).map((o) => `<label class="ck"><input type="checkbox" name="${name}" value="${o}" ${vs.includes(o) ? 'checked' : ''}> ${esc(L(CF.opts[o]) || o)}</label>`).join('')}</div>`; }
    const val = v == null ? '' : v;
    if (f.type === 'text') return `<textarea name="${name}" rows="3">${esc(val)}</textarea>`;
    if (f.type === 'select') return `<select name="${name}"><option value=""></option>${f.opts.filter((o) => !(f.optOff || []).includes(o) || val === o).map((o) => `<option value="${o}" ${val === o ? 'selected' : ''}>${esc(L(CF.opts[o]) || o)}</option>`).join('')}</select>`;
    if (f.type === 'date') return `<input type="date" name="${name}" value="${esc(val)}"${f.noFuture || f.dMax === 'today' ? ` max="${DB().dayKey(Date.now())}"` : ''}${f.dMin === 'submit' ? ` min="${DB().dayKey(Date.now())}"` : ''}>`;
    if (f.type === 'int') return `<input type="number" step="1" name="${name}" value="${esc(val)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''} style="max-width:140px">`;
    if (f.type === 'person') return `<select name="${name}"><option value=""></option>${Object.entries(CF.users).filter(([e, u]) => (u.active !== false && (f.units || []).includes(u.unit)) || e === val).map(([e, u]) => `<option value="${esc(e)}" ${val === e ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`;
    return `<input type="text" name="${name}" value="${esc(val)}">`;
  }
  function fieldShow(f, v) {
    if (v == null || String(v).trim() === '') return `<span class="soft">${esc(t('notFilled'))}</span>`;
    if (f.type === 'multi' || f.type === 'select') return asList(v).map((x) => esc(L(CF.opts[x]) || x)).join('、');
    if (f.type === 'person') return esc(uName(v));
    if (f.type === 'link') return linksShow(v);
    return f.type === 'text' ? TX(v) : br(AT(v));
  }
  /** 一個欄位組的區塊：可編輯（輪到我、這一步的欄位組）或唯讀 */
  /** 欄位組。all＝這位成員（或整張單）所有欄位組的值，用來判斷 showIf（依另一個欄位的值才出現，12/16） */
  let vSnap = null;   // 正在畫的路徑快照：開了平反的路徑不顯示「是否同意 QA 判斷」（12/22）
  function groupBlock(g, lv, vals, editable, prefix, all) {
    const def = CF.fields[g]; all = all || { [g]: vals };
    const on = (f) => !f.showIf || hitIn(f, ((f.showIf.g && f.showIf.g !== g ? all[f.showIf.g] : vals) || {})[f.showIf.key]);
    // 同一組的條件欄位，編輯時跟著主欄位即時出現或隱藏；其他組的條件，不成立就不畫
    const fs = def.fields.filter((f) => f.lv === lv && (f.off ? !editable && filled(vals[f.key]) : !DB().fieldOff(vSnap, g, f)) && (on(f) || (editable && f.showIf && (!f.showIf.g || f.showIf.g === g))));
    if (!fs.length) return '';
    return `<div class="fg"><div class="fg-h">${esc(L(def.name))}</div>${fs.map((f) => { const dyn = editable && f.showIf && (!f.showIf.g || f.showIf.g === g);
      return `<div class="fg-r${f.w === 'half' ? ' half' : ''}"${dyn ? ` data-sif="${esc(`${prefix}|${g}|${f.showIf.key}`)}" data-sin="${esc(f.showIf.in.join(','))}"${on(f) ? '' : ' hidden'}` : ''}><div class="fg-k">${esc(L(f.name))}${f.req && editable ? ' <span class="req">*</span>' : ''}</div>
      <div class="fg-v">${editable ? fieldInput(f, vals[f.key], `${prefix}|${g}|${f.key}`) : fieldShow(f, vals[f.key])}</div></div>`; }).join('')}</div>`;
  }
  // 條件欄位：主欄位改了，跟著出現或隱藏
  document.addEventListener('change', (e) => {
    const n = e.target && e.target.name; if (!n) return;
    const cur = e.target.type === 'checkbox' ? [...document.querySelectorAll(`input[type=checkbox][name="${CSS.escape(n)}"]`)].filter((x) => x.checked).map((x) => x.value) : [e.target.value];
    document.querySelectorAll(`[data-sif="${CSS.escape(n)}"]`).forEach((r) => { const sin = r.dataset.sin.split(','); r.hidden = !cur.some((x) => sin.includes(x)); });
  });

  /** SeaTalk 討論（12/24）：Apps Script 讀回來的討論串。TW 用 email 認人，BPO 用 SeaTalk 編號，管理員選一次之後都認得 */
  /** 讀討論串的錯誤。4010＝SeaTalk 找不到討論串：只發過一則、還沒有人回覆時本來就沒有，不算錯誤（12/28） */
  function stErr(s, ms) {
    const e = String(s.err || ''); if (!e || (/4010/.test(e) && !ms.length && (s.sent || []).length < 2)) return '';
    const n = (e.match(/：(-?\d+)/) || [])[1] || '', EN = { 4010: 'thread not found', 103: 'the bot lacks this permission', 7000: 'group not found', 7001: 'the bot is not in this group' };
    return `<div class="small err-text">${esc(U(e, `Could not read the SeaTalk thread${n ? ` (${n}${EN[n] ? ` ${EN[n]}` : ''})` : ''}`))}</div>`;
  }
  function stBox(d) {
    const s = d.st; if (!s || !Object.keys(s.groups || {}).length) return '';
    const ms = (s.old || []).concat(s.msgs || []), gs = Object.keys(s.groups), real = ms.filter((m) => !m.bot), asked = new Set();
    const ppl = me.isAdmin && real.some((m) => !m.e && m.s && !d.people[m.s]) ? Object.entries(CF.users).filter(([, u]) => u.active !== false).sort((a, b) => a[1].name.localeCompare(b[1].name)) : [];
    const row = (m) => {
      if (m.bot) return `<div class="stm bot"><span>${esc(m.t || U('系統通知', 'Notification'))}</span><time>${esc(fmtDT(m.at))}</time></div>`;
      const e = m.e || d.people[m.s], first = !e && m.s && !asked.has(m.s); if (first) asked.add(m.s);
      const nm = e ? uName(e) : U(`未辨識的成員 ${m.s.slice(-4)}`, `Unknown member ${m.s.slice(-4)}`);
      return `<div class="stm"><div class="h"><b>${esc(nm)}</b><time>${esc(fmtDT(m.at))}</time></div><div class="t">${m.t ? esc(m.t).replace(/\n/g, '<br>') : `<span class="soft">${esc(U('圖片或檔案，請到 SeaTalk 看', 'Image or file, see SeaTalk'))}</span>`}</div>
        ${first && ppl.length ? `<select class="in" data-stp="${esc(m.s)}"><option value="">${esc(U('這是誰？選一次之後都認得', 'Who is this?'))}</option>${ppl.map(([k, u]) => `<option value="${esc(k)}">${esc(u.name)}</option>`).join('')}</select>` : ''}</div>`;
    };
    return `<section class="box" id="stBox"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(U('SeaTalk 討論', 'SeaTalk discussion'))}</h2><button class="btn sm" type="button" id="stRead">${esc(U('重新讀取', 'Refresh'))}</button></div>
      <div class="sub">${esc(s.readAt ? U(`最近讀取 ${fmtDT(s.readAt)}`, `Last read ${fmtDT(s.readAt)}`) : U('還沒讀取', 'Not read yet'))}</div>${stErr(s, ms)}
      ${gs.map((k) => `${gs.length > 1 ? `<div class="cb-h">${esc(L((CF.conf.seatalkGroups || {})[k] || { zh: k, en: k }))}</div>` : ''}<div class="stlist">${ms.filter((m) => m.g === k).map(row).join('') || `<div class="soft small">${esc(U('還沒有討論', 'No messages yet'))}</div>`}</div>`).join('')}</section>`;
  }
  function bindSt(main, c, d) {
    const b = $('#stRead', main); if (!b) return;
    b.onclick = async () => { b.disabled = true; try { await api('st_read', { id: c.id }); toast(U('已送出，大約一分鐘後重新整理就看得到', 'Requested. Reload the page in about a minute.')); } catch (e) { b.disabled = false; toast(half2(e.message)); } };
    $$('[data-stp]', main).forEach((x) => { x.onchange = async () => { if (!x.value) return; x.disabled = true; try { d.people = (await api('st_person', { sid: x.dataset.stp, email: x.value })).items; $('#stBox', main).outerHTML = stBox(d); bindSt(main, c, d); toast(t('saved')); } catch (e) { x.disabled = false; toast(half2(e.message)); } }; });
  }

  async function viewCase(id) {
    const main = shell('cases', spinBox());
    let d;
    try { d = await api('c_get', { id }); } catch (e) { showError(e, main); return; }
    const c = d.c, step = c.snap.steps.find((s) => s.no === c.step) || {};
    trAt = c.updatedAt || 0;
    if (c.monitor) c._monOk = c.members.filter((m) => m.status !== 'removed').every((m) => DB().monStatus(c.monitor, d.mon || [], m.id, Date.now()).ok);
    const open = c.status === 'open';
    const myTurn = open && d.canAct;
    vSnap = c.snap; vUp = { id: c.id, dir: upDirs(c) }; shotOk = !!shotDir(c);
    const isB = DB().isBtn(c.snap);   // 畫布版的路徑：處理區照這一站的按鈕畫（12/22）
    const apL = DB().apLive(c), apC = myTurn && DB().apCan(c);   // 平反（12/22）
    const mineAll = d.mine.includes('') || d.mine.includes('*') || adm();
    const replyStep = ['reply', 'monitor'].includes(step.action);
    // 退回啟案人（第 1 步）時，第 1 步的欄位（例如測驗未達標資料）可以改（12/15）
    const fixing = myTurn && step.action === 'create';
    const editMid = (mid) => !apL && (fixing || (myTurn && (replyStep ? (mineAll || d.mine.includes(mid)) && !(c.done || {})[mid] : ['check', 'review'].concat(isB ? ['close'] : []).includes(step.action) && mineAll)));
    const item = DB().isItem(c);
    const editCase = !apL && (fixing || (myTurn && (replyStep || (item && (step.groups || []).length > 0)) && !(c.done || {}).case));   // 12/22：處理人是成員的 TL 時，整張單共用的欄位也由他填
    // 顯示到目前為止走過的步驟的欄位組
    // 平反處理中、平反成立撤案時，提出平反那一站還沒填，不列一排「未填」；前面幾站填過的照樣看得到（12/22）
    const been = new Set([1, c.step].concat(d.log.map((l) => l.step)));   // 走過的站
    const shownGroups = uniqGroups(c.snap.steps.filter((s) => (isB ? been.has(s.no) && (open || s.no !== c.step || !(c.last && c.last.kind !== 'fwd')) : apL || (c.ap && c.ap.st === 'done') ? s.no < c.step : s.no <= c.step || !open)));
    const stepGroups = new Set(step.groups || []);
    const members = c.members.filter((m) => m.status !== 'removed');
    const memberCount = (k) => members.filter((m) => (c.done || {})[m.id]).length;
    const s0 = Object.assign({}, c, { assignees: (c.assignees || []).map((a) => a.email), dlg: (c.dlg || []).map((a) => a.email), dlgFor: (c.dlg || []).map((a) => uName(a.for)) });
    const lastReturn = [...d.log].reverse().find((l) => l.act === 'return' || l.act === 'correction');

    const caseVals = c.fields.case || {};
    const caseBlock = shownGroups.map((g) => groupBlock(g, 'case', caseVals[g] || {}, editCase && stepGroups.has(g), 'case')).join('');
    // 一個 L2 一行，前面放它的 L1，看得出對應（12/28）
    const tagPills = (c.l2 || []).map((x) => { const l1 = (CF.conf.tags[x] || {}).l1, n = l1 && CF.conf.l1[l1]; return `<div class="tagpair">${n ? `<span class="pill">${esc(L(n))}</span><span class="soft" aria-hidden="true">›</span>` : ''}<span class="pill mine">${esc(tagName(x))}</span></div>`; }).join('');

    const memberCards = members.map((m) => {
      const mv = (c.fields.m || {})[m.id] || {};
      const ed = editMid(m.id);
      const u = CF.users[m.email] || {};
      const done = (c.done || {})[m.id];
      const pill = !open || !replyStep || (step.action === 'monitor' && c.monitor) ? '' : done ? `<span class="pill done">${esc(t('replyDone'))}</span>` : ed ? `<span class="pill ${d.actAs === 'dep' ? 'warn' : 'mine'}">${esc(d.actAs === 'dep' ? t('actingFor', { who: uName(d.actFor) }) : t('yourReply'))}</span>` : `<span class="pill">${esc(t('waiting'))}</span>`;
      return `<div class="mcard"><div class="mhead"><div><span class="mname">${esc(u.name || m.email)}</span><span class="sub"> · ${esc(t('sup'))} ${esc(uName(u.sup))}</span></div>${pill}</div>
        ${m.rids.length || c.kind !== 'perf' ? `<div class="rids">${ridChips(c, m) || '<span class="soft small">—</span>'}</div>` : ''}${memberDisputeBtn(c, m) ? `<div>${memberDisputeBtn(c, m)}${dFor(c, m.id, '').length ? '' : ''}</div>` : ''}${!m.rids.length && dFor(c, m.id, '').length ? `<div>${dPill(dFor(c, m.id, '').at(-1))}</div>` : ''}
        ${shownGroups.map((g) => groupBlock(g, 'member', mv[g] || {}, ed && stepGroups.has(g), m.id, mv)).join('')}</div>`;
    }).join('');

    // 要填欄位的步驟（回覆，或有欄位的審核）：上面只放提示，填寫區在下方成員區，送出按鈕放在填完的位置（12/15）
    const fillHere = myTurn && !apL && (step.action === 'reply' || (['review', 'check'].concat(isB ? ['close'] : []).includes(step.action) && liveGroups(c, step).length > 0));
    main.innerHTML = `<div><a href="#/cases" class="small">${esc(t('back'))}</a>
        <div class="dhead2"><h1>${esc(c.id)} · ${esc(AT(c.title))}</h1>${statusPill(s0)}</div>
        <div class="meta">${esc(L(CF.conf.caseTypes[c.type] && CF.conf.caseTypes[c.type].name))}${c.source ? ` · ${esc(t('src_' + c.source))}` : ''} · ${esc(t('severity'))} ${esc(t('sev_' + c.severity))} · ${esc(t('opened', { d: fmtD(c.createdAt), who: uName(c.initiator) }))} · ${esc(t('routeLocked', { v: c.snap.version || 1 }))}${c.batch ? ` · ${esc(t('batchOf', { n: c.batchN }))}${COL()}${batchIds(c).map((x) => x === c.id ? `<b>${esc(x.slice(-3))}</b>` : `<a href="#/case/${esc(x)}">${esc(x.slice(-3))}</a>`).join(' ')}` : ''}${open && c.due ? ` · ${esc(t('colDue'))} <span class="${isOverdue(s0) ? 'late-text' : ''}">${fmtDue(c.due, step.action)}</span>` : ''}</div></div>
      <section class="box stepbar-wrap">${stepBar(c, d.log, memberCount(), d.plan)}</section>
      <div class="cols">
        <div class="maincol">
          ${askBox(c)}${myTurn ? roleBar(c, d) : ''}${isB && open ? lastBox(c) : ''}${apC ? apChoice(c) : ''}${c.ap ? apCard(c, step, myTurn) : ''}
          ${apL && myTurn ? '' : fillHere ? guideBox(c, step, lastReturn) : myTurn && !(step.action === 'monitor' && c.monitor) ? yourStep(c, step, lastReturn, false, d) : open && !myTurn ? `<div class="waitbox"${tipAttr(nowWho(c))}>${esc(t('waitFor', { who: nowWho(c).txt }))}</div>` : ''}
          ${disputeSection(c)}
          ${monSection(c, d, step, myTurn)}
          ${item ? itemMore(c) : ''}
          ${item ? (caseBlock ? `<section class="box casebox"><h2>${esc(t('facts'))}</h2><div class="cb-part"><div class="case-fields" id="ff">${caseBlock}</div></div></section>` : '') : `<section class="box casebox"><h2>${esc(t('facts'))}</h2>
            <div class="cb-part"><div class="cb-h">${esc(t(c.kind === 'perf' ? 'scenPerf' : 'scenario'))}</div>
              <p class="scen">${lang === 'en' && c.src && c.src.from === 'qasa' && c.src.cmtEn && c.scenario === String(c.src.cmt).trim() ? br(c.src.cmtEn) : TX(c.scenario)}</p>
              <div class="tagpairs">${tagPills}</div>
              ${c.sopNode ? `<div class="sub">${esc(t('sopNode'))}：${esc(c.sopNode)}</div>` : ''}
              ${caseBlock ? `<div class="case-fields">${caseBlock}</div>` : ''}</div>
            ${c.src && ['qasa', 'qa'].includes(c.src.from) ? `<div class="cb-part"><div class="cb-h">${esc(U('QA 評分資料', 'QA result'))}</div><div class="kv">${[['RID', c.src.rid], ['Case Type', c.src.flow], ['Agent Email', (members[0] || c.members[0] || {}).email], ['Agent Name', uName((members[0] || c.members[0] || {}).email)], ['QA Agent', uName(c.src.qa)], ['QA Create Date', c.src.qaAt], ['QA Complete Date', c.src.doneAt]].map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v || '—')}</span>`).join('')}</div>
              ${c.src.wj === false ? `<div class="banner warn">${esc(U(`QASA 上這件目前不是 WJ（${c.src.score} 分）`, `Not WJ in QASA at the moment (${c.src.score})`))}</div>` : ''}</div>` : ''}
            ${c.src && c.src.from === 'rrtp' ? `<div class="cb-part"><div class="cb-h">${esc(U('來自 RRTP 長期追蹤', 'From RRTP long-term tracking'))}</div><div class="sub" style="margin:0">${esc(U('作答明細：', 'Answer details: '))}${(c.src.links || []).map((l) => /^https?:\/\//.test(l.url) ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>` : esc(l.label)).join('　') || '—'}</div></div>` : ''}
            <div class="cb-part"><div class="cb-h">${esc(t(c.kind === 'perf' ? 'membersOnly' : 'members'))}</div><form id="ff" class="msec">${memberCards}</form></div></section>`}
          ${fillHere ? yourStep(c, step, lastReturn, true, d) : ''}
        </div>
        <aside class="sidecol">
          ${open ? sideActions(c, step) : ''}
          ${stBox(d)}
          <section class="box"><div class="row"><h2>${esc(t('log'))}</h2>${((n) => (n ? `<span class="pill red">${esc(U(`共退回 ${n} 次`, `Returned ${n} time(s) in total`))}</span>` : ''))(d.log.filter((l) => l.act === 'return' && l.n).length)}</div>${logList(d.log, c.snap, c)}</section>
        </aside>
      </div>`;
    bindCaseActions(main, c, step); bindAsk(main, c); bindFix(main); bindShots(main); loadShots(main);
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
    bindAppeal(main, c); bindSt(main, c, d);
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
  /** QA 評分的 WJ 次數：標準、抽到幾件、目前能不能判定 */
  const wjText = (it, st, mon, look) => {
    if (st.pend) return `<span class="late-text">${esc(U('等平反結果：', 'Waiting for appeal result: ') + st.wait.map((e) => e.rid + ((look || {})[e.rid] ? `（${look[e.rid]}）` : '')).join(U('、', ', ')))}</span>`;
    const goal = it.target > 0 ? U(`達標：期滿時 WJ 不超過 ${it.target} 件`, `Target: at most ${it.target} WJ when the period ends`) : U('達標：期滿時 WJ 為 0 件', 'Target: 0 WJ when the period ends');
    const end = st.over || st.met ? '' : ` · ${U(`${fmtD(DB().monGate(mon))} 期滿`, `ends ${fmtD(DB().monGate(mon))}`)}`;
    return esc(goal + end) + (st.over ? ` · <span class="late-text">${esc(U('已超過', 'over the limit'))}</span>` : '');
  };
  function tile(it, st, mon) {
    let v = st.label || '—', sub = '';
    if (it.type === 'caselog') sub = st.wj ? `<span class="late-text">${esc(t('wjN', { n: st.wj }))}</span>` : esc(t('wj0'));
    if (it.type === 'caselog' && it.rec === 'rid') sub = st.hits.length ? `<span class="late-text">${esc(U(`${st.hits.length} 件之後被評為 WJ`, `${st.hits.length} later marked WJ`))}</span>` : esc(U('已登記 RID', 'RIDs logged'));
    else if (it.type === 'wjcount') { v = U(`WJ ${st.value} 件`, `${st.value} WJ`); sub = wjText(it, st, mon); }
    else if (it.type === 'score') {
      v = it.judge === 'avg' ? (st.avg == null ? '—' : String(st.avg)) : `${st.pass || 0} / ${st.need || it.times || 1}`;
      sub = esc(`${it.judge === 'avg' ? U(`近 ${it.n || 3} 次平均`, `last ${it.n || 3} avg`) : U('次達標', 'passed')} · ${U(`已考 ${st.value || 0} / ${it.times || 1}`, `${st.value || 0} / ${it.times || 1} taken`)}`);
    }
    else if (it.type === 'rate') { v = st.value == null ? '—' : `${st.value}%`; sub = (st.value == null ? '' : `n=${st.sample} · `) + esc(t('passAt', { op: it.dir === 'le' ? '≤' : '≥', n: it.target })) + (it.minSample ? ` · n ≥ ${it.minSample}` : ''); }
    else if (it.type === 'evidence') { v = st.met ? t('done') : '—'; sub = st.links.length ? linksShow(st.links) : ''; }
    else if (it.type === 'daily') sub = esc(t('dailyRule', { op: it.dir === 'le' ? '≤' : '≥', n: it.target, m: it.minDays || 1 })) + (st.missed && st.missed.length ? ` · <span class="late-text">${esc(t('missedN', { n: st.missed.length }))}</span>` : '');
    else if (it.type === 'report') sub = esc(t('timesTarget', { n: it.target }));
    const pct = it.type === 'caselog' || it.type === 'report' ? Math.min(100, Math.round((st.value || 0) / Math.max(1, it.target) * 100)) : null;
    const green = st.ok != null || it.type === 'score' ? st.ok : st.met;   // 測驗成績：填滿不等於達標，達標次數夠才標綠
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
      if (it.type === 'caselog' && it.rec === 'rid') { const hits = st.items.find((x) => x.it.id === it.id).st.hits || []; return `<div class="mblk"><h3>${esc(L(it.name))}${missNote(it, st)}</h3>
        <div class="sub" style="margin:0">${esc(U('看過的案件登記 RID；之後同一個 RID 被 QA 評為 WJ，系統會標記。', 'Log the RID of each case you reviewed. If QA later marks the same RID as WJ, it is flagged here.'))}</div>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(t('date'))}</th><th>RID</th><th>${esc(t('note'))}</th></tr></thead><tbody data-pend="${k}">
        ${[...mine].reverse().slice(0, 15).map((e) => `<tr><td>${esc(e.date.slice(5).replace('-', '/'))}</td><td class="mono">${esc(e.rid)}${hits.some((h) => h.rid === e.rid) ? ` <span class="pill late">${esc(U('之後被評為 WJ', 'Later marked WJ'))}</span>` : ''}</td><td>${esc(e.note || '')}</td></tr>`).join('')}
        ${mine.length > 15 ? `<tr><td colspan="3" class="soft">${esc(t('moreEarlier', { n: mine.length - 15 }))}</td></tr>` : ''}
        ${!mine.length ? `<tr class="empty"><td colspan="3" class="soft">—</td></tr>` : ''}</tbody></table></div>
        <div class="addrow" data-cl="${k}" data-rec="rid"><label>${esc(t('date'))}<input class="in" type="date" data-x="date" value="${today}"></label><label style="flex:1 1 240px">${esc(U('RID（可以一次貼多筆）', 'RID (paste several at once)'))}<textarea class="in mono" rows="1" data-x="rid" placeholder="Return ID"></textarea></label>
          <label style="flex:1 1 180px">${esc(t('note'))}<input class="in" data-x="note"></label><button class="btn" type="button" data-addcase>${esc(t('addCase'))}</button></div></div>`; }
      if (it.type === 'caselog') return `<div class="mblk"><h3>${esc(L(it.name))}${missNote(it, st)}</h3>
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
      if (it.type === 'wjcount') { const s2 = st.items.find((x) => x.it.id === it.id).st; return `<div class="mblk"><div class="fl">${esc(L(it.name))}</div>${s2.rows.length ? `<div>${s2.rows.map((e) => `<div class="small"><span class="mono">${esc(e.rid)}</span> · ${esc(e.date.slice(5).replace('-', '/'))} · <span class="late-text">WJ</span>${it.sure && !e.sure ? ` · ${esc(U('等平反結果，還不算', 'waiting for appeal result, not counted yet'))}${(c.monLook || {})[e.rid] ? ` <a class="mono" href="#/case/${esc(c.monLook[e.rid])}">${esc(c.monLook[e.rid])}</a>` : ''}` : ''}</div>`).join('')}</div>` : ''}<div class="sub" style="margin:0">${esc(U(`由系統從 QASA 帶入，這裡不用填。追蹤期內處理的案件，QA 已評 ${s2.sample} 件；平反成立的不算。`, `Comes from QASA; nothing to fill in. QA has scored ${s2.sample} case(s) handled within the period; upheld appeals are excluded.`))}</div></div>`; }
      if (it.type === 'rate') return `<div class="mblk"><div class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('passAt', { op: it.dir === 'le' ? '≤' : '≥', n: it.target }))}${it.minSample ? ` · n ≥ ${it.minSample}` : ''}</span></div><div class="row"><input class="in" type="number" data-mv="${k}" data-f="value" style="max-width:140px" placeholder="%"><input class="in" type="number" data-mv="${k}" data-f="sample" style="max-width:140px" placeholder="${esc(t('sampleN'))}"></div></div>`;
      if (it.type === 'evidence') return `<div class="mblk"><div class="fl">${esc(L(it.name))}${st.items.find((x) => x.it.id === it.id).st.met ? ` <span class="pill done" style="align-self:flex-start">${esc(t('done'))}</span>` : ''}${missNote(it, st)}</div>${(() => { const s2 = st.items.find((x) => x.it.id === it.id).st; return `${linkBox(s2.links, it, `data-ev="${k}" data-f="links"`, m.id)}<input class="in" data-ev="${k}" data-f="note" data-orig="${esc(s2.note)}" value="${esc(s2.note)}" placeholder="${esc(U('整體說明（選填）', 'Overall note (optional)'))}">`; })()}</div>`;
      if (it.type === 'daily') return `<div class="mblk"><div class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('dailyRule', { op: it.dir === 'le' ? '≤' : '≥', n: it.target, m: it.minDays || 1 }))}</span></div>
        <div class="row"><input class="in" type="date" data-mv="${k}" data-f="date" value="${today}" style="max-width:180px"><input class="in" type="number" data-mv="${k}" data-f="value" style="max-width:140px" placeholder="${esc(t('value'))}"></div>
        ${(() => { const s2 = st.items.find((x) => x.it.id === it.id).st; return s2.missed && s2.missed.length ? `<div class="sub late-text">${esc(t('missedDays'))}${COL()}${s2.missed.map((x) => x.slice(5).replace('-', '/')).join('、')}</div>` : ''; })()}</div>`;
      if (it.type === 'report') return `<div class="mblk"><label class="fl">${esc(L(it.name))} <span class="h-sub">${esc(t('timesTarget', { n: it.target }))}</span>${missNote(it, st)}<textarea class="in" rows="2" data-mv="${k}" data-f="note" placeholder="${esc(t('reportPh'))}"></textarea></label>
        ${mine.length ? `<div class="sub">${esc(t('lastReport'))}${COL()}${TX(mine.at(-1).note)}（${esc(fmtD(mine.at(-1).at))}）</div>` : ''}</div>`;
      return '';
    }).join('');
    return `<section class="box mcard2" data-mon="${m.id}"><div class="mhead"><div><span class="mname">${esc(u.name || m.email)}</span><span class="sub"> · ${esc(t('sup'))} ${esc(uName(u.sup))}</span></div>
        <span class="pill ${st.ok ? 'done' : ''}">${esc(t('metOf', { a: st.okN, b: st.total }))}</span></div>
      <div class="tiles">${st.items.map((x) => tile(x.it, x.st, c.monitor)).join('')}${st.items.filter((x) => x.it.type === 'score').map((x) => errTile(d, m.id, x.st.slots)).join('')}</div>${blocks}${skipBlock(c, d, m)}</section>`;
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
    return `<div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(t('member'))}</th>${c.monitor.items.map((it) => `<th>${esc(L(it.name))}</th>`).join('')}${showPlan ? `<th>${esc(t('planSt'))}</th>` : ''}<th>${esc(t('mLast'))}</th><th>${esc(t('targets'))}</th></tr></thead><tbody>
      ${ms.map((m) => { const st = monSt(c, d.mon, m.id); const lu = lastBy(m.id); const old = lu && (Date.now() - lu) / 86400e3 > stale;
        return `<tr><td><b>${esc(uName(m.email))}</b><div class="sub">${esc(t('sup'))} ${esc(uName((CF.users[m.email] || {}).sup))}</div></td>
        ${st.items.map((x) => `<td>${x.skip && !x.st.met ? `<span class="soft">${esc(U('不用填', 'Not needed'))}</span>` : x.it.type === 'evidence' ? (x.st.met ? esc(t('done')) : '—') : x.it.type === 'score' ? esc(scoreText(x.it, x.st)) : x.it.type === 'wjcount' ? `${esc(U(`WJ ${x.st.value} 件`, `${x.st.value} WJ`))}<div class="small">${wjText(x.it, x.st, c.monitor, c.monLook)}</div>` : esc(x.st.label || '—')}${x.st.hits && x.st.hits.length ? `<div class="late-text small">${esc(U(`${x.st.hits.length} 件之後被評為 WJ：`, `${x.st.hits.length} later marked WJ: `))}${x.st.hits.map((h) => esc(h.rid)).join('、')}</div>` : ''}${x.it.type === 'caselog' && x.st.wj ? `<div class="late-text small">${esc(t('wjN', { n: x.st.wj }))}</div>` : ''}${x.st.met ? (x.it.type === 'score' || x.st.ok === false ? ` <span class="pill ${x.st.ok ? 'done' : 'warn'}">${esc(t(x.st.ok ? 'metShort' : 'filledShort'))}</span>` : ` <span class="pill done">${esc(t('metShort'))}</span>`) : ''}</td>`).join('')}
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
  /** 有一項沒達標、不等其他項目直接往下（12/30）：說明原因和沒填完的項目 */
  function stopNote(c, d) {
    const l = c.members.filter((m) => m.status !== 'removed').map((m) => ({ m, st: monSt(c, d.mon, m.id) })).filter((x) => x.st.stop);
    return l.length ? `<div class="banner warn">${l.map(({ m, st }) => { const s = st.stop, bad = s.it.type === 'wjcount' ? s.st.rows.filter((e) => !it0(s.it, e)).map((e) => e.rid) : [];
      const why = bad.length ? U(`追蹤期內出現 WJ（RID ${bad.join('、')}）`, `New WJ within the period (RID ${bad.join(', ')})`) : U(`「${L(s.it.name)}」沒達標`, `"${L(s.it.name)}" missed the target`);
      const left = st.left.filter((x) => x !== s).map((x) => `${L(x.it.name)} ${x.st.label || U('還沒填', 'not filled')}`).join(U('、', ', '));
      return `<div><b>${esc(uName(m.email))}</b>${COL()}${esc(why + (c.status === 'open' && (c.snap.steps.find((x) => x.no === c.step) || {}).action === 'monitor' ? U('，不等其他項目，可以直接往下', '; can move on without the other items') : U('，提早結束追蹤', '; tracking ended early')) + (left ? U(`。還沒填完：${left}`, `. Not completed: ${left}`) : ''))}</div>`; }).join('')}</div>` : '';
  }
  const it0 = (it, e) => it.sure && !e.sure;
  function monSection(c, d, step, myTurn) {
    if (!c.monitor) return '';
    const atMon = c.status === 'open' && step.action === 'monitor';
    const started = c.monitor.startAt > 0;
    if (!started) return '';
    const editing = atMon && myTurn;
    const comments = d.log.filter((l) => l.act === 'comment');
    const box = `<section class="box"><h2>${esc(t('comments'))} <span class="h-sub">${esc(t('commentsSub'))}</span></h2>
      ${comments.map((l) => `<div class="cmt"><div class="t2">${esc(byName(l))} · ${esc(fmtDT(l.at))}</div>${logText(l)}</div>`).join('') || '<div class="soft small">—</div>'}
      ${c.status === 'open' ? `<textarea id="cmtText" class="in" rows="2" placeholder="${esc(t('writeComment'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn" type="button" id="cmtBtn">${esc(t('postComment'))}</button></div>` : ''}</section>`;
    if (editing) {
      return `${monPeriod(c, d)}${stopNote(c, d)}<div class="msec">${c.members.filter((m) => m.status !== 'removed').map((m) => monEditCard(c, d, m)).join('')}</div>`
        + `<div class="monfoot box"><div class="sub" style="margin:0" id="monMissing">${monMissing(c, d)}</div><textarea id="monNote" class="in" rows="2" placeholder="${esc(t('updNote'))}"></textarea>
          <div class="row"><span id="merr2" class="small err-text"></span><span class="spacer"></span><button class="btn" type="button" id="monSave">${esc(t('saveUpdate'))}</button>${DB().isBtn(c.snap) ? '' : `<button class="btn primary" type="button" id="monSend" ${monCanSend(c, d) ? '' : 'disabled'}>${esc(t('sendTW'))}</button>`}</div></div>`
        + (DB().isBtn(c.snap) ? yourStep(c, step, null, true, d) : '') + box;
    }
    return `<section class="box"><h2>${esc(t('monTitle'))} ${atMon ? `<span class="h-sub">${esc(t('monRO'))}</span>` : ''}</h2>${atMon ? monPeriod(c, d).replace('class="box period"', 'class="period flat"') : ''}${c.monitor.small && !c.monitor.noFill ? `<div class="banner warn">${esc(t('smallSampleNote'))}</div>` : ''}${c.monitor.noFill ? `<div class="banner warn">${esc(t('noFillBanner', { r: L(c.monitor.noFill) }))}</div>` : ''}${stopNote(c, d)}${monTable(c, d)}${monScoresRO(c, d)}</section>` + (atMon ? box : '');
  }
  const scoreBlanks = (c, d) => c.members.filter((m) => m.status !== 'removed').map((m) => ({ m, st: monSt(c, d.mon, m.id) })).filter((x) => !x.st.stop && x.st.items.some((y) => y.it.type === 'score' && !y.st.met));
  /** 有依賴的項目：現在要不要填 */
  function missNote(it, st) {
    const x = st.items.find((y) => y.it.id === it.id); if (!x.dep || x.st.met) return '';
    const w = x.up ? DB().depWord(x) : null, U2 = (o) => U(o.zh, o.en);
    if (x.skip) return ` <span class="pill" style="align-self:flex-start">${esc(U('不用填', 'Not needed'))}</span>`;
    return x.wait ? ` <span class="sub">${esc(U(`${w.zh}時才要填`, `Only needed if ${w.en}`))}</span>` : ` <span class="pill late" style="align-self:flex-start">${esc(U2(w) + U('，請補', ': required'))}</span>`;
  }
  const oweOf = (c, d) => c.members.filter((m) => m.status !== 'removed').flatMap((m) => DB().monOwe(c.monitor, d.mon || [], m.id).map((x) => ({ m, it: x.it, x })));
  function monMissing(c, d) {
    const bl = scoreBlanks(c, d);
    if (bl.length) return esc(t('scoreBlank')) + bl.map((x) => `${esc(uName(x.m.email))}${COL()}${x.st.items.filter((y) => y.it.type === 'score' && !y.st.met).map((y) => `${esc(L(y.it.name))} ${y.st.value || 0} / ${y.it.times || 1}`).join('、')}`).join('；');
    const owe = oweOf(c, d);
    if (owe.length) return esc(U('補完才能送出：', 'Add before submitting: ') + owe.map((x) => `${uName(x.m.email)}${COL()}${L(x.it.name)}（${L(DB().depWord(x.x))}）`).join('；'));
    const short = c.members.filter((m) => m.status !== 'removed').map((m) => ({ m, st: monSt(c, d.mon, m.id) })).filter((x) => !x.st.met);
    if (!short.length) return esc(c.members.some((m) => m.status !== 'removed' && monSt(c, d.mon, m.id).stop) ? U('已經確定沒達標，不用等其他項目，可以送出', 'Target missed; you can submit without the other items') : t('allMet'));
    const pd = short.filter((x) => x.st.items.some((y) => y.st.pend));
    if (pd.length) return esc(U('有新的 WJ 還在等平反結果，確定後才能送出。', 'A new WJ is waiting for its appeal result; submit after it is settled. ')) + pd.map((x) => `${esc(uName(x.m.email))}${COL()}${esc(x.st.items.flatMap((y) => (y.st.pend ? y.st.wait : [])).map((e) => e.rid).join('、'))}`).join('；');
    const cv = !!((c.snap.steps.find((x) => x.no === c.step) || {}).btns || []).length;   // 畫布版：沒填完不能送
    return esc(t(cv ? 'monNeed' : 'sendLocked')) + short.map((x) => `${esc(uName(x.m.email))}${COL()}${x.st.items.filter((y) => (!y.st.met || y.wait) && !y.skip && y.it.required !== false).map((y) => esc(L(y.it.name))).join('、')}`).join('；') + esc(t(cv ? 'monAfter' : 'afterEnd', { d: fmtD(DB().monGate(c.monitor)) }));
  }
  // 測驗成績有空格一律不能送（期限到了會自動展延）；其他項目照舊：全部達標，或觀察期滿
  const monCanSend = (c, d) => !scoreBlanks(c, d).length && !oweOf(c, d).length && (Date.now() >= DB().monGate(c.monitor) || c.members.filter((m) => m.status !== 'removed').every((m) => monSt(c, d.mon, m.id).met));
  function bindMon(main, c, d) {
    const pend = {};   // 還沒儲存的案件監控（按「儲存更新」才寫入）
    $$('[data-cl]', main).forEach((row) => {
      $('[data-addcase]', row).onclick = () => {
        const v = (x) => $(`[data-x=${x}]`, row).value.trim();
        if (!v('rid')) { toast(t('ridReq')); return; }
        const k = row.dataset.cl;
        if (row.dataset.rec === 'rid') {   // 只登記 RID：一次可以貼多筆，重複的不加
          const tb = $(`[data-pend="${k}"]`, main), [mid, item] = k.split('|'), from = c.monitor.roundAt || 0, had = new Set(d.mon.filter((e) => e.mid === mid && e.item === item && (e.at || 0) >= from).map((e) => e.rid).concat((pend[k] || []).map((e) => e.rid)));
          const all = v('rid').split(/[\s,;，；、]+/).filter(Boolean), add = all.filter((x) => !had.has(x) && had.add(x));
          if (add.length < all.length) toast(U(`${all.length - add.length} 筆已經登記過，沒有重複加入`, `${all.length - add.length} already logged, skipped`));
          if (add.length && $('tr.empty', tb)) $('tr.empty', tb).remove();
          add.forEach((rid) => { (pend[k] = pend[k] || []).push({ date: v('date'), rid, note: v('note') }); tb.insertAdjacentHTML('afterbegin', `<tr class="pending"><td>${esc(v('date').slice(5).replace('-', '/'))}</td><td class="mono">${esc(rid)}</td><td>${esc(v('note'))} <span class="pill warn">${esc(t('unsaved'))}</span></td></tr>`); });
          $('[data-x=rid]', row).value = ''; $('[data-x=note]', row).value = ''; $('[data-x=rid]', row).focus();
          return;
        }
        (pend[k] = pend[k] || []).push({ date: v('date'), rid: v('rid'), result: v('result'), note: v('note') });
        const tb = $(`[data-pend="${k}"]`, main); const e0 = $('tr.empty', tb); if (e0) e0.remove();
        tb.insertAdjacentHTML('afterbegin', `<tr class="pending"><td>${esc(v('date').slice(5).replace('-', '/'))}</td><td class="mono">${esc(v('rid'))}</td><td>${v('result') === 'wj' ? '<span class="late-text">WJ</span>' : esc(t('correct'))}</td><td>${esc(v('note'))} <span class="pill warn">${esc(t('unsaved'))}</span></td></tr>`);
        $('[data-x=rid]', row).value = ''; $('[data-x=note]', row).value = ''; $('[data-x=rid]', row).focus();
      };
      $('[data-x=rid]', row).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('[data-addcase]', row).click(); } });
    });
    const collect = () => {
      const out = [];
      Object.entries(pend).forEach(([k, list]) => { const [mid, item] = k.split('|'); list.forEach((x) => out.push(Object.assign({ mid, item }, x))); });
      const byKey = {};
      $$('[data-mv]', main).forEach((el) => { if (el.value.trim() === '' || (el.dataset.f === 'date')) return; (byKey[el.dataset.mv] = byKey[el.dataset.mv] || {})[el.dataset.f] = el.value.trim(); });
      // 完成證據：畫面上已經有上次填的，有改才存一筆新的
      const evs = {}; $$('[data-ev]', main).forEach((el) => { (evs[el.dataset.ev] = evs[el.dataset.ev] || []).push(el); });
      Object.entries(evs).forEach(([k, els]) => {
        const links = els.find((x) => x.dataset.f === 'links'), note = els.find((x) => x.dataset.f === 'note'), was = JSON.stringify(DB().linksOf(JSON.parse(links.dataset.orig))), l = lkPack(links);
        if (JSON.stringify(DB().linksOf(l)) === was && note.value.trim() === note.dataset.orig.trim()) return;
        const [mid, item] = k.split('|'); out.push({ mid, item, date: DB().dayKey(Date.now()), links: DB().linksOf(l), note: note.value.trim() });
      });
      Object.entries(byKey).forEach(([k, v]) => {
        const [mid, item, x3] = k.split('|'); const dt = $(`[data-mv="${k}"][data-f=date]`, main);
        const o = Object.assign({ mid, item, date: dt ? dt.value : '' }, v);
        if (item === '_skip') o.date = x3;          // 自動展延：第三段是日期
        else if (x3) o.slot = Number(x3);           // 測驗成績：第三段是第幾格
        out.push(o);
      });
      return out;
    };
    main._mon = $('#monSave', main) ? () => ({ entries: collect(), note: $('#monNote', main).value.trim() }) : null;   // 按下面的按鈕前，先存還沒儲存的更新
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
    open: ['平反審核中', 'Appeal under review'], fix: ['平反成立，待改成績', 'Appeal upheld, score to be fixed'], rejected: ['平反已駁回', 'Appeal rejected'], done: ['平反成立，已結案', 'Appeal upheld, case withdrawn'],
  };
  const apT = (st) => U(...(AP_T[st] || ['', '']));
  /** 開平反的那一站：先選照常回覆或提出平反。文字跟著站名和欄位組走，不寫死 RCA */
  function apChoice(c) {
    const a = DB().apCfg(c.snap), s2 = c.snap.steps.find((s) => s.no === c.step) || {};
    const gs = (s2.groups || []).filter((g) => CF.fields[g]).map((g) => L(CF.fields[g].name)).join(lang === 'en' ? ', ' : '、');
    return `<section class="box" id="apBox"><h2>${esc(U('你要怎麼回覆？', 'How do you want to respond?'))}</h2>
      <div class="ap-pick"><button type="button" class="on" data-apk="rca" aria-pressed="true"><b>${esc(U('接受並回覆', 'Accept and reply'))}</b><span>${esc(U(`接受這次的判定，填寫：${gs}`, `You accept the judgement. Fill in: ${gs}`))}</span></button>
        <button type="button" data-apk="ap" aria-pressed="false"><b>${esc(U('提出平反', 'Appeal'))}</b><span>${esc(U(`認為判定有誤，由 ${rulePlain(a.decider)} 重新審核，只能提一次`, `You think the judgement is wrong: ${rulePlain(a.decider)} will review it. One appeal only`))}</span></button></div>
      <div id="apForm" hidden>
        <label class="fl2"><span>${esc(U('平反理由', 'Reason'))} <b class="req">*</b></span><textarea id="apWhy" class="in" rows="4" placeholder="${esc(U('說明為什麼判定有誤，附上依據（例如 SOP）', 'Why the judgement is wrong, with the basis (e.g. the SOP)'))}"></textarea></label>
        <label class="fl2"><span>${esc(U('證據連結（選填）', 'Evidence link (optional)'))}</span><input id="apLink" class="in" placeholder="https://"></label>
        <div class="banner warn">${esc(U(`送出後先不用填這一站的內容。${a.decideDays ? `審核期限 ${a.decideDays} 天；` : ''}駁回的話單子會回到這裡，${s2.due ? `重新給 ${s2.due} 天` : '再'}填寫。`, `Nothing else to fill in for now. ${a.decideDays ? `The review takes up to ${a.decideDays} day(s). ` : ''}If rejected, the case comes back here to be filled in${s2.due ? ` with a new ${s2.due}-day due date` : ''}.`))}</div>
        <div class="row"><span class="err-text small" id="apErr"></span><span class="spacer"></span><button class="btn primary" type="button" data-ap="ap_raise">${esc(U('送出平反', 'Submit appeal'))}</button></div>
      </div></section>`;
  }
  /** 平反內容和結果；輪到我時下面多出審核或改成績的欄位 */
  function apCard(c, step, myTurn) {
    const a = c.ap, live = DB().apLive(c), row = (k, v) => `<div class="ap-r"><span>${esc(k)}</span><div>${v}</div></div>`;
    const txt = (x) => esc(x || '').replace(/\n/g, '<br>'), lk = (u) => `<a href="${esc(gUrl(u))}" target="_blank" rel="noopener">${esc(u)}</a>`, by = (e, at) => `${esc(uName(e))} · ${esc(fmtDT(at))}`;
    const act = !live || !myTurn ? '' : a.st === 'open'
      ? `<div class="ap-act"><label class="fl2"><span>${esc(U('審核說明', 'Review note'))} <b class="req">*</b></span><textarea id="apNote" class="in" rows="3" placeholder="${esc(U('寫下判斷依據，提出的人看得到', 'Explain the decision. The person appealing can see it'))}"></textarea></label>
          <div class="row"><span class="err-text small" id="apErr"></span><span class="spacer"></span><button class="btn" type="button" data-ap="ap_no">${esc(U(`駁回，回到第 ${c.step} 站`, `Reject, back to step ${c.step}`))}</button><button class="btn primary" type="button" data-ap="ap_ok">${esc((DB().apCfg(c.snap) || {}).correct ? U('平反成立', 'Uphold') : U('平反成立，撤案', 'Uphold and withdraw'))}</button></div></div>`
      : `<div class="ap-act"><label class="fl2"><span>${esc(U('修正說明或證據連結', 'Fix note or evidence link'))} <b class="req">*</b></span><textarea id="apNote" class="in" rows="2" placeholder="${esc(U('在原系統改好分數後填寫', 'Fill in after fixing the score in the source system'))}"></textarea></label>
          <label class="fl2"><span>${esc(U('公告連結（選填）', 'Announcement link (optional)'))}</span><input id="apAnn" class="in" placeholder="https://"></label>
          <div class="sub" style="margin:0">${esc(U('RRACT 不會改原系統的分數，要先到原系統改好再按。', 'RRACT does not change the source system. Fix the score there first.'))}</div>
          <div class="row"><span class="err-text small" id="apErr"></span><span class="spacer"></span><button class="btn primary" type="button" data-ap="ap_fix">${esc(U('成績已修正，結案', 'Score fixed, close the case'))}</button></div></div>`;
    return `<section class="box"><h2>${esc(U('平反', 'Appeal'))} <span class="pill ${live ? 'warn' : a.st === 'done' ? 'done' : ''}">${esc(apT(a.st))}</span></h2>
      ${a.st === 'rejected' && myTurn && c.step === (DB().apCfg(c.snap) || {}).no && !c.apPast ? `<div class="banner warn"><b>${esc(U('平反已駁回，請填寫這一站的內容', 'Appeal rejected. Please fill in this step'))}</b><br>${txt(a.decNote)}</div>` : ''}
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
  const canRaiseUI = (c, m) => c.status === 'open' && !c.snap.noDispute && (adm() || (!DB().isIni(c) && (me.email === m.email || me.email === (CF.users[m.email] || {}).sup || me.unit === 'BPO_MGMT' || (c.assignees || []).some((a) => a.email === me.email))));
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
      const mineDecide = d.status === 'open' && ((d.who || []).includes(me.email) || adm());
      const mineCorrect = d.status === 'correcting' && ((d.who || []).includes(me.email) || adm());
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
  /** 結束的單：只列走過的站（終止時加上停下來的那一站），最後接「結束」；還在走的單不變 */
  function endCards(c, steps, passed) {
    if (c.status === 'open') return steps;
    const list = steps.filter((s) => passed(s.no) || (c.status === 'cancelled' && s.no === c.step));
    return list.concat({ no: 0, end: true, name: { zh: '結束', en: 'End' }, branch: list.length && list[list.length - 1].branch });
  }
  const endInfo = (c, s) => (s.end ? { cls: 'end', k: c.closedAt ? fmtDue(c.closedAt) : '', who: resName(c) } : c.status === 'cancelled' && s.no === c.step ? { cls: 'skip', k: U('停在這一站', 'Stopped here'), who: '' } : null);
  /** 紀錄是誰做的：系統自動按的寫系統，不掛在最後儲存的人名下 */
  const byName = (l) => (l.auto || l.by === 'rr-scheduler' ? U('系統', 'System') : uName(l.by));
  /** 處理人名單的寫法（12/23i）：1～2 人列名字；3 人以上，同單位寫「單位（n 人）」，不同單位寫「某某 等 n 人」。tip＝完整名單，滑鼠移上去看 */
  function whoOf(emails, names) {
    const es = [...new Set(emails)], nm = [...new Set(names || es.map(uName))];
    if (es.length < 3) return { txt: nm.join('、'), tip: '' };
    const un = [...new Set(es.map((e) => (CF.users[e] || {}).unit || ''))], u = un.length === 1 && CF.conf.units[un[0]];
    return { txt: u ? U(`${L(u)}（${es.length}\u00a0人）`, `${L(u)} (${es.length})`) : U(`${nm[0]} 等\u00a0${es.length}\u00a0人`, `${nm[0]} and ${es.length - 1} others`), tip: nm.join('\n') };
  }
  const nowWho = (c) => whoOf((c.assignees || []).map((a) => a.email), (c.assignees || []).map((a) => uName(a.email) + (a.actingFor ? `（${t('actingFor', { who: uName(a.actingFor) })}）` : '')));
  const tipAttr = (w) => (w.tip ? ` title="${esc(w.tip)}"` : '');
  function stepCards(steps, info, brLabel) {
    const card = (s) => { const x = info(s); return `<div class="sb ${x.cls || ''} ${s.branch ? 'br' : ''}"><div class="k">${esc(x.k)}</div><div class="n">${s.end ? '' : s.no + '. '}${esc(L(s.name))}</div><div class="s ${x.whoCls || ''}"${tipAttr(x)}>${esc(x.who || '—')}</div></div>`; };
    const main = steps.filter((s) => !s.branch), br = steps.filter((s) => s.branch);
    return `<div class="stepbar" style="grid-template-columns:repeat(${main.length},minmax(140px,1fr))">${main.map(card).join('')}</div>`
      + (br.length ? `<div class="sb-brl">${esc(brLabel)}</div><div class="stepbar" style="grid-template-columns:repeat(${main.length},minmax(140px,1fr))">${br.map(card).join('')}</div>` : '');
  }
  const stepDays = (s) => (s.action === 'monitor' ? t('monDaysS', { n: s.due || 0 }) : s.due ? t('days', { n: s.due }) : s.dueDay ? U(`當天 ${s.dueDay}`, `Same day ${s.dueDay}`) : '');
  /** 案件頁的步驟列：完成的寫完成日和誰做的；目前這步寫期限和處理人（逾期標紅）；之後的寫期限天數和預計處理人 */
  /** 畫布版：主線一列；走過或正在的其他站（平反、處置）放第二列 */
  function stepBarB(c, log, doneN, plan) {
    const open = c.status === 'open', line = DB().mainLine(c.snap), st = c.snap.steps, at = line.indexOf(c.step), members = c.members.filter((m) => m.status !== 'removed').length;
    const doneLog = (no) => log.filter((x) => x.step === no && (x.btn || ['create', 'resubmit', 'nofill'].includes(x.act)));
    const late = open && c.due && c.due < Date.now(), nx = (DB().fwdBtn(st.find((s) => s.no === c.step) || {}) || {}).to;
    const list = line.map((n) => st.find((s) => s.no === n)).concat(st.filter((s) => !line.includes(s.no) && ((open && s.no === c.step) || doneLog(s.no).length)).map((s) => Object.assign({}, s, { branch: 'x' })));
    return stepCards(endCards(c, list, (n) => doneLog(n).length), (s) => {
      const ls = doneLog(s.no), last = ls[ls.length - 1], ei = !last || s.end ? endInfo(c, s) : null;
      if (ei) return ei;
      if (open && s.no === c.step) {
        const who = nowWho(c), prog = ['reply', 'monitor'].includes(s.action) && members > 1 ? `（${t('mDone', { a: doneN, b: members })}）` : '';
        const due = s.action === 'monitor' && c.monitor && c.monitor.endAt ? t('endsOn', { d: fmtD(c.monitor.endAt) }) : c.due ? t('dueOn', { d: fmtDue(c.due, s.action) }) : '';
        return { cls: late ? 'now late' : 'now', k: `${late ? t('sbLate') : t('sbNow')}${due ? ' · ' + due : ''}`, who: who.txt + prog, tip: who.tip };
      }
      if (last && (!open || at < 0 || s.branch || line.indexOf(s.no) < at)) return { cls: 'done', k: `${t('sbDone')} · ${fmtDue(last.at)}`, who: [...new Set(ls.map((l) => byName(l) + (l.actingFor ? `（${t('actingFor', { who: uName(l.actingFor) })}）` : '')))].join('、') };
      if (!open) return { cls: 'skip', k: t('sbSkip'), who: '' };
      const next = s.no === nx, pw = whoOf((plan || {})[s.no] || []);
      return { cls: next ? 'next' : 'later', k: `${next ? t('sbNext') : t('sbLater')}${stepDays(s) ? ' · ' + stepDays(s) : ''}`, who: pw.txt || rulePlain(s.assignee), tip: pw.tip };
    }, U('主線以外的站', 'Other steps'));
  }
  function stepBar(c, log, doneN, plan) {
    if (DB().isBtn(c.snap)) return stepBarB(c, log, doneN, plan);
    const open = c.status === 'open';
    const members = c.members.filter((m) => m.status !== 'removed').length;
    const doneLog = (no) => log.filter((x) => x.step === no && ['create', 'approve', 'submit', 'close', 'resubmit', 'dispose', 'ap_fix'].concat(c.ap && c.ap.st === 'done' ? ['ap_ok'] : []).includes(x.act));
    // 處置分支：還沒轉處置時只顯示主線；轉處置後顯示主線＋分支
    const inBr = c.snap.steps.some((s) => s.branch && s.no <= c.step) || c.result === 'disposed';
    const list = c.snap.steps.filter((s) => !s.branch || inBr);
    const late = open && c.due && c.due < Date.now();
    return stepCards(endCards(c, list, (n) => doneLog(n).length), (s) => {
      const ls = doneLog(s.no), last = ls[ls.length - 1], ei = !last || s.end ? endInfo(c, s) : null;
      if (ei) return ei;
      if (!open || s.no < c.step) {
        if (!last) return { cls: 'skip', k: t('sbSkip'), who: '' };
        return { cls: 'done', k: `${['ap_fix', 'ap_ok'].includes(last.act) ? apT('done') : t('sbDone')} · ${fmtDue(last.at)}`, who: [...new Set(ls.map((l) => byName(l) + (l.actingFor ? `（${t('actingFor', { who: uName(l.actingFor) })}）` : '')))].join('、') };
      }
      if (s.no === c.step) {
        const who = nowWho(c);
        const prog = ['reply', 'monitor'].includes(s.action) && members > 1 ? `（${t('mDone', { a: doneN, b: members })}）` : '';
        const due = s.action === 'monitor' && c.monitor && c.monitor.endAt ? t('endsOn', { d: fmtD(c.monitor.endAt) }) : c.due ? t('dueOn', { d: fmtDue(c.due, s.action) }) : '';
        return { cls: late ? 'now late' : 'now', k: `${DB().apLive(c) ? apT(c.ap.st) + (late ? ` · ${t('sbLate')}` : '') : late ? t('sbLate') : t('sbNow')}${due ? ' · ' + due : ''}`, who: who.txt + prog, tip: who.tip };
      }
      const p = whoOf((plan || {})[s.no] || []);
      return { cls: s.no === c.step + 1 ? 'next' : 'later', k: `${s.no === c.step + 1 ? t('sbNext') : t('sbLater')}${stepDays(s) ? ' · ' + stepDays(s) : ''}`, who: p.txt || rulePlain(s.assignee), tip: p.tip };
    }, t('sbBrL'));
  }
  function rulePlain(r) {
    r = String(r || '');
    if (r.startsWith('unit:')) return L(CF.conf.units[r.slice(5)]) || r.slice(5);
    return t('rule_' + r);
  }
  /** 追蹤更新填了什麼（12/23）：一筆一行；舊紀錄只有筆數 */
  function chgText(l, c) {
    const items = (c && c.monitor && c.monitor.items) || [], many = c && c.members.filter((m) => m.status !== 'removed').length > 1;
    const one = (x) => {
      const it = items.find((y) => y.id === x.item), m = many && c.members.find((y) => y.id === x.mid), d = x.date ? x.date.slice(5).replace('-', '/') : '';
      const v = x.item === '_hit' ? `RID ${x.rid} ${U('之後被評為 WJ', 'later marked WJ')}` : x.item === '_skip' ? `${d} ${t('skip_' + x.skip)}` : !it ? '' : it.type === 'score' ? `${t('slotN', { n: x.slot })} ${x.value}%（${d}）` : it.type === 'caselog' || it.type === 'wjcount' ? `RID ${x.rid} ${x.result === 'wj' ? 'WJ' : !x.result ? '' : x.result === 'void' ? U('平反成立，不算', 'appeal upheld, excluded') : t('correct')}` : it.type === 'daily' ? `${d} ${x.value}` : it.type === 'rate' ? `${x.value}%（n=${x.sample}）` : x.nl ? U(`${x.nl} 個連結`, `${x.nl} link(s)`) : U('已填', 'filled in');
      return `<div class="sub" style="margin:0">${esc((m ? uName(m.email) + COL() : '') + (it ? L(it.name) + ' ' : '') + v)}</div>`;
    };
    if (l.chg) return l.chg.map(one).join('');
    const old = String(l.note || '').match(/（(\d+)）$/);
    return old && l.by !== 'rr-scheduler' ? `<div class="sub" style="margin:0">${esc(U(`更新 ${old[1]} 筆`, `${old[1]} update(s)`))}</div>` : '';
  }
  /** 紀錄的 Remark：系統寫的取目前語言；追蹤更新後面的筆數不顯示 */
  const logNote = (l) => (l.act === 'mon_update' && l.by !== 'rr-scheduler' ? String(l.note || '').replace(/\s*（\d+）$/, '') : l.auto ? half2(l.note || '') : l.note || '');
  const logText = (l) => { const s = logNote(l), n = DB().trNote(l); return n && s.endsWith(n) ? esc(s.slice(0, s.length - n.length)) + TX(n) : esc(s); };
  function logList(log, snap, c) {
    if (!log.length) return '<div class="soft small">—</div>';
    return `<div class="logl">${[...log].reverse().map((l) => `<div class="li"><div class="t2">${esc(fmtDT(l.at))} · ${esc(t('stepNo'))} ${l.step}</div>
      <div><b>${esc(l.label ? L(l.label) : t('act_' + l.act))}</b>${l.n && l.act === 'return' ? ` <span class="pill red">${esc(t('retNth', { n: l.n }))}</span>` : ''} · ${esc(byName(l))}${l.ovr ? `（${esc(U('管理員代為處理', 'admin, acting for others'))}）` : ''}${l.actingFor ? `（${esc(t('actingFor', { who: uName(l.actingFor) }))}）` : ''}${l.reasonName ? `：［${esc(L(l.reasonName))}］` : ''}${logNote(l) ? `${l.reasonName ? '' : COL()}${logText(l)}` : ''}${l.act === 'mon_update' ? chgText(l, c) : ''}${l.label && snap && l.to !== undefined ? `<div class="sub" style="margin:0">→ ${esc(goName(snap, l.to))}</div>` : ''}${/^https?:\/\//.test(l.link || '') ? `<div>${l.links && (l.links.length > 1 || l.links[0].rm || l.links[0].file) ? linksShow(l.links) : `<a href="${esc(gUrl(l.link))}" target="_blank" rel="noopener">${esc(U('連結', 'Link'))}</a>`}</div>` : ''}${c ? shotThumbs(c.id, l.shots) : ''}</div></div>`).join('')}</div>`;
  }
  /** 退回原因（12/16）：只在這一步是被退回來的時候顯示；紀錄裡的「→ 2：」是給處理紀錄看的，這裡拿掉 */
  /** QASA 上的專員和單子不同（12/25）：啟案人、負責補分類的單位或管理員決定；其他人只看到提示，BPO 不顯示是誰 */
  function askBox(c) {
    const k = c.ridAsk; if (!k || c.status !== 'open') return '';
    const who = uName(String(c.snap.autoBy || '').startsWith('unit:') ? c.snap.autoBy : c.initiator);
    if (!DB().canPickAgent(c)) return `<div class="banner warn">${esc(me.internal ? U(`QASA 上這筆 RID 的專員改成 ${uName(k.agent)}，等 ${who} 確認。`, `QASA now shows ${uName(k.agent)} for this RID. Waiting for ${who} to confirm.`) : U('QASA 上這筆 RID 的專員有變動，等 QA 確認。確認前不能結案。', 'The agent for this RID changed in QASA. Waiting for QA to confirm; the case cannot be closed yet.'))}${me.isAdmin ? ` ${esc(U('管理員要先打開「代為處理」才能決定。', 'Admins: turn on "Act for others" to decide.'))}` : ''}</div>`;
    const sw = DB().canSwap(c), a = uName(k.old), b = uName(k.agent);
    return `<section class="box" id="askBox"><h2>${esc(U('確認專員', 'Confirm the agent'))}</h2>
      <div class="kv"><span>RID</span><span>${esc(k.rid)}</span><span>${esc(U('案件上的專員', 'On this case'))}</span><span>${esc(a)}</span><span>${esc(U('QASA 上的專員', 'In QASA'))}</span><span>${esc(b)}</span></div>
      <div class="sub">${esc(sw ? U(`改成 ${b}：回到第 1 站，由你確認 L1／L2 後重新送出。${a} 階段填的內容不會帶給 ${b}，${a} 的 TL 不再看得到這張單。`, `Change to ${b}: the case returns to step 1 so you can check L1 / L2 and submit again. What was filled in for ${a} is not carried over, and ${a}'s TL loses access.`) : U('這張單有多位專員或多筆 RID，不能直接換人。要換人請先維持，再終止並分開重開。', 'This case has several agents or RIDs, so the agent cannot be changed here. Keep it, then terminate and open separate cases.'))}</div>
      <label class="fl">Remark<input class="in" id="askNote" maxlength="200"></label>
      <div class="row">${sw ? `<button class="btn primary" type="button" data-ask="new">${esc(U(`改成 ${b}`, `Change to ${b}`))}</button>` : ''}<button class="btn" type="button" data-ask="keep">${esc(U(`維持 ${a}`, `Keep ${a}`))}</button><span id="askErr" class="small err-text"></span></div></section>`;
  }
  function bindAsk(main, c) {
    $$('[data-ask]', main).forEach((b) => { b.onclick = async () => {
      const all = $$('[data-ask]', main); all.forEach((x) => { x.disabled = true; }); $('#askErr', main).textContent = '';
      try { await api('c_act', { id: c.id, act: 'agent', pick: b.dataset.ask, agent: c.ridAsk.agent, note: $('#askNote', main).value }); toast(t('saved')); viewCase(c.id); }
      catch (e) { $('#askErr', main).textContent = e.message; all.forEach((x) => { x.disabled = false; }); }
    }; });
  }
  /** 第 1 站：QASA 自動立案的單補分類、被要求更正的單改內容（12/24） */
  function fixForm(c) {
    const sh = DB().typeShow(CF.conf.caseTypes[c.type]), auto = c.src && c.src.from === 'qasa' && !c.returnedFrom;
    return `<div class="fixform" id="fixForm" data-l2="${esc((c.l2 || []).join(','))}">${auto ? `<div class="banner">${esc((c.was || []).length ? U(`專員已從 ${uName(c.was.at(-1).email)} 改成 ${uName((c.members.find((m) => m.status !== 'removed') || {}).email)}。請確認 L1 / L2 和內容後重新送出。`, 'The agent was changed. Check the L1 / L2 tag and the content, then submit again.') : (c.l2 || []).length ? U('系統從 QASA 自動建立，L1 / L2 已照 QA 的標籤帶入。確認內容後送出。', 'Created from QASA with the L1 / L2 tags set by QA. Check the content and submit.') : U('系統從 QASA 自動建立。請選 L1 / L2，確認內容後送出。', 'Created from QASA. Choose the L1 / L2 tag, check the content, then submit.'))}</div>` : ''}
      ${auto && (c.src.tagBad || []).length ? `<div class="banner warn">${esc(U(`QA 標的 ${c.src.tagBad.map((k) => k.slice(0, 2) + '-' + k.slice(2)).join('、')} 不在清單或已停用，請重新選。`, `Tags ${c.src.tagBad.join(', ')} are not on the list or are off. Choose again.`))}</div>` : ''}
      ${sh.l2 ? `<div class="fl"><span>L1 / L2${auto ? ' <b class="req">*</b>' : ''}</span><div class="tagrow" id="fixTags"></div><div class="sub" id="fixL1" style="margin:0"></div></div>` : ''}
      ${auto ? '' : `<label class="fl">${esc(U('標題', 'Title'))}<input class="in" data-fx="title" value="${esc(c.title)}"></label>`}
      <label class="fl">${esc(t(c.kind === 'perf' ? 'scenPerf' : 'scenario'))}<textarea class="in" rows="3" data-fx="scenario">${esc(c.scenario)}</textarea></label>
      <div class="row">${sh.sopNode ? `<label class="fl" style="flex:1 1 220px">${esc(t('sopNode'))}<input class="in" style="flex:none" data-fx="sopNode" value="${esc(c.sopNode || '')}"></label>` : ''}<label class="fl" style="flex:0 1 160px">${esc(t('severity'))}<select class="in" style="flex:none" data-fx="severity">${['high', 'medium', 'low'].map((k) => `<option value="${k}" ${c.severity === k ? 'selected' : ''}>${esc(t('sev_' + k))}</option>`).join('')}</select></label></div></div>`;
  }
  function bindFix(main) {
    const f = $('#fixForm', main), box = f && $('#fixTags', f); if (!box) return;
    const cf = CF.conf, get = () => f.dataset.l2.split(',').filter(Boolean), draw = () => {
      const on = get(), act = Object.entries(cf.tags).filter(([k, x]) => x.active && !on.includes(k));
      box.innerHTML = on.map((k) => `<span class="tagon">${esc(tagName(k))}<button type="button" data-rm="${esc(k)}" aria-label="remove">×</button></span>`).join('') + `<select class="tagadd"><option value="">${esc(t('addTag'))}</option>${Object.keys(cf.l1).sort().map((l1) => { const xs = act.filter(([, x]) => x.l1 === l1); return xs.length ? `<optgroup label="${esc(l1)} ${esc(L(cf.l1[l1]))}">${xs.map(([k, x]) => `<option value="${esc(k)}">${esc(k)} ${esc(L(x))}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
      $('#fixL1', f).textContent = [...new Set(on.map((k) => (cf.tags[k] || {}).l1))].filter(Boolean).map((x) => L(cf.l1[x])).join('、');
      $$('[data-rm]', box).forEach((b) => { b.onclick = () => { f.dataset.l2 = get().filter((x) => x !== b.dataset.rm).join(','); draw(); }; });
      $('.tagadd', box).onchange = (e) => { if (e.target.value) { f.dataset.l2 = get().concat(e.target.value).join(','); draw(); } };
    };
    draw();
  }
  function retBanner(c, lr) {
    if (!lr || (lr.btn && c.step !== 1)) return '';   // 畫布版的單用 lastBox 顯示
    const m = String(lr.note || '').match(/^→\s*(\d+)[:：]\s*([\s\S]*)$/);
    const to = lr.act === 'correction' ? 1 : lr.btn ? lr.to : m ? Number(m[1]) : 0;
    if (to !== c.step || (c.stepAt && lr.at < c.stepAt - 5000)) return '';
    const why = lr.reasonName ? `${L(lr.reasonName)} · Remark${COL()}` : '';
    return `<div class="banner warn"><b>${esc(t('returnedNote'))}</b>${esc(why)}${TX(m ? m[2] : lr.note || '')}<span class="sub" style="margin:0"> · ${esc(uName(lr.by))}${lr.n ? ' · ' + esc(t('retNth', { n: lr.n })) : ''}</span>${/^https?:\/\//.test(lr.link || '') ? `<div>${linksShow(lr.links || lr.link)}</div>` : ''}${shotThumbs(c.id, lr.shots)}</div>`;
  }
  /** 上一站交代的事（畫布版）：退回、平反、轉處置這類按鈕寫的原因、Remark、連結，讓接手的人先看到 */
  function lastBox(c) {
    const x = c.last; if (!x || x.auto || c.step === 1 || (!x.note && !x.link && !x.shots && (!x.reasonName || x.kind === 'fwd'))) return '';
    const s = c.snap.steps.find((y) => y.no === x.step);
    return `<div class="banner ${x.kind === 'fwd' ? 'info' : 'warn'}"><b>${esc(L(x.label))}</b><span class="sub" style="margin:0"> · ${esc(uName(x.by))}${s ? ` · ${s.no}. ${esc(L(s.name))}` : ''}</span>
      ${x.reasonName ? `<div>${esc(L(x.reasonName))}</div>` : ''}${x.note ? `<div>${TX(x.note)}</div>` : ''}${/^https?:\/\//.test(x.link || '') ? `<div>${linksShow(x.links || x.link)}</div>` : ''}${shotThumbs(c.id, x.shots)}</div>`;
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
      <div class="row"><span><b>Action${COL()}</b>${esc(t(DB().isItem(c) ? 'fillBelowI' : 'fillBelow', { g: gs.join('、'), btn: DB().isBtn(c.snap) ? L((DB().fwdBtn(step) || { label: '' }).label) : t(['review', 'check'].includes(step.action) ? 'approve' : 'submit') }))}</span><span class="spacer"></span><button class="btn primary" type="button" id="goFill">${esc(t('goFill'))}</button></div></section>`;
  }
  const goName = (snap, to) => { const s = snap.steps.find((x) => x.no === to), e = s ? null : DB().endOf(snap, to); if (e && ((CF.conf.caseTypes[snap.type] || {}).kind === 'item')) { const o = ITEM_RES[{ improved: 'improved', notimp: 'not_improved', disp: 'disposed' }[e.out]]; if (o) return U(`案件結束：${o[0]}`, `Case ends: ${o[1]}`); } return s ? `${s.no}. ${L(s.name)}` : e ? U(`案件結束：${LB(END_LB[e.out])}`, `Case ends: ${LB(END_LB[e.out])}`) : '—'; };
  const END_LB = { improved: 'res_improved', notimp: 'res_not_improved', disp: 'res_disposed', cancel: 'res_cancelled', withdraw: 'res_withdrawn' };
  const half2 = (s) => { const i = String(s).indexOf(' / '); return i < 0 ? s : lang === 'en' ? s.slice(i + 3) : s.slice(0, i); };   // 「中文 / English」取目前語言那半
  /** 一顆按鈕＝一個框（12/22 畫布版）：藍框送出、紅框退回、橘框其他。設定頁的畫面預覽也用這個；why＝現在不能按的原因 */
  let shotOk = true;     // 這張單有沒有可以放截圖的資料夾；設定頁的預覽一律當成有
  function btnBox(snap, b, why, extra) {
    const e = DB().endOf(snap, b.to), live = (l) => (l || []).filter((o) => !o.off), fwd = b.kind === 'fwd';
    const list = fwd ? live(b.opts) : live(b.reasons).length ? live(b.reasons) : e && e.out === 'cancel' ? live(DB().termReasons(CF.conf)) : [];
    const rl = b.remarkLabel ? L(b.remarkLabel) : 'Remark', cls = { fwd: 'fwd', ret: 'back', oth: 'other' }[b.kind];
    const inner = why ? `<div class="why">${esc(half2(why))}</div>` : `${b.days ? `<div class="sub" style="margin:0">${esc(t('extDaysFixed', { n: b.days }))}</div>` : ''}
      ${list.length ? `<label class="fl2"><span>${esc(fwd ? t('fwdOptL') : b.kind === 'ret' ? t('rrLabel') : U('原因', 'Reason'))} <b class="req">*</b></span><select class="in" data-b="pick"><option value="">${esc(t('rrPick'))}</option>${list.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label>` : ''}
      ${(b.remark || 'none') !== 'none' ? `<textarea rows="2" data-b="note" aria-label="${esc(rl)}" placeholder="${esc(rl + (b.remark === 'req' ? U('（必填）', ' (required)') : U('（選填）', ' (optional)')))}"></textarea>` : ''}
      ${b.link ? linkBox('', {}, 'data-b="link"', 'case') : ''}
      ${b.shot ? shotBox(shotOk) : ''}`;
    return `<div class="ap ${cls}${why ? ' off' : ''}" data-bx="${esc(b.id)}"><div><div class="ap-h">${esc(L(b.label) || '—')}</div><div class="sub" style="margin:0">→ ${esc(goName(snap, b.to))}</div></div>${inner}
      <div class="row">${extra || ''}<span class="spacer"></span><button class="btn ${fwd ? 'primary' : b.kind === 'ret' ? 'back-btn' : 'oth-btn'}" type="button" data-press="${esc(b.id)}" ${why ? 'disabled' : ''}>${esc(L(b.label) || '—')}</button></div></div>`;
  }
  function stepBtns(c, step, atBottom, d) {
    const pp = step.postpone && step.postpone.on ? step.postpone : null, left = pp ? pp.max - (((c.ppN || {})[c.step]) || 0) : 0;
    const ppo = pp ? (pp.reasons && pp.reasons.length ? pp.reasons : DB().PP_DEFAULT).filter((o) => !o.off) : [];
    const ppH = pp && left > 0 && !(pp.noOnReturn && c.retFlag === c.step) ? `<details class="pp"><summary>${esc(t('ppAsk'))}</summary><div class="row"><span class="sub" style="margin:0">${esc(t('ppLeftN', { n: left, d: pp.days }))}</span><select id="ppReason" class="in" style="width:auto"><option value="">${esc(t('ppPick'))}</option>${ppo.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select><button class="btn sm" type="button" data-a="postpone">${esc(t('postponeBtnD', { d: pp.days }))}</button></div></details>` : '';
    const save = step.action === 'reply' || (step.action !== 'monitor' && liveGroups(c, step).length) ? `<button class="btn" type="button" data-a="save">${esc(t('saveDraft'))}</button>` : '';
    const f0 = (step.btns || []).find((b) => b.kind === 'fwd');
    const boxes = (step.btns || []).filter((b) => !(b.auto && b.cond === 'allMet')).map((b) => {
      const why = DB().btnWhy(c, step, b, d.mon || [], CF.users) || (b.kind === 'fwd' && step.action === 'monitor' && c.monitor && !monCanSend(c, d) ? !scoreBlanks(c, d).length && oweOf(c, d).length ? `${DB().depWord(oweOf(c, d)[0].x).zh}，先補「${oweOf(c, d)[0].it.name.zh}」並按「儲存更新」 / ${DB().depWord(oweOf(c, d)[0].x).en}. Add "${oweOf(c, d)[0].it.name.en}" and save the update` : '追蹤結果還沒填完；填完按「儲存更新」就會開放 / Fill in the results and save the update to enable this' : '');
      return btnBox(c.snap, b, why, b === f0 ? ppH + save : '');
    });
    // 內建的「無法補齊」：12/28 起改用按鈕設定，只留給沒有橘框按鈕的追蹤站（之前開的單），免得沒有路可走
    if (step.action === 'monitor' && c.monitor && !(step.btns || []).some((b) => b.kind === 'oth') && !(DB().monAuto(c.monitor) && !DB().preview)) {
      const nfo = (step.noFill && step.noFill.length ? step.noFill : DB().NOFILL_DEFAULT).filter((o) => !o.off);
      boxes.push(`<div class="ap other"><div><div class="ap-h">${esc(t('noFillT'))}</div><div class="sub" style="margin:0">${esc(U('例如專員離職。寫明原因，送到下一站判斷。', 'For example the agent has left. Explain why; the next step will decide.'))}</div></div><label class="fl2"><span>${esc(U('原因', 'Reason'))} <b class="req">*</b></span><select id="nfReason" class="in"><option value="">${esc(t('rrPick'))}</option>${nfo.map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label>
        <textarea id="othNote" rows="2" placeholder="${esc(t('reasonReq'))}"></textarea><div class="row"><span class="spacer"></span><button class="btn oth-btn" type="button" data-a="nofill">${esc(t('noFillBtn'))}</button></div></div>`);
    }
    const rn = ((c.retN || {})[c.step]) || 0;
    return `<section class="box yourstep" id="actBox"><h2>${atBottom ? 'Action' : `${c.step}. ${esc(L(step.name))}`}${rn ? ` <span class="pill ${rn >= 2 ? 'late' : 'warn'}">${esc(t('retN', { n: rn }))}</span>` : ''}</h2>
      <div class="apwrap flow">${boxes.join('')}</div><div id="aerr" class="small err-text"></div></section>`;
  }
  /** 處理區（12/15 改）：左邊藍框往下一站（常用），右邊紅框退回或其他結果；各有自己的 Remark。畫布版的路徑改用 stepBtns */
  /** 我是用什麼身分處理這一站：本人、代理誰、管理員代為處理（12/23） */
  function roleBar(c, d) {
    const who = uName(d.actFor), all = nowWho(c).txt;
    if (d.actAs === 'dep') return `<div class="rolebar dep"><b>${esc(U(`你正在代理 ${who}`, `You are acting for ${who}`))}</b><span>${esc(U(`${who} 也可以處理，誰先送出就算完成。紀錄會寫「代理 ${who}」。`, `${who} can also handle this; whoever submits first completes it. The log will show you acted for ${who}.`))}</span></div>`;
    if (d.actAs === 'own') return `<div class="rolebar"><b>${esc(U('你是這一站的處理人', 'You are the assignee of this step'))}</b>${d.actFor ? `<span>${esc(U(`${who} 休假中，由你處理`, `Covering ${who}, who is on leave`))}</span>` : ''}</div>`;
    return `<div class="rolebar dep"><b>${esc(U('你正在以管理員身分代為處理', 'You are acting as admin'))}</b><span>${esc(U(`這一站的處理人：${all || '—'}`, `Assignee: ${all || '—'}`))}</span></div>`;
  }
  const depLine = (d) => (d && d.actAs === 'dep' ? `<div class="rolebar dep"><span>${esc(U(`你會以 ${uName(d.actFor)} 的代理人身分送出`, `You will submit on behalf of ${uName(d.actFor)}`))}</span></div>` : '');
  function yourStep(c, step, lastReturn, atBottom, d) { return (atBottom ? depLine(d) : '') + yourStep0(c, step, lastReturn, atBottom, d); }
  function yourStep0(c, step, lastReturn, atBottom, d) {
    if (DB().isBtn(c.snap) && c.step !== 1) return stepBtns(c, step, atBottom, d);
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
    let fwdT = '', fwdB = '', shot1 = '';
    if (c.step === 1) { const sh1 = c.returnedFrom || !DB().isBtn(c.snap) ? (step.btns || []).some((x) => x.shot) : false; fwdT = t('fwdTo', { to: nm(c.returnedFrom || (DB().isBtn(c.snap) ? DB().fwdBtn(step).to : 2)) }); fwdB = `<button class="btn primary" type="button" data-a="resubmit">${esc(c.returnedFrom ? t('resubmit') : t('submit'))}</button>`; shot1 = sh1 ? shotBox(shotOk) : ''; }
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
      ${c.step === 1 ? retBanner(c, lastReturn) : ''}${c.step === 1 && !DB().isItem(c) ? fixForm(c) : ''}
      ${step.action === 'monitor' && !c.monitor ? `<div class="sub">${esc(t('monitorSoon'))}</div>` : ''}
      <div class="apwrap n${1 + (backBox ? 1 : 0) + (back.length ? 1 : 0)}">
        <div class="ap fwd"><div class="ap-h">${esc(fwdT)}</div>${fwdSel}<textarea id="actNote" rows="2" placeholder="${esc(t('actNotePh'))}"></textarea>
          ${shot1}<div class="row">${pp}${pp2}<span class="spacer"></span>${fwdB}</div></div>
        ${backBox || back.length ? `${backBox}${back.length ? `<div class="ap other"><div class="ap-h">${esc(t('backTitleClose'))}</div><textarea id="othNote" rows="1" placeholder="${esc(t('actNotePh'))}"></textarea>${back.join('')}</div>` : ''}` : ''}
      </div>
      <div id="aerr" class="small err-text"></div></section>`;
  }
  /** 右欄「動作」：要求更正、改派、撤銷（原型 Actions） */
  /** 右欄「其他動作」（12/15 改）：平常只列動作，點了哪一個才展開原因欄和確認按鈕 */
  function sideActions(c, step) {
    const acts = [];
    // 這一站已經有退回第 1 站的按鈕，就不另外放「要求更正」，不然兩個做一樣的事（12/26）
    const backTo1 = (step.btns || []).some((b) => b.kind === 'ret' && b.to === 1);
    if (c.step !== 1 && !backTo1 && !c.snap.noCorrection && !DB().apLive(c) && (myAssigned(c) || adm())) acts.push(['correction', t('correction'), DB().isItem(c) ? U('單子內容寫錯了，退回啟案人修正', 'Send back to the initiator to fix the case content') : t('correctionHint'), '']);
    if (c.status === 'open' && adm()) acts.push(['reassign', t('reassign'), t('reassignHint'), '']);
    if (DB().canSetPic(c, me, CF.users)) acts.push(['setpic', t('setpic'), t('setpicHint'), '']);
    const tw = DB().termWhoOf(CF.conf);
    if (c.status === 'open' && (adm() || (tw.initiator && DB().isIni(c)) || (tw.units || []).includes(me.unit))) acts.push(['cancel', t('cancelCase'), t('cancelHint'), 'danger']);
    if (!acts.length) return '';
    const people = Object.entries(CF.users).filter(([, u]) => u.active).map(([e, u]) => `<option value="${esc(e)}">${esc(u.name)}</option>`).join('');
    return `<section class="box"><h2>${esc(t('actions'))}</h2><div class="acts">${acts.map(([k, n, h, cls]) => `<button class="act ${cls}" type="button" data-side="${k}">${esc(n)}<div>${esc(h)}</div></button>`).join('')}</div>
      <div id="sideForm" class="sideform" hidden>
        <div class="row" data-sfor="reassign" hidden><label class="tg">${esc(t('reassignTo'))} <select id="rsTo">${people}</select></label></div>
        <div class="row" data-sfor="setpic" hidden><label class="tg">${esc(t('setpicTo'))} <select id="picTo">${DB().isItem(c) ? picOpts(c.pic) : ''}</select></label></div>
        <div class="row" data-sfor="cancel" hidden><label class="fl2"><span>${esc(t('termReason'))} <b class="req">*</b></span><select id="termReason" class="in"><option value="">${esc(t('rrPick'))}</option>${DB().termReasons(CF.conf).filter((o) => !o.off).map((o) => `<option value="${esc(o.k)}">${esc(L(o))}</option>`).join('')}</select></label></div>
        <textarea id="sideNote" rows="2" placeholder="${esc(t('reasonReq'))}"></textarea>
        <div class="row"><button class="btn sm" type="button" id="sideCancel">${esc(t('cancel'))}</button><span class="spacer"></span>
          ${acts.map(([k, n, , cls]) => `<button class="btn sm ${cls === 'danger' ? 'danger' : 'primary'}" type="button" data-a="${k}" data-sfor="${k}" hidden>${esc(t('confirmX', { x: n }))}</button>`).join('')}</div>
      </div><div id="aerr2" class="small err-text"></div></section>`;
  }
  const myAssigned = (c) => (c.assignees || []).concat(c.dlg || []).some((a) => a.email === me.email);
  function collectVals(main) {
    const vals = { case: {}, m: {} };
    $$('[name*="|"]', main).forEach((el) => {
      const [mid, g, k] = el.name.split('|');
      const box = mid === 'case' ? vals.case : (vals.m[mid] = vals.m[mid] || {});
      if (el.type === 'checkbox') { const o = (box[g] = box[g] || {}); if (!Array.isArray(o[k])) o[k] = []; if (el.checked) o[k].push(el.value); return; }   // 下拉複選
      (box[g] = box[g] || {})[k] = el.dataset.links !== undefined ? lkPack(el) : el.value;
    });
    return vals;
  }
  function bindCaseActions(main, c, step) {
    // 畫布版的按鈕：先存還沒存的欄位和追蹤更新，再按
    $$('[data-press]', main).forEach((b) => b.addEventListener('click', async () => {
      const bx = b.closest('[data-bx]'), bt = step.btns.find((x) => x.id === b.dataset.press), v = (k) => { const e = $(`[data-b=${k}]`, bx); return e ? e.value : ''; };
      if ((DB().endOf(c.snap, bt.to) || {}).out === 'cancel' && !confirm(t('cancelAsk', { id: c.id }))) return;
      const all = $$('[data-press], [data-a]', main), was = all.map((x) => x.disabled);
      all.forEach((x) => { x.disabled = true; }); $('#aerr', main).textContent = '';
      const sb = $('[data-shot]', bx), im = (sb && sb._shots) || [];
      try {
        if (im.some((x) => !x.f)) await DB().driveToken();     // 上傳授權會跳視窗，要在按下按鈕的當下
        if ($$('[name*="|"]', main).length) await api('c_save', { id: c.id, vals: collectVals(main) });
        const mo = main._mon && main._mon();
        if (mo && (mo.entries.length || mo.note)) { const r = await api('c_mon_save', { id: c.id, entries: mo.entries, note: mo.note }); if (r.autoClosed) { toast(t('advanced')); viewCase(c.id); return; } }
        const p = { id: c.id, act: 'press', btn: bt.id, note: v('note'), reason: v('pick'), outcome: v('pick'), links: $('[data-b=link]', bx) ? DB().linksOf(lkPack($('[data-b=link]', bx))) : [] };
        if (im.length) { await api('c_act', Object.assign({ check: true }, p)); p.shots = await DB().shotSend(c.id, im, shotDir(c)); }
        const r = await api('c_act', p);
        toast(r.advanced ? t('advanced') : t('submittedPart'));
        viewCase(c.id);
      } catch (e) { $('#aerr', main).textContent = e.message; all.forEach((x, i) => { x.disabled = was[i]; }); }
    }));
    $$('[data-a]', main).forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.a, note = ((b.closest('.sidecol') ? $('#sideNote', main) : b.closest('.ap.back') ? $('#retNote', main) : b.closest('.ap.other') ? $('#othNote', main) : $('#actNote', main)) || {}).value || '';
      const err = (m) => { const e = b.closest('.sidecol') ? $('#aerr2', main) : $('#aerr', main); if (e) e.textContent = m; else toast(m); };
      if (a === 'cancel' && !confirm(t('cancelAsk', { id: c.id }))) return;
      if (a === 'dispose' && !confirm(t('disposeAsk'))) return;
      $$('[data-a]', main).forEach((x) => { x.disabled = true; });
      try {
        const sb = a === 'resubmit' && $('[data-shot]', main), im = (sb && sb._shots) || [];
        if (im.some((x) => !x.f)) await DB().driveToken();
        const hasFields = $$('[name*="|"]', main).length > 0;
        // 會重新載入頁面的動作，先把已填的內容存成草稿，避免消失（12/16：申請延期、退回、要求更正）
        if (hasFields && ['save', 'submit', 'approve', 'resubmit', 'postpone', 'return', 'correction'].includes(a)) await api('c_save', { id: c.id, vals: collectVals(main) });
        if (a === 'save') { toast(t('saved')); viewCase(c.id); return; }
        const p = { id: c.id, act: a, note };
        if (a === 'resubmit' && $('#fixForm', main)) { p.patch = {}; $$('[data-fx]', main).forEach((el) => { p.patch[el.dataset.fx] = el.value; }); if ($('#fixTags', main)) p.patch.l2 = $('#fixForm', main).dataset.l2.split(',').filter(Boolean); }
        if (a === 'return') { p.to = $('#retTo', main).value; if ($('#retReason', main)) p.reason = $('#retReason', main).value; }
        if (a === 'close' && $('#res', main)) p.result = $('#res', main).value;
        if (a === 'extend') { p.date = $('#extDate', main).value; if ($('#extAdd', main)) p.addTimes = Number($('#extAdd', main).value) || 0; }
        if (a === 'reassign') p.to = $('#rsTo', main).value;
        if (a === 'setpic') p.to = $('#picTo', main).value;
        if (a === 'nofill') p.reason = $('#nfReason', main).value;
        if (a === 'cancel') { const tr = b.closest('.ap.other') ? $('#termReason2', main) : $('#termReason', main); if (tr) p.reason = tr.value; }
        if (['approve', 'submit'].includes(a) && $('#fwdOpt', main)) p.outcome = $('#fwdOpt', main).value;
        if (a === 'postpone') { p.days = $('#ppDays', main) ? Number($('#ppDays', main).value) || 0 : 0; p.reason = $('#ppReason', main).value; }
        if (im.length) { await api('c_act', Object.assign({ check: true }, p)); p.shots = await DB().shotSend(c.id, im, shotDir(c)); }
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
    if (!me.internal && !me.can.ann_edit) {
      // 專員：自己要確認的公告，未完成的排前面
      const rows = anns.map((a) => ({ a, st: myAnnState(a, d.mine) })).sort((x, y) => (x.st === 'done') - (y.st === 'done'));
      main.innerHTML = `<div class="pagehead"><div><h1>${esc(U('公告', 'Announcements'))}</h1><p class="lead">${esc(U('讀完並答對確認題，才算讀過。', 'An announcement counts as read once you answer its questions correctly.'))}</p></div></div>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(U('公告', 'Announcement'))}</th><th style="width:14%">${esc(U('性質', 'Type'))}</th><th style="width:12%">${esc(U('確認期限', 'Due'))}</th><th style="width:20%">${esc(U('狀態', 'Status'))}</th></tr></thead><tbody>
        ${rows.map(({ a, st }) => `<tr class="click" data-ann="${esc(a.id)}"><td><div class="ttl">${esc(annTitle(a, lang))}</div><div class="sub">${esc(a.id)} · v${esc(a.ver)}</div></td><td>${esc(natureName(a.nature))}</td><td>${esc(a.due || '—')}</td>
          <td><span class="pill ${st === 'done' ? 'done' : st === 'reack' || (a.due && st !== 'done' && new Date(a.due + 'T23:59:59') < new Date()) ? 'late' : 'mine'}">${esc(stName[st])}</span></td></tr>`).join('') || `<tr><td colspan="4" class="soft">${esc(U('目前沒有公告', 'No announcements'))}</td></tr>`}</tbody></table></div>`;
    } else {
      const stPill = (a) => (a.status === 'draft' ? `<span class="pill">${esc(U('草稿', 'Draft'))}</span>` : a.status === 'archived' ? `<span class="pill">${esc(U('已下架', 'Unpublished'))}</span>` : `<span class="pill done">${esc(U('已發布', 'Published'))}</span>${a.hasDraft ? ` <span class="pill warn">${esc(U('有未發布的修改', 'Unpublished edits'))}</span>` : ''}`);
      main.innerHTML = `<div class="pagehead"><div><h1>${esc(U('公告', 'Announcements'))}</h1><p class="lead">${esc(U('專員讀完並答對確認題才算讀過。點進公告可以看每個人的閱讀狀況。', 'An agent counts as read only after answering correctly. Open an announcement to see read status.'))}</p></div>${me.can.ann_edit ? `<a class="btn primary" href="#/ann-edit/new">${esc(U('新增公告', 'New announcement'))}</a>` : ''}</div>
        <div class="tbox"><table class="t"><thead><tr><th style="width:36%">${esc(U('公告', 'Announcement'))}</th><th style="width:12%">${esc(U('性質', 'Type'))}</th><th style="width:14%">L2</th><th style="width:10%">${esc(U('對象', 'Audience'))}</th><th style="width:10%">${esc(U('確認期限', 'Due'))}</th><th>${esc(U('狀態', 'Status'))}</th></tr></thead><tbody>
        ${anns.map((a) => `<tr class="click" data-ann="${esc(a.id)}"><td><div class="ttl">${esc(annTitle(a, lang))}</div><div class="sub">${esc(a.id)}${a.ver ? ' · v' + esc(a.ver) : ''} · ${esc(uName(a.publisher))}</div></td><td>${esc(natureName(a.nature))}</td><td>${(a.l2 || []).map(esc).join('、') || '—'}</td>
          <td>${a.targets.length ? esc(U(`${a.targets.length} 人`, `${a.targets.length} people`)) : '—'}</td><td>${esc(a.due || '—')}</td><td>${stPill(a)}</td></tr>`).join('') || `<tr><td colspan="6" class="soft">${esc(U('還沒有公告', 'No announcements yet'))}</td></tr>`}</tbody></table></div>`;
    }
    $$('[data-ann]', main).forEach((tr) => tr.addEventListener('click', () => { const a = anns.find((x) => x.id === tr.dataset.ann); if (a.status === 'draft' && !me.can.ann_edit) { toast(U('這是草稿，還沒發布', 'This draft is not published yet')); return; } location.hash = (a.status === 'draft' ? '#/ann-edit/' : '#/ann/') + a.id; }));
  }

  // 選項順序隨機（同一個人看同一題順序固定，重新整理也一樣）
  function shuffleIdx(n, seed) { const idx = [...Array(n).keys()]; let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0; for (let i = n - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx; }

  async function viewAnn(id, opt) {
    const main = shell('ann', spinBox());
    let d; try { await needPurify(); d = await api('a_get', { id }); } catch (e) { showError(e, main); return; }
    const a = d.a;
    if (!a.cur) { if (me.can.ann_edit) location.hash = '#/ann-edit/' + id; else showError(U('這是草稿，還沒發布', 'This draft is not published yet'), main); return; }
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
        <span class="spacer"></span>${me.can.ann_edit ? `<a class="btn sm" href="#/ann-edit/${esc(a.id)}">${esc(U('修改（建立新版本）', 'Edit (new version)'))}</a>${a.status === 'published' ? `<button class="btn sm ghost danger" type="button" id="unpub">${esc(U('下架', 'Unpublish'))}</button>` : ''}` : ''}</div>` : '';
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
    const groups = Object.entries(CF.conf.seatalkGroups || {}).filter(([, g]) => DB().ntVia(g) === 'hook');     // 公告只用系統帳號發
    box.innerHTML = `<div class="stats4">${tile(U('已通過', 'PASSED'), passed.length)}${tile(U('打開了但未通過', 'OPENED, NOT PASSED'), opened.length)}${tile(U('還沒打開', 'NOT OPENED'), none.length)}${tile(U('第一次就答對', 'FIRST-TRY CORRECT'), ftRate)}</div>
      <div class="cols" style="margin-top:20px"><div class="maincol">
        <section class="box"><h2>${esc(U('每一題', 'By question'))}</h2><div class="tbox"><table class="t" style="min-width:0"><thead><tr><th>${esc(U('題目', 'Question'))}</th><th style="width:16%">${esc(U('第一次答對', 'First-try correct'))}</th><th style="width:30%">${esc(U('最常選的錯誤選項', 'Most picked wrong'))}</th></tr></thead><tbody>${byQ}</tbody></table></div>
          <p class="note2">${esc(U('第一次答對率低，通常代表內文寫得不清楚或觀念比較難。', 'A low first-try rate points to unclear wording or a hard concept.'))}</p></section>
        <section class="box"><h2>${esc(U('還沒通過，依 TL 分組', 'Not yet passed, by team lead'))}</h2>
          ${Object.entries(byTl).map(([tl, es]) => `<div class="tlrow"><b>${esc(uName(tl) || U('（沒有主管）', '(no supervisor)'))}</b> · ${es.map((e) => `${esc(uName(e))}（${esc(R[e] && R[e].firstOpenAt ? U(`已打開，${(R[e].attempts || []).filter((x) => x.major === a.major).length} 次作答`, `opened, ${(R[e].attempts || []).filter((x) => x.major === a.major).length} attempts`) : U('沒打開', 'not opened'))}）`).join('、')}</div>`).join('') || `<div class="soft small">${esc(U('全部都通過了', 'Everyone has passed'))}</div>`}</section></div>
        <aside class="sidecol"><section class="box"><h2>${esc(U('發 SeaTalk 提醒', 'Send SeaTalk reminder'))}</h2>
          ${groups.map(([k, g]) => `<label class="ck"><input type="checkbox" data-rg="${esc(k)}"> ${esc(L(g))}</label>`).join('') || `<div class="soft small">${esc(U('設定頁還沒有通知方式是「系統帳號」的群組', 'No webhook groups in Settings'))}</div>`}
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
          <div class="aurow">${Object.entries(cf.seatalkGroups || {}).filter(([, g]) => DB().ntVia(g) === 'hook').map(([k, g]) => `<label class="ck"><input type="checkbox" data-sg="${esc(k)}"> ${esc(L(g))}</label>`).join('') || `<span class="soft">${esc(U('設定頁還沒有通知方式是「系統帳號」的群組', 'No webhook groups in Settings'))}</span>`}</div>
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
    const opts = ['initiator', 'initiator_sup', 'member', 'member_tl', 'pic'].map((r) => [r, t('rule_' + r)])
      .concat(Object.entries(CF.conf.units).map(([k, u]) => ['unit:' + k, `${t('unit')}${COL()}${L(u)}`]));
    return (allowEmpty ? `<option value="">${esc(t('none'))}</option>` : '') + opts.map(([v, n]) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
  function viewConfig() {
    const main = shell('config', `<div class="pagehead"><div><h1>${esc(t('navConfig'))}</h1><p class="lead">${esc(me.isAdmin ? t('cfgLeadAdmin') : t('cfgLead'))}</p></div>
        <div class="row">${DB().preview ? `<label class="btn" style="display:inline-flex;align-items:center">${esc(t('cfgImport'))}<input type="file" id="cfgImp" accept=".json,application/json" hidden></label><button class="btn" id="reset" type="button">${esc(t('previewReset'))}</button>`
          : me.isAdmin ? `<button class="btn" id="cfgExp" type="button" title="${esc(t('cfgExportHint'))}">${esc(t('cfgExport'))}</button>` : ''}</div></div>
      <div class="utabs" id="ctabs">${['routes', 'fields', 'tags', 'units', 'users', 'groups', 'labels', 'dict', 'calendar', 'sop'].map((k) => `<button type="button" data-ct="${k}" class="${cfgTab === k ? 'on' : ''}">${esc(t('ct_' + k))}</button>`).join('')}</div>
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
    else if (cfgTab === 'dict') cfgDict(body);
    else if (cfgTab === 'calendar') cfgCalendar(body);
    else if (cfgTab === 'sop') cfgSop(body);
    else cfgUsers(body);
  }
  async function reloadCfg() { CF = await api('cfg'); }
  // ───────── 翻譯字典（12/31）：自動翻譯時固定的翻法 ─────────
  function cfgDict(body) {
    const rows = DB().dictOf(CF.conf).map((x) => Object.assign({}, x)), ro = me.isAdmin ? '' : 'disabled';
    body.innerHTML = `<p class="note2">${esc(U('填寫的內容送出後會自動翻成另一種語言，字典裡的詞用固定的翻法。改了之後，只影響之後送出的內容；已經翻好的不會變。', 'Text people write is translated after it is submitted. Terms listed here always use the wording below. Changes apply to text submitted afterwards only.'))}</p>
      <div class="row" style="margin-bottom:10px"><input class="in" type="search" id="dq" style="max-width:260px" placeholder="${esc(U('搜尋中文或英文', 'Search'))}" aria-label="${esc(U('搜尋', 'Search'))}">${me.isAdmin ? `<button class="btn" type="button" id="dAdd">${esc(U('新增一列', 'Add a row'))}</button>` : ''}<span class="sub" id="dCnt" style="margin:0"></span></div>
      <div class="tbox"><table class="t dict" style="min-width:820px"><thead><tr><th style="width:140px">${esc(U('類型', 'Type'))}</th><th>中文</th><th>${esc(U('中文其他寫法', 'Other Chinese forms'))}</th><th>English</th><th>${esc(U('英文其他寫法', 'Other English forms'))}</th>${me.isAdmin ? '<th style="width:70px"></th>' : ''}</tr></thead><tbody></tbody></table></div>
      <div class="sub">${esc(U('適合放名詞。常用動詞（例如判斷、結案）不要放，硬換會讓句子不通順。其他寫法用「、」分開。', 'Best for nouns. Avoid common verbs, because a fixed replacement can break the sentence. Separate other forms with "、" or a comma.'))}</div>
      ${me.isAdmin ? `<div class="row" style="margin-top:10px"><span id="dErr2" class="small err-text" role="alert"></span><span class="spacer"></span><button class="btn primary" type="button" id="dSave">${esc(t('save'))}</button></div>` : ''}`;
    const tb = $('tbody', body), cell = (i, k, r) => `<td><input class="in" data-i="${i}" data-k="${k}" value="${esc(r[k])}" aria-label="${k}" ${ro || (r.keep && /2$/.test(k) ? 'disabled' : '')}></td>`;
    const draw = () => {
      const q = $('#dq', body).value.trim().toLowerCase(), l = rows.map((r, i) => [r, i]).filter(([r]) => !q || [r.zh, r.en, r.zh2, r.en2].join(' ').toLowerCase().includes(q));
      $('#dCnt', body).textContent = U(`${l.length} 個詞`, `${l.length} terms`);
      tb.innerHTML = l.map(([r, i]) => `<tr><td><select class="in" data-i="${i}" data-k="keep" ${ro}><option value="">${esc(U('固定翻法', 'Fixed wording'))}</option><option value="1" ${r.keep ? 'selected' : ''}>${esc(U('不要翻', 'Do not translate'))}</option></select></td>${['zh', 'zh2', 'en', 'en2'].map((k) => cell(i, k, r)).join('')}${me.isAdmin ? `<td><button class="btn sm ghost danger" type="button" data-dd="${i}">${esc(t('remove'))}</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="6" class="soft">${esc(U('找不到符合的詞', 'No match'))}</td></tr>`;
      $$('[data-k]', tb).forEach((x) => { x.onchange = () => { rows[x.dataset.i][x.dataset.k] = x.dataset.k === 'keep' ? !!x.value : x.value; if (x.dataset.k === 'keep') draw(); }; });
      $$('[data-dd]', tb).forEach((x) => { x.onclick = () => { rows.splice(Number(x.dataset.dd), 1); draw(); }; });
    };
    $('#dq', body).oninput = draw; draw();
    if (!me.isAdmin) return;
    $('#dAdd', body).onclick = () => { rows.unshift({ keep: false, zh: '', en: '', zh2: '', en2: '' }); $('#dq', body).value = ''; draw(); $('input', tb).focus(); };
    $('#dSave', body).onclick = async () => {
      const b = $('#dSave', body); b.disabled = true; $('#dErr2', body).textContent = '';
      try { await api('cfg_dict_save', { rows }); await reloadCfg(); toast(t('saved')); cfgDict(body); } catch (e) { $('#dErr2', body).textContent = half2(e.message); b.disabled = false; }
    };
  }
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

  // ───────── 路徑設定（12/22 畫布版）：畫面在 canvas.js，這裡只列路徑、開畫布、刪除、加範本 ─────────
  /** 觀察項目的編輯卡片（畫布的「觀察項目」頁用） */
  function monItemsHtml(r) {
    const mItems = r.monitorItems || [];
    const typeOpts = (sel) => Object.entries(MT()).map(([k, x]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(L(x))}</option>`).join('');
    const monStepR = (r.steps || []).find((s) => s.action === 'monitor');
    const periodRow = `<div class="micard"><div class="mirow"><span class="lab">${esc(t('periodL'))}</span><span class="sent">${esc(t('p_def', { n: (monStepR || {}).due || 0 }))}</span></div>
          <div class="mirow"><span class="lab">${esc(t('r_adj'))}</span><span class="sent">${esc(t('p_adj'))} <input class="in num" type="number" id="pdMin" value="${r.monDaysMin ?? ''}" placeholder="${esc(t('lowest'))}"> ${esc(t('to'))} <input class="in num" type="number" id="pdMax" value="${r.monDaysMax ?? ''}" placeholder="${esc(t('highest'))}"> ${esc(t('dayUnit'))} <span class="soft">${esc(t('r_blankFixed'))}</span></span></div></div>`;
    // 編輯：每個觀察項目一張卡片，條件寫成一句話（12/13 改版，原本表格太擠看不懂）
    const nIn = (k, v, ph) => `<input class="in num" type="number" data-k="${k}" value="${v ?? ''}" placeholder="${esc(ph || '')}">`;
    const dirSel = (it) => `<select class="in dir" data-k="dir"><option value="ge" ${it.dir !== 'le' ? 'selected' : ''}>${esc(t('opGe'))}</option><option value="le" ${it.dir === 'le' ? 'selected' : ''}>${esc(t('opLe'))}</option></select>`;
    const ruleLine = (it) => {
      const u = L(MT()[it.type].unit);
      if (it.type === 'caselog') return `${esc(t('r_case1'))} ${nIn('target', it.target)} ${esc(u)}<span class="gap"></span>${U('登記內容', 'Record')} <select class="in" data-k="rec" style="width:auto"><option value="">${esc(U('RID＋正確或 WJ', 'RID + correct or WJ'))}</option><option value="rid" ${it.rec === 'rid' ? 'selected' : ''}>${esc(U('只登記 RID（留下看過的紀錄）', 'RID only (proof of review)'))}</option></select>`;
      if (it.type === 'wjcount') return `${U('追蹤期間，QA 評為 WJ 最多', 'At most')} ${nIn('target', it.target)} ${U('次', 'WJ from QA in the period')}`;
      if (it.type === 'score') return `${esc(t('r_score'))} ≥ ${nIn('target', it.target)} %，${esc(t('xScore'))} ${nIn('extra', it.times || 1)} ${esc(t('r_times'))}
        <span class="gap"></span>${esc(t('judgeL'))} <select class="in" data-k="judge" style="width:auto">${['count', 'each', 'avg'].map((j) => `<option value="${j}" ${(it.judge || 'count') === j ? 'selected' : ''}>${esc(t('judge_' + j))}</option>`).join('')}</select>
        ${it.judge === 'avg' ? `${esc(t('judgeN'))} ${nIn('n', it.n || 3)} ${esc(t('judgeNU'))}` : ''}
        <label class="ck" style="margin-left:12px"><input type="checkbox" data-k="auto" ${it.auto ? 'checked' : ''}> ${esc(t('autoL'))}</label>`;
      if (it.type === 'report') return `${esc(t('r_report'))} ${nIn('target', it.target)} ${esc(u)}`;
      if (it.type === 'evidence') return `${esc(t('r_evidence'))}<label class="ck" style="margin-left:12px"><input type="checkbox" data-k="evreq" ${it.evidenceReq !== false ? 'checked' : ''}> ${esc(t('r_evLink'))}</label><div class="row" style="margin-top:8px">${linkSet(it)}</div>`;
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
    // 什麼時候要填：一直要填，或前面某個項目達標／沒達標時
    const depRow = (it, i) => {
      const dp = DB().depOf(it, mItems), cur = dp ? `${dp.item}|${dp.when}` : '', prev = mItems.slice(0, i), nm = (y) => y.name.zh || `項目 ${mItems.indexOf(y) + 1}`;
      if (!DB().DEP_TYPES.includes(it.type) || (!prev.length && !dp)) return '';
      const os = prev.flatMap((y) => ['ok'].concat(DB().depOf(y, mItems) ? [] : ['miss']).map((w) => [`${y.id}|${w}`, `${DB().depWord({ dep: { when: w }, up: { it: { type: y.type, name: { zh: nm(y) } } } }).zh}時才要填`]));
      if (cur && !os.some(([v]) => v === cur)) os.push([cur, '原本依賴的項目不在前面，請重選']);
      return `<div class="mirow"><span class="lab">什麼時候要填</span><select class="in" data-k="dep" style="width:auto;max-width:100%"><option value="">一直要填</option>${os.map(([v, n]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${dp ? `<span class="sent">有結果後 ${nIn('depDays', dp.days ?? 2)} 天內補完</span>` : ''}</div>`;
    };
    // 沒達標時要不要等其他項目；WJ 次數另外選什麼時候才算（12/30）
    const missRow = (it) => {
      const no1 = (r.steps || []).findIndex((s) => s.action === 'create') + 1, ss = (r.steps || []).map((s, i) => ({ no: i + 1, id: s.id || i + 1, n: L(s.name) })).filter((s) => s.no !== no1);
      return `<div class="mirow"><span class="lab">${esc(U('沒達標時', 'If missed'))}</span><select class="in" data-k="stop" style="width:auto;max-width:100%"><option value="">${esc(U('等其他項目都填完才往下', 'Wait until the other items are filled'))}</option><option value="1" ${it.stop ? 'selected' : ''}>${esc(U('直接往下，不等其他項目', 'Move on without the other items'))}</option></select>${it.stop ? `<span class="sub" style="margin:0">${esc(U('要自動往下，追蹤站的送出按鈕要勾「系統自動按」', 'To move on automatically, tick auto-press on the submit button'))}</span>` : ''}</div>`
        + (it.type === 'wjcount' ? `<div class="mirow"><span class="lab">${esc(U('新的 WJ 何時算', 'Count a new WJ'))}</span><select class="in" data-k="sure" style="width:auto;max-width:100%"><option value="">${esc(U('QA 評完就算', 'As soon as QA scores it'))}</option>${ss.map((s) => `<option value="${s.id}" ${String(it.sure) === String(s.id) ? 'selected' : ''}>${esc(U(`等平反確定：新的單走到第 ${s.no} 站「${s.n}」才算`, `After appeal: when its own case reaches step ${s.no} "${s.n}"`))}</option>`).join('')}${it.sure && !ss.some((s) => String(s.id) === String(it.sure)) ? `<option value="${esc(it.sure)}" selected>${esc(U('原本選的站不在了，請重選', 'The step was removed; choose again'))}</option>` : ''}</select></div>` : '');
    };
    const miCards = mItems.map((it, i) => `<div class="micard" data-mi2="${i}"><input type="hidden" data-k="id" value="${esc(it.id)}">
        <div class="mihead"><b>${esc(t('itemN', { n: i + 1 }))}</b><input class="in" data-k="zh" value="${esc(it.name.zh)}" placeholder="${esc(t('nameZh'))}"><input class="in" data-k="en" value="${esc(it.name.en)}" placeholder="${esc(t('nameEn'))}">
          <label class="ck" title="${esc(t('mustHint'))}"><input type="checkbox" data-k="req" ${it.required !== false ? 'checked' : ''}> ${esc(t('mustWatch'))}</label><button class="btn sm ghost" type="button" data-mmv="-1" ${i ? '' : 'disabled'}>${esc(t('moveUp'))}</button><button class="btn sm ghost" type="button" data-mmv="1" ${i < mItems.length - 1 ? '' : 'disabled'}>${esc(t('moveDown'))}</button><button class="btn sm ghost danger" type="button" data-mdel>${esc(t('remove'))}</button></div>
        <div class="mirow"><span class="lab">${esc(t('itemType'))}</span><select class="in" data-k="type" style="width:auto">${typeOpts(it.type)}</select><span class="sub" style="margin:0">${esc(t('th_' + it.type))}</span></div>
        <div class="mirow"><span class="lab">${esc(t('r_rule'))}</span><span class="sent">${ruleLine(it)}</span></div>
        ${depRow(it, i)}${missRow(it)}
        <div class="mirow"><span class="lab">${esc(t('r_adj'))}</span><span class="sent">${adjLine(it)}</span></div></div>`).join('');
    return `${periodRow}${miCards || `<div class="soft small">${esc(t('noItems'))}</div>`}
      <div class="row"><button class="btn sm" type="button" id="addItem">${esc(t('addItem'))}</button></div>
      <div class="explain"><div>${esc(t('typeGuide'))}</div><div>${esc(t('adjExplain2'))}</div></div>`;
  }
  /** 把卡片上的值收回路徑 */
  function readMonItems(body, r) {
    if ($('#pdMin', body)) { r.monDaysMin = $('#pdMin', body).value; r.monDaysMax = $('#pdMax', body).value; }
    r.monitorItems = $$('[data-mi2]', body).map((tr) => {
      const g = (k) => $(`[data-k=${k}]`, tr); const type = g('type').value;
      const x = { id: g('id').value.trim(), type, evidenceReq: g('evreq') ? g('evreq').checked : undefined, name: { zh: g('zh').value, en: g('en').value }, target: g('target') ? Number(g('target').value) || 0 : 1, dir: g('dir') ? g('dir').value : 'ge', min: !g('min') || g('min').value === '' ? null : Number(g('min').value), max: !g('max') || g('max').value === '' ? null : Number(g('max').value), required: g('req').checked };
      if (type === 'evidence' && g('many')) Object.assign(x, linkSetRead(g));
      if (g('dep') && g('dep').value) { const [item, when] = g('dep').value.split('|'); x.dep = { item, when, days: g('depDays') && g('depDays').value !== '' ? Number(g('depDays').value) : 2 }; }
      if (type === 'caselog' && g('rec') && g('rec').value === 'rid') x.rec = 'rid';
      if (type === 'wjcount') x.auto = true;
      if (g('stop') && g('stop').value) x.stop = true;
      if (type === 'wjcount' && g('sure') && g('sure').value) x.sure = g('sure').value;
      if (type === 'daily') x.minDays = g('extra') ? Number(g('extra').value) || 1 : 1;
      if (type === 'rate') x.minSample = g('extra') ? Number(g('extra').value) || 0 : 0;
      if (type === 'score') { x.times = g('extra') ? Number(g('extra').value) || 1 : 1; x.judge = g('judge') ? g('judge').value : 'count'; if (g('n')) x.n = Number(g('n').value) || 3; else if (x.judge === 'avg') x.n = 3; x.auto = !!(g('auto') && g('auto').checked); }
      if (g('exMin')) { x.extraMin = g('exMin').value === '' ? null : Number(g('exMin').value); x.extraMax = g('exMax').value === '' ? null : Number(g('exMax').value); }
      return x;
    });
  }
  const inLang = (l, fn) => { const o = lang; lang = l; try { return fn(); } finally { lang = o; } };
  const withFields = (fields, opts, fn) => { const a = CF.fields, b = CF.opts, s = vSnap; const u = vUp, so = shotOk; shotOk = true; CF.fields = fields; CF.opts = opts; vSnap = null; vUp = { id: '', dir: { case: { folder: 'PREVIEW' } } }; try { return fn(); } finally { CF.fields = a; CF.opts = b; vSnap = s; vUp = u; shotOk = so; } };
  /** 畫布要用的工具 */
  const cvCtx = (key, route, x) => Object.assign({ DB, CF, api, esc, U, lang, key, route, inLang, withFields, btnBox, groupBlock, monItemsHtml, readMonItems }, x || {});
  function cfgRoutes(body) {
    const cf = CF.conf, keys = Object.keys(cf.routes);
    if (!cfgRoute || !cf.routes[cfgRoute]) cfgRoute = keys[0] || '';
    const r = cf.routes[cfgRoute], typeName = (x) => L(cf.caseTypes[x.type] && cf.caseTypes[x.type].name), full = (x) => `${typeName(x)} · ${L(x.name)}`;
    body.innerHTML = `<section class="box" id="typesBox">${typesHtml(null)}</section>
      <div class="rpills"><span class="sub" style="margin:0">${esc(t('typeRoute'))}</span>${keys.map((k) => { const x = cf.routes[k]; return `<button type="button" class="rpill ${k === cfgRoute ? 'on' : ''}" data-rk="${esc(k)}">${esc(full(x))} · v${x.version}${x.active ? '' : ` · ${esc(t('inactive'))}`}</button>`; }).join('')}</div>
      ${me.isAdmin ? `<div class="row"><span id="tplBox" class="row"></span><span class="spacer"></span>${r ? `<button class="btn danger" type="button" id="rDel">${esc(t('delRoute'))}</button>` : ''}<button class="btn" type="button" id="rNew">${esc(U('新增路徑', 'New route'))}</button>${r ? `<button class="btn primary" type="button" id="rEdit">${esc(U('打開畫布編輯', 'Open canvas editor'))}</button>` : ''}</div>` : ''}
      ${r ? '<div id="flowView"></div>' : `<div class="empty-state">${esc(U('還沒有路徑', 'No routes yet'))}</div>`}
      ${r ? `<section class="box" id="rPerm"></section>` : ''}
      <div id="newBox"></div>`;
    if (r) permUI($('#rPerm', body), [permRoute(cfgRoute)], () => cfgRoutes(body), U('案件權限', 'Case access'));
    bindTypes($('#typesBox', body), () => cfgRoutes(body));
    if (r) window.RRACT_CANVAS.view($('#flowView', body), cvCtx(cfgRoute, r));
    $$('[data-rk]', body).forEach((b) => b.addEventListener('click', () => { cfgRoute = b.dataset.rk; cfgRoutes(body); }));
    if (!me.isAdmin) return;
    const saved = async (res) => { await reloadCfg(); cfgRoute = res.key; toast(t('savedV', { v: res.version })); cfgRoutes(body); };
    if (r) $('#rEdit', body).onclick = () => window.RRACT_CANVAS.edit(cvCtx(cfgRoute, r, { onSaved: saved }));
    if (r) $('#rDel', body).onclick = async () => {
      if (!confirm(t('delRouteAsk', { n: full(r) }))) return;
      try { await api('cfg_route_delete', { key: cfgRoute }); await reloadCfg(); cfgRoute = ''; toast(t('delRouteDone')); cfgRoutes(body); }
      catch (e) { toast(e.message); }
    };
    // 新路徑：取名、選類型、從空白或現有路徑開始，接著進畫布
    $('#rNew', body).onclick = () => {
      $('#newBox', body).innerHTML = `<section class="box"><h2>${esc(U('新增路徑', 'New route'))}</h2><div class="fgrid">
          <label>${esc(t('routeName'))}（中文）<input class="in" id="nZh" placeholder="${esc(U('例如：WJ 複訓追蹤', 'e.g. WJ 複訓追蹤'))}"></label><label>${esc(t('routeName'))}（English）<input class="in" id="nEn" placeholder="e.g. WJ retraining"></label>
          <label>${esc(t('type'))}<select class="in" id="nType">${Object.entries(cf.caseTypes).map(([k, x]) => `<option value="${esc(k)}" ${r && r.type === k ? 'selected' : ''}>${esc(L(x.name))}</option>`).join('')}</select></label>
          <label>${esc(U('從哪裡開始', 'Start from'))}<select class="in" id="nSrc"><option value="">${esc(U('空白：只有「建立」一站', 'Blank: only the Create step'))}</option>${keys.map((k) => `<option value="${esc(k)}">${esc(U('複製：', 'Copy: ') + full(cf.routes[k]))}</option>`).join('')}</select></label></div>
        <div class="sub" style="margin:0">${esc(U('從空白開始的路徑，案件權限預設只有管理員；複製來的會帶原本那條的名單。', 'A blank route starts with admins only; a copy keeps the lists of the original route.'))}</div>
        <div class="row"><span id="nErr" class="small err-text"></span><span class="spacer"></span><button class="btn" type="button" id="nNo">${esc(t('cancel'))}</button><button class="btn primary" type="button" id="nGo">${esc(U('開始畫', 'Start drawing'))}</button></div></section>`;
      $('#nZh', body).focus();
      $('#nNo', body).onclick = () => { $('#newBox', body).innerHTML = ''; };
      $('#nSrc', body).onchange = () => { const k = $('#nSrc', body).value; if (k) $('#nType', body).value = cf.routes[k].type; };
      $('#nGo', body).onclick = () => {
        const zh = $('#nZh', body).value.trim(), en = $('#nEn', body).value.trim(), type = $('#nType', body).value, src = $('#nSrc', body).value;
        if (!zh || !en) { $('#nErr', body).textContent = U('請填中英文名稱', 'Enter both names'); return; }
        const base = src ? JSON.parse(JSON.stringify(cf.routes[src])) : { monitorItems: [], ends: [], disputeDecider: '', appealArbiter: '', correctionOwner: '', noDispute: true,
          steps: [{ no: 1, name: { zh: '建立', en: 'Create' }, action: 'create', assignee: 'initiator', groups: [], due: 0, sod: '', postpone: null, noFill: [], btns: [{ id: 'b1_1', kind: 'fwd', label: { zh: '送出', en: 'Submit' }, to: '' }] }] };
        const key = `${type.slice(0, 18)}_${Date.now().toString(36).slice(-5)}`.toUpperCase();
        window.RRACT_CANVAS.edit(cvCtx(key, Object.assign(base, { type, name: { zh, en }, version: 1, active: true }), { isNew: true, from: src, onSaved: saved }));
      };
    };
    // 範本路徑（12/15）：正式設定還沒有的示範路徑，一鍵加入
    api('cfg_templates').then((list) => {
      if (!list.length || !$('#tplBox', body)) return;
      $('#tplBox', body).innerHTML = `<select class="in" id="tplSel" style="width:auto">${list.map((x) => `<option value="${esc(x.key)}">${esc(L(x.typeName))} · ${esc(L(x.name))}</option>`).join('')}</select><button class="btn" type="button" id="tplAdd">${esc(t('tplAdd'))}</button>`;
      $('#tplAdd', body).onclick = async () => {
        $('#tplAdd', body).disabled = true;
        try { const r2 = await api('cfg_seed_template', { key: $('#tplSel', body).value }); await reloadCfg(); cfgRoute = r2.key; toast(t('tplDone')); cfgRoutes(body); }
        catch (e) { toast(e.message); $('#tplAdd', body).disabled = false; }
      };
    }).catch(() => {});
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
          <td><select class="in" data-tk="kind"><option value="error" ${!['perf', 'item'].includes(x.kind) ? 'selected' : ''}>${esc(t('kind_error'))}</option><option value="perf" ${x.kind === 'perf' ? 'selected' : ''}>${esc(t('kind_perf'))}</option><option value="item" ${x.kind === 'item' ? 'selected' : ''}>${esc(t('kind_item'))}</option></select></td>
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
  /** SOP 回報（12/24）：RR Helper 側邊欄用的選項、PIC 組合表、開放的簡報、截圖資料夾 */
  function cfgSop(body, st) {
    const cf = CF.conf, items = Object.entries(cf.caseTypes).filter(([, x]) => x.kind === 'item'), ro = me.isAdmin ? '' : 'disabled';
    if (!st) { const s = JSON.parse(JSON.stringify(cf.sop || {})); st = { at: 0, s: Object.assign({ type: (items[0] || [''])[0], folder: '', decks: [], types: [], prios: [], sheets: [{ name: 'SOP', combos: [] }] }, s) }; }
    const s = st.s, sh = s.sheets[st.at] || s.sheets[0], again = () => cfgSop(body, st);
    const ppl = Object.entries(CF.users).filter(([, u]) => u.active && u.role !== 'agent').sort((a, b) => a[1].name.localeCompare(b[1].name));
    const who = (v) => `<option value="">—</option>${ppl.map(([e, u]) => `<option value="${esc(e)}" ${e === v ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}${v && !ppl.some(([e]) => e === v) ? `<option value="${esc(v)}" selected>${esc(v)}（${esc(U('沒有帳號', 'no account'))}）</option>` : ''}`;
    const bad = new Set(s.sheets.flatMap((x) => x.combos.flatMap((c) => [c.pic, c.pic2])).filter((e) => e && !ppl.some(([y]) => y === e)));
    const area = (k, v, ph, n) => `<textarea class="in" rows="${n}" data-sa="${k}" placeholder="${esc(ph)}" ${ro}>${esc(v)}</textarea>`;
    body.innerHTML = `<p class="note2">${esc(U('RR Helper 在 Google 簡報旁邊的「SOP 問題回報」用這裡的設定：選什麼、給哪位 PIC、哪些簡報可以回報。', 'Settings for the SOP report side panel in RR Helper.'))}</p>
      ${bad.size ? `<div class="banner warn">${esc(U('這些 PIC 還沒有 RRACT 帳號，選到他們的組合會送不出去：', 'These PICs have no RRACT account yet: ') + [...bad].join('、'))}</div>` : ''}
      <section class="box"><h2>${esc(U('基本', 'General'))}</h2><div class="g2"><label class="fl">${esc(U('開單用的案件類型', 'Case type'))}<select class="in" data-sa="type" ${ro}>${items.map(([k, x]) => `<option value="${esc(k)}" ${k === s.type ? 'selected' : ''}>${esc(L(x.name))}</option>`).join('')}</select></label>
          <label class="fl">${esc(U('截圖資料夾（回報的人要有編輯權限）', 'Screenshot folder (reporters need edit access)'))}<input class="in" data-sa="folder" value="${esc(s.folder ? 'https://drive.google.com/drive/folders/' + s.folder.replace(/^.*\/folders\//, '') : '')}" placeholder="https://drive.google.com/drive/folders/…" ${ro}></label></div>
        <label class="fl">${esc(U('開放回報的簡報：一行一份，網址後面空一格寫名稱；全部空白＝不限制', 'Decks open for reports: one per line, link then name; blank = any deck'))}${area('decks', s.decks.map((d) => `${/^http/.test(d.id) ? d.id : 'https://docs.google.com/presentation/d/' + d.id} ${d.name || ''}`.trim()).join('\n'), 'https://docs.google.com/presentation/d/…  名稱', 4)}</label>
        <div class="g2"><label class="fl">${esc(U('問題類型：一行一個', 'Issue types: one per line'))}${area('types', s.types.join('\n'), '', 6)}</label><label class="fl">${esc(U('優先度：一行一個，開頭寫 P1、P2、P3', 'Priority: one per line, starting with P1, P2, P3'))}${area('prios', s.prios.join('\n'), '', 6)}</label></div></section>
      <section class="box"><div class="row"><h2>${esc(U('PIC 組合表', 'PIC table'))}</h2><span class="spacer"></span>${ro ? '' : `<label class="btn sm" style="display:inline-flex;align-items:center">${esc(U('匯入檔案', 'Import file'))}<input type="file" id="soImp" accept=".json,application/json" hidden></label>`}</div>
        <div class="utabs">${s.sheets.map((x, i) => `<button type="button" data-so="${i}" class="${x === sh ? 'on' : ''}">${esc(x.name || '—')}（${x.combos.length}）</button>`).join('')}${ro ? '' : `<button type="button" data-soadd>＋ ${esc(U('問題表', 'Table'))}</button>`}</div>
        <div class="row"><label class="fl" style="width:420px;max-width:100%">${esc(U('問題表名稱', 'Table name'))}<input class="in" style="flex:none" data-sn value="${esc(sh.name)}" ${ro}></label>${ro || s.sheets.length < 2 ? '' : `<button class="btn sm ghost danger" type="button" data-sodel>${esc(U('刪除這張問題表', 'Delete this table'))}</button>`}</div>
        <p class="note2">${esc(U('範圍、類型空白＝都適用。同時符合好幾列時，填得越完整的越優先。副 PIC 可以代為處理，期限和責任算主 PIC 的。', 'Blank scope or type means any. The most specific row wins. The second PIC can act on the case; the main PIC stays responsible.'))}</p>
        <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:20%">${esc(U('問題流程', 'Flow'))}</th><th style="width:26%">${esc(U('修改範圍', 'Scope'))}</th><th style="width:16%">${esc(U('問題類型', 'Type'))}</th><th style="width:15%">PIC</th><th style="width:15%">${esc(t('pic2'))}</th><th style="width:8%"></th></tr></thead><tbody>
          ${sh.combos.map((c, i) => `<tr data-sr="${i}"><td><input class="in" data-sc="flow" value="${esc(c.flow)}" ${ro}></td><td><input class="in" data-sc="scope" value="${esc(c.scope)}" ${ro}></td><td><select class="in" data-sc="type" ${ro}><option value="">${esc(U('全部', 'Any'))}</option>${uniq(s.types.concat(c.type || [])).map((x) => `<option ${x === c.type ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></td>
            <td><select class="in" data-sc="pic" ${ro}>${who(c.pic)}</select></td><td><select class="in" data-sc="pic2" ${ro}>${who(c.pic2)}</select></td><td>${ro ? '' : `<button class="btn sm ghost danger" type="button" data-sx>${esc(t('remove'))}</button>`}</td></tr>`).join('')}</tbody></table></div>
        ${ro ? '' : `<div class="row"><button class="btn sm" type="button" data-srow>${esc(U('新增一列', 'Add row'))}</button></div>`}</section>
      ${ro ? '' : `<section class="box"><h2>${esc(U('AI 摘要（選填）', 'AI summary (optional)'))}</h2><p class="note2">${esc(U('Smart 的連線資料。留空＝不更改；從來沒填過就不產生摘要。TW 同仁的瀏覽器會用到這組金鑰，BPO 讀不到。', 'Smart connection. Leave blank to keep the current one.'))}</p>
        <div class="g3"><label class="fl">Deployment hash ID<input class="in" id="smH" autocomplete="off"></label><label class="fl">Deployment key<input class="in" id="smK" type="password" autocomplete="new-password"></label><label class="fl">User ID<input class="in" id="smU" autocomplete="off"></label></div></section>
      <div class="row"><span class="spacer"></span><span id="soErr" class="small err-text"></span><button class="btn primary" type="button" id="soSave">${esc(t('save'))}</button></div>`}`;
    if (ro) { $$('[data-so]', body).forEach((b) => { b.onclick = () => { st.at = Number(b.dataset.so); again(); }; }); return; }
    const lines = (k) => $(`[data-sa=${k}]`, body).value.split('\n').map((x) => x.trim()).filter(Boolean);
    const read = () => {   // 畫面 → st，重畫前先收
      s.type = $('[data-sa=type]', body).value; s.folder = $('[data-sa=folder]', body).value.trim(); s.types = lines('types'); s.prios = lines('prios');
      s.decks = lines('decks').map((x) => { const i = x.search(/\s/); return { id: i < 0 ? x : x.slice(0, i), name: i < 0 ? '' : x.slice(i).trim() }; });
      sh.name = $('[data-sn]', body).value.trim();
      sh.combos = $$('[data-sr]', body).map((tr) => Object.fromEntries(['flow', 'scope', 'type', 'pic', 'pic2'].map((k) => [k, $(`[data-sc=${k}]`, tr).value.trim()])));
    };
    $$('[data-so]', body).forEach((b) => { b.onclick = () => { read(); st.at = Number(b.dataset.so); again(); }; });
    $('[data-soadd]', body).onclick = () => { read(); s.sheets.push({ name: U('新的問題表', 'New table'), combos: [] }); st.at = s.sheets.length - 1; again(); };
    if ($('[data-sodel]', body)) $('[data-sodel]', body).onclick = () => { if (!confirm(U(`確定刪除「${sh.name}」和裡面的 ${sh.combos.length} 種組合？按「儲存」後才會生效。`, `Delete "${sh.name}"? It takes effect after you save.`))) return; read(); s.sheets.splice(s.sheets.indexOf(sh), 1); st.at = 0; again(); };
    $('[data-srow]', body).onclick = () => { read(); sh.combos.push({ flow: '', scope: '', type: '', pic: '', pic2: '' }); again(); };
    $$('[data-sx]', body).forEach((b) => { b.onclick = () => { read(); sh.combos.splice(Number(b.closest('[data-sr]').dataset.sr), 1); again(); }; });
    $('#soImp', body).onchange = async (e) => {
      try { const x = JSON.parse(await e.target.files[0].text()).sop; if (!x || !Array.isArray(x.sheets)) throw new Error(U('這不是 SOP 回報的設定檔', 'Not a SOP settings file')); st = { at: 0, s: Object.assign({}, s, x, { type: s.type }) }; cfgSop(body, st); toast(U('已帶入，檢查後按「儲存」才會生效', 'Loaded. Check and press Save')); } catch (er) { toast(er.message); }
    };
    $('#soSave', body).onclick = async () => {
      read(); const v = (k) => $('#' + k, body).value.trim(), sm = { hash: v('smH'), key: v('smK'), user: v('smU') }, n = Object.values(sm).filter(Boolean).length;
      if (n && n < 3) { $('#soErr', body).textContent = U('AI 摘要的三格要一起填', 'Fill all three AI fields'); return; }
      $('#soSave', body).disabled = true;
      try { await api('cfg_sop_save', { sop: s, ...(n ? { smart: sm } : {}) }); await reloadCfg(); toast(t('saved')); cfgSop(body, { at: st.at, s: JSON.parse(JSON.stringify(CF.conf.sop)) }); }
      catch (e) { $('#soErr', body).textContent = e.message; $('#soSave', body).disabled = false; }
    };
  }

  function cfgUnits(body, editKey) {
    const cf = CF.conf;
    const cnt = (k) => Object.values(CF.users).filter((u) => u.unit === k).length;
    const rows = Object.entries(cf.units).sort((a, b) => a[0].localeCompare(b[0])).concat(editKey === '+' ? [['', { zh: '', en: '', ext: true }]] : []);
    body.innerHTML = `<p class="note2">${esc(t('unitsLead'))}</p>
      ${me.isAdmin && !editKey ? `<div class="row"><span class="spacer"></span><button class="btn" type="button" id="unNew">${esc(t('unitAdd'))}</button></div>` : ''}
      <div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:12%">${esc(t('unitCode'))}</th><th style="width:16%">中文</th><th style="width:16%">English</th><th style="width:13%">${esc(t('unitKind'))}</th><th>${esc(U('上傳資料夾（Google Drive）', 'Upload folder (Google Drive)'))}</th><th style="width:8%">${esc(t('unitUsers'))}</th><th></th></tr></thead><tbody>
      ${rows.map(([k, x]) => { const isExt = k ? DB().unitExt(cf, k) : x.ext;
        return editKey === (k || '+') ? `<tr data-unedit="${esc(k)}"><td>${k ? `<b class="mono">${esc(k)}</b>` : `<input class="in" data-uk="key" placeholder="BPO_QA">`}</td>
          <td><input class="in" data-uk="zh" value="${esc(x.zh)}"></td><td><input class="in" data-uk="en" value="${esc(x.en)}"></td>
          <td><select class="in" data-uk="ext"><option value="0" ${isExt ? '' : 'selected'}>${esc(t('unitInt'))}</option><option value="1" ${isExt ? 'selected' : ''}>${esc(t('unitExt'))}</option></select></td>
          <td><input class="in" data-uk="folder" value="${esc(x.folder ? 'https://drive.google.com/drive/folders/' + x.folder : '')}" placeholder="${esc(U('貼資料夾網址；留空＝不開放上傳', 'Paste the folder link; blank = no upload'))}"></td>
          <td>${k ? cnt(k) : '—'}</td><td class="nowrap"><span id="unErr" class="small err-text"></span> <button class="btn sm" type="button" data-uncancel>${esc(t('cancel'))}</button> <button class="btn sm primary" type="button" data-unsave>${esc(t('save'))}</button></td></tr>`
        : `<tr><td class="mono">${esc(k)}</td><td>${esc(x.zh)}</td><td>${esc(x.en)}</td><td>${isExt ? `<span class="pill late">${esc(t('unitExt'))}</span>` : `<span class="pill">${esc(t('unitInt'))}</span>`}</td><td>${x.folder ? `<a href="${esc(gUrl('https://drive.google.com/drive/folders/' + x.folder))}" target="_blank" rel="noopener">${esc(U('開啟資料夾', 'Open folder'))}</a>` : '<span class="soft">—</span>'}</td><td>${cnt(k)}</td>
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
        const r = await api('cfg_unit_save', { key, isNew, unit: { zh: g('zh').value, en: g('en').value, ext, folder: g('folder').value } });
        await reloadCfg(); toast(r.moved ? t('unitMoved', { n: r.moved }) : t('unitSaved')); cfgUnits(body);
      } catch (e) { $('#unErr', tr).textContent = e.message; $('[data-unsave]', tr).disabled = false; }
    };
  }

  window.addEventListener('rract-notify-fail', () => toast(U('已送出，但 SeaTalk 通知沒有排進去，請告訴管理員', 'Submitted, but the SeaTalk notification was not queued. Please tell the admin.')));
  /** 通知發送程式（Apps Script）還有沒有在跑、最近失敗的 */
  const ntState = (x) => {
    const old = x.beat && Date.now() - x.beat > 30 * 60000;
    return `<div class="card" style="margin-top:16px;padding:16px 20px"><b>${esc(U('案件通知', 'Case notifications'))}</b>
      <p class="note2">${esc(U('每一站要發哪些通知，在路徑畫布的「通知」設定。Apps Script 每分鐘檢查一次並發送。', 'Set per step on the route canvas, Notifications tab. An Apps Script checks every minute and sends.'))}</p>
      <div>${x.err ? `<span class="err-text">${esc(half2(x.err))}</span>` : !x.beat ? esc(U('發送程式還沒跑過，請先照設定步驟安裝。', 'The sender has not run yet.')) : `<span class="${old ? 'err-text' : ''}">${esc(U(`發送程式最近執行：${fmtDT(x.beat)}${old ? '，已經停了一段時間，請檢查 Apps Script 觸發器' : ''}`, `Last run: ${fmtDT(x.beat)}${old ? '. It seems to have stopped; check the Apps Script trigger' : ''}`))}</span>`}</div>
      ${x.sync || x.syncErr ? `<div style="margin-top:8px"><span class="${x.syncErr || Date.now() - x.sync > 3 * 3600000 ? 'err-text' : ''}">${esc(U(`成績同步最近執行：${fmtDT(x.sync)}`, `Quiz score sync last run: ${fmtDT(x.sync)}`))}${x.sync && Date.now() - x.sync > 3 * 3600000 ? esc(U('，已經停了一段時間，請檢查 Apps Script 觸發器', '. It seems to have stopped; check the Apps Script trigger')) : ''}</span>${x.syncErr ? `<div class="small err-text">${esc(x.syncErr)}</div>` : ''}</div>` : ''}
      ${x.dailyErr ? `<div class="small err-text" style="margin-top:8px">${esc(x.dailyErr)}</div>` : ''}
      ${x.botErr && Date.now() - x.botErrAt < 7 * 86400e3 ? `<div class="small err-text" style="margin-top:8px">${esc(`Bot · ${fmtDT(x.botErrAt)} · ${x.botErr}`)}</div>` : ''}
      ${(x.fails || []).length ? `<div style="margin-top:8px"><b class="err-text">${esc(U('最近發送失敗', 'Recent failures'))}</b>${x.fails.map((f) => `<div class="small">${esc(f.caseId)} · ${esc(U('第 ' + f.step + ' 站', 'Step ' + f.step))} · ${esc((f.n || {}).grp || '')} · ${esc(f.err || '')}</div>`).join('')}</div>` : ''}</div>`;
  };
  /** 測試通知（12/26）：直接發一則，不用改路徑 */
  const ntT = { grp: '', to: '', how: 'grp', text: '', timer: 0 };     // 換頁回來還在
  function ntTestBox(box) {
    const cf = CF.conf, gs = Object.entries(cf.seatalkGroups || {}); if (!gs.length) return;
    if (!(cf.seatalkGroups || {})[ntT.grp]) ntT.grp = gs[0][0];
    const by = {}; Object.entries(CF.users).filter(([, u]) => u.active && DB().roleOf(u.role) !== 'agent').sort((a, b) => a[1].name.localeCompare(b[1].name)).forEach(([e, u]) => { (by[u.unit] = by[u.unit] || []).push([e, u]); });
    box.innerHTML = `<section class="box" style="margin-top:16px"><h2>${esc(U('測試通知', 'Test a notification'))}</h2>
      <div class="sub" style="margin:0">${esc(U('直接發一則訊息，確認群組和 @ 人正不正常。不用改路徑，也不會影響案件。', 'Send one message to check the group and mentions. No route changes and no effect on cases.'))}</div>
      <div class="fgrid"><label>${esc(U('發到哪個群組', 'Group'))}<select class="in" data-nt="grp">${gs.map(([k, g]) => `<option value="${esc(k)}" ${ntT.grp === k ? 'selected' : ''}>${esc(`${L(g)}（${VIA[DB().ntVia(g)]()}）`)}</option>`).join('')}</select></label>
        <label>${esc(U('提醒誰', 'Who'))}<select class="in" data-nt="to"><option value="">${esc(U('不 @ 任何人', 'Nobody'))}</option>${Object.entries(by).map(([k, l]) => `<optgroup label="${esc(L(cf.units[k]) || k)}">${l.map(([e, u]) => `<option value="${esc(e)}" ${ntT.to === e ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label>${esc(U('怎麼通知', 'How'))}<select class="in" data-nt="how"><option value="grp">${esc(U('在群組 @ 他', 'Mention in the group'))}</option><option value="dm" ${ntT.how === 'dm' ? 'selected' : ''}>${esc(U('私訊他', 'Direct message'))}</option></select></label></div>
      <div id="ntWhy"></div>
      <label class="fl">${esc(U('內容', 'Message'))}<textarea class="in" rows="2" maxlength="500" data-nt="text">${esc(ntT.text || 'This is a RRACT test. Please reply OK if you got a notification.')}</textarea></label>
      <div class="row"><span class="spacer"></span><span id="ntErr" class="small err-text" role="alert"></span><button class="btn primary" type="button" id="ntGo">${esc(U('發送測試', 'Send test'))}</button></div>
      <div id="ntLog"></div></section>`;
    const read = () => $$('[data-nt]', box).forEach((el) => { ntT[el.dataset.nt] = el.value; });
    const why = () => { read(); const w = DB().ntTestWhy(cf, CF.users, ntT); $('#ntWhy', box).innerHTML = `<div class="banner ${w.bad || w.warn ? 'warn' : 'info'}">${esc(half2(w.bad || w.warn || w.ok))}</div>`; $('#ntErr', box).textContent = ''; return w; };
    const ST = { wait: U('等待發送，約一分鐘內', 'Waiting, about a minute'), sent: U('已發送，請到 SeaTalk 確認有沒有收到提醒', 'Sent. Check SeaTalk for the alert'), skip: U('沒有發送：Apps Script 的 RRACT_Notify 還是舊版，請換成新版再試', 'Not sent: the RRACT_Notify script is an old version') };
    const log = async () => {
      clearTimeout(ntT.timer); if (!box.isConnected) return;
      const rows = (await api('nt_tests', {}).catch(() => ({ rows: [] }))).rows; if (!box.isConnected) return;
      $('#ntLog', box).innerHTML = rows.length ? `<table class="t" style="min-width:0"><thead><tr><th style="width:18%">${esc(U('時間', 'Time'))}</th><th style="width:22%">${esc(U('群組', 'Group'))}</th><th style="width:24%">${esc(U('發給誰', 'Who'))}</th><th>${esc(U('結果', 'Result'))}</th></tr></thead><tbody>${rows.map((q) => { const e = (q.n.mails || [])[0], late = q.st === 'wait' && Date.now() - q.made > 5 * 60000;
        return `<tr><td>${esc(fmtDT(q.made))}</td><td>${esc(L((cf.seatalkGroups || {})[q.n.grp]) || q.n.grp)}</td><td>${esc(e ? uName(e) : '—')}${q.n.how === 'dm' ? `<div class="sub">${esc(U('私訊', 'Direct message'))}</div>` : ''}</td><td class="${q.st === 'fail' || late ? 'err-text' : ''}">${esc(q.st === 'fail' ? U('失敗：', 'Failed: ') + (q.err || '') : late ? U('超過 5 分鐘還沒發，請檢查 Apps Script', 'Not sent after 5 minutes. Check the Apps Script') : ST[q.st] || q.st)}</td></tr>`; }).join('')}</tbody></table>` : '';
      if (rows.some((q) => q.st === 'wait' && Date.now() - q.made < 5 * 60000)) ntT.timer = setTimeout(log, 10000);
    };
    $$('[data-nt]', box).forEach((el) => el.addEventListener(el.tagName === 'TEXTAREA' ? 'input' : 'change', why));
    $('#ntGo', box).onclick = async () => {
      if (why().bad) return; $('#ntGo', box).disabled = true;
      try { await api('nt_test', ntT); await log(); } catch (e) { $('#ntErr', box).textContent = half2(e.message); }
      $('#ntGo', box).disabled = false;
    };
    why(); log();
  }
  const VIA = { bot: () => 'Bot', hook: () => U('系統帳號', 'Webhook') };     // SeaTalk 群組的通知方式（12/25）
  async function cfgGroups(body) {
    const hooks = me.isAdmin ? (await api('cfg_hooks', {})).groups : {};
    const nst = await api('nt_status', {}).catch((e) => ({ err: e.message }));
    const list = Object.entries(CF.conf.seatalkGroups || {}).map(([code, g]) => ({ code, zh: g.zh, en: g.en, lang: g.lang, via: DB().ntVia(g), gid: g.gid || '', rrtp: g.rrtp === true, hook: hooks[code] || '' }));
    const draw = () => {
      body.innerHTML = `<p class="note2">${esc(U('路徑通知可以用 Bot 或系統帳號發，公告只能用系統帳號。同一個 SeaTalk 群組兩種都要用，就建兩列。Webhook 只有管理員在這頁看得到，BPO 讀不到；外流時到 SeaTalk 重新產生一組，貼回這裡儲存。勾「開放給 RRTP 使用」的群組，RRTP 的講師可以選來發測驗通知（只看得到名稱）；勾選後一小時內同步過去。', 'Case notifications can use the bot or a webhook; announcements use webhooks only. To use both in one SeaTalk group, add two rows. Only admins see webhooks here and BPO cannot read them. If one leaks, regenerate it in SeaTalk and paste it here. Groups marked "Allow RRTP" can be picked by RRTP trainers for quiz notifications (name only); synced within an hour.'))}</p>
        <div class="tbox"><table class="t" style="min-width:${me.isAdmin ? 980 : 0}px"><thead><tr><th style="width:16%">${esc(U('代碼', 'Code'))}</th><th style="width:16%">${esc(U('名稱（中文）', 'Name (zh)'))}</th><th style="width:16%">${esc(U('名稱（英文）', 'Name (en)'))}</th><th style="width:10%">${esc(U('語言', 'Language'))}</th><th style="width:12%">${esc(U('通知方式', 'Sent by'))}</th>${me.isAdmin ? `<th>${esc(U('群組 ID／Webhook', 'Group ID / Webhook'))}</th><th style="width:11%">${esc(U('開放給 RRTP 使用', 'Allow RRTP'))}</th><th style="width:8%"></th>` : ''}</tr></thead><tbody>
        ${list.map((g, i) => me.isAdmin ? `<tr data-gi="${i}"><td><input class="in" data-g="code" value="${esc(g.code)}"></td><td><input class="in" data-g="zh" value="${esc(g.zh)}"></td><td><input class="in" data-g="en" value="${esc(g.en)}"></td><td><select class="in" data-g="lang"><option value="en" ${g.lang !== 'zh' ? 'selected' : ''}>English</option><option value="zh" ${g.lang === 'zh' ? 'selected' : ''}>中文</option></select></td><td><select class="in" data-g="via" aria-label="${esc(U('通知方式', 'Sent by'))}"><option value="hook" ${g.via !== 'bot' ? 'selected' : ''}>${esc(VIA.hook())}</option><option value="bot" ${g.via === 'bot' ? 'selected' : ''}>${esc(VIA.bot())}</option></select></td><td>${g.via === 'bot' ? `<input class="in mono" data-g="gid" value="${esc(g.gid)}" placeholder="${esc(U('群組 ID', 'Group ID'))}">` : `<input class="in mono" data-g="hook" value="${esc(g.hook)}" placeholder="https://openapi.seatalk.io/webhook/group/…">`}</td><td><label class="ck"><input type="checkbox" data-g="rrtp" ${g.rrtp ? 'checked' : ''}> ${esc(U('開放', 'Allow'))}</label></td><td><button class="btn sm ghost danger" type="button" data-gx>${esc(t('remove'))}</button></td></tr>`
          : `<tr><td class="mono">${esc(g.code)}</td><td>${esc(g.zh)}</td><td>${esc(g.en)}</td><td>${g.lang === 'zh' ? '中文' : 'English'}</td><td>${esc(VIA[g.via]())}</td></tr>`).join('') || `<tr><td colspan="7" class="soft">${esc(U('還沒有群組', 'No groups yet'))}</td></tr>`}</tbody></table></div>
        ${me.isAdmin ? `<div class="row"><button class="btn sm" type="button" id="gAdd">${esc(U('＋ 群組', '+ Group'))}</button><span class="spacer"></span><span id="gErr" class="small err-text"></span><button class="btn primary" type="button" id="gSave">${esc(t('save'))}</button></div><div id="ntTest"></div>` : ''}${ntState(nst)}`;
      if (!me.isAdmin) return;
      ntTestBox($('#ntTest', body));
      const read = () => $$('[data-gi]', body).forEach((tr) => { const g = list[Number(tr.dataset.gi)]; ['code', 'zh', 'en', 'lang', 'via', 'hook', 'gid'].forEach((k) => { const x = $(`[data-g=${k}]`, tr); if (x) g[k] = x.value; }); g.rrtp = $('[data-g=rrtp]', tr).checked; });     // 沒顯示的那一格留著原本填的，切回來還在
      $$('[data-g=via]', body).forEach((x) => { x.onchange = () => { const i = x.closest('[data-gi]').dataset.gi; read(); draw(); $(`[data-gi="${i}"] [data-g=via]`, body).focus(); }; });
      $$('[data-gx]', body).forEach((b) => { b.onclick = () => { read(); list.splice(Number(b.closest('[data-gi]').dataset.gi), 1); draw(); }; });
      $('#gAdd', body).onclick = () => { read(); list.push({ code: '', zh: '', en: '', lang: 'en', via: 'bot', hook: '', gid: '', rrtp: false }); draw(); };
      $('#gSave', body).onclick = async () => { read(); try { await api('cfg_groups_save', { groups: list }); await reloadCfg(); toast(t('saved')); } catch (e) { $('#gErr', body).textContent = e.message; } };
    };
    draw();
  }

  // ───────── 欄位組編輯器（12/16）：程式裡的是預設值，在這裡改過的以設定為準 ─────────
  const FT = ['text', 'line', 'int', 'select', 'multi', 'date', 'person', 'link'];
  const rid = (p) => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
  /** 連結的設定：欄位和完成證據共用 */
  const linkSet = (x) => { const c = DB().linkCfg(x); return `<label class="ck"><input type="checkbox" data-k="many" ${c.many ? 'checked' : ''}> ${esc(U('可以填多筆', 'Multiple links'))}</label><span ${c.many ? '' : 'hidden'}>${esc(U('至少', 'min'))} <input class="in num" type="number" min="1" max="20" data-k="lmin" value="${c.min}"> ${esc(U('最多', 'max'))} <input class="in num" type="number" min="1" max="20" data-k="lmax" value="${c.many ? c.max : 5}"></span><label class="ck"><input type="checkbox" data-k="upload" ${c.upload ? 'checked' : ''}> ${esc(U('可以上傳照片、PDF', 'Allow photo / PDF upload'))}</label>`; };
  const linkSetRead = (g) => ({ many: g('many').checked, lmin: Number(g('lmin').value) || 1, lmax: Number(g('lmax').value) || 5, upload: g('upload').checked });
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
      key: f.key, name: Object.assign({}, f.name), type: f.type, lv: f.lv, req: !!f.req, old: true, w: f.w || '', off: !!f.off, optFrom: f.optFrom || '',
      min: f.min, max: f.max, units: (f.units || []).slice(), notMember: !!f.notMember, dMin: f.dMin || '', dMax: f.dMax || (f.noFuture ? 'today' : ''), planDue: !!f.planDue,
      many: f.many, lmin: f.lmin, lmax: f.lmax, upload: f.upload,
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
        ${f.type === 'link' ? `<div class="row">${linkSet(f)}</div>` : ''}
        ${f.type === 'person' ? `<div class="row" style="gap:4px 16px"><span class="fl" style="margin:0">${esc(t('feUnits'))}</span>${Object.entries(CF.conf.units).map(([k, u]) => `<label class="ck"><input type="checkbox" data-pu="${esc(k)}" ${(f.units || []).includes(k) ? 'checked' : ''}> ${esc(L(u))}</label>`).join('')}<label class="ck"><input type="checkbox" data-k="notMember" ${f.notMember ? 'checked' : ''}> ${esc(t('feNotMember'))}</label></div>` : ''}
        ${f.type === 'date' ? `<div class="row"><span class="fl" style="margin:0">${esc(t('feDMin'))}</span><select class="in" data-k="dMin" style="width:auto"><option value="">${esc(t('noLimit'))}</option><option value="submit" ${f.dMin === 'submit' ? 'selected' : ''}>${esc(t('feDSubmit'))}</option></select>
          <span class="fl" style="margin:0">${esc(t('feDMax'))}</span><select class="in" data-k="dMax" style="width:auto"><option value="">${esc(t('noLimit'))}</option><option value="today" ${f.dMax === 'today' ? 'selected' : ''}>${esc(t('feDToday'))}</option><option value="monEnd" ${f.dMax === 'monEnd' ? 'selected' : ''}>${esc(t('feDMonEnd'))}</option></select>
          <label class="ck"><input type="checkbox" data-k="planDue" ${f.planDue ? 'checked' : ''}> ${esc(t('fePlanDue'))}</label></div>` : ''}
        ${['select', 'multi'].includes(f.type) && f.optFrom ? `<div class="feopts"><div class="sub" style="margin:0">${esc(t('feOpts'))}${COL()}${esc(f.opts.filter((o) => !o.off).map((o) => o[lang] || o.zh).join('、'))}</div><div class="sub" style="margin:0">${esc(((sf) => U(`跟「${sf}」一樣，要到畫布的欄位設定才能改`, `Same as "${sf}"; change it in the canvas editor`))((([g, k]) => { const x = CF.fields[g], y = x && x.fields.find((z) => z.key === k); return y ? `${L(x.name)} · ${L(y.name)}` : f.optFrom; })(f.optFrom.split('|'))))}</div></div>` : ['select', 'multi'].includes(f.type) ? `<div class="feopts"><div class="sub" style="margin:0">${esc(t('feOpts'))}</div>${f.opts.map((o, j) => `<div class="row" data-oi="${j}"><input class="in" data-o="zh" value="${esc(o.zh)}" placeholder="中文"><input class="in" data-o="en" value="${esc(o.en)}" placeholder="English">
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
        if (g('many')) Object.assign(f, linkSetRead(g));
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

  // ───────── 權限名單（12/25）：案件權限照路徑、功能權限照功能，存 config/perms ─────────
  const permOpen = { r: false, f: false, m: false };     // 平常摺起來，打開後換頁回來還是打開
  const permLab = (x, menu) => {     // menu＝選單顯示的名單，「全部」包含外部單位
    if (x === 'admin') return t('role_admin');
    if (!x.includes('|')) return uName(x);
    const [n, r] = x.split('|'), un = L(CF.conf.units[n]) || n, rn = r === '*' ? '' : t('role_' + r);
    if (menu && n === '*') return rn ? U(`所有${rn}`, `All ${rn}s`) : U('所有人', 'Everyone');
    return n === '*' ? (rn ? U(`TW 所有${rn}`, `All TW ${rn}s`) : U('TW 所有人', 'Everyone in TW')) : rn ? `${un}＋${rn}` : un;
  };
  /** 處理：路徑裡每一站是誰，這裡只顯示 */
  const permSteps = (r) => r.steps.slice(1).map((s) => `${L(s.name)}${COL()}${rulePlain(s.assignee)}`).join(U('；', '; ')) || '—';
  const permRoute = (k) => {
    const r = CF.conf.routes[k], sop = (CF.conf.sop || {}).type === r.type;
    return { id: k, name: `${L((CF.conf.caseTypes[r.type] || {}).name)} · ${L(r.name)}`, off: !r.active, parts: [['see:' + k, U('看全部', 'See all')], ['open:' + k, U('可以開單', 'Can create')]], steps: permSteps(r),
      note: sop ? U('可以開單的人就能用 SOP 回報側邊欄，也看得到同一份簡報的其他回報，避免重複。', 'People who can create can use the SOP report side panel and see other reports on the same deck.') : '', open: r.active };
  };
  const permMenu = (f) => ({ id: f.k, name: L(f.name), desc: L(f.desc), parts: [[f.k, U('一直顯示給', 'Always shown to')]], menu: true });
  const permFeat = (f) => ({ id: f.k, name: L(f.name), desc: L(f.desc), parts: [[f.k, U('誰可以用', 'Who can use it')]] });
  /** 畫名單。rows＝permRoute／permFeat；一次改一塊，存檔前列出誰會多、誰會少 */
  function permUI(box, rows, done, title) {
    const cf = CF.conf, menu = !!(rows[0] && rows[0].menu), ppl = Object.entries(CF.users).filter(([, u]) => u.active && (menu || !u.isExt) && DB().roleOf(u.role) !== 'admin').sort((a, b) => a[1].name.localeCompare(b[1].name));
    const cur = (k) => CF.perms.items[k] || [], units = Object.entries(cf.units).filter(([k]) => menu || !DB().unitExt(cf, k));
    const draw = (ed, d, keep) => {
      const chips = (l, k) => `<div class="pchips">${l.map((x) => `<span class="pill ${x.includes('|') ? 'mine' : ''}">${esc(permLab(x, menu))}${k ? `<button type="button" data-prm="${esc(k)}" data-v="${esc(x)}" aria-label="${esc(U('移除', 'Remove'))} ${esc(permLab(x, menu))}">×</button>` : ''}</span>`).join('') || `<span class="soft">${esc(U('只有管理員', 'Admins only'))}</span>`}</div>`;
      const can = (l) => ppl.filter(([e, u]) => DB().permHit(l, e, u, menu)).map(([e]) => e), ns = (l) => l.slice(0, 12).map(uName).join('、') + (l.length > 12 ? U(` 等 ${l.length} 人`, ` and ${l.length - 12} more`) : '');
      const diff = (k) => { const a = can(cur(k)), b = can(d[k]), add = b.filter((e) => !a.includes(e)), del = a.filter((e) => !b.includes(e));
        return (add.length ? `<div class="ok-text">${esc((menu ? U('存檔後一直顯示：', 'Always shown to: ') : U('存檔後可以：', 'Will gain access: ')) + ns(add))}</div>` : '') + (del.length ? `<div class="err-text">${esc((menu ? U('存檔後有相關內容才顯示：', 'Shown only when relevant: ') : U('存檔後不行：', 'Will lose access: ')) + ns(del))}</div>` : ''); };
      const edit = (k) => `${chips(d[k], k)}<div class="padd" data-pk="${esc(k)}"><select class="in" data-pu aria-label="${esc(t('unit'))}"><option value="*">${esc(menu ? U('全部單位', 'All units') : U('全部 TW 單位', 'All TW units'))}</option>${units.map(([n, x]) => `<option value="${esc(n)}">${esc(L(x))}</option>`).join('')}</select><select class="in" data-pr aria-label="${esc(t('role'))}"><option value="*">${esc(U('全部角色', 'All roles'))}</option>${['staff', 'agent'].map((r) => `<option value="${r}">${esc(t('role_' + r))}</option>`).join('')}</select><button class="btn sm" type="button" data-pg>${esc(U('加單位', 'Add unit'))}</button></div>
        <div class="padd" data-pk="${esc(k)}"><select class="in" data-pp aria-label="${esc(U('個人', 'Person'))}"><option value="">${esc(U('選一個人', 'Choose a person'))}</option>${ppl.filter(([e]) => !d[k].includes(e)).map(([e, u]) => `<option value="${esc(e)}">${esc(`${u.name}（${L(cf.units[u.unit]) || u.unit}，${t('role_' + DB().roleOf(u.role))}）`)}</option>`).join('')}</select><button class="btn sm" type="button" data-pi>${esc(U('加個人', 'Add person'))}</button></div><div class="small">${diff(k)}</div>`;
      box.innerHTML = (title ? `<h2>${esc(title)}</h2>` : '') + rows.map((x) => { const e = ed === x.id; return `<div class="prow ${e ? 'on' : ''}" data-row="${esc(x.id)}"><div class="phead"><b>${esc(title ? '' : x.name)}</b>${x.off ? ` <span class="pill">${esc(U('已停用', 'Inactive'))}</span>` : ''}${x.desc ? `<span class="sub">${esc(x.desc)}</span>` : ''}<span class="spacer"></span>${me.isAdmin && !ed ? `<button class="btn sm" type="button" data-ped="${esc(x.id)}">${esc(t('edit'))}</button>` : ''}</div>
        <div class="pkv">${x.parts.map(([k, n]) => `<span>${esc(n)}</span><div>${e ? edit(k) : chips(cur(k))}${k.startsWith('open:') && x.open && !(e ? d[k] : cur(k)).length ? `<div class="err-text small">${esc(U('沒有人可以開單，只有管理員能開。', 'Nobody can create cases here except admins.'))}</div>` : ''}</div>`).join('')}${x.steps ? `<span>${esc(U('處理', 'Handled by'))}</span><div>${esc(x.steps)}<div class="sub">${esc(U('在路徑裡設定，這裡只顯示', 'Set in the route; shown here for reference'))}</div></div>` : ''}</div>
        ${x.note ? `<div class="sub">${esc(x.note)}</div>` : ''}${e ? `<div class="row"><button class="btn sm primary" type="button" data-pok>${esc(t('save'))}</button><button class="btn sm" type="button" data-pno>${esc(t('cancel'))}</button><span class="small err-text" data-perr></span></div>` : ''}</div>`; }).join('')
        + (rows.some((x) => x.steps) ? `<p class="note2">${esc(U('符合其中一項就算。不在「看全部」的人，只看得到跟自己有關的單：自己開的、處理的、被設成關注人的。管理員看得到全部，外部（BPO）單位不開放。', 'Matching any one entry is enough. People not in See all only see cases they created, handle or watch. Admins see everything; external (BPO) units cannot be added.'))}</p>` : menu ? `<p class="note2">${esc(U('只影響上面的選單，不影響看得到哪些案件，所以也可以選 BPO。管理員一律顯示；「工具」「設定」跟著功能權限走。', 'Only affects the top menu, not which cases people see, so BPO units can be added. Admins always see everything; Tools and Settings follow feature access.'))}</p>` : `<p class="note2">${esc(U('符合其中一項就能用。管理員一律可以用，外部（BPO）單位不開放。', 'Matching any one entry is enough. Admins always have access; external (BPO) units cannot be added.'))}</p>`);
      // 先讀最新的，不要蓋掉別人剛改的
      $$('[data-ped]', box).forEach((b) => { b.onclick = async () => { b.disabled = true; try { await reloadCfg(); } catch (_) { /* 讀不到就用畫面上的 */ } const x = rows.find((y) => y.id === b.dataset.ped); draw(x.id, Object.fromEntries(x.parts.map(([k]) => [k, [...(CF.perms.items[k] || [])]]))); }; });
      if (!ed) return;
      const put = (k, l) => { const sel = {}; $$('.padd', box).forEach((g) => { const u = $('[data-pu]', g); if (u) sel[g.dataset.pk] = [u.value, $('[data-pr]', g).value]; }); draw(ed, Object.assign({}, d, { [k]: l }), sel); };
      // 選好的單位、角色留著，連按兩次「加單位」才不會變成加「全部」
      if (keep) $$('.padd', box).forEach((g) => { const u = $('[data-pu]', g), v = keep[g.dataset.pk]; if (u && v) { u.value = v[0]; $('[data-pr]', g).value = v[1]; } });
      const err = (m) => { $('[data-perr]', box).textContent = m; };
      const add = (k, x) => { if (d[k].includes(x)) err(U('名單裡已經有了', 'Already in the list')); else put(k, d[k].concat(x)); };
      $$('[data-prm]', box).forEach((b) => { b.onclick = () => put(b.dataset.prm, d[b.dataset.prm].filter((x) => x !== b.dataset.v)); });
      $$('[data-pg]', box).forEach((b) => { const g = b.closest('.padd'); b.onclick = () => add(g.dataset.pk, `${$('[data-pu]', g).value}|${$('[data-pr]', g).value}`); });
      $$('[data-pi]', box).forEach((b) => { const g = b.closest('.padd'); b.onclick = () => { const v = $('[data-pp]', g).value; if (v) add(g.dataset.pk, v); }; });
      $('[data-pno]', box).onclick = () => draw();
      $('[data-pok]', box).onclick = async () => {
        $('[data-pok]', box).disabled = true;
        try { await api('cfg_perm_save', { items: d }); me = await api('me'); await reloadCfg(); toast(t('saved')); done(); }
        catch (e) { err(half2(e.message)); $('[data-pok]', box).disabled = false; }
      };
    };
    draw();
  }
  /** 這個人在每條路徑看得到什麼、能不能開單、處理哪幾站（照選的單位、角色算） */
  function permResult(email, x) {
    const cf = CF.conf, P = CF.perms.items, hit = (k) => DB().permHit(P[k], email, x), role = DB().roleOf(x.role), hasTeam = Object.values(CF.users).some((u) => u.active && u.sup === email && email);
    // 現在就有的和「被選到才有」的分開寫，不要混在一起
    const soft = (zh, en) => `<div class="sub">${esc(U(zh, en))}</div>`, none = `<span class="soft">${esc(U('沒有', 'None'))}</span>`, ext = !!x.isExt, sees = [], opens = [];
    const rows = Object.entries(cf.routes).filter(([, r]) => r.active).map(([k, r]) => {
      const s = hit('see:' + k), o = hit('open:' + k), st = r.steps.slice(1), it = (cf.caseTypes[r.type] || {}).kind === 'item', name = permRoute(k).name;
      const mine = st.filter((y) => y.assignee === 'unit:' + x.unit || (y.assignee === 'member_tl' && hasTeam)), pic = role !== 'agent' && st.some((y) => y.assignee === 'pic'), mem = role === 'agent' && st.some((y) => y.assignee === 'member');
      if (s) sees.push(name); if (o) opens.push(name);
      const see = s ? `${esc(U('全部', 'All'))}<div class="sub">${esc(permLab(s))}</div>` : mine.length || o || ext ? `${esc(U('跟自己有關的', 'Related to them'))}${it && o ? soft('側邊欄另外看得到同一份簡報的回報', 'Side panel also shows reports on the same deck') : ''}` : none + soft('有相關的單才看得到', 'Only if a case involves them');
      const own = o ? st.filter((y) => y.assignee === 'initiator').map((y) => L(y.name)) : [];
      const later = own.length ? `<div class="sub">${esc(U('自己開的單：', 'Own cases: ') + own.join('、'))}</div>` : pic ? soft('被選為 PIC 才需要', 'Only if chosen as PIC') : mem ? soft('被加進案件才需要', 'Only if added to a case') : '';
      return `<tr><td>${esc(name)}</td><td>${see}</td><td>${o ? `${esc(U('可以', 'Yes'))}<div class="sub">${esc(permLab(o))}</div>` : `<span class="soft">${esc(U('不行', 'No'))}</span>`}</td><td>${mine.length ? mine.map((y) => esc(L(y.name))).join('、') : none}${later}</td></tr>`;
    });
    if (x.active === false) return `<b>${esc(U('停用，不能登入', 'Inactive, cannot sign in'))}</b>`;
    const fs = DB().FEATS.filter((f) => hit(f.k)).map((f) => L(f.name));
    const sum = role === 'admin' ? U('管理員：全部都看得到、都能用', 'Admin: sees and uses everything') : [
      sees.length === rows.length ? U('看得到全部案件', 'Sees all cases') : sees.length ? U('看得到全部：', 'Sees all: ') + sees.join('、') : U('只看得到跟自己有關的案件', 'Only sees cases related to them'),
      opens.length === rows.length ? U('每條路徑都可以開單', 'Can create on every route') : opens.length ? U('可以開單：', 'Can create: ') + opens.join('、') : U('不能開單', 'Cannot create cases'),
      U('功能：', 'Features: ') + (fs.join('、') || U('沒有', 'none'))].join(U('；', '; '));
    const mh = (k) => role === 'admin' || !!DB().permHit(P[k], email, x, true), rt = sees.length || opens.length, tool = hit('qa_tag') || Object.entries(cf.routes).some(([k, r]) => r.active && r.type === (cf.sop || {}).type && hit('open:' + k));
    const M = [[t('navCases'), mh('menu_cases') || rt, 1], [t('navAnn'), mh('menu_ann') || rt || hit('ann_edit'), 1], [U('工具', 'Tools'), tool, 0], [t('navDash'), mh('menu_dash'), 0], [t('navConfig'), hit('cfg_view'), 0]];
    const on = M.filter((m) => m[1]).map((m) => m[0]), may = M.filter((m) => !m[1] && m[2]).map((m) => m[0]);
    const menuSum = U('選單：', 'Menu: ') + (on.join('、') || U('沒有', 'none')) + (may.length ? U(`（${may.join('、')}：有相關的才顯示）`, ` (${may.join(', ')}: only when relevant)`) : '');
    return `<b>${esc(U('這個人的權限', 'What this person can do'))}</b><div class="rsum">${esc(sum)}</div><div class="sub">${esc(menuSum)}</div><div class="tbox"><table class="t" style="min-width:0"><thead><tr><th style="width:26%">${esc(t('route'))}</th><th style="width:28%">${esc(U('看得到', 'Sees'))}</th><th style="width:18%">${esc(U('開單', 'Create'))}</th><th>${esc(U('處理', 'Handles'))}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }
  function cfgUsers(body) {
    const cf = CF.conf;
    const list = Object.entries(CF.users).sort((a, b) => (a[1].unit + a[1].name).localeCompare(b[1].unit + b[1].name));
    const fmtLeave = (lv) => (lv && lv.from ? `${fmtD(lv.from)}–${fmtD(lv.to)}` : '—');
    const rk = Object.keys(cf.routes).sort((a, b) => !!cf.routes[b].active - !!cf.routes[a].active);
    body.innerHTML = `<details class="box perm" data-po="r" ${permOpen.r ? 'open' : ''}><summary><b>${esc(U('案件權限', 'Case access'))}</b><span class="sub">${esc(U('每條路徑各自設定', 'Set for each route'))}</span></summary><div class="pbody" id="pR"></div></details>
      <details class="box perm" data-po="f" ${permOpen.f ? 'open' : ''}><summary><b>${esc(U('功能權限', 'Feature access'))}</b><span class="sub">${esc(U('跟案件無關的功能', 'Features not tied to cases'))}</span></summary><div class="pbody" id="pF"></div></details>
      <details class="box perm" data-po="m" ${permOpen.m ? 'open' : ''}><summary><b>${esc(U('選單顯示', 'Menu'))}</b><span class="sub">${esc(U('誰一直看得到哪些選單', 'Who always sees each menu item'))}</span></summary><div class="pbody" id="pM"></div></details>
      <p class="note2">${esc(t('usersNote'))}</p>
      <div class="row"><input type="search" id="uq" class="in" style="width:280px" placeholder="${esc(t('searchUser'))}"><span class="spacer"></span>${me.isAdmin ? `<button class="btn" type="button" id="uImp">${esc(U('匯入名單', 'Import list'))}</button><button class="btn" type="button" id="uNew">${esc(t('addUser'))}</button>` : ''}</div>
      <div id="uEdit"></div>
      <div class="tbox"><table class="t"><thead><tr><th style="width:24%">${esc(t('users'))}</th><th style="width:12%">${esc(t('unit'))}</th><th style="width:10%">${esc(t('role'))}</th><th style="width:15%">${esc(t('sup'))}</th><th style="width:19%">${esc(t('delegates'))}</th><th style="width:10%">${esc(t('leave'))}</th><th>${esc(t('source'))}</th>${me.isAdmin ? '<th style="width:8%"></th>' : ''}</tr></thead><tbody id="ub"></tbody></table></div>`;
    permUI($('#pR', body), rk.map(permRoute), () => cfgUsers(body));
    permUI($('#pF', body), DB().FEATS.map(permFeat), () => cfgUsers(body));
    permUI($('#pM', body), DB().MENUS.map(permMenu), () => cfgUsers(body));
    $$('[data-po]', body).forEach((d) => { d.ontoggle = () => { permOpen[d.dataset.po] = d.open; }; });
    const draw = () => {
      const q = $('#uq', body).value.trim().toLowerCase();
      $('#ub', body).innerHTML = list.filter(([e, u]) => !q || `${e} ${u.name} ${u.stId || ''}`.toLowerCase().includes(q)).map(([e, u]) => `<tr class="${me.isAdmin ? 'click' : ''}" data-u="${esc(e)}">
        <td><div class="ttl">${esc(u.name)}${u.active ? '' : ` <span class="pill">${esc(t('inactiveU'))}</span>`}</div><div class="sub">${esc(e)}</div>${u.stId ? `<div class="sub">SeaTalk ID ${esc(u.stId)}</div>` : ''}</td>
        <td>${esc(L(cf.units[u.unit]) || u.unit)}</td><td>${esc(t('role_' + DB().roleOf(u.role)))}</td><td>${esc(uName(u.sup) || '—')}</td>
        <td>${(u.delegates || []).map((x, i) => `${i + 1}. ${esc(uName(x))}`).join('<br>') || '<span class="soft">—</span>'}</td><td>${esc(fmtLeave(u.leave))}</td>
        <td><span class="pill">${esc(t('src_' + (u.src || 'manual')))}</span></td>${me.isAdmin ? `<td><button class="btn sm" type="button">${esc(t('edit'))}</button></td>` : ''}</tr>`).join('');
      if (me.isAdmin) $$('[data-u]', body).forEach((tr) => tr.addEventListener('click', () => editUser(tr.dataset.u)));
    };
    $('#uq', body).addEventListener('input', draw);
    if ($('#uNew', body)) $('#uNew', body).onclick = () => editUser('');
    if ($('#uImp', body)) $('#uImp', body).onclick = () => importUsers();
    draw();

    /** 匯入名單（12/23）：從試算表貼上或選 CSV → 檢查 → 確認後一次寫入 */
    function importUsers() {
      const COLS = [['email', 'Email', ['email', 'e-mail', '信箱', 'mail']], ['name', '姓名', ['姓名', 'name', '名字']], ['unit', '單位', ['單位', 'unit', '部門', 'team']], ['role', '角色', ['角色', 'role']], ['sup', '主管', ['主管', '直屬主管', 'supervisor', 'tl', '主管email']],
        ['d1', '代理人1', ['代理人1', 'delegate1', '代理人', 'delegate']], ['d2', '代理人2', ['代理人2', 'delegate2']], ['d3', '代理人3', ['代理人3', 'delegate3']], ['lang', '語言', ['語言', 'language', 'lang']], ['active', '在職', ['在職', 'active', '狀態', 'status']], ['stId', 'SeaTalk ID', ['seatalkid', 'stid']]];
      const box = $('#uEdit', body), head = COLS.map((c) => c[1]).join('\t');
      const nm = (k, v, names) => (k === 'unit' ? L(cf.units[v]) || v : k === 'role' ? (v ? t('role_' + DB().roleOf(v)) : '') : k === 'sup' ? (names[v] || v) : k === 'delegates' ? (v || []).map((x) => names[x] || x).join('、') : k === 'lang' ? (v === 'en' ? 'English' : '中文') : k === 'active' ? (v === false ? U('否', 'No') : U('是', 'Yes')) : v) || '—';
      const KN = { name: t('name'), unit: t('unit'), role: t('role'), sup: t('sup'), delegates: t('delegates'), lang: t('langL'), active: U('在職', 'Active'), stId: 'SeaTalk ID' };
      box.innerHTML = `<section class="box uedit"><h2>${esc(U('匯入名單', 'Import list'))}</h2>
        <div class="sub" style="margin:0">${esc(U('在試算表整理好，連同欄位名稱一起複製，貼到下面。按「檢查」會先列出每個人會怎麼變，確認後才寫入。', 'Prepare the list in a spreadsheet, copy it with the header row and paste below. Check shows every change before anything is saved.'))}</div>
        <div class="imphelp">${[[U('新的人一定要填', 'Required for new people'), U('Email、姓名、單位、角色', 'Email, name, unit, role')], [U('單位', 'Unit'), Object.entries(cf.units).map(([k, x]) => `${L(x)}（${k}）`).join('、')], [U('角色', 'Role'), U('專員、非專員、管理員', 'Agent, Non-agent, Admin')], [U('權限', 'Access'), U('不用填。照單位和角色套用上面的名單，檢查時會列出每個人的權限怎麼變；要單獨開放某個人，到上面的名單「加個人」', 'Not in the list. Access follows unit and role; Check shows what changes for each person. To allow one person, add them in the lists above')], [U('主管、代理人', 'Supervisor, delegates'), U('填 Email 或姓名，可以是同一份名單裡的人', 'Email or name; can be someone in the same list')], [U('語言、在職', 'Language, active'), U('可以不填。語言：中文、English；在職：是、否', 'Optional. Chinese or English; Y or N')], [U('已經在系統裡的人', 'People already in RRACT'), U('空白＝不改，填 - ＝清空。名單上沒列到的人不會動', 'Blank = keep, - = clear. People not listed are not touched')]].map(([a, x]) => `<b>${esc(a)}</b><span>${esc(x)}</span>`).join('')}</div>
        <div class="row"><button class="btn sm" type="button" id="imHead">${esc(U('複製欄位名稱', 'Copy header row'))}</button><button class="btn sm" type="button" id="imCur">${esc(U('複製目前名單', 'Copy current list'))}</button><button class="btn sm" type="button" id="imFile">${esc(U('選 CSV 檔', 'Choose CSV'))}</button><input type="file" accept=".csv,.tsv,.txt,text/csv" hidden></div>
        <textarea class="in" id="imTxt" rows="8" spellcheck="false" style="white-space:pre;overflow:auto;font-size:13px" placeholder="${esc(head)}"></textarea>
        <div id="imPlan"></div>
        <div class="row"><span class="spacer"></span><span id="imErr" class="small err-text" role="alert"></span><button class="btn" type="button" id="imNo">${esc(t('cancel'))}</button><button class="btn" type="button" id="imChk">${esc(U('檢查', 'Check'))}</button><button class="btn primary" type="button" id="imGo" disabled>${esc(U('匯入', 'Import'))}</button></div></section>`;
      box.scrollIntoView({ block: 'nearest' });
      const txt = $('#imTxt', box), errB = $('#imErr', box), go = $('#imGo', box);
      let rows = null;
      const reset = () => { rows = null; go.disabled = true; go.textContent = U('匯入', 'Import'); $('#imPlan', box).innerHTML = ''; errB.textContent = ''; };
      const copy = async (s, msg) => { try { await navigator.clipboard.writeText(s); toast(msg); } catch (_) { txt.value = s; reset(); txt.select(); toast(U('瀏覽器不給複製，已放到下面的格子，請按 Ctrl+C', 'Copy was blocked; press Ctrl+C in the box below')); } };
      const cell = (v) => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ');
      $('#imHead', box).onclick = () => copy(head, U('已複製，貼到試算表第一列', 'Copied. Paste into row 1 of your sheet'));
      $('#imCur', box).onclick = () => copy([head].concat(list.map(([e, u]) => { const d = u.delegates || []; return [e, u.name, u.unit, { agent: '專員', staff: '非專員', admin: '管理員' }[DB().roleOf(u.role)], u.sup, d[0], d[1], d[2], u.lang === 'en' ? 'English' : '中文', u.active ? '是' : '否', u.stId].map(cell).join('\t'); })).join('\n'), U(`已複製 ${list.length} 人，貼到試算表修改後再匯入`, `${list.length} people copied`));
      $('#imNo', box).onclick = () => { box.innerHTML = ''; };
      $('#imFile', box).onclick = () => $('input[type=file]', box).click();
      $('input[type=file]', box).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; txt.value = (await f.text()).replace(/^\uFEFF/, ''); e.target.value = ''; reset(); $('#imChk', box).click(); };
      txt.addEventListener('input', reset);
      /** 試算表貼上是 Tab 分隔，CSV 是逗號；支援雙引號包住的格子 */
      const parse = (s) => {
        const sep = s.split('\n')[0].includes('\t') ? '\t' : ',', out = [[]]; let c = '', q = false;
        for (let i = 0; i < s.length; i++) {
          const x = s[i];
          if (q) { if (x === '"' && s[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; }
          else if (x === '"' && !c) q = true;
          else if (x === sep || x === '\n') { out.at(-1).push(c.trim()); c = ''; if (x === '\n') out.push([]); }
          else if (x !== '\r') c += x;
        }
        out.at(-1).push(c.trim());
        const all = out.map((r, i) => ({ r, line: i + 1 })).filter((x) => x.r.some(Boolean));
        if (!all.length) throw new Error(U('請先貼上名單', 'Paste the list first'));
        const norm = (v) => v.toLowerCase().replace(/[\s_*＊:：]/g, ''), h = all[0].r.map((v) => (COLS.find((k) => k[2].includes(norm(v))) || [''])[0]);
        let cols = h;
        if (all[0].r.some((v) => /@/.test(v))) cols = COLS.map((k) => k[0]);          // 沒貼欄位名稱：照預設順序
        else { all.shift(); if (!h.includes('email')) throw new Error(U('找不到 Email 欄位，第一列要是欄位名稱', 'No Email column; the first row must be the header')); }
        const dup = cols.find((k, i) => k && cols.indexOf(k) !== i); if (dup) throw new Error(U(`欄位「${COLS.find((k) => k[0] === dup)[1]}」重複`, `Duplicate column "${dup}"`));
        const bad = cols === h ? out.find((r) => r.some(Boolean)).filter((v, i) => v && !h[i]) : [];
        if (!all.length) throw new Error(U('只有欄位名稱，沒有人員資料', 'Only a header row was pasted'));
        if (all.length > 1000) throw new Error(U('一次最多 1000 人', 'Up to 1000 people at a time'));
        return { rows: all.map((x) => Object.assign({ line: x.line }, Object.fromEntries(cols.map((k, i) => [k, x.r[i] || '']).filter(([k]) => k)))), bad };
      };
      $('#imChk', box).onclick = async () => {
        reset();
        try {
          const p = parse(txt.value), plan = (await api('user_import', { rows: p.rows, dry: true })).plan, names = Object.fromEntries(Object.entries(CF.users).map(([e, u]) => [e, u.name]).concat(plan.map((x) => [x.email, x.u.name || x.email])));
          const n = (k) => plan.filter((x) => x.state === k).length, ST = { err: U('有錯', 'Error'), new: U('新增', 'New'), upd: U('修改', 'Changed'), same: U('沒有變', 'Unchanged') }, OR = { err: 0, new: 1, upd: 2, same: 3 };
          const pn = (k) => { const [a, r] = k.split(':'); return r ? `${L(cf.routes[r].name)}（${a === 'see' ? U('看全部', 'see all') : U('開單', 'create')}）` : L(DB().FEATS.find((f) => f.k === k).name); };
          const fd = (l, h, c) => (l.length ? `<div class="small ${c}">${esc(h + l.map(pn).join('、'))}</div>` : '');
          const what = (x) => (x.state === 'err' ? `<div class="err-text">${x.err.map((m) => esc(half2(m))).join('<br>')}</div>` : x.state === 'new' ? ['unit', 'role', 'sup', 'delegates', 'lang', 'stId'].filter((k) => !['sup', 'delegates', 'stId'].includes(k) || (x.u[k] || []).length).map((k) => `${esc(KN[k])}${COL()}${esc(nm(k, x.u[k], names))}`).join('　') + (x.u.active === false ? '　' + esc(U('不在職', 'Inactive')) : '') : x.diff.map((d) => `<div>${esc(KN[d.k])}${COL()}${esc(nm(d.k, d.from, names))} → <b>${esc(nm(d.k, d.to, names))}</b></div>`).join('')) + (x.state === 'err' ? '' : fd(x.perm.add, U('多了：', 'Gains: '), 'ok-text') + fd(x.perm.del, U('少了：', 'Loses: '), 'err-text')) + x.warn.map((m) => `<div class="err-text small">${esc(half2(m))}</div>`).join('');
          $('#imPlan', box).innerHTML = `<div><b>${esc(U(`新增 ${n('new')} 人、修改 ${n('upd')} 人、沒有變 ${n('same')} 人${n('err') ? `、有錯 ${n('err')} 人` : ''}`, `${n('new')} new, ${n('upd')} changed, ${n('same')} unchanged${n('err') ? `, ${n('err')} with errors` : ''}`))}</b>${p.bad.length ? `<div class="sub" style="margin:0">${esc(U('這些欄位用不到，已略過：', 'Ignored columns: ') + p.bad.join('、'))}</div>` : ''}</div>
            ${plan.some((x) => x.state !== 'same' || x.warn.length) ? `<div class="tbox" style="max-height:420px;overflow:auto"><table class="t" style="min-width:0"><thead><tr><th style="width:60px">${esc(U('第幾列', 'Row'))}</th><th style="width:70px">${esc(U('結果', 'Result'))}</th><th style="width:34%">${esc(t('users'))}</th><th>${esc(U('內容', 'Details'))}</th></tr></thead><tbody>${plan.filter((x) => x.state !== 'same' || x.warn.length).sort((a, b2) => OR[a.state] - OR[b2.state]).map((x) => `<tr><td>${x.line}</td><td class="${x.state === 'err' ? 'err-text' : ''}">${ST[x.state]}</td><td><div>${esc(x.u.name || '—')}</div><div class="sub">${esc(x.email)}</div></td><td>${what(x)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
          if (n('err')) errB.textContent = U('修正有錯的列，再貼一次', 'Fix the rows with errors and paste again');
          else if (n('new') + n('upd')) { rows = p.rows; go.disabled = false; go.textContent = U(`匯入 ${n('new') + n('upd')} 人`, `Import ${n('new') + n('upd')}`); }
        } catch (e) { errB.textContent = half2(e.message); }
      };
      go.onclick = async () => {
        if (!rows) return; go.disabled = true;
        try { const r = await api('user_import', { rows }); await reloadCfg(); toast(U(`已新增 ${r.added} 人、修改 ${r.updated} 人`, `${r.added} added, ${r.updated} updated`)); cfgUsers(body); } catch (e) { errB.textContent = half2(e.message); go.disabled = false; }
      };
    }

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
          <label>SeaTalk ID<input class="in" id="ueSt" inputmode="numeric" value="${esc(u.stId || '')}" placeholder="${esc(U('只有數字；沒填就用 Email @', 'Digits only; email is used if blank'))}"></label>
          <label>${esc(t('delegateN', { n: 1 }))}${pick('ueD1', (u.delegates || [])[0])}</label>
          <label>${esc(t('delegateN', { n: 2 }))}${pick('ueD2', (u.delegates || [])[1])}</label>
          <label>${esc(t('delegateN', { n: 3 }))}${pick('ueD3', (u.delegates || [])[2])}</label>
          <div class="sub" style="grid-column:1/-1">${esc(U('代理人隨時可以代為處理這個人手上的單，紀錄會寫是代理誰；設了休假，單會直接轉給代理人。', 'Delegates can handle this person\'s cases at any time, logged as acting for them. During leave, cases go to the delegate directly.'))}</div>
          <label>${esc(t('leaveFrom'))}<input class="in" type="date" id="ueLf" value="${dIso(u.leave && u.leave.from)}"></label>
          <label>${esc(t('leaveTo'))}<input class="in" type="date" id="ueLt" value="${dIso(u.leave && u.leave.to)}"></label>
          ${synced ? '' : `<label class="ck"><input type="checkbox" id="ueAct" ${u.active ? 'checked' : ''}> ${esc(t('activeU'))}</label>`}
        </div>
        <div class="ures" id="ueRes"></div>
        <div class="row"><span class="spacer"></span><span id="uerr" class="small err-text"></span><button class="btn" type="button" id="ueCancel">${esc(t('cancel'))}</button><button class="btn primary" type="button" id="ueSave">${esc(t('save'))}</button></div></section>`;
      // 照畫面上選的單位、角色試算，還沒存
      const showRes = () => { const un = $('#ueUnit', box).value; $('#ueRes', box).innerHTML = permResult(email, { unit: un, isExt: DB().unitExt(cf, un), role: $('#ueRole', box).value, active: $('#ueAct', box) ? $('#ueAct', box).checked : u.active }); };
      ['#ueRole', '#ueUnit', '#ueAct'].forEach((id) => { if ($(id, box)) $(id, box).addEventListener('change', showRes); });
      showRes();
      box.scrollIntoView({ block: 'nearest' });
      $('#ueCancel', box).onclick = () => { box.innerHTML = ''; };
      $('#ueSave', box).onclick = async () => {
        $('#ueSave', box).disabled = true; $('#uerr', box).textContent = '';
        try {
          await api('user_save', { email: email || $('#ueEmail', box).value, user: {
            name: $('#ueName', box).value, unit: $('#ueUnit', box).value, sup: $('#ueSup', box) ? $('#ueSup', box).value : u.sup, role: $('#ueRole', box).value, lang: $('#ueLang', box).value, stId: $('#ueSt', box).value,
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
