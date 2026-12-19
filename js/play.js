import { initStore, link } from './store.js';
import * as C from './common.js';
import * as E from './engine.js';

const { $, $$, esc } = C;
let code = (C.qs('room') || '').trim();
let S;
const P = { meta: undefined, game: null, players: {}, teams: {}, state: {}, levelState: {}, secrets: {}, votes: {} };
let myTeamPick = null;
let myAvatar = C.AVATARS[Math.floor(Math.random() * C.AVATARS.length)];
let pending = false, lastKey = '', prevScore = null, prevInv = null, celebrated = false, armed = null, draft = '';
let unsubs = [];

C.muteButton($('#mute'));
boot();

async function boot() {
  try { S = await initStore('student'); }
  catch (e) { $('#app').innerHTML = `<div class="bigmsg"><div class="e">📡</div><h2>網路有問題</h2><p class="muted">請再試一次。</p></div>`; return; }
  C.demoBanner(S);
  if (!code) return askCode();
  listen();
}

function askCode(msg = '') {
  $('#app').innerHTML = `
  <form class="panel stack rise" id="cf" style="margin-top:30px">
    <h2 style="font-size:1.6rem;text-align:center">房間號碼</h2>
    ${msg ? `<div class="small" style="color:#f0b2aa">${esc(msg)}</div>` : ''}
    <input id="code" inputmode="numeric" maxlength="5" style="font-size:2rem;text-align:center;letter-spacing:.4em;font-family:var(--serif)" autocomplete="off">
    <button class="btn primary lg" type="submit">進入</button>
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
  if (P.meta === null) return askCode('沒有這個房間，請再寫一次。');
  if (!P.game || !P.game.levels) return;
  const p = me();
  if (!p) return joinForm();
  if (p.removed) { $('#app').innerHTML = `<div class="bigmsg"><div class="e">🚪</div><h2>請問老師</h2></div>`; return; }

  const team = myTeam() ? P.teams[myTeam()] : null;
  $('#hearts').innerHTML = team ? C.hearts(team.hearts ?? 0, P.game.settings?.hearts || 3) : '';
  const ph = P.state.phase || 'lobby';
  const key = ph + ':' + li() + ':' + (team ? myTeam() : '');
  const fresh = key !== lastKey;
  if (fresh) { armed = null; if (lastKey && ph !== 'lobby') C.sound.play(ph === 'ending' ? 'fanfare' : 'level'); }
  lastKey = key;

  const id = `<div class="idbar"><span class="avatar">${esc(p.avatar)}</span><div class="grow"><div class="nm">${esc(p.name)}</div>${team ? `<span class="team-chip" style="--c:${team.color}">${esc(team.name)}</span>` : ''}</div>
    ${team ? `<div class="center"><div class="muted small">分數</div><div class="serif" style="font-size:1.8rem;font-weight:900" id="myscore">${prevScore ?? team.score ?? 0}</div></div>` : ''}</div>`;

  let html = '';
  if (ph === 'lobby' || !team) html = waiting(ph, team);
  else if (ph === 'teams') html = teamReveal(team);
  else if (ph === 'intro') html = `<div class="parch rise" style="font-family:var(--serif);font-size:1.15rem;line-height:1.9"><h2 style="font-size:1.6rem;margin:4px 0 8px">${esc(P.game.title)}</h2>${C.nl2br(P.game.intro)}</div><div style="margin-top:14px">${C.mapSvg(P.game.levels, 0, { compact: true })}</div><p class="center" style="font-size:1.1rem">請看大螢幕 👀</p>`;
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

const lobbyTeams = () => (P.state.phase || 'lobby') === 'lobby' ? Object.keys(P.teams || {}).sort((a, b) => P.teams[a].order - P.teams[b].order) : [];
function teamButtons(selected, attr) {
  return lobbyTeams().map((t) => {
    const mem = E.teamMembers(P.players, t);
    return `<button type="button" class="teambtn" style="--c:${P.teams[t].color}" ${attr}="${t}" aria-pressed="${t === selected}">
      <span class="team-chip" style="--c:${P.teams[t].color}">${esc(P.teams[t].name)}</span>
      <span class="tm">${mem.map((m) => `${esc(m.avatar)} ${esc(m.name)}`).join('　') || '—'}</span></button>`;
  }).join('');
}

function joinForm() {
  if ($('#jf')) { renderTeamWrap(); return; }
  $('#app').innerHTML = `
  <form class="stack rise" id="jf" style="margin-top:10px">
    <div class="center"><h2 style="font-size:1.7rem">${esc(P.game.title)}</h2></div>
    <div class="center"><span class="avatar lg" id="preview" style="margin:6px auto">${myAvatar}</span></div>
    <label class="f" style="font-size:1rem">名字<input id="nm" maxlength="12" autocomplete="off" required style="font-size:1.2rem"></label>
    <div class="f"><span style="font-size:1rem;color:var(--muted)">選一個</span><div class="avatar-grid">${C.AVATARS.map((a) => `<button type="button" data-av="${a}" aria-pressed="${a === myAvatar}">${a}</button>`).join('')}</div></div>
    <div id="teamwrap"></div>
    <button class="btn primary lg" type="submit">進入</button>
  </form>`;
  $$('[data-av]').forEach((b) => b.onclick = () => { myAvatar = b.dataset.av; $('#preview').textContent = myAvatar; $$('[data-av]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.av === myAvatar)); });
  renderTeamWrap();
  $('#jf').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#nm').value.trim().slice(0, 12);
    if (!name) return;
    const teams = lobbyTeams();
    if (teams.length && !teams.includes(myTeamPick)) { C.toast('請選一隊'); return; }
    $('#jf button[type=submit]').disabled = true;
    try {
      const rec = { name, avatar: myAvatar, joinedAt: S.now(), online: true };
      if (teams.length) rec.team = myTeamPick;
      await S.set(`rooms/${code}/players/${S.uid}`, rec);
      presenceOn = true;
      S.presence(`rooms/${code}/players/${S.uid}/online`);
      C.sound.play('join');
    } catch (err) { C.toast('請再試一次', 'bad'); $('#jf button[type=submit]').disabled = false; }
  };
}

function renderTeamWrap() {
  const w = $('#teamwrap');
  if (!w) return;
  w.innerHTML = lobbyTeams().length ? `<div class="f"><span style="font-size:1rem;color:var(--muted)">選一隊</span><div class="stack" style="gap:8px">${teamButtons(myTeamPick, 'data-tp')}</div></div>` : '';
  bindTeamPick();
}

function bindTeamPick() {
  $$('[data-tp]').forEach((b) => b.onclick = () => { myTeamPick = b.dataset.tp; $$('[data-tp]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.tp === myTeamPick)); });
}

let presenceOn = false;
function waiting(ph, team) {
  if (!presenceOn) { presenceOn = true; S.presence(`rooms/${code}/players/${S.uid}/online`); }
  const n = Object.values(P.players).filter((x) => !x.removed).length;
  if (ph === 'lobby' && lobbyTeams().length) {
    return `<div class="bigmsg rise" style="padding:14px 10px"><h2>請等老師</h2><p class="serif gold" style="font-size:1.4rem;margin:4px 0">👥 ${n}</p></div>
      <div class="stack" style="gap:8px">${teamButtons(myTeam(), 'data-switch')}</div>
      <p class="center muted" style="margin-top:10px">👆 可以換隊</p>`;
  }
  return `<div class="bigmsg rise"><div class="e">🏝️</div><h2>請等老師</h2>
    ${ph === 'lobby' ? `<p class="serif gold" style="font-size:1.6rem">👥 ${n}</p>` : ''}</div>`;
}

function teamReveal(team) {
  if (!presenceOn) { presenceOn = true; S.presence(`rooms/${code}/players/${S.uid}/online`); }
  const mates = E.teamMembers(P.players, myTeam());
  return `<div class="teamreveal pop" style="--c:${team.color}"><h2 class="serif">${esc(team.name)}</h2>
    <div class="mates">${mates.map((m) => `<span>${esc(m.avatar)} ${esc(m.name)}</span>`).join('')}</div></div>
    <p class="center" style="margin-top:16px;font-size:1.1rem">請看大螢幕 👀</p>`;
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
    ansHtml = `<div class="sec-h" style="font-size:1rem;letter-spacing:0">${reviseOpen ? '✏️ 請再寫' : '✍️ 你寫答案'}</div>
      <div class="answerbox stack"><textarea id="ans" maxlength="300" placeholder="${esc(P.game.grammar.replace('……就', '……，就'))}" ${timeUp ? 'disabled' : ''}>${esc(draft || (reviseOpen ? s.answer.text : ''))}</textarea>
      <button class="btn primary lg" id="send" ${timeUp ? 'disabled' : ''}>${timeUp ? '時間到了' : '送出'}</button></div>`;
  } else if (submitted) {
    ansHtml = `<div class="sent pop" style="margin-top:16px">${esc(s.answer.text)}</div><p class="center" style="font-size:1.1rem">✅ 請看大螢幕 👀</p>`;
  } else {
    ansHtml = `<div class="panel" style="padding:12px 14px;margin-top:16px;font-size:1.1rem;text-align:center">✍️ <b>${ansP ? esc(ansP.avatar + ' ' + ansP.name) : ''}</b> 寫答案</div>${reviseOpen ? '<p class="center" style="color:#f3d39c">✏️ 請再寫</p>' : ''}`;
  }

  return `
  <div class="lvtitle"><div><div class="eyebrow">第 ${i + 1} 關</div><h2>${esc(lv.title)}</h2></div><span class="timer" data-timer>--:--</span></div>
  ${lv.image ? `<img src="${esc(lv.image)}" alt="" style="width:100%;border-radius:14px;margin-bottom:10px;max-height:180px;object-fit:cover">` : ''}
  <p style="margin:0 0 12px">${esc(lv.story)}</p>
  ${cards.length ? `<div class="parch secret rise">${cards.map((c) => `<div class="c">${c.title ? `<span class="role">${esc(c.title)}</span><br>` : ''}${esc(c.text)}</div>`).join('')}
    <div class="foot">說給組員聽！🗣️</div></div>` : ''}
  <p class="muted" style="margin:12px 0 8px">${esc(lv.task)}</p>
  ${lv.showPattern && lv.pattern ? `<div class="patternbox">${esc(lv.pattern)}${lv.example ? `<div class="muted small">例：${esc(lv.example)}</div>` : ''}</div>` : ''}
  ${s.hint && lv.hint ? `<div class="patternbox pop" style="margin-top:8px">💡 ${esc(lv.hint)}</div>` : ''}
  ${(lv.items || []).length ? `<div class="sec-h" style="font-size:1rem;letter-spacing:0">👆 ${lv.maxPick === 1 ? '選一個' : lv.maxPick ? `選 ${lv.maxPick} 個以內` : '選一選'}</div>
    <div class="items">${lv.items.map((x) => `<button class="item ${sel[x.id] ? 'on' : ''}" data-item="${x.id}" ${submitted ? 'disabled' : ''}><span class="e">${x.emoji}</span><span class="n">${esc(x.name)}</span>${x.note ? `<span class="note">${esc(x.note)}</span>` : ''}</button>`).join('')}</div>` : ''}
  ${ansHtml}
  <div class="sec-h" style="font-size:1rem;letter-spacing:0"><span class="heart">♥</span> ${hearts}</div>
  <div class="helps">
    <button class="btn" data-help="hint" ${hearts <= 0 || s.hint || !lv.hint ? 'disabled' : ''}><b>💡</b>提示</button>
    <button class="btn" data-help="time" ${hearts <= 0 ? 'disabled' : ''}><b>⏱</b>+15</button>
    <button class="btn" data-help="revise" ${hearts <= 0 || !submitted ? 'disabled' : ''}><b>✏️</b>再寫</button>
  </div>
  ${armed ? `<div class="confirm center">${{ hint: '💡', time: '⏱ +15', revise: '✏️' }[armed]}　用 <span class="heart">♥</span> 1？　<button class="btn sm primary" id="help-ok">好</button> <button class="btn sm" id="help-no">不要</button></div>` : ''}`;
}

function revealView(team) {
  const s = myLs();
  const pts = (s.base || 0) + (s.bonus || 0) + (s.vote || 0);
  const lv = P.game.levels[li()];
  const winners = P.state.voteWinners || [];
  return `<div class="bigmsg rise"><div class="e">📣</div><h2>請看大螢幕 👀</h2></div>
    ${s.answer ? `<div class="sent">${esc(s.answer.text)}</div>` : ''}
    ${pts ? `<div class="center pop" style="margin-top:14px"><span class="serif gold" style="font-size:2.4rem;font-weight:900">+${pts}</span></div>` : ''}
    ${s.base > 0 && lv.reward ? `<div class="center pop" style="margin-top:6px;font-size:2.4rem">${lv.reward.emoji}</div><div class="center">${esc(lv.reward.name)}</div>` : ''}
    ${winners.includes(myTeam()) ? '<div class="center pop" style="margin-top:10px;font-size:1.2rem">🏅 第一名！</div>' : ''}`;
}

function voteView(team) {
  const i = li();
  const mine = (P.votes[i] || {})[S.uid];
  const others = Object.keys(P.teams).filter((t) => t !== myTeam()).sort((a, b) => P.teams[a].order - P.teams[b].order);
  return `<div class="center" style="margin-bottom:12px"><h2 style="font-size:1.6rem">哪一組最好？👆</h2></div>
    ${others.map((t) => { const s = (P.levelState[i] || {})[t] || {}; return `<button class="votebtn" style="--c:${P.teams[t].color}" data-vote="${t}" aria-pressed="${mine === t}" ${mine ? 'disabled' : ''}>
      <span class="team-chip" style="--c:${P.teams[t].color}">${esc(P.teams[t].name)}</span><div class="a">${s.answer ? esc(s.answer.text) : '—'}</div></button>`; }).join('')}
    ${mine ? '<p class="center gold" style="font-size:1.1rem">✅ 請看大螢幕 👀</p>' : ''}`;
}

function endingView(team) {
  const rk = E.ranking(P.teams);
  const pos = rk.findIndex((t) => t.id === myTeam()) + 1;
  const medal = ['🏆', '🥈', '🥉'][pos - 1] || '⛵';
  return `<div class="bigmsg pop"><div class="e" style="font-size:4.5rem">${medal}</div><h2>第 ${pos} 名${pos === 1 ? '！' : ''}</h2>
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
  if (!have.length) return '';
  return `<div class="sec-h" style="font-size:1rem;letter-spacing:0">🎒</div><div class="inventory">${have.map((k) => `<span class="inv ${newOnes.includes(k) ? 'new' : ''}" title="${esc(all[k].name)}">${all[k].emoji}</span>`).join('')}</div>`;
}

