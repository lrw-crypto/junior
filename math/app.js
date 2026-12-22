"use strict";
// 架構沿用 116go 的 testmath/app.js（登入、雲端同步、模擬考、錯題本），詳解改為動畫步驟
const QS = window.QUESTIONS || [];
const level = r => r >= CONFIG.easyFrom ? { k: "easy", name: "易" } : r >= CONFIG.midFrom ? { k: "mid", name: "中" } : { k: "hard", name: "難" };
QS.forEach(q => { q.id = `${q.y}-${q.n}`; q.year = String(q.y); q.answer = "ABCD"[q.ans]; q.rate = RATES[q.y][q.n - 1]; q.pct = Math.round(q.rate * 100); q.level = level(q.rate); });
QS.sort((a, b) => b.y - a.y || a.n - b.n);
const BY = Object.fromEntries(QS.map(q => [q.id, q])), UNITS = CONFIG.units.flatMap(u => u[1]), YEARS = Object.keys(RATES).sort().reverse();
const isOk = (q, k) => k === q.answer, EXAM_MIN = CONFIG.examMinutes;
const complete = y => QS.filter(q => q.year === y).length === RATES[y].length;
const $app = document.getElementById("app"), $nav = document.getElementById("nav");
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = s => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); };
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } } };

/* ---------- 使用者資料 ---------- */
let S = { user: null, data: null, view: "login", sess: null, cfg: { units: [], years: [], levels: [], count: 10, order: "easy" }, timer: null };
const key = n => "jm:u:" + n;
const blank = pin => ({ pin: hash(pin), wrong: {}, mastered: {}, log: [], created: Date.now() });
function save() { if (S.user) { ls.set(key(S.user), JSON.stringify(S.data)); schedulePush(); } }

