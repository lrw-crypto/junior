{
/* 版型與操作沿用會考數學（116math）；題目資料在 data/，單字點查、發音與圖解在 engine.js */
const { esc, en, zh } = ENG, QS = window.QUESTIONS || [], PSG = window.PASSAGES || {}, UNITS = CONFIG.units.flatMap(g => g[1]), PART = { R: '閱讀', L: '聽力' };
const plain = s => String(s).replace(/\[\[|\]\]/g, '').replace(/_{2,}/g, '＿＿');
QS.forEach(q => { q.lab = `${PART[q.s]}第 ${q.n} 題`; q.short = `${q.y}-${q.s === 'L' ? '聽' : ''}${q.n}`; q.ord = (q.s === 'L' ? 100 : 0) + q.n; q.a = 'ABCD'[q.ans]; q.u = UNITS.indexOf(q.unit);
  const r = RATES[q.y][q.s][q.n - 1]; q.pct = r == null ? null : Math.round(r * 100); q.P = q.pct == null ? 90 : q.pct; q.d = q.P >= CONFIG.easyFrom * 100 ? '易' : q.P >= CONFIG.midFrom * 100 ? '中' : '難'; q.level = { name: q.d };
  q.t = plain(q.q || (q.tr ? q.tr.filter(t => t[1]).map(t => t[1]).join(' ') : '') || (q.ev ? q.ev[0][0] : '')); });
QS.sort((a, b) => b.y - a.y || a.ord - b.ord);
document.getElementById('sub').textContent = `國中教育會考 · 110–115 年歷屆試題 ${QS.length} 題（閱讀＋聽力）`;
const BY = Object.fromEntries(QS.map(q => [q.id, q])), YEARS = [...new Set(QS.map(q => q.y))].sort((a, b) => b - a);
const $app = document.getElementById('app');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const isOk = (q, k) => k === q.a, ansTxt = q => '(' + q.a + ')';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
let D;
/* ---------- 帳號：代稱＋4 位數密碼（和會考數學共用）。紀錄存在裝置，並同步到雲端 ---------- */
const uKey = n => 'cape:u:' + n;
const lsG = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, lsS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const hashPin = (n, p) => { let h = 5381; for (const c of n + ':' + p) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); };
const blank = () => ({ log: [], wrong: {}, mastered: {}, exams: [], cfg: { units: [], years: [], diffs: [], count: 10, order: 'easy' } });
const U = { name: '', pin: '', st: 'local', timer: null, retry: null };  /* st：ok 已同步、busy 同步中、err 稍後重試、local 只存在這台裝置 */
D = blank();
const URL_ = String(window.CLOUD_URL || '').trim();
async function cloud(body, keep) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000), txt = JSON.stringify(Object.assign({ s: 'JE' }, body));
  try { const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: txt, signal: ac.signal, keepalive: !!keep && txt.length < 20000 }); return await r.json(); }
  finally { clearTimeout(to); }
}
/* 會考專用後端的 subs 是 "J,JE"（J 數學、JE 英語）。先確認有 JE 才送帳號，避免網址設錯時把學生寫進別的試算表。回傳 true／false，連不上時為 null */
let CHK = null;
const hasE = t => String((t && t.subs) || '').split(',').includes('JE');
const check = () => CHK = CHK || cloud({ a: 'board', wk: '' }).then(hasE, () => { CHK = null; return null; });
const encLog = log => log.slice(-1800).map(l => `${l.id}|${l.ok ? 1 : 0}|${Math.round(l.t / 1000).toString(36)}|${(l.m || 'p')[0]}`).join(',');
const decLog = s => String(s || '').split(',').filter(Boolean).map(x => { const [id, ok, t, m] = x.split('|'); return { id, ok: +ok, t: parseInt(t, 36) * 1000, m: { w: 'wrong', e: 'exam' }[m] || 'practice' }; });
const pack = d => { const w = new Date(); w.setHours(0, 0, 0, 0); w.setDate(w.getDate() - (w.getDay() + 6) % 7); const L = d.log.filter(l => l.t >= w.getTime());
  return { log: encLog(d.log), wrong: d.wrong, mastered: d.mastered, exams: d.exams.slice(-60), totN: d.log.length, totOK: d.log.filter(l => l.ok).length, wk: `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`, wN: L.length, wOK: L.filter(l => l.ok).length }; };
function mergeIn(d, x) {
  if (!x) return;
  const k = l => l.id + '@' + Math.round(l.t / 1000), seen = new Set(d.log.map(k)), et = new Set(d.exams.map(e => e.t));
  for (const l of Array.isArray(x.log) ? x.log : decLog(x.log)) if (!seen.has(k(l))) { seen.add(k(l)); d.log.push(l); }
  for (const e of x.exams || []) if (!et.has(e.t)) { et.add(e.t); d.exams.push(e); }
  d.log.sort((a, b) => a.t - b.t); d.log.splice(0, Math.max(0, d.log.length - 5000)); d.exams.sort((a, b) => a.t - b.t);
  for (const id of new Set([...Object.keys(x.wrong || {}), ...Object.keys(x.mastered || {})])) {
    const c = [[d.wrong[id], 1], [d.mastered[id], 0], [(x.wrong || {})[id], 1], [(x.mastered || {})[id], 0]].filter(e => e[0]).sort((a, b) => b[0].t - a[0].t)[0];
    delete d.wrong[id]; delete d.mastered[id]; (c[1] ? d.wrong : d.mastered)[id] = c[0];
  }
}
function who() {
  const w = document.getElementById('who'); w.hidden = !U.name;
  w.textContent = `${U.name}（登出）`; w.title = { ok: '紀錄已同步到雲端', busy: '同步中…', err: '還沒同步，會自動重試', local: '紀錄存在這台裝置' }[U.st];
  const el = document.getElementById('syn'); if (el) el.textContent = { ok: '已同步到雲端，換手機或電腦用同一個代稱和密碼登入就看得到。', busy: '同步中…', err: '目前連不上雲端，紀錄先存在這台裝置，連上後會自動上傳。', local: '目前紀錄存在這台裝置。' }[U.st];
}
function save() {
  if (!U.name) return; lsS(uKey(U.name), D); strip();
  if (U.st !== 'local') { U.st = 'busy'; who(); clearTimeout(U.timer); U.timer = setTimeout(push, 2500); }
}
async function push(keep) {
  clearTimeout(U.timer); clearTimeout(U.retry); U.timer = null; if (!U.name || U.st === 'local') return;
  const { name, pin } = U, d = D;
  try {
    const r = await cloud({ a: 'save', name, pin, data: pack(d) }, keep === true);
    if (!r.ok) throw 0; if (U.name !== name || D !== d) return; U.st = U.timer ? 'busy' : 'ok';
  } catch (e) { if (U.name !== name || D !== d) return; U.st = 'err'; if (!U.timer) U.retry = setTimeout(push, 30000); }
  who();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && U.timer) push(true); });
