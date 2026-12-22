# RRACT-dev-2026-12-22a（專員權限＋第 4、5 站錯誤註記）

搭配 RRTP V2-2026-12-22f。

## 上線順序
1. RRTP：firebase\firestore.rules 貼到 Firebase 主控台發布（排程可以讀 grades），再把 release\site 上傳 ops-rr/rrqp
2. RRACT：dev\firestore.rules 發布，再把 app.js、db.js、rract.css、index.html 上傳 GitHub 和 GitLab
3. RR_Scheduler 的 scripts\：換 Hourly_RRACT_Quiz_Sync.py，先跑 --test
4. 同一個資料夾放 RRACT_Viewers_Cleanup.py，先直接跑（只列出），名單對了再加 --write；只需要跑一次
5. RRTP：晨練類別要勾「錯誤註記」；講師打開一次歷史成績（舊摘要沒有題號，重算後註記才對得到）

## 這次改了什麼
- 專員輪到自己處理才看得到單，處理過的之後也看得到；BPO 的單到 TL／管理層，專員看不到
- 專員不管哪個單位都不算內部：TW 專員不能再看全部的單、開單、編輯公告、進設定頁
- 專員沒輪到就看不到單，爭議要由主管提
- 第 4、5 站：每次考試下面列錯誤註記（案件、題號、主因、Remark），上面加總主因；中英文都有
- 註記存在 cases/{id}/mon 的 item「_note」，只有排程能寫；結案前每小時補，結案就停
- RRTP 帶來的「觸發原因」改成「連續 3 次未達標」
- 預覽多一位 TW 專員 Wei；?preview=2 第 4、5 站有示範註記

## 已知問題（舊版就有，這次沒改）
- 處理人是「成員本人」或「成員的 TL」的回覆站，如果欄位組裡有整張單共用的必填欄位（例如「改善措施」的「團隊措施」），送出後會停在原站、沒有處理人。TW 輔導範本第 2 站就是這樣

## 測試
- 測過：預覽模式的 BPO 專員、TW 專員、TL、第 4、5 站畫面、窄螢幕；排程和整理腳本用假資料
- 沒測過：兩份 firestore.rules（只能在主控台測）、正式站、排程連線正式資料
