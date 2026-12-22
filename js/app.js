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

  function yearView() {
    const nums = RATES[year].map((r, i) => i + 1).filter(n => lv === 'all' || level(RATES[year][n - 1]).k === lv);
    list = nums.map(n => byId[`${year}-${n}`]).filter(Boolean);
    app.innerHTML = `<h1>選一個年度開始練習</h1>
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
    if (v === 'q') quizView(id); else if (v === 'unit') unitView(); else if (v === 'wrong') wrongView(); else yearView();
    badge(); scrollTo(0, 0);
  }
  addEventListener('hashchange', route); route();
})();
