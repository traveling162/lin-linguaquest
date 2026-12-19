import { initStore } from './store.js';
import * as CFG from './config.js';
const SHORT_URL = CFG.SHORT_URL || '';
import * as C from './common.js';
import * as E from './engine.js';

const { $, $$, esc } = C;
const code = C.qs('room');
const D = { meta: null, game: null, players: {}, teams: {}, state: {}, levelState: {}, votes: {} };
const loaded = new Set();
let S, lastKey = '', prevScores = {}, celebrated = false, lastSec = null;

C.muteButton($('#mute'));
$('#fs').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
$('#start').onclick = () => {
  $('#start').remove();
  C.sound.play('tick');
  document.documentElement.requestFullscreen?.().catch(() => {});
};

boot();
async function boot() {
  if (!code) { $('#body').innerHTML = '<div class="center" style="padding:20vh">請從教師控制台開啟投影端（網址需要 ?room=房間代碼）</div>'; return; }
  S = await initStore('display');
  C.demoBanner(S);
  $('#code').textContent = code;
  const base = `rooms/${code}`;
  const sub = (k) => S.on(`${base}/${k}`, (v) => { D[k] = k === 'meta' ? v : (v || {}); loaded.add(k); render(); });
  ['meta', 'game', 'players', 'teams', 'state', 'levelState', 'votes'].forEach(sub);
  setInterval(tick, 250);
}

const teamIds = () => Object.keys(D.teams || {}).sort((a, b) => D.teams[a].order - D.teams[b].order);
const li = () => (typeof D.state.level === 'number' ? D.state.level : -1);

function render() {
  if (!loaded.has('meta')) return;
  if (!D.meta) { $('#body').innerHTML = '<div class="center" style="padding:20vh">找不到這個房間</div>'; return; }
  if (!D.game || !D.game.levels) return;
  $('#title').textContent = `${D.game.title} · ${D.game.grammar}`;
  const ph = D.state.phase || 'lobby';
  const key = ph + ':' + li();
  const fresh = key !== lastKey;
  lastKey = key;
  const body = $('#body');
  body.className = 'body ' + ({ lobby: 'lobby', teams: '', intro: 'intro', play: 'play', reveal: 'play', vote: 'play', ending: 'ceremony' }[ph] || '') + (fresh ? '' : ' static');
  if (ph === 'lobby') body.innerHTML = lobby();
  else if (ph === 'teams') body.innerHTML = teamsView();
  else if (ph === 'intro') body.innerHTML = intro();
  else if (ph === 'ending') body.innerHTML = ceremony();
  else body.innerHTML = level(ph);
  animateScores();
  if (fresh) {
    if (ph === 'ending' && !celebrated) { celebrated = true; C.sound.play('fanfare'); C.confetti(7000); setTimeout(() => C.confetti(5000), 4000); }
    else if (ph === 'reveal') C.sound.play('submit');
    else if (ph !== 'lobby') C.sound.play('level');
  }
  tick();
}

function lobby() {
  const ps = Object.values(D.players || {}).filter((p) => !p.removed).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  const url = C.joinUrl(code);
  return `
  <div class="stack rise" style="gap:2.4vh">
    <div class="eyebrow">${esc(D.game.chapter || '')}</div>
    <h1 class="big">${esc(D.game.title)}</h1>
    <div class="muted" style="font-size:1.3em">目標語法：<span class="gold serif">${esc(D.game.grammar)}</span></div>
    <div class="row" style="gap:2.4vw;margin-top:2vh;align-items:center">
      <div class="qrbox">${C.qrSvg(url, 8)}</div>
      <div><div class="muted" style="font-size:1.3em">📱 掃一掃，或寫房間號碼</div><div class="joincode">${esc(code)}</div>${SHORT_URL ? `<div class="gold serif" style="font-size:1.4em">${esc(SHORT_URL)}</div>` : ''}</div>
    </div>
  </div>
  <div class="panel" style="height:72vh;display:flex;flex-direction:column">
    <div class="row between" style="margin-bottom:1.4vh"><h2 class="serif" style="font-size:1.6em">👥</h2><span class="big gold" style="font-size:2.4em">${ps.length}</span></div>
    ${teamIds().length ? `<div class="stack" style="gap:1.2vh;overflow:hidden">${teamIds().map((t) => { const mem = ps.filter((p) => p.team === t); return `<div style="border-radius:16px;padding:.7em .9em;border:2px solid color-mix(in srgb,${D.teams[t].color} 60%,transparent);background:color-mix(in srgb,${D.teams[t].color} 14%,transparent)">
        <div class="row between" style="margin-bottom:.4em"><span class="team-chip" style="--c:${D.teams[t].color}">${esc(D.teams[t].name)}</span><b class="serif" style="font-size:1.3em">${mem.length}</b></div>
        <div class="roster" style="max-height:none">${mem.map((p) => `<div class="p pop"><span class="avatar">${esc(p.avatar)}</span>${esc(p.name)}</div>`).join('')}</div></div>`; }).join('')}
      ${ps.some((p) => !p.team || !D.teams[p.team]) ? `<div class="roster">${ps.filter((p) => !p.team || !D.teams[p.team]).map((p) => `<div class="p"><span class="avatar">${esc(p.avatar)}</span>${esc(p.name)}</div>`).join('')}</div>` : ''}</div>`
    : `<div class="roster">${ps.map((p) => `<div class="p pop"><span class="avatar">${esc(p.avatar)}</span>${esc(p.name)}</div>`).join('') || '<div class="muted">……</div>'}</div>`}
  </div>`;
}

