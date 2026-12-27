/**
 * 國中會考刷題本（junior 網站）：雲端服務（Google Apps Script）
 *
 * 這份程式只給國中會考用，資料存在「會考歷屆試題刷題網站後台」試算表，和統測的試算表、程式完全分開。
 *
 * 指令（POST，內容為 JSON 文字；s 為科目代碼，見下面的 SUBJ）：
 *   {a:"login", s, name, pin, data?}  登入；帳號不存在時自動建立。回傳 {ok, created, data}
 *   {a:"save",  s, name, pin, data}   儲存作答紀錄
 *   {a:"board"}                       網站用來確認後端支援哪些科目（看回傳的 subs）
 *
 * 「帳號」分頁：代稱和密碼，各科共用。
 * 「數學」「英語」分頁：該科的作答紀錄，以代稱對應。分頁不存在時會自動建立。
 * 程式依欄位位置讀寫，請不要調整欄位順序。
 *
 * 學生忘記密碼：刪除「帳號」分頁那一列，請他用同一個代稱重新登入，作答紀錄會保留。
 *
 * @OnlyCurrentDoc
 */
const SUBJ = { J: '數學', JE: '英語' };
const ACC_TAB = '帳號', ACC_COLS = ['代稱', '建立時間', '密碼連續錯誤次數', '鎖定到', '鹽值（系統用）', '密碼雜湊（系統用）'];
const REC_COLS = ['代稱', '最後作答時間', '總題數', '總答對題數', '本週（週一日期）', '本週題數', '本週答對題數', '作答紀錄（系統用）', '錯題與模擬考（系統用）'];
const MAX_CELL = 49000, TZ = 'Asia/Taipei';

/** 台灣時間文字，例如 2026-12-07 00:03:12 */
function twTime(ms) { return Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function readTime(v) { const t = String(v || '').trim(); return t ? Date.parse(t.replace(' ', 'T') + '+08:00') || 0 : 0; }
/** 用 = + - @ 開頭的文字會被試算表當成公式，一律不寫進去 */
const isFormula = t => /^[=+\-@]/.test(t);
const safe = v => { const t = String(v == null ? '' : v); return isFormula(t) ? '' : t; };

function doGet() { return out({ ok: true, msg: '國中會考刷題本 雲端服務運作中' }); }

function doPost(e) {
  let q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, err: 'bad' }); }
  try {
    if (q.a === 'board') return out({ ok: true, rows: [] });
    q.s = String(q.s || '').toUpperCase();
    if (!SUBJ[q.s]) return out({ ok: false, err: 'bad' });
    if (q.a === 'login') return out(login(q));
    if (q.a === 'save') return out(save(q));
    return out({ ok: false, err: 'bad' });
  } catch (x) {
    return out(x === 'busy' ? { ok: false, err: 'busy' } : { ok: false, err: 'server', msg: String(x) });
  }
}

function out(o) { o.v = 2; o.subs = Object.keys(SUBJ).join(','); return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** 只有「新增」才需要排隊，避免兩個人同時新增時寫到同一列；平常存紀錄不用等別人 */
function locked(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw 'busy';
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

/** 取得分頁，沒有就建立（全部設成純文字，時間和代稱才不會被改格式） */
function tab(name, cols) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || locked(() => {
    let s = ss.getSheetByName(name);
    if (!s) { s = ss.insertSheet(name); s.getRange('A:Z').setNumberFormat('@'); s.getRange(1, 1, 1, cols.length).setValues([cols]); s.setFrozenRows(1); }
    return s;
  });
}
const accTab = () => tab(ACC_TAB, ACC_COLS), recTab = code => tab(SUBJ[code], REC_COLS);

/** 找代稱在哪一列；找不到而且有給 make 時，新增一列 */
function rowOf(s, name, make) {
  const find = () => {
    const n = s.getLastRow(); if (n < 2) return 0;
    const v = s.getRange(2, 1, n - 1, 1).getValues();
    for (let i = 0; i < v.length; i++) if (String(v[i][0]) === name) return i + 2;
    return 0;
  };
  const r = find();
  if (r || !make) return { row: r, created: false };
  return locked(() => { const again = find(); if (again) return { row: again, created: false }; s.appendRow(make()); return { row: s.getLastRow(), created: true }; });
}

function hashPin(salt, pin) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8));
}
function cleanName(n) { return String(n || '').normalize('NFKC').trim().toLowerCase().slice(0, 20); }

