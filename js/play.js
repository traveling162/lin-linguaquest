import { initStore, link } from './store.js';
import * as C from './common.js';
import * as E from './engine.js';

const { $, $$, esc } = C;
let code = (C.qs('room') || '').trim();
let S;
const P = { meta: undefined, game: null, players: {}, teams: {}, state: {}, levelState: {}, secrets: {}, votes: {} };
let myAvatar = C.AVATARS[Math.floor(Math.random() * C.AVATARS.length)];
let pending = false, lastKey = '', prevScore = null, prevInv = null, celebrated = false, armed = null, draft = '';
let unsubs = [];

C.muteButton($('#mute'));
boot();

async function boot() {
  try { S = await initStore('student'); }
  catch (e) { $('#app').innerHTML = `<div class="bigmsg"><div class="e">📡</div><h2>連不上伺服器</h2><p class="muted">${esc(e.message)}</p></div>`; return; }
  C.demoBanner(S);
  if (!code) return askCode();
  listen();
}

function askCode(msg = '') {
  $('#app').innerHTML = `
  <form class="panel stack rise" id="cf" style="margin-top:30px">
    <div class="eyebrow">加入遊戲</div>
    <h2 style="font-size:1.6rem">輸入房間代碼</h2>
    ${msg ? `<div class="small" style="color:#f0b2aa">${esc(msg)}</div>` : ''}
    <input id="code" inputmode="numeric" maxlength="5" style="font-size:2rem;text-align:center;letter-spacing:.4em;font-family:var(--serif)" autocomplete="off">
    <button class="btn primary" type="submit">下一步</button>
  </form>`;
  $('#cf').onsubmit = (e) => {
    e.preventDefault();
    code = $('#code').value.replace(/\D/g, '');
    if (code.length !== 5) return;
    history.replaceState(null, '', link('play.html?room=' + code));
    listen();
  };
}

function listen() {
  unsubs.forEach((u) => u && u());
  const base = `rooms/${code}`;
  const sub = (path, k) => unsubs.push(S.on(path, (v) => { P[k] = k === 'meta' ? v : (v || {}); schedule(); }));
  sub(`${base}/meta`, 'meta');
  sub(`${base}/game`, 'game');
  sub(`${base}/players`, 'players');
  sub(`${base}/teams`, 'teams');
  sub(`${base}/state`, 'state');
  sub(`${base}/levelState`, 'levelState');
  sub(`${base}/votes`, 'votes');
  sub(`secrets/${code}/${S.uid}`, 'secrets');
  setInterval(tick, 250);
}

function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA/.test(a.tagName) && $('#app').contains(a)) { a.addEventListener('blur', () => setTimeout(schedule, 120), { once: true }); return; }
    render();
  });
}

// ───────── 衍生資料
const me = () => P.players[S.uid];
const myTeam = () => (me() && me().team && P.teams[me().team]) ? me().team : null;
const li = () => (typeof P.state.level === 'number' ? P.state.level : -1);
const myLs = () => ((P.levelState[li()] || {})[myTeam()]) || {};