window.addEventListener('pagehide', () => { if (U.timer) push(true); });
/* 回傳錯誤訊息；成功時回傳空字串 */
async function login(name, pin) {
  let d = lsG(uKey(name)), st = 'local'; const mine = d && d.h === hashPin(name, pin);
  if (URL_) {
    let r = null; const sup = await check();
    if (sup === false) r = { err: 'bad' }; else if (sup) try { r = await cloud({ a: 'login', name, pin, data: mine ? pack(d) : null }); } catch (e) {}
    if (r && r.ok) { st = 'ok'; if (!d) d = blank(); else if (!mine) d = Object.assign(blank(), { cfg: d.cfg }); mergeIn(d, r.data); }
    else if (r && r.err === 'pin') return '密碼不對。如果你是第一次使用，表示這個代稱有人用了，請換一個。';
    else if (r && r.err === 'locked') return `密碼輸錯太多次，請 ${r.wait || 10} 分鐘後再試。`;
    else if (r && r.err === 'busy') return '現在很多人在登入，請再按一次。';
    else if (r && r.err === 'bad') { if (d && !mine) return '密碼不對。'; }      /* 後端還沒支援會考英語：先存在這台裝置 */
    else { if (!mine) return '連不上雲端，請檢查網路後再試一次。'; st = 'err'; }
  } else if (d && !mine) return '密碼不對。';
  if (!d) d = blank();
  d.h = hashPin(name, pin); d.cfg = Object.assign(blank().cfg, d.cfg); d.cfg.units = d.cfg.units.filter(u => u < UNITS.length);
  D = d; Object.assign(U, { name, pin, st }); lsS(uKey(name), d); lsS('cap:last', name);
  try { sessionStorage.setItem('cap:me', JSON.stringify([name, pin])); } catch (e) {}
  if (st === 'err') U.retry = setTimeout(push, 30000); else if (st === 'ok' && d.log.length) save();
  return '';
}
function logout() {
  if (U.timer) push(true); clearTimeout(U.retry); clearInterval(timer); try { sessionStorage.removeItem('cap:me'); } catch (e) {}
  Object.assign(U, { name: '', pin: '', st: 'local', timer: null }); D = blank(); S = E = null; SEL.clear(); strip(); history.replaceState(null, '', '#exam'); route();
}
function vLogin() {
  if (URL_) check();
  draw(`<div class="box" style="max-width:440px;margin:8px auto"><h2 style="font-size:26px">登入開始刷題</h2>
  <p class="muted" style="margin:0 0 14px">第一次使用會自動建立帳號，錯題會自動記下來。和會考數學用同一個代稱和密碼就可以。</p>
  <label class="lb" for="lgn">代稱（自己取，不要用真實姓名）</label><input id="lgn" class="tin" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="例如 05小明">
  <label class="lb" for="lgp">4 位數密碼</label><input id="lgp" class="tin" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="例如 1234">
  <p id="lge" role="alert" style="color:var(--red);min-height:1.7em;margin:8px 0">　</p><button class="btn" id="lgb" style="width:100%">進入</button>
  <p class="muted" style="margin:14px 0 0">請記住代稱和密碼，下次要輸入一樣的才看得到自己的錯題。</p></div>`);
  const $ = s => $app.querySelector(s), n = $('#lgn'), p = $('#lgp'), b = $('#lgb'); n.value = lsG('cap:last') || ''; (n.value ? p : n).focus();
  p.addEventListener('input', e => { if (!e.isComposing) p.value = p.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4); });
  const go = async () => {
    if (b.disabled) return; const name = n.value.normalize('NFKC').trim().toLowerCase().slice(0, 20), pin = p.value.normalize('NFKC').trim(), e = $('#lge');
    if (!name) { e.textContent = '請輸入代稱'; return n.focus(); } if (/^[=+\-@]/.test(name)) { e.textContent = '代稱請用中文、英文或數字開頭'; return n.focus(); } if (!/^\d{4}$/.test(pin)) { e.textContent = '密碼要是 4 位數字'; return p.focus(); }
    b.disabled = true; b.textContent = '登入中…'; e.textContent = '';
    const m = await login(name, pin); if (!m) { strip(); return route(); }
    b.disabled = false; b.textContent = '進入'; e.textContent = m;
  };
  b.onclick = go; [n, p].forEach(i => i.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) go(); });
}
function rec(q, ok, mode) {
  const t = Date.now(); D.log.push({ id: q.id, ok: ok ? 1 : 0, t, m: mode }); if (D.log.length > 5000) D.log.splice(0, D.log.length - 5000);
  if (!ok) { const w = D.wrong[q.id] || { n: 0 }; w.n++; w.t = t; D.wrong[q.id] = w; delete D.mastered[q.id]; }
  else if (mode === 'wrong' && D.wrong[q.id]) { D.mastered[q.id] = { t, n: D.wrong[q.id].n }; delete D.wrong[q.id]; }
  save();
}
function draw(html) { if (VP) { clearTimeout(VP.t); VP = null; } ENG.stopAu(); ENG.hidePop(); document.body.classList.toggle('nodict', !!(E && E.live)); $app.innerHTML = html; }
function strip() {
  const last = D.log.slice(-25), cells = [];
  for (let i = 0; i < 25; i++) { const l = last[i]; cells.push(`<span class="cs">${i + 1}<i class="${l ? (l.ok ? 'on' : 'x') : ''}"></i></span>`); }
  document.getElementById('strip').innerHTML = cells.join('');
}
function dialog(msg, okText, cb, cancelText = '取消') {
  const d = document.createElement('div'); d.className = 'dlg';
  d.innerHTML = `<div role="dialog" aria-modal="true"><p>${msg}</p><div class="row"><button class="btn" data-ok>${okText}</button>${cancelText ? `<button class="btn ghost" data-no>${cancelText}</button>` : ''}</div></div>`;
  document.body.appendChild(d); d.querySelector('[data-ok]').focus();
  d.onclick = e => { if (e.target.closest('[data-ok]')) { d.remove(); cb && cb(); } else if (e.target.closest('[data-no]') || e.target === d) d.remove(); };
}

