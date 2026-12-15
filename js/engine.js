// LinguaQuest 遊戲引擎：分組、資訊卡分配、依人數調整任務、作答者輪替、計分

export const TEAM_PRESETS = [
  { id: 'red', name: '紅隊', color: '#D2584C' },
  { id: 'blue', name: '藍隊', color: '#3C7FD1' },
  { id: 'green', name: '綠隊', color: '#3E9E6A' },
  { id: 'yellow', name: '黃隊', color: '#D9A93A' },
  { id: 'purple', name: '紫隊', color: '#8A5CC4' },
  { id: 'orange', name: '橘隊', color: '#DE7A36' }
];
const EXTRA_COLORS = ['#4AA3A3', '#B5577F', '#6C8A3A', '#7A6A55', '#5468A8', '#A86C3C'];
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

export function makeTeams(count) {
  const teams = {};
  for (let i = 0; i < count; i++) {
    const p = TEAM_PRESETS[i] || { id: 't' + (i + 1), name: `第${CN_NUM[i + 1] || i + 1}隊`, color: EXTRA_COLORS[(i - 6) % EXTRA_COLORS.length] };
    teams[p.id] = { name: p.name, color: p.color, order: i, score: 0, hearts: 3 };
  }
  return teams;
}

export function autoTeamCount(n) {
  if (n < 4) return 1;
  return Math.max(2, Math.ceil(n / 5));
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// 隨機且均衡：洗牌後輪流放入人數最少的隊伍
export function assignBalanced(uids, teamIds) {
  const out = {};
  shuffle(uids).forEach((uid, i) => { out[uid] = teamIds[i % teamIds.length]; });
  return out;
}

// 遲到的學生：放到目前人數最少的隊伍
export function smallestTeam(teams, players) {
  const counts = {};
  Object.keys(teams).forEach((t) => (counts[t] = 0));
  Object.values(players || {}).forEach((p) => { if (p.team && counts[p.team] != null && !p.removed) counts[p.team]++; });
  return Object.keys(counts).sort((a, b) => counts[a] - counts[b] || teams[a].order - teams[b].order)[0];
}

export function teamMembers(players, teamId, { onlineOnly = false } = {}) {
  return Object.entries(players || {})
    .filter(([, p]) => p.team === teamId && !p.removed && (!onlineOnly || p.online !== false))
    .sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0))
    .map(([uid, p]) => ({ uid, ...p }));
}

// ── 公式：只允許數字、N、已定義變數、+ - * / ( ) 及 min max ceil floor round
const FN = { min: Math.min, max: Math.max, ceil: Math.ceil, floor: Math.floor, round: Math.round };
export function evalFormula(expr, vars) {
  const src = String(expr || '').trim();
  if (!src) return null;
  const tokens = src.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[-+*/(),]|\S/g) || [];
  let js = '';
  for (const t of tokens) {
    if (/^\d/.test(t) || /^[-+*/(),]$/.test(t)) js += t;
    else if (FN[t]) js += `F.${t}`;
    else if (Object.prototype.hasOwnProperty.call(vars, t)) js += `V[${JSON.stringify(t)}]`;
    else throw new Error(`公式中有不認識的符號：${t}`);
  }
  const v = Function('F', 'V', `"use strict";return (${js});`)(FN, vars);
  if (typeof v !== 'number' || !isFinite(v)) throw new Error('公式結果不是數字');
  return Math.round(v * 100) / 100;
}

export function computeVars(level, N) {
  const vars = { N };
  for (const v of level.vars || []) {
    if (!v.name) continue;
    try { vars[v.name] = evalFormula(v.formula, vars); } catch (e) { vars[v.name] = '?'; }
  }
  return vars;
}

export function fill(text, vars) {
  return String(text || '').replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m));
}

// ── 資訊卡分配
// 回傳 { byUid: {uid: [card]}, missing: [cardIndex], cards: [...] }
export function distributeCards(level, memberUids, vars, inventory, answererUid) {
  const inv = inventory || {};
  const cards = (level.cards || [])
    .map((c, i) => ({ ...c, idx: i, text: fill(c.text, vars), title: c.title ? fill(c.title, vars) : '' }))
    .filter((c) => !c.requires || inv[c.requires]);
  const extras = (level.extraCards || []).map((c, i) => ({ ...c, idx: 'x' + i, text: fill(c.text, vars), extra: true }));
  const byUid = {};
  const N = memberUids.length;
  if (!N) return { byUid, cards, missing: cards.map((c) => c.idx) };
  memberUids.forEach((u) => (byUid[u] = []));

  // 角色卡優先給「非作答者」
  const order = shuffle(memberUids);
  const roleCards = cards.filter((c) => c.role);
  const normal = shuffle(cards.filter((c) => !c.role));
  let pool = order.slice();
  if (answererUid && N > 1 && roleCards.length) {
    pool = pool.filter((u) => u !== answererUid).concat([answererUid]);
  }
  const all = roleCards.concat(normal);
  if (N >= all.length) {
    all.forEach((c, i) => byUid[pool[i]].push(c));
    for (let i = all.length; i < N; i++) {
      const extra = extras.length ? extras[(i - all.length) % extras.length] : (normal.length ? { ...normal[(i - all.length) % normal.length], copy: true } : null);
      if (extra) byUid[pool[i]].push(extra);
    }
  } else {
    all.forEach((c, i) => byUid[pool[i % N]].push(c));
  }
  return { byUid, cards, missing: [] };
}

// 資訊完整性：目前在線的組員是否握有全部必要資訊
export function checkCompleteness(level, secretsByUid, onlineUids, inventory, vars) {
  const inv = inventory || {};
  const needed = (level.cards || []).map((c, i) => ({ c, i })).filter(({ c }) => !c.requires || inv[c.requires]).map(({ i }) => i);
  const held = new Set();
  onlineUids.forEach((u) => (secretsByUid[u] || []).forEach((c) => typeof c.idx === 'number' && held.add(c.idx)));
  return needed.filter((i) => !held.has(i));
}

export function pickAnswerer(members, levelIdx) {
  if (!members.length) return null;
  return members[levelIdx % members.length].uid;
}

// 總分 = 各關基本分 + 額外加分 + 投票獎勵
export function teamTotal(levelState, teamId) {
  let total = 0;
  Object.values(levelState || {}).forEach((lv) => {
    const s = lv && lv[teamId];
    if (s) total += (s.base || 0) + (s.bonus || 0) + (s.vote || 0);
  });
  return total;
}

export function publicGame(game) {
  const g = JSON.parse(JSON.stringify(game));
  g.levels = (g.levels || []).map((l) => {
    delete l.cards; delete l.extraCards; delete l.teacherNotes; delete l.vars;
    return l;
  });
  return g;
}

export function ranking(teams) {
  return Object.entries(teams || {})
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => (b.score || 0) - (a.score || 0) || a.order - b.order);
}

export function newRoomCode() {
  return String(Math.floor(10000 + Math.random() * 90000));
}