function render() {
  if (P.meta === undefined) return;
  if (P.meta === null) return askCode(`找不到房間 ${code}，請再確認一次。`);
  if (!P.game || !P.game.levels) return;
  const p = me();
  if (!p) return joinForm();
  if (p.removed) { $('#app').innerHTML = `<div class="bigmsg"><div class="e">🚪</div><h2>你已離開這個房間</h2><p class="muted">如果這是錯誤，請告訴老師。</p></div>`; return; }

  const team = myTeam() ? P.teams[myTeam()] : null;
  $('#hearts').innerHTML = team ? C.hearts(team.hearts ?? 0, P.game.settings?.hearts || 3) : '';
  const ph = P.state.phase || 'lobby';
  const key = ph + ':' + li() + ':' + (team ? myTeam() : '');
  const fresh = key !== lastKey;
  if (fresh) { armed = null; if (lastKey && ph !== 'lobby') C.sound.play(ph === 'ending' ? 'fanfare' : 'level'); }
  lastKey = key;

  const id = `<div class="idbar"><span class="avatar">${esc(p.avatar)}</span><div class="grow"><div class="nm">${esc(p.name)}</div>${team ? `<span class="team-chip" style="--c:${team.color}">${esc(team.name)}</span>` : '<span class="muted small">等待分組</span>'}</div>
    ${team ? `<div class="center"><div class="muted small">本隊分數</div><div class="serif" style="font-size:1.8rem;font-weight:900" id="myscore">${prevScore ?? team.score ?? 0}</div></div>` : ''}</div>`;

  let html = '';
  if (ph === 'lobby' || !team) html = waiting(ph, team);
  else if (ph === 'teams') html = teamReveal(team);
  else if (ph === 'intro') html = `<div class="parch rise" style="font-family:var(--serif);font-size:1.15rem;line-height:1.9"><div class="eyebrow" style="color:#7a6236">${esc(P.game.chapter || '')}</div><h2 style="font-size:1.6rem;margin:4px 0 8px">${esc(P.game.title)}</h2>${C.nl2br(P.game.intro)}</div><div style="margin-top:14px">${C.mapSvg(P.game.levels, 0, { compact: true })}</div><p class="muted center">請看投影幕，老師馬上開始第一關。</p>`;
  else if (ph === 'play') html = playView(team);
  else if (ph === 'reveal') html = revealView(team);
  else if (ph === 'vote') html = voteView(team);
  else if (ph === 'ending') html = endingView(team);

  $('#app').innerHTML = `<div class="${fresh ? '' : 'static'}">${id}${html}${team && ph !== 'lobby' ? bag(team) : ''}</div>`;
  bindPlay();
  animateScore(team);
  tick();
  if (ph === 'ending' && !celebrated) { celebrated = true; C.confetti(5000); }
}

