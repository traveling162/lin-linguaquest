import { initStore, link } from './store.js';
import * as C from './common.js';
import * as E from './engine.js';
import { DEFAULT_GAME } from './game-default.js';

const { $, $$, esc } = C;
let S;
let games = [];          // [DEFAULT_GAME, ...mine]
let cur = null;          // 正在編輯的教材（副本）
let tab = 'basic', lvi = 0, dirty = false;
let previewN = 4, previewInv = true, vocabList = '';
try { vocabList = localStorage.getItem('lq-vocab') || ''; } catch {}

boot();
async function boot() {
  $('#brand').href = link('index.html');
  $('#to-teacher').href = link('teacher.html');
  S = await initStore('teacher');
  C.demoBanner(S);
  if (!S.demo) {
    const u = S.authUser();
    if (!u || u.isAnonymous || !(await S.isTeacher())) {
      $('#app').innerHTML = `<div class="panel" style="max-width:460px;margin:10vh auto;text-align:center"><h2>請先登入教師帳號</h2><p class="muted">教材編輯中心只開放給老師使用。</p><a class="btn primary" href="${link('teacher.html')}">前往教師登入</a></div>`;
      return;
    }
  }
  await loadGames();
  select(games[0].id);
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  $('#importfile').onchange = importJson;
}

async function loadGames() {
  const mine = Object.values((await S.get(`games/${S.uid}`)) || {}).filter((g) => g && g.levels);
  mine.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  games = [DEFAULT_GAME, ...mine];
}

function select(id) {
  const g = games.find((x) => x.id === id) || games[0];
  cur = JSON.parse(JSON.stringify(g));
  cur.levels.forEach((l) => { l.items = l.items || []; l.cards = l.cards || []; l.extraCards = l.extraCards || []; l.vars = l.vars || []; l.teacherNotes = l.teacherNotes || {}; });
  lvi = 0; dirty = false;
  render();
}

const uid = () => Math.random().toString(36).slice(2, 8);
const blankLevel = (n) => ({ id: 'L' + uid(), title: `第${n}關`, type: 'secret', time: 60, story: '', task: '', showPattern: true, pattern: '', example: '', hint: '', vocab: [], maxPick: 1, items: [], vars: [], cards: [{ text: '' }, { text: '' }, { text: '' }], extraCards: [], reward: { id: 'r' + uid(), emoji: '⭐', name: '' }, vote: true, teacherNotes: { reference: '', errors: '', questions: '' } });

// ───────── 畫面
function render() {
  const ro = !!cur.builtin;
  $('#app').innerHTML = `
  <div class="studio">
    <aside class="lib">
      <div class="eyebrow">我的遊戲教材</div>
      ${games.map((g) => `<div class="gitem ${g.id === cur.id ? 'on' : ''}" data-g="${esc(g.id)}"><div class="t">${esc(g.title)}</div><div class="muted small">${esc(g.grammar)}｜${g.levels.length} 個關卡${g.builtin ? '｜內建' : ''}</div></div>`).join('')}
      <button class="btn primary" id="new">＋ 建立新的語法遊戲</button>
      <button class="btn sm" id="import">匯入 JSON 備份</button>
    </aside>
    <section class="ed">
      <div class="savebar">
        <div class="grow"><div class="eyebrow">${ro ? '內建教材（唯讀）' : '編輯中'}</div><h1 style="font-size:1.7rem">${esc(cur.title || '未命名')}</h1></div>
        ${ro ? `<button class="btn primary" id="dup">複製成我的教材再編輯</button>` : `<span class="muted small" id="dirty">${dirty ? '● 尚未儲存' : '✓ 已儲存'}</span><button class="btn primary" id="save">儲存</button><button class="btn sm" id="dup">複製</button><button class="btn sm danger" id="del">刪除</button>`}
        <button class="btn sm" id="export">匯出 JSON</button>
      </div>
      <div class="tabs">${[['basic', '基本資料與故事'], ['levels', '關卡編輯器'], ['preview', '預覽與檢查']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
      ${ro ? '<div class="warn-box" style="margin-bottom:12px">這是內建教材，可以瀏覽與預覽。要修改時，請先按「複製成我的教材再編輯」。</div>' : ''}<fieldset style="border:0;padding:0;margin:0">${tab === 'basic' ? basic() : tab === 'levels' ? levels() : ''}</fieldset>
      ${tab === 'preview' ? preview() : ''}
    </section>
  </div>`;
  bind();
}