/* ---------- 題目卡 ---------- */
const DG = { '易': 'e', '中': 'm', '難': 'h' };
const dgTag = d => `<span class="dg ${DG[d]}" title="依全國答對率分級">${d}</span>`;
const rateTxt = q => q.pct == null ? '官方全部給分' : `全國答對率 ${q.pct}%`;
const VIEW = { zh: {}, rate: 1 };   /* zh：這篇文章要不要顯示中文；rate：聽力播放速度 */
function optsHtml(q, st) {
  const L = q.pic ? [...Array(q.s === 'L' ? 3 : 4)] : q.opts;
  return `<div class="opts ${q.pic ? 'img ' + (q.s === 'L' ? 'three' : '') : ''}">` + L.map((o, i) => {
    const k = 'ABCD'[i]; let c = '';
    if (st.reveal) { if (isOk(q, k)) c = 'right'; else if (st.pick === k) c = 'wrong'; } else if (st.pick === k) c = 'pick';
    const body = q.pic ? `<span class="oimg">${q.s === 'L' ? ENG.pic(q, i) : q.opts[i]}</span>` : `<span><span class="e">${en(o)}</span>${st.reveal ? `<span class="oz">${esc(q.oz[i])}</span>` : ''}</span>`;
    return `<button class="opt ${c}" data-k="${k}" ${st.lock ? 'disabled' : ''}><span class="b">${k}</span>${body}</button>`;
  }).join('') + '</div>';
}
function psgHtml(q, st) {
  const p = PSG[q.g]; if (!p) return ''; const on = st.exam ? false : VIEW.zh[q.g] ?? !!st.reveal;
  return `<section class="psg" id="psg"><div class="psgh"><b>閱讀文章，回答第 ${p.a}${p.b > p.a ? `～${p.b}` : ''} 題</b>${st.exam ? '' : `<button class="mini ${on ? 'on' : ''}" id="tzh">${on ? '隱藏中文' : '中文對照'}</button>`}</div>${st.exam ? '' : '<p class="tipw">不會的字，點一下就有中文和發音。</p>'}${ENG.passage(p, { zhOn: on, q: st.reveal ? q : null, cur: q.q ? 0 : q.n })}</section>`;
}
const player = (q, st) => `<div class="ply" id="ply"><button class="pb" aria-label="播放">▶</button><div class="pm"><div class="pt">${st.exam ? `還可以聽 <b id="left">${2 - ((E.pl || {})[q.id] || 0)}</b> 次` : '按 ▶ 開始聽，可以重聽'}</div><div class="pbar"><i></i></div></div>${st.exam ? '' : `<div class="spd">${[[1, '正常'], [.75, '慢一點']].map(([r, t]) => `<button class="mini ${VIEW.rate === r ? 'on' : ''}" data-r8="${r}">${t}</button>`).join('')}</div>`}</div>`;
function stemHtml(q, st) {
  if (q.s === 'L') return player(q, st) + `<p class="ask">${q.n <= 3 ? '聽句子，選出符合的圖片。' : q.tr.some(t => t[0] === 'Q') ? '聽對話或短文，選出正確的答案。' : '聽一句話，選出最適合的回答。'}</p>`;
  if (!q.q) return `<div class="stem">第 <span class="blk cur">${q.n}</span> 格要填什麼？</div>`;
  return `<div class="stem"><span class="e">${dlg(en(q.q))}</span>${st.hint && !st.reveal ? (q.ch ? `<div class="hintz">${q.ch.map(c => `<span class="ck"><b>${en(c[0])}</b><i>${esc(c[1])}</i></span>`).join('')}</div>` : `<div class="hintz one">${esc(q.qz)}</div>`) : ''}</div>`;
}
/* 對話題：換人說話就換行（英文、中文都要） */
const dlg = h => h.replace(/ (<span class="w">(?:Sam|Matt|Tom|Nora|Linda|Mom)<\/span>:)/g, '<br>$1').replace(/[ 　]+(<span class="e"><span class="w">(?:Sam|Matt|Tom|Nora|Linda)<\/span><\/span>：)/g, '<br>$1');
const noteHtml = q => q.nt ? `<div class="nts">📖 ${q.nt.map(n => `${en(n[0])} ${esc(n[1])}`).join('　')}</div>` : '';
const figHtml = q => q.fig ? `<div class="fig"><img src="img/${q.fig}" alt="第 ${q.n} 題附圖"></div>` : '';
function vocHtml(q) {
  const ph = (q.voc || []).map(v => `<div class="vc ph"><button class="vs0" data-say="${esc(v[0].replace(/…/g, ' '))}" aria-label="念">🔊</button><span><b class="e">${esc(v[0])}</b><i>${esc(v[1])}</i></span></div>`);
  const ws = (q.wd || []).map(w => { const d = ENG.DICT[w]; return d ? `<div class="vc"><button class="vs0" data-say="${esc(w)}" aria-label="念">${d[1] || '🔊'}</button><span><b class="e">${esc(ENG.cap(w))}</b><i>${esc(d[0])}</i></span></div>` : ''; });
  return ph.length + ws.length ? `<section><h3>這題的單字（點圖示聽發音）</h3><div class="vcs">${ph.join('')}${ws.join('')}</div></section>` : '';
}
function expHtml(q, pick) {
  const i = 'ABCD'.indexOf(pick), wrong = i >= 0 && !isOk(q, pick), n = (q.opts || q.oz).length;
  return `<div class="exp">
  ${wrong ? `<div class="pit" style="margin-top:0"><b>你選 (${pick})${q.pic ? '' : ` <span class="e">${en(q.opts[i])}</span>（${esc(q.oz[i])}）`}：</b>${zh(q.why[i])}</div>` : ''}
  <section><h3>圖解（一步一步看）</h3><div class="vis" id="vis"><div class="vcap" aria-live="polite"></div><div class="vfig"></div><div class="vctl"><button data-v="re">⟲ 重看</button><button class="pl" data-v="pl">▶ 自動</button><button data-v="pv">上一步</button><button data-v="nx">下一步</button><span class="vst"></span></div></div></section>
  ${q.s === 'L' ? `<section><h3>聽力原文＋中文 <small class="muted">（點 ▶ 只聽那一句）</small></h3><div id="scr">${ENG.trHtml(q).replace(/(data-l="(\d+)">)/g, '$1<button class="lp" data-seg="$2" aria-label="聽這句">▶</button>')}</div></section>`
    : q.q ? `<section><h3>翻譯</h3><div class="qbox"><p class="e">${dlg(en(q.ch ? ENG.full(q) : q.q))}</p><p class="z">${q.zh ? dlg(ENG.zhFill(q.zh)) : esc(q.qz)}</p>${q.ch ? ENG.sayBtn(ENG.full(q), q.au ? q.id : '') : ''}</div></section>` : ''}
  <section><h3>每個選項為什麼對、為什麼錯</h3><div class="whys">${q.oz.map((z, k) => `<div class="${k === q.ans ? 'y' : 'n'}"><span class="mk">${k === q.ans ? '✔' : '✘'}</span><div><b>(${'ABCD'[k]}) ${q.pic ? '' : `<span class="e">${en(q.opts[k])}</span>`}</b> <i>${zh(z)}</i><p>${zh(q.why[k])}</p></div></div>`).join('')}</div></section>
  <section class="tipb"><b>💡 記住這招</b><p>${zh(q.tip)}</p></section>
  ${vocHtml(q)}
  ${q.pct == null ? '<p class="note">這一題官方公告全部考生都給分，所以沒有答對率。</p>' : `<section><h3>全國考生作答情形（${q.y} 年會考）</h3><div class="nat"><div class="nr ok"><b>答對</b><span class="tr"><i style="width:${q.pct}%"></i></span><span>${q.pct}%</span></div></div></section>`}
  <p class="note">官方公告答案：${ansTxt(q)}</p></div>`;
}
function qHead(q, label) {
  return `<div class="qh"><span class="qn">${label}</span>${dgTag(q.d)}<span class="tag">${rateTxt(q)}</span><span class="tag">${q.y} 年 ${q.lab}</span><span class="tag">${esc(q.unit)}</span></div>`;
}
/* 逐步圖解 */
let VP = null;
function initVis(q) {
  if (VP) clearTimeout(VP.t); VP = null;
  const box = document.getElementById('vis'); if (!box) return;
  const ST = ENG.steps(q), n = ST.length, $ = s => box.querySelector(s); VP = { k: 0, t: null };
  const show = k => { VP.k = Math.max(0, Math.min(n - 1, k)); const s = ST[VP.k]; $('.vfig').innerHTML = s.g; $('.vcap').innerHTML = `<b><span class="sno">${VP.k + 1}</span>${s.t}</b><p>${s.h}</p>`; $('.vst').innerHTML = ST.map((_, i) => `<i class="${i === VP.k ? 'on' : ''}"></i>`).join(''); $('[data-v=pv]').disabled = !VP.k; $('[data-v=nx]').disabled = VP.k === n - 1; };
  const stop = () => { clearTimeout(VP.t); VP.t = null; $('.pl').textContent = '▶ 自動'; };
  const next = () => { VP.t = setTimeout(() => { if (VP.k >= n - 1) return stop(); show(VP.k + 1); next(); }, 9000); };
  const play = () => { if (VP.t) return stop(); $('.pl').textContent = '⏸ 暫停'; show(VP.k >= n - 1 ? 0 : VP.k); next(); };
  $('.vctl').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const a = b.dataset.v; if (a === 'pl') return play(); stop(); show(VP.k + ({ re: 0, pv: -1, nx: 1 })[a]); };
  show(0);
}
function qCard(q, label, st) {
  return `<article class="q">${qHead(q, label)}${psgHtml(q, st)}<div id="qs">${stemHtml(q, st)}${noteHtml(q)}${figHtml(q)}${optsHtml(q, st)}</div>${st.peek ? `<div class="row" style="margin-top:12px">${q.s === 'L' ? '' : `<button class="btn ghost" id="hint">${st.hint ? '收起中文提示' : '看中文提示'}</button>`}<button class="btn ghost" id="peek">不會做，直接看步驟</button></div>` : ''}${st.verdict || ''}${st.reveal && st.exp ? expHtml(q, st.pick) : ''}</article>${q.g ? '<button id="hop" class="noprint">⬇ 看題目</button>' : ''}`;
}
/* 題目卡共用的按鈕：中文對照、聽力播放、看文章／看題目 */
function bindCard(q, st) {
  const $ = s => $app.querySelector(s), tz = $('#tzh');
  if (tz) tz.onclick = () => { const b = $app.querySelector('.pbody'), on = b.classList.toggle('zhon'); VIEW.zh[q.g] = on; tz.classList.toggle('on', on); tz.textContent = on ? '隱藏中文' : '中文對照'; };
  const hop = $('#hop'); if (hop) {
    const upd = () => { const r = $('#qs'); if (!r || !hop.isConnected) return removeEventListener('scroll', upd); const below = r.getBoundingClientRect().top > innerHeight * .75; hop.textContent = below ? '⬇ 看題目' : '⬆ 看文章'; hop.dataset.to = below ? 'qs' : 'psg'; };
    addEventListener('scroll', upd, { passive: true }); upd(); hop.onclick = () => { const e = $('#' + hop.dataset.to); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 10, behavior: calm() }); };
  }
  if (q.s !== 'L') return;
  const pl = $('#ply'), pb = pl.querySelector('.pb'), bar = pl.querySelector('.pbar i'), au = q.au || [], end = q.dur || 0; let on = false;
  const mark = t => $app.querySelectorAll('.tl[data-l]').forEach(l => { const a = au[+l.dataset.l]; l.classList.toggle('now', t != null && !!a && t >= a[0] - .05 && t <= a[1] + .25); });
  const off = () => { on = false; pb.textContent = '▶'; pb.classList.remove('on'); mark(null); if (!bar.isConnected) return; bar.style.width = '0'; };
  const speakAll = () => { const L = q.tr.filter(t => t[1]).map(t => t[1]).join(' '); ENG.say(L, VIEW.rate); };
  const start = (o = {}) => { on = true; pb.textContent = '■'; pb.classList.add('on'); ENG.playSeg(`audio/${q.id}.mp3`, { rate: st.exam ? 1 : VIEW.rate, t0: o.t0 || 0, t1: o.t1 || 0, tick: t => { mark(t); if (end) bar.style.width = Math.min(100, t / end * 100) + '%'; }, done: off, fail: speakAll }); };
  pb.onclick = () => { if (on) return ENG.stopAu(), off(); if (st.exam) { E.pl = E.pl || {}; const c = E.pl[q.id] || 0; if (c >= 2) return; E.pl[q.id] = c + 1; $('#left').textContent = 1 - c; if (c === 1) setTimeout(() => pb.classList.add('last')); } start(); };
  if (st.exam && ((E.pl || {})[q.id] || 0) >= 2) pb.disabled = true;
  $app.querySelectorAll('[data-r8]').forEach(b => b.onclick = () => { VIEW.rate = +b.dataset.r8; $app.querySelectorAll('[data-r8]').forEach(x => x.classList.toggle('on', x === b)); if (on) start(); });
  $app.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { const a = au[+b.dataset.seg]; if (a) start({ t0: Math.max(0, a[0] - .05), t1: a[1] + .1 }); else ENG.say(q.tr[+b.dataset.seg][1], VIEW.rate); });
}

