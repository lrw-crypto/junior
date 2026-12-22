(function () {
  const app = document.getElementById('app'), L = 'ABCD', KEY = 'junior-math-v1';
  let store = { wrong: {}, done: {} };
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} badge(); };
  const badge = () => { const n = Object.keys(store.wrong).filter(k => byId[k]).length; document.getElementById('wrongCount').textContent = n ? `(${n})` : ''; };

  const level = r => r >= CONFIG.easyFrom ? { k: 'easy', c: 'e', name: '易' } : r >= CONFIG.midFrom ? { k: 'mid', c: 'm', name: '中' } : { k: 'hard', c: 'h', name: '難' };
  const byId = {};
  QUESTIONS.forEach(q => { q.id = `${q.y}-${q.n}`; q.rate = RATES[q.y][q.n - 1]; q.pct = Math.round(q.rate * 100); q.level = level(q.rate); byId[q.id] = q; });
  QUESTIONS.sort((a, b) => b.y - a.y || a.n - b.n);

  let year = Math.max(...QUESTIONS.map(q => q.y)), unit = null, lv = 'all', timer = null, list = [], picked = null;
  const tag = q => `<span class="tag ${q.level.k}">${q.level.name}・答對率 ${q.pct}%</span>`;
  const filterRow = () => `<div class="row" role="group" aria-label="難度">${[['all', '全部難度'], ['easy', '易'], ['mid', '中'], ['hard', '難']].map(([k, n]) => `<button class="chip" data-lv="${k}" aria-pressed="${lv === k}">${n}</button>`).join('')}</div>`;
  const cell = (y, n, showYear) => {
    const r = RATES[y][n - 1], l = level(r), id = `${y}-${n}`, q = byId[id], res = store.done[id];
    const inner = `<b>${showYear ? y + '-' : ''}${n}</b><small>${l.name} ${Math.round(r * 100)}%</small>`;
    return q ? `<a class="cell ${l.c} ${res === 1 ? 'ok' : res === 0 ? 'ng' : ''}" href="#/q/${id}" aria-label="${y} 年第 ${n} 題，難度${l.name}">${inner}</a>`
             : `<span class="cell off ${l.c}" title="題目待匯入">${inner}</span>`;
  };
  const bindLv = redraw => app.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { lv = b.dataset.lv; redraw(); });

  const complete = y => QUESTIONS.filter(q => q.y === +y).length === RATES[y].length;
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function status() {
    const days = Math.ceil((new Date(CONFIG.examDate + 'T00:00:00+08:00') - Date.now()) / 864e5), ids = Object.keys(store.done).filter(k => byId[k]), ok = ids.filter(k => store.done[k] === 1).length;
    return `<div class="status">${days > 0 ? `<span>距離 116 會考 <b>${days}</b> 天</span>` : ''}<span>已練習 <b>${ids.length}</b> / ${QUESTIONS.length} 題</span><span>答對 <b>${ok}</b> 題</span><progress max="${QUESTIONS.length}" value="${ids.length}" aria-label="練習進度"></progress></div>`;
  }

  // 模擬考：計時、交卷前不顯示對錯
  let exam = null;
  function examView() {
    if (exam && !exam.end) return paper();
    if (exam) return report();
    app.innerHTML = `<h1>模擬考</h1><p>選一個年度，${CONFIG.examMinutes} 分鐘寫完 25 題選擇題。交卷後才會看到答案。</p>
      <div class="row">${Object.keys(RATES).reverse().map(y => `<button class="pri" data-y="${y}" ${complete(y) ? '' : 'disabled'}>${y} 年${complete(y) ? '' : '（題目準備中）'}</button>`).join('')}</div>`;
    app.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { exam = { y: +b.dataset.y, i: 0, a: {}, start: Date.now(), qs: QUESTIONS.filter(q => q.y === +b.dataset.y) }; paper(); });
  }
  function paper() {
    clearTimeout(timer);
    const q = exam.qs[exam.i], left = () => Math.max(0, CONFIG.examMinutes * 60 - Math.floor((Date.now() - exam.start) / 1000)), n = Object.keys(exam.a).length;
    app.innerHTML = `<div class="row"><b>${exam.y} 年模擬考</b><span class="tag clock" id="clock" role="timer"></span><span class="mute">已作答 ${n} / ${exam.qs.length}</span></div>
      <section class="card"><b>第 ${q.n} 題</b>${q.passage ? `<div class="passage">${mk(q.passage)}</div>` : ''}<div class="stem">${mk(q.stem)}</div>${q.fig ? `<div class="figwrap">${q.fig}</div>` : ''}
      <div class="opts">${q.opts.map((o, k) => `<button class="opt ${exam.a[q.id] === k ? 'sel' : ''}" aria-pressed="${exam.a[q.id] === k}" data-k="${k}">(${L[k]}) ${mk(o)}</button>`).join('')}</div></section>
      <div class="row"><button id="p" ${exam.i ? '' : 'disabled'}>← 上一題</button><button id="n" ${exam.i < exam.qs.length - 1 ? '' : 'disabled'}>下一題 →</button><button id="hand" class="pri">交卷</button><span id="ask" role="status"></span></div>
      <div class="grid">${exam.qs.map((x, i) => `<button class="cell ${x.id in exam.a ? 'did' : ''}" data-i="${i}" ${i === exam.i ? 'aria-current="true"' : ''} aria-label="第 ${x.n} 題${x.id in exam.a ? '，已作答' : ''}"><b>${x.n}</b></button>`).join('')}</div>`;
    const jump = i => { exam.i = i; paper(); scrollTo(0, 0); };
    app.querySelectorAll('.opt').forEach(b => b.onclick = () => { exam.a[q.id] = +b.dataset.k; const y = scrollY; paper(); scrollTo(0, y); });
    app.querySelectorAll('[data-i]').forEach(b => b.onclick = () => jump(+b.dataset.i));
    document.getElementById('p').onclick = () => jump(exam.i - 1); document.getElementById('n').onclick = () => jump(exam.i + 1);
    let sure = false;
    document.getElementById('hand').onclick = e => { if (n < exam.qs.length && !sure) { sure = true; e.target.textContent = '確定交卷'; document.getElementById('ask').textContent = `還有 ${exam.qs.length - n} 題沒寫。`; return; } finish(); };
    const tick = () => { const s = left(); if (!s) return finish(); document.getElementById('clock').textContent = `剩 ${mmss(s)}`; timer = setTimeout(tick, 1000); }; tick();
  }
  function finish() {
    clearTimeout(timer); exam.end = Date.now();
    exam.qs.forEach(q => { const ok = exam.a[q.id] === q.ans; if (q.id in exam.a) store.done[q.id] = ok ? 1 : 0; if (!ok) store.wrong[q.id] = Date.now(); });
    save(); report(); scrollTo(0, 0);
  }
  function report() {
    const ok = exam.qs.filter(q => exam.a[q.id] === q.ans), sec = Math.min(CONFIG.examMinutes * 60, Math.round((exam.end - exam.start) / 1000)), bad = exam.qs.filter(q => !ok.includes(q));
    list = exam.qs;
    app.innerHTML = `<h1>答對 ${ok.length} / ${exam.qs.length} 題</h1><p>花了 ${mmss(sec)}。${bad.length ? `答錯和沒寫的 ${bad.length} 題已放進錯題區。` : '全部答對！'}</p>
      <h2>各難度表現</h2><div class="row">${[['easy', '易'], ['mid', '中'], ['hard', '難']].map(([k, n]) => { const a = exam.qs.filter(q => q.level.k === k); return `<span class="tag ${k}">${n} ${a.filter(q => ok.includes(q)).length} / ${a.length}</span>`; }).join('')}</div>
      ${bad.length ? `<h2>先補強這些單元</h2><p>${[...new Set(bad.map(q => q.unit))].join('、')}</p>` : ''}
      <h2>點題號看詳解</h2><div class="grid">${exam.qs.map(q => `<a class="cell ${q.level.c} ${ok.includes(q) ? 'ok' : 'ng'}" href="#/q/${q.id}"><b>${q.n}</b><small>${q.id in exam.a ? L[exam.a[q.id]] : '沒寫'}${ok.includes(q) ? ' ✓' : ` → ${L[q.ans]}`}</small></a>`).join('')}</div>
      <div class="row"><button id="again">再考一次</button><a class="btn pri" href="#/wrong">去錯題區</a></div>`;
    document.getElementById('again').onclick = () => { exam = null; examView(); };
  }

  function yearView() {
    const nums = RATES[year].map((r, i) => i + 1).filter(n => lv === 'all' || level(RATES[year][n - 1]).k === lv);
    list = nums.map(n => byId[`${year}-${n}`]).filter(Boolean);
    app.innerHTML = `${status()}<h1>選一個年度開始練習</h1>
      <div class="row" role="group" aria-label="年度">${Object.keys(RATES).reverse().map(y => `<button class="chip" data-y="${y}" aria-pressed="${+y === year}">${y} 年</button>`).join('')}</div>${filterRow()}
      <h2>${year} 年選擇題</h2><p class="mute">題號下面是難度和全國答對率。實線框可以練習（目前 ${list.length} 題），虛線框的題目還沒匯入。</p>
      <div class="grid">${nums.map(n => cell(year, n)).join('') || '這個難度沒有題目。'}</div>
      ${list.length ? `<div class="row"><a class="btn pri" href="#/q/${list[0].id}">從第一題開始</a></div>` : ''}`;
    app.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { year = +b.dataset.y; yearView(); });
    bindLv(yearView);
  }
  function unitView() {
    const ok = q => lv === 'all' || q.level.k === lv, of = u => QUESTIONS.filter(q => q.unit === u && ok(q));
    list = unit ? of(unit) : [];
    app.innerHTML = `<h1>選一個單元補強</h1>${filterRow()}
      ${unit ? `<h2>${unit}</h2><div class="grid">${list.map(q => cell(q.y, q.n, true)).join('') || '這個難度沒有題目。'}</div>${list.length ? `<div class="row"><a class="btn pri" href="#/q/${list[0].id}">從第一題開始</a></div>` : ''}` : ''}
      ${CONFIG.units.map(([g, us]) => `<h2>${g}</h2><div class="ulist">${us.map(u => { const n = of(u).length; return `<button class="unit chip" data-u="${u}" aria-pressed="${unit === u}" ${n ? '' : 'disabled'}><span>${u}</span><span>${n} 題</span></button>`; }).join('')}</div>`).join('')}`;
    app.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { unit = b.dataset.u; unitView(); scrollTo(0, 0); });
    bindLv(unitView);
  }

  function quizView(id) {
    const q = byId[id]; if (!q) { location.hash = '#/year'; return; }
    if (!list.includes(q)) list = QUESTIONS.filter(x => x.y === q.y);
    const i = list.indexOf(q), prev = list[i - 1], next = list[i + 1];
    app.innerHTML = `<div class="row"><b>${q.y} 年第 ${q.n} 題</b>${tag(q)}<span class="mute">${q.unit}</span></div>
      <section class="card">${q.passage ? `<div class="passage">${mk(q.passage)}</div>` : ''}<div class="stem">${mk(q.stem)}</div>${q.fig ? `<div class="figwrap">${q.fig}</div>` : ''}
        <div class="opts">${q.opts.map((o, k) => `<button class="opt" data-k="${k}">(${L[k]}) ${mk(o)}</button>`).join('')}</div>
        <div id="fb" aria-live="polite"></div>
        <div class="row"><button id="show">不會做，直接看步驟</button><button id="mark"></button></div></section>
      <section id="sol"></section>
      <div class="row">${prev ? `<a class="btn" href="#/q/${prev.id}">← 上一題</a>` : ''}${next ? `<a class="btn pri" href="#/q/${next.id}">下一題 →</a>` : ''}<span class="mute">${i + 1} / ${list.length}</span></div>`;
    const mark = document.getElementById('mark'), setMark = () => mark.textContent = store.wrong[id] ? '從錯題區移除' : '加入錯題區';
    setMark(); mark.onclick = () => { if (store.wrong[id]) delete store.wrong[id]; else store.wrong[id] = Date.now(); save(); setMark(); };
    document.getElementById('show').onclick = e => { e.target.hidden = true; if (!(id in store.done)) store.wrong[id] = Date.now(); save(); setMark(); solution(q, true); };
    app.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k, good = k === q.ans;
      app.querySelectorAll('.opt').forEach((o, j) => { o.disabled = true; if (j === q.ans) o.classList.add('good'); else if (j === k) o.classList.add('bad'); });
      store.done[id] = good ? 1 : 0; if (!good) store.wrong[id] = Date.now(); save(); setMark();
      document.getElementById('fb').innerHTML = `<div class="fb ${good ? 'good' : 'bad'}"><b>${good ? '答對了！' : `這題答案是 (${L[q.ans]})，已放進錯題區。`}</b><br>${mk(q.why[k])}</div>`;
      document.getElementById('show').hidden = true; solution(q, false);
    });
  }
  function solution(q, jump) {
    const box = document.getElementById('sol'); let s = 0, playing = false;
    box.innerHTML = `<div class="card"><h2 style="margin-top:0">一步一步看懂</h2><div class="fb"><b>觀念：</b>${mk(q.idea)}</div>
      <div class="stage" id="stage"></div><div class="step" id="step" aria-live="polite"></div>
      <div class="row"><button id="b1">← 上一步</button><button id="b2" class="pri">下一步 →</button><button id="b3">重看這步</button><button id="b4">自動播放</button></div><div class="dots" id="dots"></div>
      <h2>每個選項為什麼對、為什麼錯</h2><ul class="why">${q.why.map((w, k) => `<li><b>(${L[k]}) ${mk(q.opts[k])}</b>　${mk(w)}</li>`).join('')}</ul></div>`;
    const $ = x => document.getElementById(x);
    const stop = () => { clearTimeout(timer); playing = false; $('b4').textContent = '自動播放'; };
    const draw = () => {
      $('stage').innerHTML = q.steps[s].g; $('step').innerHTML = `<h3>步驟 ${s + 1}：${q.steps[s].t}</h3><p>${mk(q.steps[s].h)}</p>`;
      $('b1').disabled = s === 0; $('b2').disabled = s === q.steps.length - 1;
      $('dots').innerHTML = q.steps.map((_, i) => `<button ${i === s ? 'aria-current="step"' : ''} aria-label="步驟 ${i + 1}">${i + 1}</button>`).join('');
      [...$('dots').children].forEach((b, i) => b.onclick = () => { stop(); s = i; draw(); });
      if (playing) timer = setTimeout(() => { if (s < q.steps.length - 1) { s++; draw(); } else stop(); }, 8000);
    };
    $('b1').onclick = () => { stop(); s--; draw(); }; $('b2').onclick = () => { stop(); s++; draw(); }; $('b3').onclick = () => { stop(); draw(); };
    $('b4').onclick = () => { if (playing) return stop(); clearTimeout(timer); playing = true; $('b4').textContent = '暫停'; if (s === q.steps.length - 1) s = 0; draw(); };
    draw(); if (jump) box.scrollIntoView({ behavior: 'smooth' });
  }

  function wrongView() {
    const qs = QUESTIONS.filter(q => store.wrong[q.id]); list = qs;
    if (!qs.length) { app.innerHTML = '<h1>錯題區</h1><p>還沒有錯題。答錯的題目會自動放進來，也可以在題目下面按「加入錯題區」。</p><a class="btn pri" href="#/year">去練習</a>'; return; }
    picked = picked || new Set(qs.map(q => q.id));
    app.innerHTML = `<h1>錯題區</h1><p class="mute">勾選要印的題目，下載成 A4 錯題本。</p>
      <div class="row"><button id="all">全選</button><button id="none">全不選</button><label class="check"><input type="checkbox" id="sp" checked>留訂正空格</label><label class="check"><input type="checkbox" id="so" checked>附詳解（放在最後）</label></div>
      <div class="row"><button class="pri" id="dl"></button><span id="msg" role="status"></span></div>
      <ul class="card wrongs">${qs.map(q => `<li><label><input type="checkbox" value="${q.id}" ${picked.has(q.id) ? 'checked' : ''}><span><b>${q.y} 年第 ${q.n} 題</b> ${tag(q)}<br>${mk(q.stem.split('<br>')[0])}</span></label><a class="btn" href="#/q/${q.id}">重做</a><button data-rm="${q.id}">學會了，移除</button></li>`).join('')}</ul>`;
    const dl = document.getElementById('dl'), msg = document.getElementById('msg'), boxes = [...app.querySelectorAll('.wrongs input')];
    const upd = () => { picked = new Set(boxes.filter(b => b.checked).map(b => b.value)); dl.textContent = `下載錯題本 PDF（${picked.size} 題）`; dl.disabled = !picked.size; };
    boxes.forEach(b => b.onchange = upd); upd();
    document.getElementById('all').onclick = () => { boxes.forEach(b => b.checked = true); upd(); };
    document.getElementById('none').onclick = () => { boxes.forEach(b => b.checked = false); upd(); };
    app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { delete store.wrong[b.dataset.rm]; picked.delete(b.dataset.rm); save(); wrongView(); });
    dl.onclick = async () => {
      dl.disabled = true; msg.textContent = '製作中，請稍等…';
      try { await makeNotebook(qs.filter(q => picked.has(q.id)), { space: document.getElementById('sp').checked, solution: document.getElementById('so').checked }); msg.textContent = '完成，請看下載資料夾。'; }
      catch (e) { console.error(e); msg.textContent = '製作失敗，請換 Chrome 或 Edge 再試一次。'; }
      dl.disabled = false;
    };
  }

  function route() {
    clearTimeout(timer);
    const [, v, id] = (location.hash || '#/year').split('/');
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === v));
    if (v !== 'wrong') picked = null;
    if (v === 'q') quizView(id); else if (v === 'unit') unitView(); else if (v === 'wrong') wrongView(); else if (v === 'exam') examView(); else yearView();
    badge(); scrollTo(0, 0);
  }
  addEventListener('hashchange', route); route();
})();
