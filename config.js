// RRACT 前端設定（這些都不是機密，可以放在公開 repo；安全由 Firestore 權限規則把關）
// Firebase 專案開好後，把「專案設定 → 一般 → 網頁應用程式」的設定貼到 firebase；還沒開之前用 ?preview=1 預覽
window.RRACT_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyD-5sR2q5W7aR5G2Sfl3XQNFFNaCsgzdmU',
    authDomain: 'rract-71114.firebaseapp.com',
    projectId: 'rract-71114',
    storageBucket: 'rract-71114.firebasestorage.app',
    messagingSenderId: '861387281148',
    appId: '1:861387281148:web:a7b379cd012763cfc5fd79',
  },
  // 第一位管理員（也寫在 firestore.rules 裡）；其他人在 config/users 設定
  OWNER: 'chris.chouyh@shopee.com',
};
