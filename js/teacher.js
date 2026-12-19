import { initStore, link } from './store.js';
import * as C from './common.js';
import * as E from './engine.js';
import { DEFAULT_GAME } from './game-default.js';

const { $, $$, esc } = C;
let S;
const R = { code: null, meta: null, game: null, players: {}, teams: {}, state: {}, levelState: {}, secrets: {}, votes: {}, requests: {}, log: [] };
let unsubs = [];
let pendingRender = false;
const confirmArm = {};

// ───────────────────────── 啟動 ─────────────────────────
boot();
async function boot() {
  C.muteButton($('#mute'));
  $('#brand').href = link('index.html');
  try { S = await initStore('teacher'); }
  catch (e) { $('#app').innerHTML = `<div class="panel login">無法連線到 Firebase：${esc(e.message)}</div>`; return; }
  C.demoBanner(S);
  if (!S.demo) {
    $('#logout').classList.remove('hidden');
    $('#logout').onclick = async () => { await S.signOut(); location.href = link('teacher.html'); };
    const u = S.authUser();
    if (!u || u.isAnonymous) return showLogin();
    if (!(await S.isTeacher())) return showNotTeacher();
  }
  const code = C.qs('room');
  if (code) openRoom(code); else showHome();
}

function showLogin() {
  $('#logout').classList.add('hidden');
  $('#app').innerHTML = `
  <form class="panel login stack" id="lf">
    <div class="eyebrow">Teacher Login</div>
    <h1 style="font-size:1.8rem">教師登入</h1>
    <p class="muted small">請使用在 Firebase 建立的教師帳號。學生不需要登入。</p>
    <label class="f">電子郵件<input id="em" type="email" autocomplete="username" required></label>
    <label class="f">密碼<input id="pw" type="password" autocomplete="current-password" required></label>
    <button class="btn primary" type="submit">登入</button>
    <div id="lerr" class="small" style="color:#f0b2aa"></div>
  </form>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    try { await S.signInTeacher($('#em').value.trim(), $('#pw').value); location.reload(); }
    catch (err) { $('#lerr').textContent = '登入失敗：請確認帳號密碼。(' + (err.code || err.message) + ')'; }
  };
}

function showNotTeacher() {
  const u = S.authUser();
  $('#app').innerHTML = `
  <div class="panel login stack">
    <h1 style="font-size:1.5rem">帳號尚未啟用教師權限</h1>
    <p class="muted">請到 Firebase Console → Realtime Database → <b>teachers</b> 節點，新增一筆：</p>
    <div class="parch" style="font-family:monospace;word-break:break-all">${esc(u.uid)} : true</div>
    <p class="muted small">完成後重新整理此頁。這樣可以確保只有你指定的老師能建立房間。</p>
  </div>`;
}

// ───────────────────────── 首頁：選教材、建房間 ─────────────────────────
async function showHome() {
  const mine = Object.values((await S.get(`games/${S.uid}`)) || {}).filter((g) => g && g.levels);
  const games = [DEFAULT_GAME, ...mine];
  let pick = games[0].id;
  let recents = [];
  try { recents = JSON.parse(localStorage.getItem('lq-rooms-' + S.uid) || '[]'); } catch {}
  $('#tb-room').innerHTML = '';
  $('#app').innerHTML = `
  <div class="home stack">
    <div><div class="eyebrow">Teacher Console</div><h1 style="font-size:2.2rem;margin-top:6px">建立遊戲房間</h1>
    <p class="muted">選擇本次教學的語法遊戲，系統會產生房間代碼與 QR Code。</p></div>
    <div class="gamecards">${games.map((g) => `
      <div class="panel gcard" data-id="${esc(g.id)}" tabindex="0" role="button" aria-pressed="${g.id === pick}">
        <div class="eyebrow">${esc(g.chapter || '自訂教材')}</div>
        <h3 style="font-size:1.4rem;margin:6px 0">${esc(g.title)}</h3>
        <div class="muted small">目標語法：${esc(g.grammar)}<br>${esc(g.level || '')}</div>
        <div class="row" style="margin-top:10px"><span class="tag">${g.levels.length} 個關卡</span>${g.builtin ? '<span class="tag">內建</span>' : ''}</div>
      </div>`).join('')}
    </div>
    <div class="row"><button class="btn primary lg" id="create">建立房間</button><a class="btn" href="${link('studio.html')}">前往教材編輯中心</a></div>
    ${recents.length ? `<div class="divider"></div><h3>最近的房間</h3>
      <div class="stack">${recents.slice(0, 6).map((r) => `<div class="row panel" style="padding:12px 16px"><span class="tb-code">${esc(r.code)}</span><span>${esc(r.title)}</span><span class="muted small">${new Date(r.at).toLocaleString()}</span><a class="btn sm" style="margin-left:auto" href="${link('teacher.html?room=' + r.code)}">繼續</a></div>`).join('')}</div>` : ''}
  </div>`;
  $$('.gcard').forEach((el) => el.onclick = () => { pick = el.dataset.id; $$('.gcard').forEach((x) => x.setAttribute('aria-pressed', x.dataset.id === pick)); });
  $('#create').onclick = async () => {
    $('#create').disabled = true;
    try { await createRoom(games.find((g) => g.id === pick)); }
    catch (e) { C.toast('建立失敗：' + e.message, 'bad'); $('#create').disabled = false; }
  };
}

function withHearts(teams, game) {
  const h = (game || R.game || {}).settings?.hearts ?? 3;
  Object.values(teams).forEach((t) => (t.hearts = h));
  return teams;
}

async function createRoom(game) {
  let code = null;
  for (let i = 0; i < 8 && !code; i++) {
    const c = E.newRoomCode();
    const ok = await S.createIfAbsent(`rooms/${c}/meta`, { teacherUid: S.uid, gameId: game.id, title: game.title, createdAt: S.now() });
    if (ok) code = c;
  }
  if (!code) throw new Error('無法產生房間代碼');
  await S.update('', {
    [`rooms/${code}/game`]: E.publicGame(game),
    [`rooms/${code}/state`]: { phase: 'lobby', level: -1, levelKey: '-1' },
    [`rooms/${code}/teams`]: withHearts(E.makeTeams(3), game),
    [`teacherData/${code}/game`]: game
  });
  let recents = [];
  try { recents = JSON.parse(localStorage.getItem('lq-rooms-' + S.uid) || '[]'); } catch {}
  recents.unshift({ code, title: game.title, at: Date.now() });
  try { localStorage.setItem('lq-rooms-' + S.uid, JSON.stringify(recents.slice(0, 12))); } catch {}
  history.replaceState(null, '', link('teacher.html?room=' + code));
  openRoom(code);
}

// ───────────────────────── 房間 ─────────────────────────
async function openRoom(code) {
  const meta = await S.get(`rooms/${code}/meta`);
  if (!meta || (!S.demo && meta.teacherUid !== S.uid)) {
    $('#app').innerHTML = `<div class="panel login">找不到房間 ${esc(code)}，或你不是這個房間的老師。<br><a href="${link('teacher.html')}">回到教師首頁</a></div>`;
    return;
  }
  R.code = code; R.meta = meta;
  R.game = (await S.get(`teacherData/${code}/game`)) || DEFAULT_GAME;
  const base = `rooms/${code}`;
  const sub = (path, key, after) => unsubs.push(S.on(path, (v) => { R[key] = v || {}; after && after(); schedule(); }));
  sub(`${base}/players`, 'players', onPlayers);
  sub(`${base}/teams`, 'teams');
  sub(`${base}/state`, 'state');
  sub(`${base}/levelState`, 'levelState');
  sub(`${base}/votes`, 'votes');
  sub(`secrets/${code}`, 'secrets');
  sub(`${base}/requests`, 'requests', processRequests);
  setInterval(tickTimer, 250);
  renderTopbar();
}

let knownPlayers = null;
function onPlayers() {
  const ids = Object.keys(R.players);
  if (knownPlayers && ids.some((id) => !knownPlayers.has(id))) C.sound.play('join');
  knownPlayers = new Set(ids);
}

function renderTopbar() {
  const disp = link(`display.html?room=${R.code}`);
  $('#tb-room').innerHTML = `<span class="muted small">房間代碼</span><span class="tb-code">${esc(R.code)}</span>
    <a class="btn sm" href="${disp}" target="_blank" id="open-display">🖥️ 開啟投影端</a>`;
}

function schedule() {
  if (pendingRender) return;
  pendingRender = true;
  requestAnimationFrame(() => {
    pendingRender = false;
    const a = document.activeElement;
    if (a && $('#app').contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) {
      a.addEventListener('blur', schedule, { once: true });
      return;
    }
    render();
  });
}

// ───────────────────────── 衍生資料 ─────────────────────────
const lvlIdx = () => (typeof R.state.level === 'number' ? R.state.level : -1);
const curLevel = () => R.game.levels[lvlIdx()];
const activePlayers = () => Object.entries(R.players).filter(([, p]) => !p.removed);
const unassigned = () => activePlayers().filter(([, p]) => !p.team || !R.teams[p.team]);
const teamIds = () => Object.keys(R.teams).sort((a, b) => R.teams[a].order - R.teams[b].order);
const ls = (t, i = lvlIdx()) => ((R.levelState[i] || {})[t]) || {};
const secretOf = (uid, i = lvlIdx()) => (((R.secrets[uid] || {})[i]) || {}).cards || [];

const PHASES = [['lobby', '學生加入'], ['teams', '分組'], ['intro', '故事開場'], ['play', '關卡進行'], ['ending', '頒獎']];
function phaseRank(p) { return { lobby: 0, teams: 1, intro: 2, play: 3, reveal: 3, vote: 3, ending: 4 }[p] ?? 0; }

// ───────────────────────── 畫面 ─────────────────────────
function render() {
  const ph = R.state.phase || 'lobby';
  const all = activePlayers();
  const online = all.filter(([, p]) => p.online !== false).length;
  const li = lvlIdx();
  const joinUrl = C.joinUrl(R.code);
  $('#app').innerHTML = `
  <div class="console">
    <aside class="side">
      <div class="panel center">
        <div class="eyebrow">學生加入</div>
        <div class="room-qr">${C.qrSvg(joinUrl, 4)}</div>
        <div class="tb-code" style="font-size:1.9rem">${esc(R.code)}</div>
        <button class="btn sm" id="copy-link" style="margin-top:6px">複製加入連結</button>
      </div>
      <div class="panel">
        <div class="eyebrow" style="margin-bottom:8px">遊戲流程</div>
        <ul class="steps">${PHASES.map(([k, n]) => {
          const r = phaseRank(ph), me = phaseRank(k);
          const cls = me < r ? 'done' : me === r ? 'now' : 'todo';
          const extra = k === 'play' && li >= 0 ? `（${li + 1}/${R.game.levels.length}）` : '';
          return `<li class="${cls}">${n}${extra}</li>`;
        }).join('')}</ul>
        ${li >= 0 ? `<div style="margin-top:12px">${C.mapSvg(R.game.levels, ph === 'ending' ? R.game.levels.length : li, { compact: true, finished: ph === 'ending' })}</div>` : ''}
      </div>
      ${teamIds().length && ph !== 'lobby' ? `<div class="panel"><div class="eyebrow" style="margin-bottom:8px">即時排行榜</div><div class="lb">${E.ranking(R.teams).map((t, i) => `
        <div class="lb-row"><span class="rk">${i + 1}</span><span class="team-chip" style="--c:${t.color}">${esc(t.name)}</span><span class="small">${C.hearts(t.hearts ?? 0, R.game.settings?.hearts || 3)}</span><span class="sc">${t.score || 0}</span></div>`).join('')}</div></div>` : ''}
    </aside>
    <main>
      <div class="stats">
        <div class="stat"><div class="k">參與學生</div><div class="v">${all.length}<span class="small muted"> · 在線 ${online}</span></div></div>
        <div class="stat"><div class="k">隊伍</div><div class="v">${teamIds().length || '—'}</div></div>
        <div class="stat"><div class="k">目前關卡</div><div class="v">${li >= 0 ? `${li + 1}/${R.game.levels.length}` : '—'}</div></div>
        <div class="stat"><div class="k">剩餘作答時間</div><div class="v timer" data-timer>--:--</div></div>
      </div>
      ${unassigned().length && ph !== 'lobby' ? `<div class="actionbar"><span>🆕 有 ${unassigned().length} 位學生尚未分組：${unassigned().map(([, p]) => esc(p.avatar + p.name)).join('、')}</span><button class="btn sm primary" data-act="assign-late">加入人數最少的隊伍</button></div>` : ''}
      <div id="phase">${renderPhase(ph)}</div>
    </main>
    <aside class="side right">${renderRight(ph)}</aside>
  </div>`;
  bind();
  tickTimer();
}

function renderPhase(ph) {
  if (ph === 'lobby') return renderLobby();
  if (ph === 'teams') return renderTeams();
  if (ph === 'intro') return `
    <div class="main-head"><div><div class="eyebrow">故事開場</div><h1>${esc(R.game.title)}</h1></div></div>
    <div class="parch" style="font-family:var(--serif);font-size:1.2rem;line-height:1.9">${C.nl2br(R.game.intro)}</div>
    <p class="muted small">投影端正在顯示故事與冒險地圖。請帶全班讀完故事後進入第一關。</p>
    <div class="actionbar"><button class="btn primary lg" data-act="start-level" data-i="0">進入第 1 關：${esc(R.game.levels[0].title)}</button></div>`;
  if (ph === 'ending') return renderEnding();
  return renderLevel(ph);
}

function renderLobby() {
  const all = activePlayers().sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0));
  const n = all.length;
  const ids = teamIds();
  const none = unassigned();
  const cell = ([uid, p]) => `<div class="pcell"><span class="avatar" style="width:30px;height:30px;font-size:1rem">${esc(p.avatar)}</span><span>${esc(p.name)}</span><span class="dot ${p.online === false ? 'off' : ''}"></span>
      ${ids.length ? `<select data-move="${uid}" title="換隊" style="width:auto;padding:2px 4px;font-size:.78rem;margin-left:auto">${!p.team || !R.teams[p.team] ? '<option value="">未選</option>' : ''}${ids.map((x) => `<option value="${x}" ${x === p.team ? 'selected' : ''}>${esc(R.teams[x].name)}</option>`).join('')}</select>` : ''}
      <button class="x" title="移除（重複加入時使用）" data-act="remove" data-uid="${uid}" ${ids.length ? 'style="margin-left:4px"' : ''}>✕</button></div>`;
  return `
  <div class="main-head"><div><div class="eyebrow">學生加入・自選隊伍</div><h1>已加入 ${n} 位學生</h1></div>
    <div class="muted small">學生掃碼後自己選隊伍顏色；按「確認分組」前都可以換隊。</div></div>
  ${ids.length ? `<div class="teams">${ids.map((t) => {
    const mem = all.filter(([, p]) => p.team === t);
    return `<div class="tcard" style="--c:${R.teams[t].color}"><div class="tcard-h"><span class="team-chip" style="--c:${R.teams[t].color}">${esc(R.teams[t].name)}</span><span class="score">${mem.length}<span class="small muted"> 人</span></span></div>
      <div class="tcard-b">${mem.map(cell).join('') || '<span class="muted small">還沒有人</span>'}</div></div>`;
  }).join('')}</div>` : ''}
  ${none.length ? `<div class="panel" style="margin-top:14px"><div class="eyebrow" style="margin-bottom:8px">還沒選隊伍（${none.length}）</div><div class="pgrid">${none.map(cell).join('')}</div></div>` : ''}
  ${!n ? '<p class="muted center" style="padding:20px">還沒有學生加入</p>' : ''}
  <div class="actionbar" style="margin-top:16px">
    <label class="row small">隊伍數
      <select id="team-count" style="width:auto">${[2, 3, 4, 5, 6, 7, 8].map((k) => `<option value="${k}" ${k === ids.length ? 'selected' : ''}>${k} 隊</option>`).join('')}</select></label>
    <button class="btn primary" data-act="confirm-teams" ${n ? '' : 'disabled'}>✓ 確認分組</button>
    <button class="btn sm" data-act="group" ${n ? '' : 'disabled'}>改成隨機均衡分組</button>
    <span class="muted small">確認後學生就不能自己換隊；沒選隊的人會放進人數最少的隊伍，沒有人的隊伍會被移除。</span>
  </div>`;
}

function renderTeams() {
  const ids = teamIds();
  return `
  <div class="main-head"><div><div class="eyebrow">隊伍揭曉</div><h1>${ids.length} 支隊伍</h1></div>
    <div class="row"><button class="btn sm" data-act="regroup">重新隨機分組</button></div></div>
  <div class="teams">${ids.map((t) => {
    const team = R.teams[t];
    const mem = E.teamMembers(R.players, t);
    return `<div class="tcard tcol" style="--c:${team.color}">
      <div class="tcard-h"><span class="team-chip" style="--c:${team.color}">${mem.length} 人</span>
        <input value="${esc(team.name)}" data-rename="${t}" aria-label="隊名" style="max-width:150px;padding:6px 10px"></div>
      <div class="tcard-b">${mem.map((m) => `<div class="mem"><span class="avatar">${esc(m.avatar)}</span><span class="grow">${esc(m.name)} <span class="dot ${m.online === false ? 'off' : ''}"></span></span>
        <select data-move="${m.uid}">${ids.map((x) => `<option value="${x}" ${x === t ? 'selected' : ''}>${esc(R.teams[x].name)}</option>`).join('')}</select></div>`).join('') || '<span class="muted small">（沒有組員）</span>'}</div>
    </div>`;
  }).join('')}</div>
  <div class="actionbar" style="margin-top:16px"><button class="btn primary lg" data-act="intro">開始冒險：播放故事開場</button></div>`;
}

function renderLevel(ph) {
  const li = lvlIdx();
  const lv = curLevel();
  const last = li === R.game.levels.length - 1;
  const t = R.state.timer || {};
  const ids = teamIds();
  const canVote = lv.vote !== false && ids.length >= 3;
  let bar = '';
  if (ph === 'play') bar = `<button class="btn primary" data-act="reveal">📣 公布各組答案</button><button class="btn sm" data-act="redistribute">🔄 重新分配資訊卡（依在線組員）</button>`;
  if (ph === 'reveal') bar = `
    ${lv.vote !== false ? (canVote ? `<button class="btn" data-act="vote-open">🗳️ 開放學生投票</button>` : `<span class="muted small">只有 ${ids.length} 組，改由老師評選優勝：</span>${ids.map((x) => `<button class="btn sm" data-act="pick-winner" data-team="${x}">${esc(R.teams[x].name)}</button>`).join('')}`) : ''}
    <button class="btn sm" data-act="back-play">↩︎ 回到作答</button>
    <span class="grow"></span>
    <button class="btn primary" data-act="${last ? 'ending' : 'next'}" ${confirmArm.next ? 'style="outline:2px solid #fff"' : ''}>${last ? '🏆 結束冒險，前往頒獎' : `下一關：${esc(R.game.levels[li + 1].title)} →`}</button>`;
  if (ph === 'vote') bar = `<span>🗳️ 投票進行中</span><button class="btn primary" data-act="vote-close">結束投票並頒發 +${R.game.settings?.voteBonus ?? 5}</button><button class="btn sm" data-act="vote-skip">略過投票</button>`;

  return `
  <div class="main-head">
    <div><div class="eyebrow">第 ${li + 1} 關 · ${C.TYPE_LABEL[lv.type] || ''}</div><h1>${esc(lv.title)}</h1></div>
    <div class="timer-box">
      <span class="timer" data-timer>--:--</span>
      ${t.running ? '<button class="btn sm" data-act="t-pause">⏸ 暫停</button>' : '<button class="btn sm ok" data-act="t-start">▶ 開始倒數</button>'}
      <button class="btn sm" data-act="t-add">+15秒</button>
      <button class="btn sm" data-act="t-end">結束作答</button>
      <button class="btn sm" data-act="t-reset" title="重設為原本秒數">↺</button>
    </div>
  </div>
  <div class="parch" style="margin-bottom:14px"><b class="serif">${esc(lv.story)}</b><div class="muted" style="margin-top:4px">${esc(lv.task)}</div>
    ${lv.showPattern && lv.pattern ? `<div style="margin-top:6px">句型提示：<b>${esc(lv.pattern)}</b></div>` : '<div class="muted small" style="margin-top:6px">本關不顯示句型提示</div>'}</div>
  <div class="actionbar">${bar}</div>
  ${ph === 'vote' ? renderTally() : ''}
  <div class="teams">${ids.map((tid) => renderTeamCard(tid, ph)).join('')}</div>`;
}

function renderTally() {
  const votes = R.votes[lvlIdx()] || {};
  const counts = {}; teamIds().forEach((t) => (counts[t] = 0));
  Object.values(votes).forEach((t) => { if (counts[t] != null) counts[t]++; });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const voters = activePlayers().filter(([, p]) => p.team).length;
  return `<div class="panel" style="margin-bottom:14px"><div class="row between"><b>投票結果</b><span class="muted small">已投 ${total} / ${voters}</span></div>
    ${teamIds().map((t) => `<div class="tally" style="--c:${R.teams[t].color}"><span style="width:70px">${esc(R.teams[t].name)}</span><div class="bar" style="width:${total ? (counts[t] / total) * 70 : 0}%"></div><b>${counts[t]}</b></div>`).join('')}</div>`;
}

function renderTeamCard(tid, ph) {
  const team = R.teams[tid];
  const s = ls(tid);
  const lv = curLevel();
  const mem = E.teamMembers(R.players, tid);
  const onlineUids = mem.filter((m) => m.online !== false).map((m) => m.uid);
  const byUid = {}; mem.forEach((m) => (byUid[m.uid] = secretOf(m.uid)));
  const missing = E.checkCompleteness(lv, byUid, onlineUids, team.inventory, null);
  const ans = s.answer;
  const submitted = ans && ans.rev === s.revOpen;
  const waitingRevise = ans && s.revOpen > ans.rev;
  const items = Object.keys(s.items || {}).filter((k) => s.items[k]).map((k) => (lv.items || []).find((x) => x.id === k)).filter(Boolean);
  const opts = R.game.settings?.scoreOptions || [5, 10, 15];
  const answerer = R.players[s.answerer];
  return `<div class="tcard" style="--c:${team.color}">
    <div class="tcard-h">
      <span class="team-chip" style="--c:${team.color}">${esc(team.name)}</span>
      <span class="small">${C.hearts(team.hearts ?? 0, R.game.settings?.hearts || 3)}</span>
      ${submitted ? '<span class="status sub">已提交</span>' : waitingRevise ? '<span class="status rev">訂正中</span>' : '<span class="status">討論中</span>'}
      <span class="score">${team.score || 0}<span class="small muted"> 分</span></span>
    </div>
    <div class="tcard-b">
      <div class="${ans ? 'answer' : 'answer empty'}">${ans ? esc(ans.text) : '尚未提交答案'}</div>
      ${items.length ? `<div class="small">選擇：${items.map((x) => `${x.emoji} ${esc(x.name)}`).join('、')}</div>` : ''}
      <div class="row small muted">${s.hint ? '<span class="tag">💡 已用提示</span>' : ''}${s.extraTime ? `<span class="tag">⏱ +${s.extraTime}秒</span>` : ''}${ans && ans.rev > 0 ? `<span class="tag">第 ${ans.rev + 1} 次作答</span>` : ''}${s.vote ? `<span class="tag">🗳️ 投票 +${s.vote}</span>` : ''}</div>
      <div class="scorebtns">
        ${opts.map((p) => `<button class="btn sm ${s.base === p ? 'sel' : ''}" data-act="score" data-team="${tid}" data-p="${p}">+${p}</button>`).join('')}
        <button class="btn sm danger" data-act="revise" data-team="${tid}" title="開放重新作答，不扣愛心">請訂正</button>
      </div>
      <div class="row small"><span class="muted">額外加分</span>
        <button class="btn sm" data-act="bonus" data-team="${tid}" data-d="-1">−1</button><b>${s.bonus || 0}</b>
        <button class="btn sm" data-act="bonus" data-team="${tid}" data-d="1">+1</button>
        <span class="muted" style="margin-left:auto">愛心</span>
        <button class="btn sm" data-act="heart" data-team="${tid}" data-d="-1">−</button><button class="btn sm" data-act="heart" data-team="${tid}" data-d="1">+</button>
      </div>
      ${lv.reward && s.base > 0 ? `<div class="small ok-box">已獲得道具：${lv.reward.emoji} ${esc(lv.reward.name)}</div>` : ''}
      <div class="divider" style="margin:4px 0"></div>
      <div class="row small"><span class="muted">本關作答者</span>
        <select data-answerer="${tid}" style="width:auto;padding:4px 8px;font-size:.85rem">${mem.map((m) => `<option value="${m.uid}" ${m.uid === s.answerer ? 'selected' : ''}>${esc(m.avatar + ' ' + m.name)}${m.online === false ? '（離線）' : ''}</option>`).join('')}</select>
        ${answerer && answerer.online === false ? '<span class="warn-box">作答者離線</span>' : ''}</div>
      ${missing.length ? `<div class="warn-box">⚠ 有 ${missing.length} 張必要資訊卡在離線組員手上 <button class="btn sm" data-act="redistribute" data-team="${tid}">重新分配</button></div>` : '<div class="ok-box small">✓ 資訊完整</div>'}
      <details><summary class="small muted" style="cursor:pointer">組員與資訊卡（${mem.length} 人）</summary>
        <div class="stack" style="gap:8px;margin-top:8px">${mem.map((m) => `<div class="mem ${m.uid === s.answerer ? 'ans' : ''}"><span class="avatar">${esc(m.avatar)}</span><div><span class="nm">${esc(m.name)}</span> <span class="dot ${m.online === false ? 'off' : ''}"></span>${m.uid === s.answerer ? ' ★' : ''}
          <div class="cardtxt">${secretOf(m.uid).map((c) => (c.title ? `【${esc(c.title)}】` : '') + esc(c.text)).join('<br>') || '（本關沒有資訊卡，下一關會加入）'}</div></div></div>`).join('')}</div>
      </details>
    </div>
  </div>`;
}

function renderEnding() {
  const rk = E.ranking(R.teams);
  return `
  <div class="main-head"><div><div class="eyebrow">冒險完成</div><h1>🏆 最終排名</h1></div>
    <div class="row"><button class="btn" data-act="export">⬇ 匯出成績與答案（CSV）</button><button class="btn sm" data-act="back-last">↩︎ 回到最後一關</button></div></div>
  <div class="panel"><table class="t"><thead><tr><th>名次</th><th>隊伍</th><th>組員</th>${R.game.levels.map((l, i) => `<th>第${i + 1}關</th>`).join('')}<th>總分</th></tr></thead>
  <tbody>${rk.map((t, i) => `<tr><td>${i + 1}</td><td><span class="team-chip" style="--c:${t.color}">${esc(t.name)}</span></td>
    <td class="small">${E.teamMembers(R.players, t.id).map((m) => esc(m.name)).join('、')}</td>
    ${R.game.levels.map((l, li) => { const s = ls(t.id, li); return `<td class="small">${(s.base || 0) + (s.bonus || 0) + (s.vote || 0)}</td>`; }).join('')}
    <td><b>${t.score || 0}</b></td></tr>`).join('')}</tbody></table></div>
  <p class="muted small">投影端正在播放頒獎畫面。所有答案也可以在 CSV 中查看。</p>`;
}

function renderRight(ph) {
  const lv = curLevel();
  let notes = '';
  if (lv && ['play', 'reveal', 'vote'].includes(ph)) {
    const tn = lv.teacherNotes || {};
    const hasVars = /\{\w+\}/.test(tn.reference || '');
    const refs = hasVars
      ? teamIds().map((t) => `<p><span class="team-chip" style="--c:${R.teams[t].color}">${esc(R.teams[t].name)}</span><br>${esc(E.fill(tn.reference, E.computeVars(lv, ls(t).n || E.teamMembers(R.players, t).length)))}</p>`).join('')
      : `<p>${esc(tn.reference || '—')}</p>`;
    notes = `<div class="panel notes"><div class="eyebrow">教師備註 · 第 ${lvlIdx() + 1} 關</div>
      <h4>目標語法</h4><p>${esc(R.game.grammar)}</p>
      <h4>參考答案</h4>${refs}
      <h4>常見錯誤</h4><p>${esc(tn.errors || '—')}</p>
      <h4>引導問題</h4><p>${esc(tn.questions || '—')}</p></div>`;
  }
  const log = R.log.slice(-8).reverse();
  return `${notes}
    <div class="panel"><div class="eyebrow" style="margin-bottom:6px">求助與事件</div>${log.length ? log.map((l) => `<div class="logline">${esc(l)}</div>`).join('') : '<div class="muted small">學生使用愛心求助時會顯示在這裡。</div>'}</div>
    <div class="panel stack"><div class="eyebrow">工具</div>
      <button class="btn sm" data-act="export">⬇ 匯出 CSV</button>
      ${ph !== 'ending' && ph !== 'lobby' ? `<button class="btn sm danger" data-act="ending">${confirmArm.ending ? '再按一次確認結束' : '提前結束遊戲'}</button>` : ''}
      <a class="btn sm" href="${link('teacher.html')}">回到教師首頁</a>
    </div>`;
}

// ───────────────────────── 事件 ─────────────────────────
function bind() {
  $('#copy-link')?.addEventListener('click', () => { navigator.clipboard?.writeText(C.joinUrl(R.code)); C.toast('已複製加入連結'); });
  $$('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act, el.dataset)));
  $$('[data-rename]').forEach((el) => el.addEventListener('change', () => S.set(`rooms/${R.code}/teams/${el.dataset.rename}/name`, el.value.trim() || R.teams[el.dataset.rename].name)));
  $$('[data-move]').forEach((el) => el.addEventListener('change', () => S.set(`rooms/${R.code}/players/${el.dataset.move}/team`, el.value || null)));
  $('#team-count')?.addEventListener('change', (e) => { if (R.state.phase === 'lobby') setTeamCount(Number(e.target.value)); });
  $$('[data-answerer]').forEach((el) => el.addEventListener('change', () => { S.set(`rooms/${R.code}/levelState/${lvlIdx()}/${el.dataset.answerer}/answerer`, el.value); C.toast('已更換作答者'); }));
}

async function act(a, d) {
  const base = `rooms/${R.code}`;
  const li = lvlIdx();
  try {
    switch (a) {
      case 'remove': await S.set(`${base}/players/${d.uid}/removed`, true); break;
      case 'group': await group(Number($('#team-count').value) || teamIds().length || 3); break;
      case 'confirm-teams': await confirmTeams(); break;
      case 'regroup': await group(teamIds().length); break;
      case 'assign-late': {
        const teams = { ...R.teams }; const players = JSON.parse(JSON.stringify(R.players));
        const up = {};
        for (const [uid] of unassigned()) { const t = E.smallestTeam(teams, players); players[uid].team = t; up[`${base}/players/${uid}/team`] = t; }
        await S.update('', up); C.toast('已安排組別，下一關會分到資訊卡');
        break;
      }
      case 'intro': await S.update(base, { 'state/phase': 'intro' }); C.sound.play('level'); break;
      case 'start-level': await startLevel(Number(d.i)); break;
      case 'next': await startLevel(li + 1); break;
      case 'reveal': {
        const t = R.state.timer || {};
        const up = { 'state/phase': 'reveal' };
        if (t.running) { up['state/timer/running'] = false; up['state/timer/remaining'] = Math.max(0, t.endsAt - S.now()); }
        await S.update(base, up); C.sound.play('submit');
        break;
      }
      case 'back-play': await S.update(base, { 'state/phase': 'play' }); break;
      case 'vote-open': await S.update(base, { 'state/phase': 'vote' }); break;
      case 'vote-skip': await S.update(base, { 'state/phase': 'reveal' }); break;
      case 'vote-close': await closeVote(); break;
      case 'pick-winner': await awardVote([d.team]); break;
      case 'ending':
        if (R.state.phase !== 'reveal' && !confirmArm.ending) { confirmArm.ending = true; setTimeout(() => { confirmArm.ending = false; schedule(); }, 3000); schedule(); return; }
        await S.update(base, { 'state/phase': 'ending', 'state/timer/running': false }); C.sound.play('fanfare');
        break;
      case 'back-last': await S.update(base, { 'state/phase': 'reveal' }); break;
      case 'score': await setScore(d.team, { base: Number(d.p) }); C.sound.play('coin'); break;
      case 'bonus': await setScore(d.team, { bonus: (ls(d.team).bonus || 0) + Number(d.d) }); break;
      case 'heart': {
        const h = Math.max(0, Math.min(9, (R.teams[d.team].hearts ?? 0) + Number(d.d)));
        await S.set(`${base}/teams/${d.team}/hearts`, h); break;
      }
      case 'revise': {
        const s = ls(d.team);
        if (!s.answer) { C.toast('這組還沒有提交答案'); break; }
        await S.set(`${base}/levelState/${li}/${d.team}/revOpen`, (s.revOpen || 0) + 1);
        addLog(`${R.teams[d.team].name}：老師開放訂正`);
        if (R.state.phase !== 'play') await S.update(base, { 'state/phase': 'play' });
        break;
      }
      case 'redistribute': await distribute(li, d.team ? [d.team] : teamIds(), true); C.toast('已重新分配資訊卡'); break;
      case 't-start': { const t = R.state.timer; await S.update(base, { 'state/timer/running': true, 'state/timer/endsAt': S.now() + (t.remaining ?? t.duration) }); break; }
      case 't-pause': { const t = R.state.timer; await S.update(base, { 'state/timer/running': false, 'state/timer/remaining': Math.max(0, t.endsAt - S.now()) }); break; }
      case 't-add': { const t = R.state.timer; await S.update(base, t.running ? { 'state/timer/endsAt': t.endsAt + 15000 } : { 'state/timer/remaining': (t.remaining || 0) + 15000 }); break; }
      case 't-end': await S.update(base, { 'state/timer/running': false, 'state/timer/remaining': 0 }); C.sound.play('alarm'); break;
      case 't-reset': await S.update(base, { 'state/timer/running': false, 'state/timer/remaining': R.state.timer.duration }); break;
      case 'export': exportCsv(); break;
    }
  } catch (e) { console.error(e); C.toast('操作失敗：' + e.message, 'bad'); }
}

async function setTeamCount(count) {
  const next = E.makeTeams(count);
  Object.entries(next).forEach(([id, t]) => { if (R.teams[id]) next[id] = { ...t, name: R.teams[id].name }; });
  withHearts(next);
  const up = { [`rooms/${R.code}/teams`]: next };
  activePlayers().forEach(([uid, p]) => { if (p.team && !next[p.team]) up[`rooms/${R.code}/players/${uid}/team`] = null; });
  await S.update('', up);
}

async function confirmTeams() {
  const base = `rooms/${R.code}`;
  const players = JSON.parse(JSON.stringify(R.players));
  const teams = { ...R.teams };
  const up = {};
  // 沒有人的隊伍先移除，再把沒選隊的人放進人數最少的隊伍
  const used = new Set(Object.values(players).filter((p) => !p.removed && p.team && teams[p.team]).map((p) => p.team));
  if (used.size) Object.keys(teams).forEach((t) => { if (!used.has(t)) { delete teams[t]; up[`${base}/teams/${t}`] = null; } });
  for (const [uid] of unassigned()) { const t = E.smallestTeam(teams, players); players[uid].team = t; up[`${base}/players/${uid}/team`] = t; }
  up[`${base}/state/phase`] = 'teams';
  await S.update('', up);
  C.sound.play('level');
}

async function group(count) {
  const uids = activePlayers().map(([u]) => u);
  const teams = E.makeTeams(Math.max(1, count));
  const hearts = R.game.settings?.hearts ?? 3;
  Object.values(teams).forEach((t) => (t.hearts = hearts));
  const assign = E.assignBalanced(uids, Object.keys(teams));
  const up = { [`rooms/${R.code}/teams`]: teams, [`rooms/${R.code}/state/phase`]: 'teams' };
  uids.forEach((u) => (up[`rooms/${R.code}/players/${u}/team`] = assign[u]));
  await S.update('', up);
  C.sound.play('level');
}

async function startLevel(i) {
  const base = `rooms/${R.code}`;
  // 遲到學生自動加入人數最少的隊伍
  const players = JSON.parse(JSON.stringify(R.players));
  const up = {};
  for (const [uid] of unassigned()) { const t = E.smallestTeam(R.teams, players); players[uid].team = t; up[`${base}/players/${uid}/team`] = t; }
  if (Object.keys(up).length) { await S.update('', up); Object.assign(R.players, players); }
  const lv = R.game.levels[i];
  const ms = (lv.time || 60) * 1000;
  await distribute(i, teamIds(), false);
  await S.update(base, { state: { phase: 'play', level: i, levelKey: String(i), timer: { running: false, remaining: ms, duration: ms } } });
  confirmArm.next = false;
  C.sound.play('level');
}

// 分配資訊卡與作答者；keep=true 時保留仍在線的作答者
async function distribute(i, tids, keep) {
  const lv = R.game.levels[i];
  const up = {};
  for (const t of tids) {
    const all = E.teamMembers(R.players, t);
    let mem = all.filter((m) => m.online !== false);
    if (!mem.length) mem = all;
    const prev = ls(t, i);
    let answerer = keep && prev.answerer && mem.some((m) => m.uid === prev.answerer) ? prev.answerer : E.pickAnswerer(mem, i);
    const vars = E.computeVars(lv, mem.length);
    const { byUid } = E.distributeCards(lv, mem.map((m) => m.uid), vars, (R.teams[t] || {}).inventory, answerer);
    const p = `rooms/${R.code}/levelState/${i}/${t}`;
    if (keep && prev.answerer) { up[`${p}/answerer`] = answerer; up[`${p}/n`] = mem.length; }
    else up[p] = { answerer, n: mem.length, revOpen: 0, extraTime: 0, hint: false };
    for (const m of all) up[`secrets/${R.code}/${m.uid}/${i}`] = byUid[m.uid] ? { cards: byUid[m.uid] } : null;
  }
  await S.update('', up);
}

async function setScore(tid, patch) {
  const li = lvlIdx();
  const lv = curLevel();
  const p = `rooms/${R.code}/levelState/${li}/${tid}`;
  const next = JSON.parse(JSON.stringify(R.levelState || {}));
  next[li] = next[li] || {}; next[li][tid] = { ...(next[li][tid] || {}), ...patch };
  const up = {};
  for (const [k, v] of Object.entries(patch)) up[`${p}/${k}`] = v;
  up[`rooms/${R.code}/teams/${tid}/score`] = E.teamTotal(next, tid);
  if (patch.base > 0 && lv.reward) up[`rooms/${R.code}/teams/${tid}/inventory/${lv.reward.id}`] = true;
  await S.update('', up);
  if (patch.base != null) S.push(`rooms/${R.code}/log`, { at: S.now(), level: li, team: tid, kind: 'base', value: patch.base });
}

async function closeVote() {
  const votes = R.votes[lvlIdx()] || {};
  const counts = {};
  Object.values(votes).forEach((t) => (counts[t] = (counts[t] || 0) + 1));
  const max = Math.max(0, ...Object.values(counts));
  const winners = max ? Object.keys(counts).filter((t) => counts[t] === max && R.teams[t]) : [];
  await awardVote(winners);
}

async function awardVote(winners) {
  const li = lvlIdx();
  const bonus = R.game.settings?.voteBonus ?? 5;
  const next = JSON.parse(JSON.stringify(R.levelState || {}));
  next[li] = next[li] || {};
  const up = {};
  teamIds().forEach((t) => {
    const v = winners.includes(t) ? bonus : 0;
    next[li][t] = { ...(next[li][t] || {}), vote: v };
    up[`rooms/${R.code}/levelState/${li}/${t}/vote`] = v;
  });
  teamIds().forEach((t) => (up[`rooms/${R.code}/teams/${t}/score`] = E.teamTotal(next, t)));
  up[`rooms/${R.code}/state/phase`] = 'reveal';
  up[`rooms/${R.code}/state/voteWinners`] = winners.length ? winners : null;
  await S.update('', up);
  C.sound.play('coin');
  C.toast(winners.length ? `投票優勝：${winners.map((t) => R.teams[t].name).join('、')}` : '沒有人投票');
}

// ── 學生的愛心求助：由教師端驗證並執行，學生無法直接修改愛心或時間
const handled = new Set();
async function processRequests() {
  for (const [id, req] of Object.entries(R.requests || {})) {
    if (handled.has(id)) continue;
    handled.add(id);
    await S.remove(`rooms/${R.code}/requests/${id}`);
    const team = R.teams[req.team];
    const li = lvlIdx();
    if (!team || req.level !== li || R.state.phase !== 'play') continue;
    const s = ls(req.team);
    const who = (R.players[req.uid] || {}).name || '';
    if ((team.hearts ?? 0) <= 0) { addLog(`${team.name}：愛心不足（${who}）`); continue; }
    const p = `rooms/${R.code}/levelState/${li}/${req.team}`;
    const up = {};
    if (req.type === 'hint') { if (s.hint) continue; up[`${p}/hint`] = true; addLog(`${team.name}：${who} 用愛心取得提示`); }
    else if (req.type === 'time') { up[`${p}/extraTime`] = (s.extraTime || 0) + 15; addLog(`${team.name}：${who} 用愛心延長 15 秒`); }
    else if (req.type === 'revise') {
      if (!s.answer || s.answer.rev !== s.revOpen) continue;
      up[`${p}/revOpen`] = (s.revOpen || 0) + 1; addLog(`${team.name}：${who} 用愛心換取修改答案`);
    } else continue;
    up[`rooms/${R.code}/teams/${req.team}/hearts`] = team.hearts - 1;
    await S.update('', up);
  }
}
function addLog(msg) { R.log.push(new Date().toLocaleTimeString().slice(0, 8) + ' ' + msg); schedule(); }

// ── 倒數顯示
let lastSec = null;
function tickTimer() {
  const ms = C.remainingMs(R.state.timer, S.now());
  $$('[data-timer]').forEach((el) => {
    el.textContent = ['play', 'reveal', 'vote'].includes(R.state.phase) ? C.fmt(ms) : '--:--';
    el.classList.toggle('low', R.state.phase === 'play' && ms != null && ms <= 10000 && ms > 0);
  });
  const sec = ms == null ? null : Math.ceil(ms / 1000);
  if (R.state.timer?.running && sec === 0 && lastSec > 0) C.sound.play('alarm');
  lastSec = sec;
}

// ── 匯出 CSV
function exportCsv() {
  const rows = [['隊伍', '關卡', '關卡名稱', '作答者', '答案', '作答次數', '選擇', '基本分', '額外加分', '投票獎勵', '本關小計']];
  teamIds().forEach((t) => R.game.levels.forEach((lv, i) => {
    const s = ls(t, i);
    const items = Object.keys(s.items || {}).filter((k) => s.items[k]).map((k) => ((lv.items || []).find((x) => x.id === k) || {}).name || k).join(' / ');
    rows.push([R.teams[t].name, i + 1, lv.title, (R.players[s.answerer] || {}).name || '', s.answer?.text || '', s.answer ? s.answer.rev + 1 : 0, items, s.base || 0, s.bonus || 0, s.vote || 0, (s.base || 0) + (s.bonus || 0) + (s.vote || 0)]);
  }));
  rows.push([]);
  rows.push(['名次', '隊伍', '總分', '組員']);
  E.ranking(R.teams).forEach((t, i) => rows.push([i + 1, t.name, t.score || 0, E.teamMembers(R.players, t.id).map((m) => m.name).join('、')]));
  const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `LinguaQuest_${R.game.title}_${R.code}.csv`;
  a.click();
}