function basic() {
  const s = cur.settings || (cur.settings = { hearts: 3, voteBonus: 5, scoreOptions: [5, 10, 15] });
  return `
  <fieldset class="fset"><legend>基本資料</legend>
    <div class="grid2">
      <label class="f">遊戲名稱<input data-f="title" value="${esc(cur.title)}"></label>
      <label class="f">英文名稱<input data-f="titleEn" value="${esc(cur.titleEn || '')}"></label>
      <label class="f">章節標籤<input data-f="chapter" value="${esc(cur.chapter || '')}" placeholder="CHAPTER 02 · 第二章"></label>
      <label class="f">目標語法<input data-f="grammar" value="${esc(cur.grammar)}" placeholder="例如：雖然……但是……"></label>
      <label class="f">程度／教材<input data-f="level" value="${esc(cur.level || '')}"></label>
      <label class="f">預計時間<input data-f="duration" value="${esc(cur.duration || '')}"></label>
      <label class="f" style="grid-column:1/-1">封面圖片網址（選填）<input data-f="cover" value="${esc(cur.cover || '')}" placeholder="https://…"></label>
    </div>
  </fieldset>
  <fieldset class="fset"><legend>故事設定（學生可見，請使用已學生詞）</legend>
    <label class="f">開場故事<textarea data-f="intro" rows="4">${esc(cur.intro || '')}</textarea></label>
    <label class="f" style="margin-top:10px">結局<textarea data-f="ending" rows="2">${esc(cur.ending || '')}</textarea></label>
  </fieldset>
  <fieldset class="fset"><legend>評分與生命值</legend>
    <div class="grid3">
      <label class="f">每組愛心數<input type="number" min="0" max="9" data-s="hearts" value="${s.hearts ?? 3}"></label>
      <label class="f">投票優勝獎勵<input type="number" min="0" data-s="voteBonus" value="${s.voteBonus ?? 5}"></label>
      <label class="f">評分按鈕（用逗號分隔）<input data-s="scoreOptions" value="${esc((s.scoreOptions || [5, 10, 15]).join(','))}"></label>
    </div>
  </fieldset>`;
}