/* 換題、作答後的捲動位置 */
function toQ(how) {
  if (how === 'keep') return;
  if (how === 'verdict') { const v = $app.querySelector('.verdict'); if (v) { const r = v.getBoundingClientRect(); window.scrollTo({ top: scrollY + r.top - innerHeight * 0.3, behavior: calm() }); } return; }
  if (how === 'same') { const e = $app.querySelector('#qs'); if (e) { window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - 60)); return; } }
  const c = $app.querySelector('.q'); if (c && matchMedia('(max-width:860px)').matches) { window.scrollTo(0, Math.max(0, c.getBoundingClientRect().top + scrollY - 8)); return; }
  window.scrollTo(0, 0);
}
const moveHow = (a, b) => a && b && a.g && a.g === b.g ? 'same' : 'top';   /* 同一篇文章的下一題，直接停在題目 */

/* ---------- 單元練習 ---------- */
function pool() { const c = D.cfg; return QS.filter(q => (!c.units.length || c.units.includes(q.u)) && (!c.years.length || c.years.includes(q.y)) && (!c.diffs.length || c.diffs.includes(q.d))); }
function qStat(id) { const ls = D.log.filter(l => l.id === id); return ls.length ? `做過 ${ls.length} 次・對 ${ls.filter(l => l.ok).length}` : '未做過'; }
/* 同一篇文章的題目放在一起，一組一組抽 */
function pickSets(P, count, order) {
  const m = new Map(); P.forEach(q => { const k = q.g || q.id; if (!m.has(k)) m.set(k, []); m.get(k).push(q); });
  let G = shuffle([...m.values()]), n = 0; if (count) G = G.filter(g => { if (n >= count) return false; if (n + g.length > count + 2 && n) return false; n += g.length; return true; });
  const avg = g => g.reduce((s, q) => s + q.P, 0) / g.length; if (order === 'easy') G.sort((a, b) => avg(b) - avg(a)); return G.flatMap(g => g.sort((a, b) => a.ord - b.ord));
}
function vPractice() {
  const c = D.cfg, P = pool(), cnt = u => QS.filter(q => q.u === u).length, dcnt = d => QS.filter(q => q.d === d).length;
  draw(`<h2 style="font-size:28px">單元練習</h2><p class="lead">依單元、難度、年度挑題。英文還不熟，先練「聽力：看圖選句」和各單元的「易」題，再慢慢往上加。答錯的題目會自動收進錯題本。</p>
  <div class="box"><h2>難度 <span class="muted">（依全國答對率：${CONFIG.easyFrom * 100}% 以上易、${CONFIG.midFrom * 100}%～${CONFIG.easyFrom * 100 - 1}% 中、不到 ${CONFIG.midFrom * 100}% 難；不選＝全部）</span></h2><div class="chips">${['易', '中', '難'].map(d => `<button class="chip ${c.diffs.includes(d) ? 'on' : ''}" data-d="${d}">${dgTag(d)} <small>${dcnt(d)} 題</small></button>`).join('')}</div></div>
  <div class="box"><h2>單元 <span class="muted">（不選＝全部）</span></h2>${CONFIG.units.map(([g, us]) => `<div class="ug"><b>${g}</b><div class="chips">${us.map(u => { const i = UNITS.indexOf(u); return cnt(i) ? `<button class="chip ${c.units.includes(i) ? 'on' : ''}" data-u="${i}">${esc(u.replace(/^.*?：/, ''))}<small>${cnt(i)}</small></button>` : ''; }).join('')}</div></div>`).join('')}</div>
  <div class="box"><h2>年度 <span class="muted">（不選＝全部）</span></h2><div class="chips">${YEARS.map(y => `<button class="chip ${c.years.includes(y) ? 'on' : ''}" data-y="${y}">${y}</button>`).join('')}</div>
  <h2 style="margin-top:16px">題數與順序</h2><div class="chips">${[10, 20, 0].map(n => `<button class="chip ${c.count === n ? 'on' : ''}" data-c="${n}">${n ? n + ' 題' : '全部'}</button>`).join('')}
  <span style="width:10px"></span>${[['easy', '由易到難'], ['rand', '隨機順序']].map(([k, t]) => `<button class="chip ${c.order === k ? 'on' : ''}" data-o="${k}">${t}</button>`).join('')}</div></div>
  <div class="box"><div class="row" style="justify-content:space-between"><div><div class="muted">符合條件</div><div class="big">${P.length}<span style="font-size:18px;color:var(--sub)"> 題</span></div></div><button class="btn" id="go" ${P.length ? '' : 'disabled'}>開始練習</button></div>
  <details style="margin-top:14px"><summary style="cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center">挑題：這 ${P.length} 題依全國答對率由低（難）到高（易）排列，點一題直接練</summary>
  <div class="picklist">${P.slice().sort((a, b) => a.P - b.P).map(q => `<button class="pk" data-id="${q.id}">${dgTag(q.d)}<span class="qn">${q.short}</span><span class="t">${esc(q.unit)} · ${esc(q.t)}</span><span class="st">${q.pct == null ? '全部給分' : '答對率 ' + q.pct + '%'}</span><span class="st">${qStat(q.id)}</span></button>`).join('')}</div></details></div>`);
  const tog = (a, v) => { const i = a.indexOf(v); i < 0 ? a.push(v) : a.splice(i, 1); lsS(uKey(U.name), D); vPractice(); };
  $app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => tog(c.diffs, b.dataset.d));
  $app.querySelectorAll('[data-u]').forEach(b => b.onclick = () => tog(c.units, +b.dataset.u));
  $app.querySelectorAll('[data-y]').forEach(b => b.onclick = () => tog(c.years, +b.dataset.y));
  $app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { c.count = +b.dataset.c; lsS(uKey(U.name), D); vPractice(); });
  $app.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { c.order = b.dataset.o; lsS(uKey(U.name), D); vPractice(); });
  $app.querySelectorAll('.pk').forEach(b => b.onclick = () => { const i = P.findIndex(q => q.id === b.dataset.id); run(P.slice(i).concat(P.slice(0, i)), 'practice'); });
  $app.querySelector('#go').onclick = () => run(pickSets(P, c.count, c.order), 'practice');
}