/** 驗證帳密；連續錯 5 次鎖 10 分鐘。有問題時回傳 {err}，沒問題回傳 {created} */
function verify(name, pin, create) {
  if (!name || isFormula(name)) return { err: 'name' };
  if (!/^\d{4}$/.test(String(pin || ''))) return { err: 'pin' };
  const s = accTab(), now = Date.now();
  const r = rowOf(s, name, create && (() => { const salt = Utilities.getUuid(); return [name, twTime(now), 0, '', salt, hashPin(salt, pin)]; }));
  if (!r.row) return { err: 'pin' };
  if (r.created) return { created: true };
  const v = s.getRange(r.row, 1, 1, ACC_COLS.length).getValues()[0], until = readTime(v[3]);
  if (until > now) return { err: 'locked', wait: Math.ceil((until - now) / 60000) };
  if (hashPin(String(v[4]), String(pin)) !== String(v[5])) {
    const f = (Number(v[2]) || 0) + 1;
    s.getRange(r.row, 3, 1, 2).setValues([f >= 5 ? [0, twTime(now + 10 * 60000)] : [f, '']]);
    return { err: 'pin' };
  }
  if (Number(v[2])) s.getRange(r.row, 3).setValue(0);
  return { created: false };
}

/** 讀某科的紀錄；還沒有紀錄時回傳 null */
function readRec(s, row) {
  const v = s.getRange(row, 1, 1, REC_COLS.length).getValues()[0];
  if (!String(v[1] || '')) return null;
  let x = {};
  try { x = JSON.parse(String(v[8] || '{}')); } catch (e) {}
  return { log: String(v[7] || ''), wrong: x.wrong || {}, mastered: x.mastered || {}, exams: x.exams || [] };
}

function writeRec(s, row, d) {
  if (!d || typeof d !== 'object') return;
  const extra = JSON.stringify({ wrong: d.wrong || {}, mastered: d.mastered || {}, exams: (d.exams || []).slice(-60) });
  if (extra.length > MAX_CELL) throw new Error('extra too large');
  s.getRange(row, 2, 1, REC_COLS.length - 1).setValues([[
    twTime(Date.now()), Number(d.totN) || 0, Number(d.totOK) || 0, safe(d.wk), Number(d.wN) || 0, Number(d.wOK) || 0, safe(d.log).slice(-MAX_CELL), extra]]);
}
const recRow = (s, name) => rowOf(s, name, () => [name, '', 0, 0, '', 0, 0, '', '']).row;

function login(q) {
  const name = cleanName(q.name), v = verify(name, q.pin, true);
  if (v.err) return { ok: false, err: v.err, wait: v.wait };
  const s = recTab(q.s), row = recRow(s, name), old = readRec(s, row);
  if (!old && q.data) writeRec(s, row, q.data);
  return { ok: true, created: v.created, data: old };
}

function save(q) {
  const name = cleanName(q.name), v = verify(name, q.pin, false);
  if (v.err) return { ok: false, err: v.err, wait: v.wait };
  const s = recTab(q.s);
  writeRec(s, recRow(s, name), q.data);
  return { ok: true };
}

/** 自我檢查：在編輯器上方選 selfTest 按「執行」。會用測試帳號走一遍登入、存檔、讀回，最後刪掉測試資料 */
function selfTest() {
  const post = o => JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).getContent());
  const name = 'zz測試' + Date.now(), pin = '0000', bad = [], ok = (t, c) => { if (!c) bad.push(t); };
  try {
    for (const s of Object.keys(SUBJ)) {
      const log = '115-1|1|abc|p,' + s, data = { log: log, wrong: { '115-2': { n: 1, t: 1 } }, mastered: {}, exams: [], totN: 1, totOK: 1, wk: '2026-12-21', wN: 1, wOK: 1 };
      ok(s + ' 登入', post({ a: 'login', s: s, name: name, pin: pin }).ok);
      ok(s + ' 存檔', post({ a: 'save', s: s, name: name, pin: pin, data: data }).ok);
      const r = post({ a: 'login', s: s, name: name, pin: pin });
      ok(s + ' 讀回', r.ok && r.data && r.data.log === log && r.data.wrong['115-2'].n === 1);
      ok(s + ' 錯密碼要擋下', post({ a: 'login', s: s, name: name, pin: '1111' }).err === 'pin');
    }
  } finally {
    [accTab()].concat(Object.keys(SUBJ).map(recTab)).forEach(s => { const r = rowOf(s, name).row; if (r) s.deleteRow(r); });
  }
  if (bad.length) throw new Error('有問題：' + bad.join('、'));
  console.log('自我檢查通過：' + Object.keys(SUBJ).map(k => SUBJ[k]).join('、'));
}