/* ---------- 雲端同步(Google 試算表 + Apps Script) ---------- */
const CLOUD = () => String(window.CLOUD_URL || "").trim();
const SY = { st: CLOUD() ? "idle" : "off", timer: null, pin: null, retry: null };
function syncBadge() { const el = document.getElementById("sy"); if (el) el.textContent = { off: "", idle: "☁ 已同步", busy: "☁ 同步中…", err: "⚠ 尚未同步(會自動重試)" }[SY.st] || ""; }
async function cloud(body, keepalive) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000);
  try { const r = await fetch(CLOUD(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: ac.signal, keepalive: !!keepalive && JSON.stringify(body).length < 60000 }); return await r.json(); }
  finally { clearTimeout(to); }
}
const pack = (d, limit = 1500) => ({ paper: "J", wrong: d.wrong, mastered: d.mastered, log: d.log.slice(-limit) });
function merge(a, b) {
  const out = { wrong: {}, mastered: {}, log: [] };
  const ids = new Set([a, b].flatMap(x => [...Object.keys(x.wrong || {}), ...Object.keys(x.mastered || {})]));
  for (const id of ids) {
    const c = [];
    for (const x of [a, b]) { if (x.wrong?.[id]) c.push(["w", x.wrong[id].t || 0, x.wrong[id]]); if (x.mastered?.[id]) c.push(["m", x.mastered[id].t || 0, x.mastered[id]]); }
    c.sort((p, q) => q[1] - p[1]); (c[0][0] === "w" ? out.wrong : out.mastered)[id] = c[0][2];
  }
  const seen = new Set();
  for (const l of [...(a.log || []), ...(b.log || [])]) { const k = l.id + "@" + l.t; if (!seen.has(k)) { seen.add(k); out.log.push(l); } }
  out.log.sort((p, q) => p.t - q.t); if (out.log.length > 6000) out.log.splice(0, out.log.length - 6000);
  return out;
}
function schedulePush() {
  if (!CLOUD() || !S.user || !SY.pin) return;
  SY.st = "busy"; syncBadge(); clearTimeout(SY.timer); SY.timer = setTimeout(push, 2500);
}
async function push(keep) {
  clearTimeout(SY.timer);
  SY.timer = null;
  clearTimeout(SY.retry);
  if (!CLOUD() || !S.user || !SY.pin || !S.data) return;
  const user = S.user, pin = SY.pin, local = S.data;
  const body = { a: "save", name: user, pin, data: pack(local, keep ? 300 : 1500) };
  try {
    const result = await cloud(body, keep);
    if (S.user !== user || SY.pin !== pin || S.data !== local) return;
    if (!result.ok) throw new Error("sync");
    if (result.data) {
      const merged = merge(local, result.data);
      Object.assign(local, merged);
      ls.set(key(user), JSON.stringify(local));
      if (S.view === "wrong") render();
      else drawNav();
    }
    SY.st = SY.timer ? "busy" : "idle";
  } catch {
    if (S.user !== user || SY.pin !== pin || S.data !== local) return;
    SY.st = "err";
    if (!SY.timer) SY.retry = setTimeout(push, 30000);
  }
  syncBadge();
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && SY.timer) push(true); });
window.addEventListener("pagehide", () => { if (SY.timer) push(true); });
function rec(q, ok, mode) {
  const d = S.data, now = Date.now();
  d.log.push({ id: q.id, ok: ok ? 1 : 0, t: now, m: mode });
  if (d.log.length > 6000) d.log.splice(0, d.log.length - 6000);
  if (!ok) { const w = d.wrong[q.id] || { n: 0 }; w.n++; w.t = now; d.wrong[q.id] = w; delete d.mastered[q.id]; }
  else if (mode === "wrong" && d.wrong[q.id]) { d.mastered[q.id] = { t: now, n: d.wrong[q.id].n }; delete d.wrong[q.id]; }
  save();
}
const wrongList = () => Object.keys(S.data.wrong).filter(id => BY[id]);
/* ---------- 版面 ---------- */
let stepTimer = null;
function draw(html) { clearTimeout(stepTimer); $app.innerHTML = html; window.scrollTo(0, 0); }
function drawNav() {
  if (!S.user) { $nav.innerHTML = ""; return; }
  const t = [["practice", "自由練習"], ["exams", "模擬考"], ["wrong", `錯題本(${wrongList().length})`], ["me", "我的紀錄"]];
  $nav.innerHTML = t.map(([k, n]) => `<button class="${S.view === k || (k === "practice" && S.view === "run" && S.sess?.mode === "practice") ? "on" : ""}" data-go="${k}">${n}</button>`).join("") + `<span class="who">${esc(S.user)}</span><span class="who" id="sy"></span><button data-go="logout">登出</button>`;
  syncBadge();
}
function go(v) {
  if (v === "logout") { if (S.sess?.mode === "exam" && S.sess.live && !confirm("考試進行中,登出會放棄本次作答,確定嗎?")) return; clearInterval(S.timer); if (SY.timer) push(); try { sessionStorage.removeItem("jm:cur"); sessionStorage.removeItem("jm:pin"); } catch {} SY.pin = null; S.user = S.data = S.sess = null; S.view = "login"; }
  else { if (S.sess?.mode === "exam" && S.sess.live && v !== "run" && !confirm("離開會放棄本次模擬考,確定嗎?")) return; clearInterval(S.timer); S.view = v; if (v !== "run") S.sess = null; }
  render();
}
document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); });
function render() { drawNav(); ({ print: vPrint, login: vLogin, practice: vPractice, exams: vExams, wrong: vWrong, me: vMe, run: vRun, result: vResult }[S.view] || vLogin)(); }
const lvTag = q => `<span class="tag ${q.level.k}">${q.level.name}・答對率 ${q.pct}%</span>`;

