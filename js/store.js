// LinguaQuest 資料層：Firebase Realtime Database，或同一台電腦的示範模式
import { FIREBASE_CONFIG, FIREBASE_SDK_VERSION } from './config.js';

const params = new URLSearchParams(location.search);
export const DEMO = params.get('demo') === '1' || !FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey;

const split = (p) => String(p || '').split('/').filter(Boolean);
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

function getAt(obj, path) {
  let cur = obj;
  for (const k of split(path)) {
    if (cur == null || typeof cur !== 'object') return null;
    cur = cur[k];
  }
  return cur === undefined ? null : cur;
}
function prune(obj) {
  if (obj && typeof obj === 'object') {
    for (const k of Object.keys(obj)) {
      if (obj[k] === null || obj[k] === undefined) delete obj[k];
      else if (typeof obj[k] === 'object') {
        prune(obj[k]);
        if (Object.keys(obj[k]).length === 0) delete obj[k];
      }
    }
  }
  return obj;
}
function setAt(root, path, value) {
  const keys = split(path);
  if (!keys.length) return value == null ? {} : clone(value);
  let cur = root;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur[keys[i]] == null || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  const last = keys[keys.length - 1];
  if (value == null) delete cur[last];
  else cur[last] = clone(value);
  return root;
}
const pushId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ───────────────────────── 示範模式 ─────────────────────────
function createLocalStore(role) {
  const KEY = 'lq-demo-db';
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('lq-demo') : null;
  const listeners = new Set();
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const write = (db) => { prune(db); localStorage.setItem(KEY, JSON.stringify(db)); };
  const notify = () => {
    const db = read();
    for (const l of listeners) {
      const v = getAt(db, l.path);
      const s = JSON.stringify(v);
      if (s !== l.last) { l.last = s; try { l.cb(clone(v)); } catch (e) { console.error(e); } }
    }
  };
  const changed = () => { notify(); chan && chan.postMessage('changed'); };
  if (chan) chan.onmessage = () => notify();
  window.addEventListener('storage', (e) => { if (e.key === KEY) notify(); });

  let uid;
  if (role === 'teacher') uid = 'demo-teacher';
  else {
    try { uid = sessionStorage.getItem('lq-demo-uid'); } catch {}
    if (!uid) { uid = 'demo-' + pushId(); try { sessionStorage.setItem('lq-demo-uid', uid); } catch {} }
  }

  return {
    demo: true,
    uid,
    teacherReady: true,
    async get(path) { return clone(getAt(read(), path)); },
    async set(path, value) { const db = read(); write(setAt(db, path, value)); changed(); },
    async update(path, obj) {
      const db = read();
      for (const [k, v] of Object.entries(obj)) setAt(db, [path, k].filter(Boolean).join('/'), v);
      write(db); changed();
    },
    async remove(path) { const db = read(); write(setAt(db, path, null)); changed(); },
    async push(path, value) { const id = pushId(); await this.set(path + '/' + id, value); return id; },
    async createIfAbsent(path, value) {
      const db = read();
      if (getAt(db, path) != null) return false;
      write(setAt(db, path, value)); changed(); return true;
    },
    on(path, cb) {
      const l = { path, cb, last: undefined };
      listeners.add(l);
      const v = getAt(read(), path); l.last = JSON.stringify(v); setTimeout(() => cb(clone(v)), 0);
      return () => listeners.delete(l);
    },
    now() { return Date.now(); },
    presence(path) {
      const mark = (v) => { const db = read(); if (getAt(db, path.replace(/\/online$/, '')) != null) { write(setAt(db, path, v)); changed(); } };
      mark(true);
      window.addEventListener('pagehide', () => mark(false));
      window.addEventListener('pageshow', () => mark(true));
    },
    async signInTeacher() { return true; },
    async signOut() {},
    async isTeacher() { return true; },
    resetDemo() { localStorage.removeItem(KEY); changed(); }
  };
}

// ───────────────────────── Firebase ─────────────────────────
async function createFirebaseStore(role) {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/`;
  const appM = await import(base + 'firebase-app.js');
  const dbM = await import(base + 'firebase-database.js');
  const authM = await import(base + 'firebase-auth.js');
  const app = appM.getApps().length ? appM.getApp() : appM.initializeApp(FIREBASE_CONFIG);
  const db = dbM.getDatabase(app);
  const auth = authM.getAuth(app);

  const firstUser = await new Promise((res) => { const u = authM.onAuthStateChanged(auth, (x) => { u(); res(x); }); });
  let user = firstUser;
  if (role !== 'teacher' && !user) user = (await authM.signInAnonymously(auth)).user;

  let offset = 0;
  dbM.onValue(dbM.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const r = (p) => dbM.ref(db, p || undefined);

  const store = {
    demo: false,
    get uid() { return auth.currentUser ? auth.currentUser.uid : null; },
    get email() { return auth.currentUser ? auth.currentUser.email : null; },
    get isAnonymous() { return !auth.currentUser || auth.currentUser.isAnonymous; },
    async get(path) { return (await dbM.get(r(path))).val(); },
    set(path, v) { return dbM.set(r(path), v); },
    update(path, obj) { return dbM.update(r(path), obj); },
    remove(path) { return dbM.remove(r(path)); },
    async push(path, v) { const ref = dbM.push(r(path)); await dbM.set(ref, v); return ref.key; },
    async createIfAbsent(path, value) {
      const res = await dbM.runTransaction(r(path), (cur) => (cur === null ? value : undefined));
      return res.committed;
    },
    on(path, cb) {
      return dbM.onValue(r(path), (s) => cb(s.val()), (err) => console.warn('listen denied', path, err.message));
    },
    now() { return Date.now() + offset; },
    presence(path) {
      const ref = r(path);
      dbM.onValue(r('.info/connected'), (s) => {
        if (s.val() === true) {
          dbM.onDisconnect(ref).set(false).then(() => dbM.set(ref, true)).catch(() => {});
        }
      });
    },
    async signInTeacher(email, pw) { await authM.signInWithEmailAndPassword(auth, email, pw); return true; },
    async signOut() { await authM.signOut(auth); },
    async isTeacher() {
      if (!auth.currentUser || auth.currentUser.isAnonymous) return false;
      try { return (await dbM.get(r('teachers/' + auth.currentUser.uid))).val() === true; } catch { return false; }
    },
    authUser() { return auth.currentUser; }
  };
  return store;
}

export async function initStore(role = 'student') {
  if (DEMO) return createLocalStore(role);
  return createFirebaseStore(role);
}

// 在連結中保留示範模式參數
export function link(url) {
  if (!DEMO || new URLSearchParams(location.search).get('demo') !== '1') return url;
  return url + (url.includes('?') ? '&' : '?') + 'demo=1';
}
