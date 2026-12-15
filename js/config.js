// ─────────────────────────────────────────────────────────────
// LinguaQuest 設定檔
// 1. 到 Firebase Console → 專案設定 → 一般 → 你的應用程式，複製 firebaseConfig
// 2. 貼到下面（只需要這些公開設定，不包含任何密碼）
// 3. 留空時，網站會自動進入「示範模式」（只在同一台電腦的分頁之間同步）
//
// 注意：這裡的 apiKey 是公開識別碼，不是密碼，可以放在 GitHub。
// 真正的安全性由 database.rules.json（資料庫規則）與教師帳號保護。
// ─────────────────────────────────────────────────────────────
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCfdrtv5YfkhlqDhPRv1gDvSj1D6L3JdlY",
  authDomain: "linn-linguaquest.firebaseapp.com",
  databaseURL: "https://linn-linguaquest-default-rtdb.asia-southeast1.firebasedatabase.app/",
  projectId: "linn-linguaquest",
  storageBucket: "linn-linguaquest.firebasestorage.app",
  messagingSenderId: "311363285700",
  appId: "1:311363285700:web:13af37fa37d77aa00a0f91"
};

export const FIREBASE_SDK_VERSION = "10.12.2";