// ───────── 互動
function bindPlay() {
  $$('[data-switch]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.switch === myTeam()) return;
    try { await S.set(`rooms/${code}/players/${S.uid}/team`, b.dataset.switch); C.sound.play('tick'); } catch { C.toast('現在不能換隊', 'bad'); }
  }));
  const ta = $('#ans');
  if (ta) ta.addEventListener('input', () => (draft = ta.value));
  $('#send')?.addEventListener('click', submit);
  $$('[data-item]').forEach((b) => b.addEventListener('click', () => toggleItem(b.dataset.item)));
  $$('[data-help]').forEach((b) => b.addEventListener('click', () => { armed = b.dataset.help; render(); }));
  $('#help-ok')?.addEventListener('click', async () => {
    const type = armed; armed = null;
    await S.push(`rooms/${code}/requests`, { uid: S.uid, team: myTeam(), type, level: li(), at: S.now() });
    C.toast('好，等一下 ♥'); render();
  });
  $('#help-no')?.addEventListener('click', () => { armed = null; render(); });
  $$('[data-vote]').forEach((b) => b.addEventListener('click', async () => {
    try { await S.set(`rooms/${code}/votes/${li()}/${S.uid}`, b.dataset.vote); C.sound.play('submit'); }
    catch { C.toast('請再試一次', 'bad'); }
  }));
}

async function submit() {
  const text = ($('#ans').value || '').trim();
  if (!text) { C.toast('請寫答案'); return; }
  const s = myLs();
  $('#send').disabled = true;
  try {
    await S.set(`rooms/${code}/levelState/${li()}/${myTeam()}/answer`, { text, by: S.uid, rev: s.revOpen || 0, at: S.now() });
    draft = '';
    C.sound.play('submit');
  } catch (e) { C.toast('請再試一次', 'bad'); $('#send').disabled = false; }
}

async function toggleItem(id) {
  const lv = P.game.levels[li()];
  const s = myLs();
  const sel = { ...(s.items || {}) };
  const on = !sel[id];
  const p = `rooms/${code}/levelState/${li()}/${myTeam()}/items`;
  const up = {};
  if (on && lv.maxPick === 1) Object.keys(sel).forEach((k) => { if (sel[k]) up[k] = null; });
  else if (on && lv.maxPick && Object.values(sel).filter(Boolean).length >= lv.maxPick) { C.toast(`${lv.maxPick} 個以內`); return; }
  up[id] = on ? true : null;
  try { await S.update(p, up); C.sound.play('tick'); } catch { C.toast('現在不能選', 'bad'); }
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