function teamsView() {
  return `<div class="stack" style="gap:2vh">
    <div class="center"><h1 class="big" style="font-size:3em">隊伍</h1></div>
    <div class="teamsgrid">${teamIds().map((t, i) => {
      const team = D.teams[t];
      return `<div class="tcol rise" style="--c:${team.color};animation-delay:${i * 0.25}s"><h2 style="color:#fff">${esc(team.name)}</h2>
        ${E.teamMembers(D.players, t).map((m, j) => `<div class="m pop" style="animation-delay:${i * 0.25 + 0.3 + j * 0.12}s"><span class="avatar">${esc(m.avatar)}</span>${esc(m.name)}</div>`).join('')}</div>`;
    }).join('')}</div></div>`;
}

function intro() {
  return `<div class="stack rise">
      <div class="eyebrow">${esc(D.game.chapter || '')}</div>
      <h1 class="big" style="font-size:3.4em">${esc(D.game.title)}</h1>
      <div class="muted serif" style="font-size:1.2em">${esc(D.game.titleEn || '')}</div>
      <div class="divider"></div>
      <div class="storytext">${C.nl2br(D.game.intro)}</div>
    </div>
    <div class="rise" style="animation-delay:.3s">${C.mapSvg(D.game.levels, 0)}</div>`;
}

function leaderboard() {
  return `<div class="panel" style="padding:1.2vw"><div class="eyebrow" style="margin-bottom:1vh">🏆</div>
    <div class="stack" style="gap:1vh">${E.ranking(D.teams).map((t, i) => `<div class="lbrow"><span class="rk">${i + 1}</span><span class="team-chip" style="--c:${t.color}">${esc(t.name)}</span><span class="small">${C.hearts(t.hearts ?? 0, D.game.settings?.hearts || 3)}</span><span class="sc" data-score="${t.id}">${prevScores[t.id] ?? t.score ?? 0}</span></div>`).join('')}</div></div>`;
}