/* ---------- 一題一題作答（練習／錯題） ---------- */
let S = null;
function run(list, mode, y, part) { S = { list: list.map(q => q.id), i: 0, mode, y, part, ans: {}, right: 0, hint: {} }; vRun(); }
/* 整份歷屆考題：照原題號，一題一題看詳解；做到一半會從還沒做的那題繼續 */
const paper = (y, part) => QS.filter(q => q.y === y && (!part || q.s === part)).sort((a, b) => a.ord - b.ord);
const doneSet = () => new Set(D.log.map(l => l.id));
function runPaper(y, part) { const L = paper(y, part), dn = doneSet(); run(L, 'practice', y, part); const i = L.findIndex(q => !dn.has(q.id)); if (i > 0) { S.i = i; vRun(); } }
function vRun(how = 'top') {
  const q = BY[S.list[S.i]], a = S.ans[q.id], done = !!a;
  const verdict = done ? `<div class="verdict ${isOk(q, a) ? 'ok' : 'no'}">${isOk(q, a) ? '答對了！' : `${a === '?' ? '' : '答錯了，'}正確答案是 ${ansTxt(q)}，跟著下面的圖解看一遍`}</div>` : '';
  const sheet = S.list.map((id, i) => { const x = S.ans[id]; return `<button data-j="${i}" class="${i === S.i ? 'cur' : ''} ${x ? (isOk(BY[id], x) ? 'r' : 'w') : ''}" aria-label="第 ${i + 1} 題">${i + 1}<i></i></button>`; }).join('');
  const st = { pick: a, reveal: done, lock: done, verdict, exp: true, peek: !done, hint: S.hint[q.id] };
  draw(`<div class="qwrap"><div>${qCard(q, S.y ? q.lab : `${S.i + 1} / ${S.list.length}`, st)}
  <div class="nav2"><button class="btn ghost" id="pv" ${S.i ? '' : 'disabled'}>上一題</button>${S.i < S.list.length - 1 ? `<button class="btn" id="nx">下一題</button>` : `<button class="btn" id="fin">結束並看結果</button>`}</div></div>
  <aside class="side"><div class="muted">${S.mode === 'wrong' ? '錯題重練' : S.y ? `${S.y} 年${PART[S.part] || ''}整份考題` : '單元練習'} · 答對 ${Object.entries(S.ans).filter(([id, k]) => isOk(BY[id], k)).length} / ${Object.keys(S.ans).length}</div><div class="sheet" style="margin-top:10px">${sheet}</div></aside></div>`);
  $app.querySelectorAll('.opt[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; S.ans[q.id] = k; rec(q, isOk(q, k), S.mode); vRun('verdict'); });
  const go = i => { const p = q; S.i = i; vRun(moveHow(p, BY[S.list[i]])); };
  $app.querySelectorAll('[data-j]').forEach(b => b.onclick = () => go(+b.dataset.j));
  const g = s => $app.querySelector(s);
  if (g('#peek')) g('#peek').onclick = () => { S.ans[q.id] = '?'; rec(q, false, S.mode); vRun('verdict'); };
  if (g('#hint')) g('#hint').onclick = () => { S.hint[q.id] = !S.hint[q.id]; if (q.g) VIEW.zh[q.g] = S.hint[q.id]; vRun('keep'); };
  g('#pv').onclick = () => go(S.i - 1); if (g('#nx')) g('#nx').onclick = () => go(S.i + 1); if (g('#fin')) g('#fin').onclick = () => vDone();
  bindCard(q, st); if (done) initVis(q);
  toQ(how);
}
function vDone() {
  const n = Object.keys(S.ans).length, r = Object.entries(S.ans).filter(([id, k]) => isOk(BY[id], k)).length, other = S.part === 'R' ? 'L' : S.part === 'L' ? 'R' : '';
  draw(`<div class="box" style="text-align:center;padding:36px 20px"><div class="muted">本次作答</div><div class="big" style="margin:10px 0">${r} / ${n}</div><p class="lead" style="margin:0 auto 18px">${n ? (r === n ? '全對，漂亮！' : `答錯的 ${n - r} 題已收進錯題本。`) : '這次沒有作答。'}</p>
  <div class="row" style="justify-content:center">${other ? `<button class="btn" id="oth">接著做 ${S.y} 年${PART[other]}</button>` : ''}<a class="btn ${other ? 'ghost' : ''}" href="#wrong" style="text-decoration:none;display:inline-flex;align-items:center">看錯題本</a><button class="btn ghost" id="same">同一組再練一次</button><button class="btn ghost" id="again">${S.y ? '選其他年度' : '換一組'}</button></div></div>`);
  const $ = s => $app.querySelector(s);
  if ($('#oth')) $('#oth').onclick = () => runPaper(S.y, other);
  $('#again').onclick = () => { const y = S.y; S = null; y ? vExamPick() : vPractice(); };
  $('#same').onclick = () => { const L = S.list.map(id => BY[id]); run(S.y ? L : pickSets(L, 0, 'rand'), S.mode, S.y, S.part); };
}

/* ---------- 整份考題與模擬考 ---------- */
let E = null, timer = null;
const MODE = { R: ['閱讀', CONFIG.minutes.R], L: ['聽力', CONFIG.minutes.L], A: ['閱讀＋聽力', CONFIG.minutes.R + CONFIG.minutes.L] };
function vExamPick() {
  const best = (y, p) => { const xs = D.exams.filter(x => x.y === y && (x.p || 'A') === p); return xs.length ? Math.max(...xs.map(x => x.score)) : null; }, dn = doneSet();
  const inapp = !ENG.canSay() ? '<p class="note" style="margin:-8px 0 18px">你現在用的瀏覽器不能念單字。想聽單字發音，請點右上角的選單，選「用其他瀏覽器開啟」。</p>' : '';
  draw(`<h2 style="font-size:28px">歷屆考題</h2><p class="lead">選一個年度，照官方題號把整份考題做完。「逐題練習」每答一題馬上看圖解；「模擬考」照正式考試的時間，交卷後才看答案。</p>${inapp}
  <div class="years pp">${YEARS.map(y => `<div class="yc"><div><span class="muted">國中教育會考 · 英語</span><br><b>${y} 年</b></div>
    ${['R', 'L'].map(p => { const L = paper(y, p), k = L.filter(q => dn.has(q.id)).length; return `<div class="pt2"><div class="row" style="justify-content:space-between;gap:4px"><b class="pn">${p === 'R' ? '📖' : '🎧'} ${PART[p]} ${L.length} 題</b><span class="muted">已做 ${k}</span></div><div class="nr one"><span class="tr"><i style="width:${k / L.length * 100}%"></i></span></div><button class="btn" data-r="${y}" data-p="${p}">${k && k < L.length ? '繼續逐題練習' : '逐題練習'}</button></div>`; }).join('')}
    <details class="mk0"><summary>計時模擬考</summary>${['R', 'L', 'A'].map(p => { const b = best(y, p); return `<button class="btn ghost" data-y="${y}" data-p="${p}">${MODE[p][0]}　${MODE[p][1]} 分鐘${b === null ? '' : `（最高 ${b} 分）`}</button>`; }).join('')}</details></div>`).join('')}</div>`);
  $app.querySelectorAll('[data-r]').forEach(b => b.onclick = () => runPaper(+b.dataset.r, b.dataset.p));
  $app.querySelectorAll('[data-y]').forEach(b => b.onclick = () => startExam(+b.dataset.y, b.dataset.p));
}
function startExam(y, p) {
  S = null; E = { y, p, list: paper(y, p === 'A' ? '' : p).map(q => q.id), i: 0, ans: {}, pl: {}, end: Date.now() + MODE[p][1] * 60000, t0: Date.now(), live: true };
  clearInterval(timer); timer = setInterval(tick, 1000); vExam();
}
function tick() {
  const el = document.getElementById('tm'); if (!E || !E.live) return clearInterval(timer);
  const left = Math.max(0, E.end - Date.now()), m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
  [el, document.getElementById('tm2')].forEach(x => { if (x) { x.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; x.classList.toggle('low', left < 5 * 60000); } });
  if (!left) submit();
}
const sheetE = cls => { let h = '', last = ''; E.list.forEach((id, i) => { const q = BY[id]; if (E.p === 'A' && q.s !== last) { h += `<span class="sec">${PART[q.s]}</span>`; last = q.s; } h += `<button data-j="${i}" class="${i === E.i ? 'cur' : ''} ${cls(id, q)}" aria-label="${q.lab}">${q.n}<i></i></button>`; }); return h; };
function vExam(how = 'top') {
  const q = BY[E.list[E.i]], st = { pick: E.ans[q.id], exam: true };
  draw(`<div class="qwrap"><div><div class="mbar"><span>剩餘 <b id="tm2">--:--</b></span><span class="muted cn">已作答 ${Object.keys(E.ans).length} / ${E.list.length}</span><button class="lk" id="tosheet">答案卡 ↓</button></div>${qCard(q, q.lab, st)}
  <div class="nav2"><button class="btn ghost" id="pv" ${E.i ? '' : 'disabled'}>上一題</button>${E.i < E.list.length - 1 ? '<button class="btn" id="nx">下一題</button>' : '<button class="btn" id="sb2">交卷</button>'}</div></div>
  <aside class="side"><div class="muted">${E.y} 年 英語${MODE[E.p][0]} · 剩餘時間</div><div class="timer" id="tm">--:--</div><div class="muted cn" style="margin:6px 0 10px">已作答 ${Object.keys(E.ans).length} / ${E.list.length}</div><div class="sheet">${sheetE(id => E.ans[id] ? 'done' : '')}</div>
  <div class="row" style="margin-top:14px"><button class="btn" id="sb">交卷</button><button class="btn ghost" id="qt">放棄</button></div></aside></div>`);
  tick(); const g = id => $app.querySelector(id), go = i => { const p = q; E.i = i; vExam(moveHow(p, BY[E.list[i]])); };
  /* 選答案時不重畫，聽力才不會被打斷 */
  $app.querySelectorAll('.opt[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; if (E.ans[q.id] === k) delete E.ans[q.id]; else E.ans[q.id] = k; $app.querySelectorAll('.opt[data-k]').forEach(x => x.classList.toggle('pick', E.ans[q.id] === x.dataset.k)); const c = $app.querySelector('.sheet .cur'); if (c) c.classList.toggle('done', !!E.ans[q.id]); $app.querySelectorAll('.cn').forEach(x => x.textContent = `已作答 ${Object.keys(E.ans).length} / ${E.list.length}`); });
  g('#tosheet').onclick = () => $app.querySelector('.side').scrollIntoView({ behavior: calm() });
  $app.querySelectorAll('[data-j]').forEach(b => b.onclick = () => go(+b.dataset.j));
  g('#pv').onclick = () => go(E.i - 1); if (g('#nx')) g('#nx').onclick = () => go(E.i + 1);
  const ask = () => { const left = E.list.length - Object.keys(E.ans).length; dialog(left ? `還有 ${left} 題未作答，確定要交卷嗎？` : '確定要交卷嗎？', '交卷', submit); };
  g('#sb').onclick = ask; if (g('#sb2')) g('#sb2').onclick = ask;
  g('#qt').onclick = () => dialog('放棄這次模擬考？作答不會被記錄。', '放棄', () => { E = null; clearInterval(timer); vExamPick(); });
  bindCard(q, st); toQ(how);
}
/* 分數：單考一科＝答對比例；整份＝閱讀 80%＋聽力 20%（和官方加權方式相同） */
function submit() {
  if (!E || !E.live) return; E.live = false; clearInterval(timer);
  E.c = { R: [0, 0], L: [0, 0] }; E.list.forEach(id => { const q = BY[id], k = E.ans[id], ok = isOk(q, k); E.c[q.s][1]++; if (ok) E.c[q.s][0]++; if (k) rec(q, ok, 'exam'); else { const w = D.wrong[id] || { n: 0 }; w.n++; w.t = Date.now(); D.wrong[id] = w; } });
  const f = p => E.c[p][1] ? E.c[p][0] / E.c[p][1] : 0; E.score = Math.round(E.p === 'A' ? f('R') * 80 + f('L') * 20 : f(E.p) * 100);
  D.exams.push({ y: E.y, p: E.p, t: Date.now(), dur: Math.max(1, Math.round((Date.now() - E.t0) / 60000)), score: E.score }); E.dur = Math.max(1, Math.round((Date.now() - E.t0) / 60000)); save(); E.i = 0; vReview();
}
function vReview(how = 'top') {
  const q = BY[E.list[E.i]], k = E.ans[q.id];
  const verdict = `<div class="verdict ${isOk(q, k) ? 'ok' : 'no'}">${k ? (isOk(q, k) ? '答對' : `你選 (${k})，正確答案 ${ansTxt(q)}`) : `未作答，正確答案 ${ansTxt(q)}`}</div>`, st = { pick: k, reveal: true, lock: true, verdict, exp: true };
  draw(`<div class="qwrap"><div>${qCard(q, q.lab, st)}
  <div class="nav2"><button class="btn ghost" id="pv" ${E.i ? '' : 'disabled'}>上一題</button><button class="btn" id="nx" ${E.i < E.list.length - 1 ? '' : 'disabled'}>下一題</button></div></div>
  <aside class="side"><div class="muted">${E.y} 年 英語${MODE[E.p][0]} 成績</div><div class="big">${E.score}<span style="font-size:18px;color:var(--sub)"> 分</span></div><div class="muted" style="margin:6px 0 10px">${['R', 'L'].filter(p => E.c[p][1]).map(p => `${PART[p]}答對 ${E.c[p][0]} / ${E.c[p][1]}`).join('，')}${E.p === 'A' ? '<br>閱讀占 80%，聽力占 20%' : ''} · 用時 ${E.dur} 分</div><div class="sheet">${sheetE((id, x) => isOk(x, E.ans[id]) ? 'r' : 'w')}</div>
  <div class="row" style="margin-top:14px"><button class="btn ghost" id="bk">選其他年度</button></div></aside></div>`);
  const go = i => { const p = q; E.i = i; vReview(moveHow(p, BY[E.list[i]])); };
  $app.querySelectorAll('[data-j]').forEach(b => b.onclick = () => go(+b.dataset.j));
  $app.querySelector('#pv').onclick = () => go(E.i - 1); $app.querySelector('#nx').onclick = () => go(E.i + 1);
  $app.querySelector('#bk').onclick = () => { E = null; vExamPick(); };
  bindCard(q, st); initVis(q); toQ(how);
}

/* ---------- 錯題本 ---------- */
const SEL = new Set(), POPT = { space: true, solution: true };
function vWrong() {
  const ids = Object.keys(D.wrong).filter(id => BY[id]).sort((a, b) => D.wrong[b].t - D.wrong[a].t);
  const m = Object.keys(D.mastered).length;
  [...SEL].forEach(id => { if (!ids.includes(id)) SEL.delete(id); });
  draw(`<h2 style="font-size:28px">錯題本</h2><p class="lead">答錯或交卷時沒作答的題目都在這裡。重練時答對，就會移到「已訂正」。勾選題目可以做成 A4 錯題本。</p>
  <div class="box row" style="justify-content:space-between"><div><div class="muted">待訂正 · 已訂正 ${m} 題</div><div class="big">${ids.length}<span style="font-size:18px;color:var(--sub)"> 題</span></div></div><button class="btn" id="go" ${ids.length ? '' : 'disabled'}>重練全部錯題</button></div>
  ${ids.length ? `<div class="box"><h2>A4 錯題本 <span class="muted" id="selc"></span></h2>
  <div class="chips"><button class="chip" data-p="all">全選</button><button class="chip" data-p="two">只選錯 2 次以上</button><button class="chip" data-p="none">取消全選</button></div>
  <div class="row" style="margin-top:12px;gap:10px 20px"><label class="ck"><input type="checkbox" id="psp" ${POPT.space ? 'checked' : ''}>每題留訂正空格</label><label class="ck"><input type="checkbox" id="pso" ${POPT.solution ? 'checked' : ''}>附詳解（放在最後）</label><button class="btn" id="mk">預覽並下載 PDF</button></div></div>
  <div class="wl">${ids.map(id => { const q = BY[id]; return `<div class="wrow"><label class="ck" aria-label="選取 ${q.y} 年${q.lab}"><input type="checkbox" data-s="${id}"></label><button class="wi" data-id="${id}">${dgTag(q.d)}<span class="qn">${q.short}</span><span>${esc(q.unit)} · ${esc(q.t)}</span><span class="muted" style="flex:none">錯 ${D.wrong[id].n} 次</span></button></div>`; }).join('')}</div>` : '<div class="empty">目前沒有錯題。去練習或考一份試卷吧！</div>'}`);
  const $ = s => $app.querySelector(s);
  $('#go').onclick = () => run(pickSets(ids.map(id => BY[id]), 0, 'easy'), 'wrong');
  $app.querySelectorAll('[data-id]').forEach(b => b.onclick = () => run([BY[b.dataset.id]], 'wrong'));
  if (!ids.length) return;
  const upd = () => { $('#selc').textContent = `已勾選 ${SEL.size} 題`; $('#mk').disabled = !SEL.size; $app.querySelectorAll('[data-s]').forEach(c => c.checked = SEL.has(c.dataset.s)); };
  $app.querySelectorAll('[data-s]').forEach(c => c.onchange = () => { c.checked ? SEL.add(c.dataset.s) : SEL.delete(c.dataset.s); upd(); });
  $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { SEL.clear(); if (b.dataset.p !== 'none') ids.forEach(id => { if (b.dataset.p === 'all' || D.wrong[id].n >= 2) SEL.add(id); }); upd(); });
  $('#psp').onchange = e => POPT.space = e.target.checked; $('#pso').onchange = e => POPT.solution = e.target.checked;
  $('#mk').onclick = () => vPrint(ids.filter(id => SEL.has(id)).map(id => BY[id]));
  upd();
}
function vPrint(qs) {
  qs = qs.slice().sort((a, b) => b.y - a.y || a.ord - b.ord);   /* 同一篇文章的題目排在一起，文章只印一次 */
  const opt = { ...POPT, user: U.name };
  draw(`<div class="noprint"><div class="row"><button class="btn ghost" id="bk">← 回錯題本</button><button class="btn" id="dl">下載 A4 PDF</button><button class="btn ghost" id="pr">列印</button></div><p class="muted" id="ps" role="status">共 ${qs.length} 題。題目在前${opt.solution ? '，答案與詳解在最後' : ''}。</p></div>
  <div class="pv paper">${notebookBlocks(qs, opt).map(b => `<section class="blk0 ${b.page ? 'newpage' : ''}">${b.html}</section>`).join('')}</div>`);
  window.scrollTo(0, 0); const $ = s => $app.querySelector(s), st = $('#ps');
  $('#bk').onclick = vWrong; $('#pr').onclick = () => window.print();
  $('#dl').onclick = async () => { const b = $('#dl'); b.disabled = true;
    try { await makeNotebook(qs, opt, (i, n) => { st.textContent = `正在製作 PDF… ${i} / ${n}`; }); st.textContent = 'PDF 已產生，請查看下載項目。'; }
    catch (e) { console.error(e); st.textContent = 'PDF 下載失敗。可按「列印」，選擇儲存為 PDF。'; } b.disabled = false; };
}

/* ---------- 我的紀錄 ---------- */
function vStats() {
  const last = {}; D.log.forEach(l => last[l.id] = l);
  const pr = n => n.length ? Math.round(n.filter(l => l.ok).length / n.length * 100) : null, bar = (t, ls, tot) => { const p = pr(ls); return `<div class="bar"><span>${t} <span class="muted">${new Set(ls.map(l => l.id)).size}/${tot}</span></span><span class="tr"><i style="width:${p || 0}%"></i></span><span>${p === null ? '—' : p + '%'}</span></div>`; };
  const L = D.log.filter(l => BY[l.id]), total = D.log.length, ok = D.log.filter(l => l.ok).length, ex = D.exams.slice().reverse().slice(0, 12);
  draw(`<h2 style="font-size:28px">我的紀錄</h2><p class="lead"><b>${esc(U.name)}</b>　<span id="syn"></span></p>
  <div class="box row" style="gap:28px"><div><div class="muted">作答次數</div><div class="big">${total}</div></div><div><div class="muted">整體正確率</div><div class="big">${total ? Math.round(ok / total * 100) : 0}%</div></div><div><div class="muted">做過的題目</div><div class="big">${Object.keys(last).length}<span style="font-size:18px;color:var(--sub)"> / ${QS.length}</span></div></div></div>
  <div class="box"><h2>各難度正確率</h2>${['易', '中', '難'].map(d => bar(dgTag(d), L.filter(l => BY[l.id].d === d), QS.filter(q => q.d === d).length)).join('')}</div>
  <div class="box"><h2>各單元正確率</h2>${UNITS.map((u, i) => [u, i, QS.filter(q => q.u === i).length]).filter(x => x[2]).map(([u, i, n]) => bar(esc(u), L.filter(l => BY[l.id].u === i), n)).join('')}</div>
  <div class="box"><h2>模擬考成績</h2>${ex.length ? `<div class="scroll"><table class="qt" style="width:100%"><thead><tr><th>日期</th><th>年度</th><th>考科</th><th>分數</th><th>用時</th></tr></thead><tbody>${ex.map(x => { const d = new Date(x.t); return `<tr><td>${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</td><td>${x.y}</td><td>${(MODE[x.p] || MODE.A)[0]}</td><td><b>${x.score}</b></td><td>${x.dur} 分</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">還沒有考過整份試卷。</div>'}</div>`);
  who();
}

/* ---------- 路由 ---------- */
function route() {
  who(); document.querySelectorAll('#nav a[href^="#"]').forEach(a => { if (a.id !== 'who') a.hidden = !U.name; });
  if (!U.name) return vLogin();
  if (location.hash === '#logout') return logout();
  const h = (location.hash || '#exam').slice(1);
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + h));
  if (E && E.live && h !== 'exam') { location.hash = 'exam'; return; }
  if (S && (h === 'exam') !== !!S.y) S = null;  /* 換頁就結束另一邊的練習 */
  if (h === 'exam') E ? (E.live ? vExam() : vReview()) : S ? vRun() : vExamPick();
  else if (h === 'wrong') { S = null; vWrong(); }
  else if (h === 'stats') vStats();
  else if (h === 'practice') { if (S) vRun(); else vPractice(); }
  else { location.hash = 'exam'; }
}
document.getElementById('nav').addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a) return;
  if (E && E.live && a.getAttribute('href') !== '#exam') { e.preventDefault(); dialog('考試進行中，離開會放棄本次作答。', '放棄並離開', () => { E = null; clearInterval(timer); const h = a.getAttribute('href'); if (h[0] === '#') location.hash = h.slice(1); else location.href = h; }); return; }
  if (a.getAttribute('href') === (location.hash || '#exam')) { e.preventDefault(); S = null; if (E && !E.live) E = null; route(); }
});
window.addEventListener('hashchange', () => { if (U.name) route(); });
strip();
(async () => { let me = null; try { me = JSON.parse(sessionStorage.getItem('cap:me')); } catch (e) {}
  if (me) { draw('<p class="muted">登入中…</p>'); await login(me[0], me[1]); strip(); } route(); })();
}