/* ---------- 登入 ---------- */
function vLogin() {
  draw(`<h1>歡迎來刷題</h1><p class="lead">自己取一個代稱(不要用真實姓名),再設定 4 位數密碼。第一次使用會自動建立帳號。</p>
  <div class="card" style="max-width:420px"><label>你的名字(自己取的代稱)</label><input id="nm" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" lang="zh-Hant" enterkeyhint="go" value="${esc(ls.get("jm:last") || "")}">
  <p class="note" style="margin:4px 0 0">中文、英文、數字都可以。用中文輸入法時,數字鍵會變成注音符號,<b>請改按下面的數字鍵</b>(也可刪除、清除)。要輸入英文字母,按 <a href="#" id="kbt">⌨ 英文字母鍵盤</a> 用畫面上的鍵盤輸入。英文不分大小寫。</p><div id="kq" class="kb"><button type="button" data-c="1">1</button><button type="button" data-c="2">2</button><button type="button" data-c="3">3</button><button type="button" data-c="4">4</button><button type="button" data-c="5">5</button><button type="button" data-c="6">6</button><button type="button" data-c="7">7</button><button type="button" data-c="8">8</button><button type="button" data-c="9">9</button><button type="button" data-c="0">0</button><button type="button" data-c="⌫" class="del">⌫ 刪除</button><button type="button" data-c="CLR" class="del">清除</button></div><div id="kb" class="kb" hidden></div>
  <label>4 位數密碼 <span class="note">(用下面的數字鍵輸入,或直接打字)</span></label><input id="pin" type="text" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="例如 1234">
  <div class="pad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-n="${n}">${n}</button>`).join("")}<button type="button" data-n="C">清除</button><button type="button" data-n="0">0</button><button type="button" data-n="B">←</button></div>
  <p id="err" class="note" style="color:var(--bad);min-height:22px"></p><div class="hint" style="margin:0 0 12px">⚠️ 請牢記你取的「名字」和「密碼」!以後要用<b>完全相同</b>的名字和密碼登入,才看得到自己的錯題與作答紀錄。忘記了無法找回。</div><button class="btn" id="ok">進入</button>
  <p class="note" style="margin-top:14px">${CLOUD() ? "紀錄會自動存到雲端,換手機或電腦用同一個名字和密碼登入即可。" : "紀錄存在這台裝置的瀏覽器中。要換手機或電腦,請到「我的紀錄」匯出/匯入。"}</p></div>`);
  let busy = false;
  const submit = async () => {
    if (busy) return;
    const nz = v => v.normalize("NFKC").trim(), n = nz($app.querySelector("#nm").value).toLowerCase(), p = nz($app.querySelector("#pin").value), err = $app.querySelector("#err"), btn = $app.querySelector("#ok");
    if (!n) return err.textContent = "請輸入你的名字";
    if (!/^\d{4}$/.test(p)) return err.textContent = "密碼要是 4 位數字";
    let d = null; const raw = ls.get(key(n));
    if (raw) { try { d = JSON.parse(raw); } catch { d = null; } }
    const localOk = d && d.pin === hash(p);
    let offline = false, note = "";
    if (CLOUD()) {
      busy = true; btn.disabled = true; btn.textContent = "登入中…"; err.textContent = "";
      try {
        const r = await cloud({ a: "login", name: n, pin: p, data: localOk ? pack(d, 6000) : null });
        if (!r.ok) {
          busy = false; btn.disabled = false; btn.textContent = "進入";
          return err.textContent = r.err === "pin" ? "密碼不對" : r.err === "locked" ? `密碼輸錯太多次,請 ${r.wait || 10} 分鐘後再試` : r.err === "busy" ? "伺服器忙碌中,請稍後再按一次" : "雲端回應異常,請稍後再試";
        }
        if (!d) d = blank(p);
        d.pin = hash(p);
        if (r.data) { const m = merge(d, r.data); d.wrong = m.wrong; d.mastered = m.mastered; d.log = m.log; }
        SY.st = "idle";
      } catch {
        busy = false; btn.disabled = false; btn.textContent = "進入";
        if (!localOk) return err.textContent = "連不上雲端,請檢查網路後再試";
        offline = true; SY.st = "err";
      }
      busy = false;
    } else {
      if (d && !localOk) return err.textContent = "密碼不對";
      if (!d) d = blank(p);
    }
    S.user = n; S.data = d; SY.pin = CLOUD() ? p : null; ls.set(key(n), JSON.stringify(d)); ls.set("jm:last", n);
    try { sessionStorage.setItem("jm:cur", n); if (CLOUD()) sessionStorage.setItem("jm:pin", p); } catch {}
    S.view = "practice"; render();
    if (CLOUD()) { SY.st = "busy"; push(); }
  };
  const nmEl = $app.querySelector("#nm"), kb = $app.querySelector("#kb");
  kb.innerHTML = "1234567890qwertyuiopasdfghjklzxcvbnm".split("").map(c => `<button type="button" data-c="${c}">${c}</button>`).join("") + '<button type="button" data-c="_">_</button><button type="button" data-c="-">-</button><button type="button" data-c="⌫" class="wide">⌫ 刪除</button>';
  const kq = $app.querySelector("#kq");
  kb.onclick = kq.onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; e.preventDefault(); const c = b.dataset.c, ch = Array.from(nmEl.value); nmEl.blur(); nmEl.value = c === "CLR" ? "" : c === "⌫" ? ch.slice(0, -1).join("") : ch.concat(c).slice(0, 20).join(""); };
  $app.querySelector("#kbt").onclick = e => { e.preventDefault(); kb.hidden = !kb.hidden; };
  $app.querySelector("#ok").onclick = submit;
  const pin = $app.querySelector("#pin");
  $app.querySelectorAll(".pad [data-n]").forEach(b => b.onclick = () => { const k = b.dataset.n; pin.value = k === "C" ? "" : k === "B" ? pin.value.slice(0, -1) : (pin.value + k).slice(0, 4); });
  $app.querySelectorAll("input").forEach(i => i.onkeydown = e => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) submit(); });
  const cap20 = () => { const t = Array.from(nmEl.value); if (t.length > 20) nmEl.value = t.slice(0, 20).join(""); };
  nmEl.addEventListener("compositionend", cap20); nmEl.addEventListener("change", cap20); nmEl.addEventListener("blur", cap20);
  const pinFix = () => { const v = pin.value.normalize("NFKC").replace(/\D/g, "").slice(0, 4); if (v !== pin.value) pin.value = v; };
  pin.addEventListener("input", e => { if (!e.isComposing) pinFix(); }); pin.addEventListener("compositionend", pinFix);
}

/* ---------- 自由練習 ---------- */
function pool() { const c = S.cfg; return QS.filter(q => (!c.units.length || c.units.includes(q.unit)) && (!c.years.length || c.years.includes(q.year)) && (!c.levels.length || c.levels.includes(q.level.k))); }
function vPractice() {
  const c = S.cfg, n = pool().length, days = Math.ceil((new Date(CONFIG.examDate + "T00:00:00+08:00") - Date.now()) / 864e5), y0 = scrollY;
  const has = f => QS.filter(f).length, chip = (attr, v, text, on, num) => `<button class="chip ${on ? "on" : ""}" aria-pressed="${on}" ${attr}="${esc(v)}" ${num === 0 ? "disabled" : ""}>${text}</button>`;
  draw(`<h1>自由練習</h1><p class="lead">${days > 0 ? `距離 116 會考還有 <b>${days}</b> 天。` : ""}挑年度或單元,答完馬上看步驟詳解。答錯的題目會自動進錯題本。</p>
  <div class="card"><h2>年度(不選 = 全部)</h2><div class="row">${YEARS.map(y => { const k = has(q => q.year === y); return chip("data-y", y, `${y} 年${k < RATES[y].length ? ` <small>${k ? k + " 題" : "準備中"}</small>` : ""}`, c.years.includes(y), k); }).join("")}</div></div>
  <div class="card"><h2>難度(依全國答對率,不選 = 全部)</h2><div class="row">${[["easy", "易"], ["mid", "中"], ["hard", "難"]].map(([k, t]) => chip("data-l", k, t, c.levels.includes(k))).join("")}</div>
  <p class="note">易:${CONFIG.easyFrom * 100}% 以上答對　中:${CONFIG.midFrom * 100}%～${CONFIG.easyFrom * 100 - 1}%　難:不到 ${CONFIG.midFrom * 100}%</p></div>
  <div class="card"><h2>單元(不選 = 全部)</h2>${CONFIG.units.map(([g, us]) => `<div class="ug"><b>${g}</b><div class="row">${us.map(u => { const k = has(q => q.unit === u); return chip("data-u", u, `${u} <small>${k}</small>`, c.units.includes(u), k); }).join("")}</div></div>`).join("")}</div>
  <div class="card"><h2>題數與順序</h2><div class="row">${[10, 20, 0].map(v => chip("data-c", v, v ? v + " 題" : "全部", c.count === v)).join("")}<span class="gap"></span>${[["easy", "由易到難"], ["rand", "隨機"]].map(([k, t]) => chip("data-o", k, t, c.order === k)).join("")}</div>
  <p style="margin:16px 0 4px" class="note">符合條件</p><div class="count">${n}<small style="font-size:16px;color:var(--sub)"> 題</small></div>
  <p><button class="btn" id="go" ${n ? "" : "disabled"}>開始練習 →</button></p></div>`);
  window.scrollTo(0, y0);
  const tog = (arr, v) => { const i = arr.indexOf(v); i < 0 ? arr.push(v) : arr.splice(i, 1); vPractice(); }, bind = (sel, f) => $app.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
  bind("[data-u]", b => tog(c.units, b.dataset.u)); bind("[data-y]", b => tog(c.years, b.dataset.y)); bind("[data-l]", b => tog(c.levels, b.dataset.l));
  bind("[data-c]", b => { c.count = +b.dataset.c; vPractice(); }); bind("[data-o]", b => { c.order = b.dataset.o; vPractice(); });
  $app.querySelector("#go").onclick = () => { let l = shuffle(pool()); if (c.count) l = l.slice(0, c.count); if (c.order === "easy") l.sort((a, b) => b.rate - a.rate); start("practice", l); };
}

/* ---------- 模擬考 ---------- */
function vExams() {
  draw(`<h1>模擬考</h1><p class="lead">整份選擇題、限時 ${EXAM_MIN} 分鐘,交卷後才顯示答案。</p>
  <div class="grid">${YEARS.map(y => { const ok = complete(y), done = S.data.log.some(l => l.m === "exam" && l.id.startsWith(y + "-")); return `<div class="tile"><b>${y} 年會考</b><small>${ok ? `${RATES[y].length} 題${done ? " · 做過" : ""}` : "題目準備中"}</small><p style="margin:10px 0 0"><button class="btn sm" data-x="${y}" ${ok ? "" : "disabled"}>開始</button></p></div>`; }).join("")}</div>`);
  $app.querySelectorAll("[data-x]").forEach(b => b.onclick = () => start("exam", QS.filter(q => q.year === b.dataset.x)));
}

/* ---------- 錯題本 ---------- */
S.sel = new Set();
function vWrong() {
  const l = wrongList().map(id => BY[id]).sort((a, b) => S.data.wrong[b.id].t - S.data.wrong[a.id].t), m = Object.keys(S.data.mastered).length;
  S.sel = new Set([...S.sel].filter(id => l.some(q => q.id === id)));
  draw(`<h1>錯題本</h1><p class="lead">在這裡答對的題目,會從錯題本移除(記入「已克服」)。答錯就繼續留著。</p>
  <div class="card"><div class="count">${l.length}<small style="font-size:16px;color:var(--sub)"> 題待複習</small></div><p class="note">已克服 ${m} 題</p>
  <button class="btn" id="go" ${l.length ? "" : "disabled"}>刷錯題 →</button></div>
  ${l.length ? `<div class="card"><h2>清單 <span class="note" id="selc"></span></h2>
  <div class="row" style="margin-bottom:10px"><button class="chip" id="sa">全選</button><button class="chip" id="s2">只選一錯再錯(錯 2 次以上)</button><button class="chip" id="sn">全部取消</button></div>
  ${l.map(q => `<label class="wr"><input type="checkbox" data-s="${q.id}"><span><span class="tag">${q.y} 年第 ${q.n} 題</span> ${lvTag(q)} ${q.unit} <span class="note">錯 ${S.data.wrong[q.id].n} 次</span></span></label>`).join("")}
  <div class="pdfbar"><label class="inl"><input type="checkbox" id="wsp" checked> 每題留訂正空格</label><label class="inl"><input type="checkbox" id="was" checked> 附詳解(放在最後)</label>
  <button class="btn" id="pdf">產生 A4 錯題本</button></div></div>` : '<p class="empty">目前沒有錯題,太強了!</p>'}`);
  $app.querySelector("#go").onclick = () => start("wrong", shuffle(l).sort((a, b) => b.rate - a.rate));
  if (!l.length) return;
  const upd = () => { $app.querySelector("#selc").textContent = `(已勾選 ${S.sel.size} 題)`; $app.querySelectorAll("[data-s]").forEach(c => c.checked = S.sel.has(c.dataset.s)); }, pick = f => { S.sel = new Set(l.filter(f).map(q => q.id)); upd(); };
  $app.querySelectorAll("[data-s]").forEach(c => c.onchange = () => { c.checked ? S.sel.add(c.dataset.s) : S.sel.delete(c.dataset.s); upd(); });
  $app.querySelector("#sa").onclick = () => pick(() => true); $app.querySelector("#sn").onclick = () => pick(() => false);
  $app.querySelector("#s2").onclick = () => { pick(q => S.data.wrong[q.id].n >= 2); if (!S.sel.size) alert("目前沒有錯 2 次以上的題目"); };
  $app.querySelector("#pdf").onclick = () => {
    if (!S.sel.size) return alert("請先勾選要練習的題目");
    S.pr = { qs: l.filter(q => S.sel.has(q.id)), space: $app.querySelector("#wsp").checked, solution: $app.querySelector("#was").checked }; S.view = "print"; render();
  };
  upd();
}
function vPrint() {
  if (!S.pr) return go("wrong");
  const opt = { space: S.pr.space, solution: S.pr.solution, user: S.user };
  draw(`<div class="noprint ptool"><button class="btn ghost" data-go="wrong">← 回錯題本</button><button class="btn" id="dopdf">下載 A4 PDF</button><button class="btn ghost" id="doprint">列印</button>
  <p id="pdf-status" class="note" role="status">題目在前,答案與詳解在最後。</p></div><div class="pv paper">${notebookBlocks(S.pr.qs, opt).map(b => `<section class="blk ${b.page ? "newpage" : ""}">${b.html}</section>`).join("")}</div>`);
  $app.querySelector("#doprint").onclick = () => window.print();
  const btn = $app.querySelector("#dopdf"), st = $app.querySelector("#pdf-status");
  btn.onclick = async () => {
    btn.disabled = true; st.textContent = "正在製作 PDF…";
    try { await makeNotebook(S.pr.qs, opt, (i, n) => { st.textContent = `正在製作 PDF… ${i} / ${n}`; }); st.textContent = "PDF 已產生,請查看下載項目。"; }
    catch (e) { console.error(e); st.textContent = "PDF 下載失敗。可按「列印」,選擇儲存為 PDF。"; }
    btn.disabled = false;
  };
}

/* ---------- 作答流程 ---------- */
function start(mode, qs) {
  clearInterval(S.timer);
  S.sess = { mode, qs, i: 0, ans: {}, live: true, end: mode === "exam" ? Date.now() + EXAM_MIN * 60000 : 0, ok: 0 };
  S.view = "run"; render();
  if (mode === "exam") S.timer = setInterval(() => { const t = $app.querySelector("#clock"), left = S.sess.end - Date.now(); if (left <= 0) { clearInterval(S.timer); submitExam(true); } else if (t) t.textContent = fmt(left); }, 1000);
}
const fmt = ms => { const s = Math.max(0, ms / 1000 | 0); return String((s / 60) | 0).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
function qBlock(q, picked, reveal, mode) {
  const opts = [..."ABCD"].map((k, i) => { const st = reveal ? (k === q.answer ? "right" : k === picked ? "wrong" : "lock") : k === picked ? "sel" : ""; return `<button class="opt ${st}" data-k="${k}" ${reveal ? "disabled" : ""}><span class="k">${k}</span><span>${mk(q.opts[i])}</span></button>`; }).join("");
  return `<div class="card"><div class="qhead"><span class="tag">${q.y} 年第 ${q.n} 題</span>${mode === "exam" ? "" : `${lvTag(q)}<span>${q.unit}</span>`}</div>
  ${q.passage ? `<div class="passage">${mk(q.passage)}</div>` : ""}<div class="stem">${mk(q.stem)}</div>${q.fig ? `<div class="figwrap">${q.fig}</div>` : ""}<div id="opts">${opts}</div>
  ${!reveal && mode !== "exam" ? '<button class="btn ghost" id="peek">不會做,直接看步驟</button>' : ""}
  ${reveal ? expHtml(q, picked) : ""}</div>`;
}
function expHtml(q, picked) {
  const ok = isOk(q, picked), i = "ABCD".indexOf(picked);
  return `<div class="verdict ${ok ? "ok" : "bad"}">${ok ? "答對了!" : picked && i >= 0 ? `答錯了。正確答案是 ${q.answer}` : `正確答案是 ${q.answer}。跟著步驟看一遍就會了`}</div>
  <div class="exp">${!ok && i >= 0 ? `<div class="hint">你選 ${picked}:${mk(q.why[i])}</div>` : ""}
  <h3>這題的觀念</h3><div class="idea">${mk(q.idea)}</div>
  <h3>一步一步看懂</h3><div class="stage" id="stage"></div><div class="step" id="step" aria-live="polite"></div>
  <div class="row"><button class="btn ghost" id="b1">← 上一步</button><button class="btn" id="b2">下一步 →</button><button class="btn ghost" id="b3">重看這步</button><button class="btn ghost" id="b4">自動播放</button></div><div class="palette" id="dots"></div>
  <details><summary>每個選項為什麼對、為什麼錯</summary>${q.why.map((w, k) => `<p style="margin:8px 0"><b>${"ABCD"[k]}</b> ${mk(q.opts[k])}:${mk(w)}</p>`).join("")}</details></div>`;
}
function player(q) {
  const $ = id => document.getElementById(id); if (!$("stage")) return; let s = 0, playing = false;
  const stop = () => { clearTimeout(stepTimer); playing = false; $("b4").textContent = "自動播放"; };
  const show = () => {
    const x = q.steps[s];
    $("stage").innerHTML = x.g; $("step").innerHTML = `<b>步驟 ${s + 1}:${x.t}</b><p>${mk(x.h)}</p>`; $("b1").disabled = !s; $("b2").disabled = s === q.steps.length - 1;
    $("dots").innerHTML = q.steps.map((_, i) => `<button class="${i === s ? "cur done" : ""}" aria-label="步驟 ${i + 1}">${i + 1}</button>`).join(""); [...$("dots").children].forEach((b, i) => b.onclick = () => { stop(); s = i; show(); });
    if (playing) stepTimer = setTimeout(() => { if (s < q.steps.length - 1) { s++; show(); } else stop(); }, 8000);
  };
  $("b1").onclick = () => { stop(); s--; show(); }; $("b2").onclick = () => { stop(); s++; show(); }; $("b3").onclick = () => { stop(); show(); };
  $("b4").onclick = () => { if (playing) return stop(); clearTimeout(stepTimer); playing = true; $("b4").textContent = "暫停"; if (s === q.steps.length - 1) s = 0; show(); };
  show();
}
function vRun() {
  const s = S.sess; if (!s) return vPractice();
  const q = s.qs[s.i], n = s.qs.length, picked = s.ans[q.id], exam = s.mode === "exam", review = s.mode === "review", reveal = review || (!exam && !!picked), last = s.i === n - 1;
  const pal = exam || review ? `<div class="palette">${s.qs.map((x, i) => { const a = s.ans[x.id], c = review ? (isOk(x, a) ? "r" : "w") : a ? "done" : ""; return `<button class="${c} ${i === s.i ? "cur" : ""}" data-p="${i}" aria-label="第 ${x.n} 題${!review && a ? ",已作答" : ""}">${i + 1}</button>`; }).join("")}</div>` : "";
  draw(`<div class="sticky"><div><b>${{ practice: "自由練習", wrong: "刷錯題", exam: "模擬考", review: "檢討" }[s.mode]}</b> <span class="note">${s.i + 1} / ${n}</span></div>${exam ? `<div>剩餘 <b id="clock">${fmt(s.end - Date.now())}</b></div>` : review ? '<button class="btn ghost sm" data-go="exams">回模擬考</button>' : ""}</div>
  <div class="bar"><i style="width:${(s.i + (picked ? 1 : 0)) / n * 100}%"></i></div>${pal}${qBlock(q, picked, reveal, s.mode)}
  <div class="row" style="justify-content:space-between"><button class="btn ghost" id="prev" ${s.i ? "" : "disabled"}>← 上一題</button>
  ${exam && last ? '<button class="btn" id="sub">交卷</button>' : last ? `<button class="btn" id="fin" ${!picked && !review ? "disabled" : ""}>${review ? "結束檢討" : "看結果"}</button>` : `<button class="btn" id="next" ${!picked && !exam && !review ? "disabled" : ""}>下一題 →</button>`}</div>`);
  if (reveal) player(q);
  const answer = k => { s.ans[q.id] = k; const ok = isOk(q, k); if (ok) s.ok++; rec(q, ok, s.mode); drawNav(); vRun(); $app.querySelector(".verdict").scrollIntoView({ block: "start" }); };
  if (!reveal) $app.querySelectorAll(".opt").forEach(b => b.onclick = () => { const k = b.dataset.k; if (exam) { const y = scrollY; s.ans[q.id] = picked === k ? undefined : k; vRun(); scrollTo(0, y); } else answer(k); });
  $app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { s.i = +b.dataset.p; vRun(); });
  const on = (id, f) => { const b = $app.querySelector(id); if (b) b.onclick = f; };
  on("#peek", () => answer("?")); on("#prev", () => { s.i--; vRun(); }); on("#next", () => { s.i++; vRun(); });
  on("#fin", () => { if (review) { S.view = "exams"; S.sess = null; } else S.view = "result"; render(); });
  on("#sub", () => { const un = s.qs.filter(x => !s.ans[x.id]).length; if (!un || confirm(`還有 ${un} 題沒作答,確定交卷嗎?`)) submitExam(false); });
}
function submitExam(timeUp) {
  const s = S.sess; if (!s || s.mode !== "exam") return; clearInterval(S.timer);
  s.ok = 0; s.qs.forEach(q => { const ok = isOk(q, s.ans[q.id]); if (ok) s.ok++; rec(q, ok, "exam"); });
  s.live = false; s.timeUp = timeUp; S.view = "result"; render();
}
function vResult() {
  const s = S.sess; if (!s) return vPractice();
  const n = s.qs.length, exam = s.mode === "exam", rows = key => { const by = {}; s.qs.forEach(q => { const b = by[key(q)] ||= [0, 0]; b[1]++; if (isOk(q, s.ans[q.id])) b[0]++; }); return Object.entries(by).map(([u, [a, b]]) => `<p style="margin:6px 0">${u}:${a} / ${b}</p>`).join(""); };
  draw(`<h1>${exam ? "交卷完成" : "練習完成"}</h1>${s.timeUp ? '<p class="lead">時間到,系統已自動交卷。</p>' : ""}
  <div class="card"><div class="count">${s.ok}<small style="font-size:18px;color:var(--sub)"> / ${n} 題答對</small></div><div class="bar" style="margin-top:12px"><i style="width:${s.ok / n * 100}%"></i></div></div>
  <div class="card"><h2>各難度</h2>${rows(q => q.level.name)}</div><div class="card"><h2>各單元</h2>${rows(q => q.unit)}</div>
  <div class="row">${exam ? '<button class="btn" id="rv">逐題檢討</button>' : ""}<button class="btn ghost" data-go="wrong">到錯題本(${wrongList().length})</button><button class="btn ghost" data-go="practice">再練一輪</button></div>`);
  const r = $app.querySelector("#rv"); if (r) r.onclick = () => { s.mode = "review"; s.i = 0; S.view = "run"; render(); };
}

/* ---------- 我的紀錄 ---------- */
function vMe() {
  const d = S.data, per = {}; QS.forEach(q => { (per[q.unit] ||= { t: 0, w: 0 }).t++; });
  const last = {}; d.log.forEach(l => { last[l.id] = l.ok; });
  Object.keys(last).forEach(id => { const q = BY[id]; if (!q) return; const p = per[q.unit]; if (!p) return; p.a = (p.a || 0) + 1; if (last[id]) p.c = (p.c || 0) + 1; });
  draw(`<h1>我的紀錄</h1><p class="lead">${esc(S.user)} · 共作答 ${d.log.length} 次 · 已克服 ${Object.keys(d.mastered).length} 題</p>
  <div class="card"><h2>各單元表現(以每題最近一次作答計)</h2>${Object.entries(per).sort((a, b) => UNITS.indexOf(a[0]) - UNITS.indexOf(b[0])).map(([u, p]) => `<p style="margin:10px 0 2px">${esc(u)} <span class="note">已做 ${p.a || 0}/${p.t},最近答對 ${p.c || 0}</span></p><div class="bar"><i style="width:${p.a ? (p.c || 0) / p.a * 100 : 0}%"></i></div>`).join("")}</div>
  <div class="card"><h2>備份 / 換裝置</h2><p class="note">${CLOUD() ? "你的紀錄已自動同步到雲端,換裝置只要用同一個名字和密碼登入就會出現。這裡的匯出/匯入只是額外備份,或用來把舊紀錄併進來。" : "紀錄只存在這台裝置。換手機或電腦前,先匯出檔案,再到新裝置用同一個名字登入前匯入。"}</p>
  <div class="row"><button class="btn ghost" id="ex">匯出我的紀錄</button><button class="btn ghost" id="im">匯入紀錄</button><input id="file" type="file" accept=".json" hidden></div></div>`);
  $app.querySelector("#ex").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ user: S.user, data: d })], { type: "application/json" })); a.download = `會考數學-${S.user}.json`; a.click(); };
  $app.querySelector("#im").onclick = () => $app.querySelector("#file").click();
  $app.querySelector("#file").onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.data?.log) throw 0; if (!confirm("匯入會把檔案裡的紀錄合併進目前這個帳號,確定嗎?")) return; const m = merge(S.data, j.data); S.data.wrong = m.wrong; S.data.mastered = m.mastered; S.data.log = m.log; save(); alert("匯入完成"); render(); } catch { alert("檔案格式不對"); } };
}

/* ---------- 啟動 ---------- */
(function init() {
  let cur = null; try { cur = sessionStorage.getItem("jm:cur"); } catch {}
  let pin = null;
  try { pin = sessionStorage.getItem("jm:pin"); } catch {}
  if (cur && (!CLOUD() || pin)) {
    try {
      const local = JSON.parse(ls.get(key(cur)));
      if (local) { S.user = cur; S.data = local; S.view = "practice"; SY.pin = pin; }
    } catch {}
  }
  render();
})();