function level(ph) {
  const i = li();
  const lv = D.game.levels[i];
  if (!lv) return '';
  const ids = teamIds();
  const head = `<div class="lvhead"><div><div class="eyebrow">第 ${i + 1} 關</div><h1 class="big">${esc(lv.title)}</h1></div><span class="timer" data-timer>--:--</span></div>`;
  const side = `<div class="side">${C.mapSvg(D.game.levels, i, { compact: true })}${leaderboard()}</div>`;
  if (ph === 'play') {
    return `${head}
    <div class="stagecol">
      <div class="parch storycard rise">${lv.image ? `<img src="${esc(lv.image)}" alt="" style="width:100%;max-height:28vh;object-fit:cover;border-radius:10px;margin-bottom:.4em">` : ''}<div class="serif">${esc(lv.story)}</div><div class="task muted">${esc(lv.task)}</div></div>
      ${lv.showPattern && lv.pattern ? `<div class="pattern rise" style="animation-delay:.15s">${esc(lv.pattern)}${lv.example ? `<div class="muted" style="font-size:.6em;margin-top:.3em">例：${esc(lv.example)}</div>` : ''}</div>` : `<div class="pattern rise" style="animation-delay:.15s;opacity:.8">${esc(D.game.grammar)}</div>`}
      ${lv.items && lv.items.length ? `<div class="row" style="justify-content:center;gap:1.4vw">${lv.items.map((x) => `<div class="center"><div style="font-size:2.4em">${x.emoji}</div><div>${esc(x.name)}</div>${x.note ? `<div class="muted small">${esc(x.note)}</div>` : ''}</div>`).join('')}</div>` : ''}
      <div class="statusrow" style="margin-top:auto">${ids.map((t) => {
        const s = (D.levelState[i] || {})[t] || {};
        const done = s.answer && s.answer.rev === s.revOpen;
        const ans = D.players[s.answerer];
        return `<div class="st ${done ? 'done' : ''}" style="--c:${D.teams[t].color}"><div class="team-chip" style="--c:${D.teams[t].color}">${esc(D.teams[t].name)}</div>
          <div class="s">${done ? '✅ 好了' : (s.answer ? '✏️ 再寫' : '💬 討論中')}</div><div class="muted small">✍️ ${ans ? esc(ans.avatar + ' ' + ans.name) : '—'}</div></div>`;
      }).join('')}</div>
    </div>${side}`;
  }
  // reveal / vote
  const votes = D.votes[i] || {};
  const counts = {}; ids.forEach((t) => (counts[t] = 0));
  Object.values(votes).forEach((t) => { if (counts[t] != null) counts[t]++; });
  const totalV = Object.values(counts).reduce((a, b) => a + b, 0);
  const winners = D.state.voteWinners || [];
  return `${head}
  <div class="stagecol">
    <div class="row between"><div class="serif" style="font-size:1.3em">${ph === 'vote' ? '📱 哪一組最好？' : '📣'}</div>${ph === 'vote' ? `<div class="muted">👆 ${totalV}</div>` : ''}</div>
    <div class="answers" style="--cols:${ids.length <= 3 ? ids.length : ids.length === 4 ? 2 : 3};--afs:${ids.length <= 2 ? '1.8em' : ids.length <= 4 ? '1.4em' : '1.15em'}">${ids.map((t, k) => {
      const s = (D.levelState[i] || {})[t] || {};
      const items = Object.keys(s.items || {}).filter((x) => s.items[x]).map((x) => (lv.items || []).find((y) => y.id === x)).filter(Boolean);
      const pts = (s.base || 0) + (s.bonus || 0) + (s.vote || 0);
      return `<div class="acard rise ${winners.includes(t) && ph !== 'vote' ? 'win' : ''}" style="--c:${D.teams[t].color};animation-delay:${k * 0.15}s">
        <div class="h">${esc(D.teams[t].name)}${winners.includes(t) && ph !== 'vote' ? ' 🏅' : ''}<span class="pts">${pts ? '+' + pts : ''}</span></div>
        <div class="a ${s.answer ? '' : 'none'}">${s.answer ? esc(s.answer.text) : '—'}</div>
        <div class="f">${items.map((x) => `<span>${x.emoji} ${esc(x.name)}</span>`).join('')}
          ${ph === 'vote' ? `<span style="margin-left:auto;display:flex;align-items:center;gap:.5em;width:40%"><span class="votebar" style="width:${totalV ? (counts[t] / totalV) * 100 : 0}%"></span><b>${counts[t]}</b></span>` : ''}</div>
      </div>`;
    }).join('')}</div>
  </div>${side}`;
}

function ceremony() {
  const rk = E.ranking(D.teams);
  const order = [rk[1], rk[0], rk[2]].filter(Boolean);
  const cls = (t) => 'r' + (rk.indexOf(t) + 1);
  return `<div class="stack" style="align-items:center;gap:1.4vh">
    <div class="trophy">🏆</div>
    <h1 class="big" style="font-size:3.4em">${esc(D.game.title)}</h1>
    <div class="storytext" style="font-size:1.4em">${esc(D.game.ending || '')}</div>
    <div class="podium">${order.map((t) => `<div class="pod ${cls(t)} rise" style="animation-delay:${cls(t) === 'r1' ? 1.2 : cls(t) === 'r2' ? 0.6 : 0.2}s">
      <span class="team-chip" style="--c:${t.color};font-size:1.1em">${esc(t.name)}</span>
      <div class="nm">${esc(E.teamMembers(D.players, t.id).map((m) => m.avatar).join(' '))}</div>
      <div class="sc">${t.score || 0} 分</div>
      <div class="blk">${rk.indexOf(t) + 1}</div></div>`).join('')}</div>
    ${rk.length > 3 ? `<div class="row" style="justify-content:center">${rk.slice(3).map((t, i) => `<span class="tag" style="font-size:1em">${i + 4}. ${esc(t.name)} · ${t.score || 0} 分</span>`).join('')}</div>` : ''}
    <div class="muted">每一隊都找到了回家的路！</div>
  </div>`;
}

function animateScores() {
  $$('[data-score]').forEach((el) => {
    const id = el.dataset.score;
    const now = (D.teams[id] || {}).score || 0;
    const prev = prevScores[id];
    if (prev != null && now !== prev) { C.countTo(el, now); if (now > prev) C.sound.play('coin'); }
    else el.textContent = now;
    prevScores[id] = now;
  });
}

function tick() {
  const el = $('[data-timer]');
  if (!el || !S) return;
  const ms = C.remainingMs(D.state.timer, S.now());
  el.textContent = C.fmt(ms);
  const ph = D.state.phase;
  el.classList.toggle('low', ph === 'play' && D.state.timer?.running && ms <= 10000 && ms > 0);
  el.classList.toggle('over', ms === 0);
  const sec = ms == null ? null : Math.ceil(ms / 1000);
  if (ph === 'play' && D.state.timer?.running && sec !== lastSec) {
    if (sec > 0 && sec <= 5) C.sound.play('tick');
    if (sec === 0 && lastSec > 0) C.sound.play('alarm');
  }
  lastSec = sec;
}