function levels() {
  const L = cur.levels[lvi];
  if (!L) return `<button class="btn primary" data-act="addlv">＋ 新增第一個關卡</button>`;
  const rewards = cur.levels.map((l) => l.reward).filter((r) => r && r.id);
  return `<div class="lvlayout">
    <div class="lvlist">
      ${cur.levels.map((l, i) => `<button type="button" class="lvbtn ${i === lvi ? 'on' : ''}" data-lv="${i}"><span class="n">${i + 1}</span>${esc(l.title || '未命名')}</button>`).join('')}
      <button type="button" class="btn sm" data-act="addlv">＋ 新增關卡</button>
      <div class="row" style="gap:6px"><button type="button" class="btn sm" data-act="up" title="往前">↑</button><button type="button" class="btn sm" data-act="down" title="往後">↓</button><button type="button" class="btn sm danger" data-act="dellv">刪除本關</button></div>
    </div>
    <div>
      <fieldset class="fset"><legend>關卡設定</legend>
        <div class="grid3">
          <label class="f">關卡名稱<input data-l="title" value="${esc(L.title)}"></label>
          <label class="f">關卡類型<select data-l="type">${Object.entries(C.TYPE_LABEL).map(([k, v]) => `<option value="${k}" ${L.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="f">作答時間（秒）<input type="number" min="10" max="600" data-l="time" value="${L.time}"></label>
        </div>
        <label class="f" style="margin-top:10px">劇情內容<textarea data-l="story" rows="2">${esc(L.story)}</textarea></label>
        <label class="f" style="margin-top:10px">任務說明<textarea data-l="task" rows="2">${esc(L.task)}</textarea></label>
        <label class="f" style="margin-top:10px">關卡圖片網址（選填）<input data-l="image" value="${esc(L.image || '')}" placeholder="https://…"></label>
        <div class="row" style="margin-top:12px;gap:22px">
          <label class="chk"><input type="checkbox" data-lc="vote" ${L.vote !== false ? 'checked' : ''}>開放全班投票</label>
          <span class="chk muted">✓ 動態資訊卡分配　✓ 作答者輪替　✓ 依組員人數調整（使用下方變數）</span>
        </div>
      </fieldset>
      <fieldset class="fset"><legend>教學支架</legend>
        <label class="chk"><input type="checkbox" data-lc="showPattern" ${L.showPattern ? 'checked' : ''}>顯示句型提示（後面的關卡可以關掉，逐步移除支架）</label>
        <div class="grid3" style="margin-top:10px">
          <label class="f">句型提示<input data-l="pattern" value="${esc(L.pattern || '')}" placeholder="只要＿＿，我們就＿＿。"></label>
          <label class="f">例句<input data-l="example" value="${esc(L.example || '')}"></label>
          <label class="f">愛心提示（用 1 顆愛心取得）<input data-l="hint" value="${esc(L.hint || '')}"></label>
        </div>
        <label class="f" style="margin-top:10px">詞彙提示（用逗號分隔）<input data-l="vocab" value="${esc((L.vocab || []).join('，'))}"></label>
      </fieldset>
      <fieldset class="fset"><legend>依人數計算的變數</legend>
        <p class="muted small" style="margin-top:0">N 代表該組實際人數。可用 + − × ÷ 與 min、max、ceil、floor。在資訊卡或參考答案中寫 {變數名稱} 就會自動代入。例如：need = 50*N</p>
        <div class="rows">${L.vars.map((v, i) => `<div class="rowi vars"><input data-list="vars" data-i="${i}" data-k="name" value="${esc(v.name)}" placeholder="變數名稱"><input data-list="vars" data-i="${i}" data-k="formula" value="${esc(v.formula)}" placeholder="50*N"><button type="button" class="btn sm" data-del="vars" data-i="${i}">✕</button></div>`).join('')}</div>
        <button type="button" class="btn sm" data-add="vars" style="margin-top:8px">＋ 新增變數</button>
      </fieldset>
      <fieldset class="fset"><legend>秘密資訊卡（每位組員看到不同的資訊）</legend>
        <p class="muted small" style="margin-top:0">系統會把卡片平均分給在線組員；人數比卡片少時，有人會拿兩張；人數比卡片多時，多出來的人拿「備用卡」或重複的卡。勾選「角色卡」會優先給非作答者。</p>
        <div class="rows">${L.cards.map((c, i) => cardRow('cards', c, i, rewards)).join('')}</div>
        <button type="button" class="btn sm" data-add="cards" style="margin-top:8px">＋ 新增資訊卡</button>
        <div class="divider"></div>
        <div class="small muted">備用卡（人數多於卡片時使用，選填）</div>
        <div class="rows" style="margin-top:6px">${L.extraCards.map((c, i) => cardRow('extraCards', c, i, rewards)).join('')}</div>
        <button type="button" class="btn sm" data-add="extraCards" style="margin-top:8px">＋ 新增備用卡</button>
      </fieldset>
      <fieldset class="fset"><legend>可選擇的物品／方案</legend>
        <label class="f" style="max-width:220px">最多可選幾個<input type="number" min="0" max="9" data-l="maxPick" value="${L.maxPick || 0}"></label>
        <div class="rows" style="margin-top:10px">${L.items.map((x, i) => `<div class="rowi items"><input data-list="items" data-i="${i}" data-k="emoji" value="${esc(x.emoji)}" placeholder="🔑"><input data-list="items" data-i="${i}" data-k="name" value="${esc(x.name)}" placeholder="名稱"><input data-list="items" data-i="${i}" data-k="note" value="${esc(x.note || '')}" placeholder="說明（選填，如價格）"><button type="button" class="btn sm" data-del="items" data-i="${i}">✕</button></div>`).join('')}</div>
        <button type="button" class="btn sm" data-add="items" style="margin-top:8px">＋ 新增物品</button>
      </fieldset>
      <fieldset class="fset"><legend>過關獎勵道具</legend>
        <div class="grid3"><label class="f">圖示<input data-r="emoji" value="${esc(L.reward?.emoji || '')}"></label><label class="f">名稱<input data-r="name" value="${esc(L.reward?.name || '')}"></label><label class="f">代號（後面關卡「需要道具」時使用）<input data-r="id" value="${esc(L.reward?.id || '')}"></label></div>
      </fieldset>
      <fieldset class="fset"><legend>教師備註（只有教師端看得到）</legend>
        <label class="f">參考答案（可用 {N} 等變數）<textarea data-n="reference" rows="3">${esc(L.teacherNotes.reference || '')}</textarea></label>
        <label class="f" style="margin-top:10px">常見錯誤<textarea data-n="errors" rows="3">${esc(L.teacherNotes.errors || '')}</textarea></label>
        <label class="f" style="margin-top:10px">引導問題<textarea data-n="questions" rows="2">${esc(L.teacherNotes.questions || '')}</textarea></label>
      </fieldset>
    </div>
  </div>`;
}

function cardRow(list, c, i, rewards) {
  return `<div class="rowi cards">
    <input data-list="${list}" data-i="${i}" data-k="title" value="${esc(c.title || '')}" placeholder="標題（選填）">
    <input data-list="${list}" data-i="${i}" data-k="text" value="${esc(c.text)}" placeholder="資訊內容，可用 {N}">
    <label class="chk"><input type="checkbox" data-list="${list}" data-i="${i}" data-k="role" ${c.role ? 'checked' : ''}>角色卡</label>
    <select data-list="${list}" data-i="${i}" data-k="requires" title="只有擁有這個道具的隊伍才會拿到"><option value="">不需道具</option>${rewards.map((r) => `<option value="${esc(r.id)}" ${c.requires === r.id ? 'selected' : ''}>需要 ${r.emoji}${esc(r.name)}</option>`).join('')}</select>
    <button type="button" class="btn sm" data-del="${list}" data-i="${i}">✕</button></div>`;
}

function preview() {
  const L = cur.levels[lvi] || cur.levels[0];
  if (!L) return '<p class="muted">還沒有關卡。</p>';
  const uids = Array.from({ length: previewN }, (_, i) => 'S' + (i + 1));
  const vars = E.computeVars(L, previewN);
  const inv = {}; if (previewInv) cur.levels.forEach((l) => l.reward && (inv[l.reward.id] = true));
  const ans = uids[lvi % previewN];
  const { byUid } = E.distributeCards(L, uids, vars, inv, ans);
  const missing = E.checkCompleteness(L, byUid, uids, inv);
  // 生詞檢查
  const studentText = collectStudentText();
  const allowed = new Set([...vocabList.replace(/\s/g, '')]);
  const ignore = /[\s0-9０-９A-Za-z，。！？、：；「」『』（）《》…—\-,.!?:;'"(){}＿_·～~%／/+＋×÷=＝<>☐…]/;
  const flagged = {};
  if (vocabList.trim()) studentText.forEach(({ where, text }) => [...text].forEach((ch) => {
    if (ignore.test(ch) || /\p{Extended_Pictographic}/u.test(ch) || allowed.has(ch)) return;
    (flagged[ch] = flagged[ch] || new Set()).add(where);
  }));
  return `
  <fieldset class="fset"><legend>學生手機預覽</legend>
    <div class="row">
      <label class="row small">關卡<select id="pv-lv" style="width:auto">${cur.levels.map((l, i) => `<option value="${i}" ${i === lvi ? 'selected' : ''}>${i + 1}. ${esc(l.title)}</option>`).join('')}</select></label>
      <label class="row small">組員人數<select id="pv-n" style="width:auto">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option ${n === previewN ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="pv-inv" ${previewInv ? 'checked' : ''}>假設已獲得前面關卡的道具</label>
      <button type="button" class="btn sm" id="pv-shuffle">重新分配</button>
    </div>
    <p class="small">變數：${Object.entries(vars).map(([k, v]) => `<span class="tag">${esc(k)} = ${esc(v)}</span>`).join(' ')}</p>
    <p class="small">${missing.length ? `<span class="warn-box" style="padding:4px 8px;border-radius:6px;background:rgba(224,168,74,.15)">⚠ 有資訊卡沒有分出去</span>` : '<span style="color:#bfe8cf">✓ 資訊完整：全部必要資訊都有人拿到</span>'}</p>
    <div class="phones">${uids.map((u) => `<div class="phone"><div class="row between small"><b>學生 ${u.slice(1)}</b>${u === ans ? '<span class="tag">本關作答者</span>' : ''}</div>
      <div class="parch" style="margin-top:8px">${(byUid[u] || []).map((c) => `${c.title ? `<b>【${esc(c.title)}】</b><br>` : ''}${esc(c.text)}${c.copy ? ' <span class="muted small">（重複）</span>' : ''}`).join('<hr style="border:0;border-top:1px dashed #c9b083">') || '<span class="muted">（沒有資訊卡）</span>'}</div></div>`).join('')}</div>
    <p class="muted small" style="margin-top:12px">要完整試玩，可以在教師控制台用這份教材建立房間，再開幾個分頁當學生。</p>
  </fieldset>
  <fieldset class="fset"><legend>生詞範圍檢查</legend>
    <p class="muted small" style="margin-top:0">貼上學生已學過的生詞（例如《當代中文課程》第一冊 1–15 課、第二冊 1–12 課的生詞表）。系統會找出學生可見文字中，<b>沒有出現在生詞表裡的漢字</b>，方便你逐一確認。這是以「字」為單位的初步篩檢，最後仍需由老師判斷。</p>
    <textarea id="vocab" rows="5" placeholder="把生詞表貼在這裡（任何格式都可以）">${esc(vocabList)}</textarea>
    <div style="margin-top:10px">${!vocabList.trim() ? '<span class="muted small">貼上生詞表後會顯示結果。</span>'
      : Object.keys(flagged).length ? `<div class="small" style="margin-bottom:6px">找到 ${Object.keys(flagged).length} 個生詞表以外的字：</div>${Object.entries(flagged).map(([ch, w]) => `<span class="flag" title="${esc([...w].join('、'))}">${esc(ch)}</span>`).join('')}<div class="muted small" style="margin-top:6px">把滑鼠移到字上可以看到出現的位置。</div>`
      : '<span style="color:#bfe8cf">✓ 所有學生可見的漢字都在生詞表中。</span>'}</div>
  </fieldset>`;
}

function collectStudentText() {
  const out = [];
  const add = (where, t) => t && out.push({ where, text: String(t) });
  add('遊戲名稱', cur.title); add('開場', cur.intro); add('結局', cur.ending);
  cur.levels.forEach((l, i) => {
    const w = `第${i + 1}關`;
    add(w + '名稱', l.title); add(w + '劇情', l.story); add(w + '任務', l.task); add(w + '句型', l.pattern); add(w + '例句', l.example); add(w + '提示', l.hint);
    (l.items || []).forEach((x) => { add(w + '物品', x.name); add(w + '物品', x.note); });
    (l.cards || []).concat(l.extraCards || []).forEach((c) => { add(w + '資訊卡', c.title); add(w + '資訊卡', c.text); });
    if (l.reward) add(w + '道具', l.reward.name);
  });
  return out;
}

// ───────── 事件
function mark() { dirty = true; const d = $('#dirty'); if (d) d.textContent = '● 尚未儲存'; }
function bind() {
  $$('[data-g]').forEach((el) => el.onclick = () => { if (dirty && !confirmLeave()) return; select(el.dataset.g); });
  $$('[data-tab]').forEach((el) => el.onclick = () => { tab = el.dataset.tab; render(); });
  $('#new').onclick = () => {
    if (dirty && !confirmLeave()) return;
    cur = { id: 'g' + Date.now().toString(36), title: '新的語法冒險', titleEn: '', chapter: '', grammar: '', level: '', duration: '10–15 分鐘', intro: '', ending: '', settings: { hearts: 3, voteBonus: 5, scoreOptions: [5, 10, 15] }, levels: [blankLevel(1)] };
    games.push(cur); tab = 'basic'; lvi = 0; dirty = true; render();
  };
  $('#import').onclick = () => $('#importfile').click();
  $('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(cur, null, 2)], { type: 'application/json' }));
    a.download = `LinguaQuest_${cur.title}.json`; a.click();
  };
  $('#dup').onclick = () => {
    const g = JSON.parse(JSON.stringify(cur));
    g.id = 'g' + Date.now().toString(36); g.builtin = false; g.title = cur.title + '（副本）';
    games.push(g); cur = g; dirty = true; render(); C.toast('已複製，記得按「儲存」');
  };
  $('#save')?.addEventListener('click', save);
  $('#del')?.addEventListener('click', async (e) => {
    if (e.target.dataset.armed !== '1') { e.target.dataset.armed = '1'; e.target.textContent = '再按一次確認刪除'; return; }
    await S.remove(`games/${S.uid}/${cur.id}`); dirty = false; await loadGames(); select(games[0].id); C.toast('已刪除');
  });

  $$('[data-f]').forEach((el) => el.oninput = () => { cur[el.dataset.f] = el.value; mark(); });
  $$('[data-s]').forEach((el) => el.oninput = () => {
    const k = el.dataset.s;
    cur.settings[k] = k === 'scoreOptions' ? el.value.split(/[,，\s]+/).map(Number).filter((n) => n > 0) : Number(el.value);
    mark();
  });
  const L = cur.levels[lvi];
  $$('[data-lv]').forEach((el) => el.onclick = () => { lvi = Number(el.dataset.lv); render(); });
  $$('[data-l]').forEach((el) => el.oninput = () => {
    const k = el.dataset.l;
    L[k] = k === 'time' || k === 'maxPick' ? Number(el.value) : k === 'vocab' ? el.value.split(/[,，、\s]+/).filter(Boolean) : el.value;
    if (k === 'title') { const b = $(`[data-lv="${lvi}"]`); if (b) b.lastChild.textContent = el.value; }
    mark();
  });
  $$('[data-lc]').forEach((el) => el.onchange = () => { L[el.dataset.lc] = el.checked; mark(); });
  $$('[data-r]').forEach((el) => el.oninput = () => { L.reward = L.reward || {}; L.reward[el.dataset.r] = el.value; mark(); });
  $$('[data-n]').forEach((el) => el.oninput = () => { L.teacherNotes[el.dataset.n] = el.value; mark(); });
  $$('[data-list]').forEach((el) => {
    const h = () => {
      const row = L[el.dataset.list][Number(el.dataset.i)];
      const k = el.dataset.k;
      if (el.type === 'checkbox') row[k] = el.checked || undefined;
      else row[k] = el.value || (k === 'text' || k === 'name' || k === 'formula' ? '' : undefined);
      if (el.dataset.list === 'items' && k === 'name' && !row.id) row.id = 'i' + uid();
      mark();
    };
    el.oninput = h; el.onchange = h;
  });
  $$('[data-add]').forEach((el) => el.onclick = () => {
    const k = el.dataset.add;
    L[k].push(k === 'items' ? { id: 'i' + uid(), emoji: '📦', name: '' } : k === 'vars' ? { name: '', formula: '' } : { text: '' });
    mark(); render();
  });
  $$('[data-del]').forEach((el) => el.onclick = () => { L[el.dataset.del].splice(Number(el.dataset.i), 1); mark(); render(); });
  $$('[data-act]').forEach((el) => el.onclick = () => {
    const a = el.dataset.act;
    if (a === 'addlv') { cur.levels.push(blankLevel(cur.levels.length + 1)); lvi = cur.levels.length - 1; }
    if (a === 'dellv' && cur.levels.length > 1) { cur.levels.splice(lvi, 1); lvi = Math.max(0, lvi - 1); }
    if (a === 'up' && lvi > 0) { [cur.levels[lvi - 1], cur.levels[lvi]] = [cur.levels[lvi], cur.levels[lvi - 1]]; lvi--; }
    if (a === 'down' && lvi < cur.levels.length - 1) { [cur.levels[lvi + 1], cur.levels[lvi]] = [cur.levels[lvi], cur.levels[lvi + 1]]; lvi++; }
    mark(); render();
  });
  // 預覽
  $('#pv-lv')?.addEventListener('change', (e) => { lvi = Number(e.target.value); render(); });
  $('#pv-n')?.addEventListener('change', (e) => { previewN = Number(e.target.value); render(); });
  $('#pv-inv')?.addEventListener('change', (e) => { previewInv = e.target.checked; render(); });
  $('#pv-shuffle')?.addEventListener('click', render);
  $('#vocab')?.addEventListener('change', (e) => { vocabList = e.target.value; try { localStorage.setItem('lq-vocab', vocabList); } catch {} render(); });
}

function confirmLeave() { return window.confirm('有尚未儲存的修改，確定要離開嗎？'); }

function validate() {
  const errs = [];
  if (!cur.title.trim()) errs.push('請填寫遊戲名稱');
  if (!cur.levels.length) errs.push('至少需要一個關卡');
  cur.levels.forEach((l, i) => {
    if (!l.title) errs.push(`第${i + 1}關沒有名稱`);
    (l.vars || []).forEach((v) => { try { if (v.name) E.evalFormula(v.formula, { N: 4, ...E.computeVars({ vars: l.vars.slice(0, l.vars.indexOf(v)) }, 4) }); } catch (e) { errs.push(`第${i + 1}關變數 ${v.name}：${e.message}`); } });
    l.cards = (l.cards || []).filter((c) => c.text && c.text.trim());
    l.extraCards = (l.extraCards || []).filter((c) => c.text && c.text.trim());
    l.items = (l.items || []).filter((x) => x.name && x.name.trim());
    l.vars = (l.vars || []).filter((v) => v.name);
  });
  return errs;
}

async function save() {
  const errs = validate();
  if (errs.length) { C.toast(errs[0], 'bad'); return; }
  cur.updatedAt = Date.now();
  const clean = JSON.parse(JSON.stringify(cur));
  try {
    await S.set(`games/${S.uid}/${cur.id}`, clean);
    dirty = false;
    const id = cur.id; await loadGames(); select(id);
    C.toast('已儲存');
  } catch (e) { C.toast('儲存失敗：' + e.message, 'bad'); }
}

async function importJson(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const g = JSON.parse(await f.text());
    if (!g.levels || !Array.isArray(g.levels)) throw new Error('格式不正確');
    g.id = 'g' + Date.now().toString(36); g.builtin = false;
    games.push(g); cur = g; dirty = true; tab = 'basic'; lvi = 0; render();
    C.toast('已匯入，記得按「儲存」');
  } catch (err) { C.toast('匯入失敗：' + err.message, 'bad'); }
  e.target.value = '';
}