function joinForm() {
  if ($('#jf')) return;
  $('#app').innerHTML = `
  <form class="stack rise" id="jf" style="margin-top:10px">
    <div class="center"><div class="eyebrow">房間 ${esc(code)}</div><h2 style="font-size:1.7rem;margin-top:4px">${esc(P.game.title)}</h2><div class="muted small">${esc(P.game.grammar)}</div></div>
    <div class="center"><span class="avatar lg" id="preview" style="margin:6px auto">${myAvatar}</span></div>
    <label class="f">你的名字<input id="nm" maxlength="12" autocomplete="off" placeholder="例如：小明" required></label>
    <div class="f"><span class="small muted">選擇頭像</span><div class="avatar-grid">${C.AVATARS.map((a) => `<button type="button" data-av="${a}" aria-pressed="${a === myAvatar}">${a}</button>`).join('')}</div></div>
    <button class="btn primary lg" type="submit">加入冒險</button>
  </form>`;
  $$('[data-av]').forEach((b) => b.onclick = () => { myAvatar = b.dataset.av; $('#preview').textContent = myAvatar; $$('[data-av]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.av === myAvatar)); });
  $('#jf').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#nm').value.trim().slice(0, 12);
    if (!name) return;
    $('#jf button[type=submit]').disabled = true;
    try {
      await S.set(`rooms/${code}/players/${S.uid}`, { name, avatar: myAvatar, joinedAt: S.now(), online: true });
      presenceOn = true;
      S.presence(`rooms/${code}/players/${S.uid}/online`);
      C.sound.play('join');
    } catch (err) { C.toast('加入失敗：' + err.message, 'bad'); $('#jf button[type=submit]').disabled = false; }
  };
}

let presenceOn = false;
function waiting(ph, team) {
  if (!presenceOn) { presenceOn = true; S.presence(`rooms/${code}/players/${S.uid}/online`); }
  const n = Object.values(P.players).filter((x) => !x.removed).length;
  return `<div class="bigmsg rise"><div class="e">🏝️</div><h2>${ph === 'lobby' ? '等待其他冒險者' : '老師正在幫你安排隊伍'}</h2>
    <p class="muted">${ph === 'lobby' ? `已經有 ${n} 位同學加入。老師分組以後，你會看到你的隊伍。` : '下一關開始時，你就會加入隊伍。'}</p></div>`;
}

function teamReveal(team) {
  if (!presenceOn) { presenceOn = true; S.presence(`rooms/${code}/players/${S.uid}/online`); }
  const mates = E.teamMembers(P.players, myTeam());
  return `<div class="teamreveal pop" style="--c:${team.color}"><div class="eyebrow" style="color:#fff">你的隊伍</div><h2 class="serif">${esc(team.name)}</h2>
    <div class="mates">${mates.map((m) => `<span>${esc(m.avatar)} ${esc(m.name)}</span>`).join('')}</div></div>
    <p class="muted center" style="margin-top:16px">請和組員坐在一起，看投影幕。</p>`;
}

function playView(team) {
  if (!presenceOn) { presenceOn = true; S.presence(`rooms/${code}/players/${S.uid}/online`); }
  const i = li();
  const lv = P.game.levels[i];
  const s = myLs();
  const cards = ((P.secrets[i] || {}).cards) || [];
  const isAns = s.answerer === S.uid;
  const ansP = P.players[s.answerer];
  const submitted = s.answer && s.answer.rev === s.revOpen;
  const reviseOpen = s.answer && s.revOpen > s.answer.rev;
  const timeUp = remaining() === 0;
  const sel = s.items || {};
  const nSel = Object.values(sel).filter(Boolean).length;
  const hearts = team.hearts ?? 0;

  let ansHtml;
  if (isAns && (!submitted)) {
    ansHtml = `<div class="sec-h">${reviseOpen ? '✏️ 請修改你們的答案' : '✍️ 由你送出全組的答案'}</div>
      ${reviseOpen ? `<div class="sent" style="opacity:.6;font-size:1rem;margin-bottom:8px">上次：${esc(s.answer.text)}</div>` : ''}
      <div class="answerbox stack"><textarea id="ans" maxlength="300" placeholder="請和組員討論，用「${esc(P.game.grammar)}」寫一個句子" ${timeUp ? 'disabled' : ''}>${esc(draft || (reviseOpen ? s.answer.text : ''))}</textarea>
      <button class="btn primary lg" id="send" ${timeUp ? 'disabled' : ''}>${timeUp ? '時間到了' : '送出答案'}</button></div>`;
  } else if (submitted) {
    ansHtml = `<div class="sec-h">✅ 已送出</div><div class="sent pop">${esc(s.answer.text)}</div><p class="muted small center">等老師公布答案。</p>`;
  } else {
    ansHtml = `<div class="sec-h">✍️ 作答</div><div class="panel small" style="padding:12px 14px">本關由 <b>${ansP ? esc(ansP.avatar + ' ' + ansP.name) : '組員'}</b> 送出答案。請把你的資訊告訴大家，一起想句子！</div>${reviseOpen ? '<p class="small" style="color:#f3d39c">老師請你們訂正答案。</p>' : ''}`;
  }

  return `
  <div class="lvtitle"><div><div class="eyebrow">第 ${i + 1} 關 / ${P.game.levels.length}</div><h2>${esc(lv.title)}</h2></div><span class="timer" data-timer>--:--</span></div>
  ${lv.image ? `<img src="${esc(lv.image)}" alt="" style="width:100%;border-radius:14px;margin-bottom:10px;max-height:180px;object-fit:cover">` : ''}
  <p style="margin:0 0 12px">${esc(lv.story)}</p>
  ${cards.length ? `<div class="parch secret rise">${cards.map((c) => `<div class="c">${c.title ? `<span class="role">${esc(c.title)}</span><br>` : ''}${esc(c.text)}</div>`).join('')}
    <div class="foot">${isAns ? '<b>本關由你送出答案</b>，也請告訴組員你的資訊。' : '請告訴你的組員。'}</div></div>` : `<div class="panel small muted">本關沒有秘密資訊，請和組員一起看題目。</div>`}
  <p class="muted" style="margin:12px 0 8px">${esc(lv.task)}</p>
  ${lv.showPattern && lv.pattern ? `<div class="patternbox">${esc(lv.pattern)}${lv.example ? `<div class="muted small">例：${esc(lv.example)}</div>` : ''}</div>` : ''}
  ${s.hint && lv.hint ? `<div class="patternbox pop" style="margin-top:8px">💡 ${esc(lv.hint)}</div>` : ''}
  ${(lv.items || []).length ? `<div class="sec-h">🎒 選擇${lv.maxPick ? `（最多 ${lv.maxPick} 個，全組共用）` : ''}</div>
    <div class="items">${lv.items.map((x) => `<button class="item ${sel[x.id] ? 'on' : ''}" data-item="${x.id}" ${submitted ? 'disabled' : ''}><span class="e">${x.emoji}</span><span class="n">${esc(x.name)}</span>${x.note ? `<span class="note">${esc(x.note)}</span>` : ''}</button>`).join('')}</div>` : ''}
  ${ansHtml}
  <div class="sec-h">♥ 用愛心求助（全隊還有 ${hearts} 顆）</div>
  <div class="helps">
    <button class="btn" data-help="hint" ${hearts <= 0 || s.hint || !lv.hint ? 'disabled' : ''}><b>💡</b>取得提示</button>
    <button class="btn" data-help="time" ${hearts <= 0 ? 'disabled' : ''}><b>⏱</b>+15 秒</button>
    <button class="btn" data-help="revise" ${hearts <= 0 || !submitted ? 'disabled' : ''}><b>✏️</b>修改答案</button>
  </div>
  ${armed ? `<div class="confirm">要用 1 顆愛心${{ hint: '取得提示', time: '延長 15 秒', revise: '修改答案' }[armed]}嗎？ <button class="btn sm primary" id="help-ok">確定</button> <button class="btn sm" id="help-no">取消</button></div>` : ''}
  <p class="muted small" style="margin-top:8px">愛心用完也可以繼續玩，老師請你們訂正時不需要愛心。</p>`;
}

function revealView(team) {
  const s = myLs();
  const pts = (s.base || 0) + (s.bonus || 0) + (s.vote || 0);
  const lv = P.game.levels[li()];
  const winners = P.state.voteWinners || [];
  return `<div class="bigmsg rise"><div class="e">📣</div><h2>請看投影幕</h2><p class="muted">大家一起比較各組的答案。</p></div>
    <div class="sec-h">我們的答案</div><div class="sent">${s.answer ? esc(s.answer.text) : '（沒有提交答案）'}</div>
    ${pts ? `<div class="center pop" style="margin-top:14px"><span class="serif gold" style="font-size:2rem;font-weight:900">+${pts}</span><div class="muted small">本關得分</div></div>` : ''}
    ${s.base > 0 && lv.reward ? `<div class="center small" style="margin-top:6px">獲得道具：${lv.reward.emoji} ${esc(lv.reward.name)}</div>` : ''}
    ${winners.includes(myTeam()) ? '<div class="center pop" style="margin-top:10px">🏅 你們是本關投票優勝！</div>' : ''}`;
}

function voteView(team) {
  const i = li();
  const mine = (P.votes[i] || {})[S.uid];
  const others = Object.keys(P.teams).filter((t) => t !== myTeam()).sort((a, b) => P.teams[a].order - P.teams[b].order);
  return `<div class="center" style="margin-bottom:12px"><div class="eyebrow">全班投票</div><h2 style="font-size:1.5rem">哪一組的辦法最好？</h2><p class="muted small">語法正確、意思清楚、辦法合理。不能投自己的隊伍。</p></div>
    ${others.map((t) => { const s = (P.levelState[i] || {})[t] || {}; return `<button class="votebtn" style="--c:${P.teams[t].color}" data-vote="${t}" aria-pressed="${mine === t}" ${mine ? 'disabled' : ''}>
      <span class="team-chip" style="--c:${P.teams[t].color}">${esc(P.teams[t].name)}</span><div class="a">${s.answer ? esc(s.answer.text) : '（沒有答案）'}</div></button>`; }).join('')}
    ${mine ? '<p class="center gold">✓ 你已經投票了</p>' : ''}`;
}

function endingView(team) {
  const rk = E.ranking(P.teams);
  const pos = rk.findIndex((t) => t.id === myTeam()) + 1;
  const medal = ['🏆', '🥈', '🥉'][pos - 1] || '⛵';
  return `<div class="bigmsg pop"><div class="e" style="font-size:4.5rem">${medal}</div><h2>${pos === 1 ? '冠軍！' : `第 ${pos} 名`}</h2>
    <p class="serif" style="font-size:1.1rem">${esc(P.game.ending || '')}</p>
    <div class="serif gold" style="font-size:2.4rem;font-weight:900">${team.score || 0} 分</div></div>
    <div class="panel stack" style="gap:6px">${rk.map((t, k) => `<div class="row"><b>${k + 1}</b><span class="team-chip" style="--c:${t.color}">${esc(t.name)}</span><span style="margin-left:auto" class="serif">${t.score || 0}</span></div>`).join('')}</div>`;
}

function bag(team) {
  const inv = team.inventory || {};
  const all = {};
  P.game.levels.forEach((l) => { if (l.reward) all[l.reward.id] = l.reward; });
  const have = Object.keys(inv).filter((k) => inv[k] && all[k]);
  const newOnes = prevInv ? have.filter((k) => !prevInv.includes(k)) : [];
  if (newOnes.length) C.sound.play('coin');
  prevInv = have;
  return `<div class="sec-h">🎒 隊伍背包</div><div class="inventory">${have.map((k) => `<span class="inv ${newOnes.includes(k) ? 'new' : ''}" title="${esc(all[k].name)}">${all[k].emoji}</span>`).join('') || '<span class="muted small">還沒有道具。完成任務就能得到道具！</span>'}</div>`;
}

// ───────── 互動
function bindPlay() {
  const ta = $('#ans');
  if (ta) ta.addEventListener('input', () => (draft = ta.value));
  $('#send')?.addEventListener('click', submit);
  $$('[data-item]').forEach((b) => b.addEventListener('click', () => toggleItem(b.dataset.item)));
  $$('[data-help]').forEach((b) => b.addEventListener('click', () => { armed = b.dataset.help; render(); }));
  $('#help-ok')?.addEventListener('click', async () => {
    const type = armed; armed = null;
    await S.push(`rooms/${code}/requests`, { uid: S.uid, team: myTeam(), type, level: li(), at: S.now() });
    C.toast('已送出求助，等一下就好'); render();
  });
  $('#help-no')?.addEventListener('click', () => { armed = null; render(); });
  $$('[data-vote]').forEach((b) => b.addEventListener('click', async () => {
    try { await S.set(`rooms/${code}/votes/${li()}/${S.uid}`, b.dataset.vote); C.sound.play('submit'); }
    catch { C.toast('投票失敗：可能已經投過票了', 'bad'); }
  }));
}

async function submit() {
  const text = ($('#ans').value || '').trim();
  if (!text) { C.toast('請先寫答案'); return; }
  const s = myLs();
  $('#send').disabled = true;
  try {
    await S.set(`rooms/${code}/levelState/${li()}/${myTeam()}/answer`, { text, by: S.uid, rev: s.revOpen || 0, at: S.now() });
    draft = '';
    C.sound.play('submit');
  } catch (e) { C.toast('送出失敗，請再試一次', 'bad'); $('#send').disabled = false; }
}

async function toggleItem(id) {
  const lv = P.game.levels[li()];
  const s = myLs();
  const sel = { ...(s.items || {}) };
  const on = !sel[id];
  const p = `rooms/${code}/levelState/${li()}/${myTeam()}/items`;
  const up = {};
  if (on && lv.maxPick === 1) Object.keys(sel).forEach((k) => { if (sel[k]) up[k] = null; });
  else if (on && lv.maxPick && Object.values(sel).filter(Boolean).length >= lv.maxPick) { C.toast(`最多選 ${lv.maxPick} 個`); return; }
  up[id] = on ? true : null;
  try { await S.update(p, up); C.sound.play('tick'); } catch { C.toast('現在不能選擇', 'bad'); }
}

function remaining() {
  return C.remainingMs(P.state.timer, S.now(), myLs().extraTime || 0);
}

function animateScore(team) {
  const el = $('#myscore');
  if (!el || !team) return;
  const now = team.score || 0;
  if (prevScore != null && now !== prevScore) { C.countTo(el, now); if (now > prevScore) C.sound.play('coin'); }
  else el.textContent = now;
  prevScore = now;
}

let lastSec = null, wasUp = false;
function tick() {
  const el = $('[data-timer]');
  if (!el || !S) return;
  const ms = remaining();
  el.textContent = C.fmt(ms);
  el.classList.toggle('low', P.state.timer?.running && ms <= 10000 && ms > 0);
  const up = ms === 0;
  if (up !== wasUp) { wasUp = up; if (P.state.phase === 'play') schedule(); }
  lastSec = ms == null ? null : Math.ceil(ms / 1000);
}
