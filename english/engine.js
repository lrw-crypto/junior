/* 英文刷題的小工具：點字查中文、發音、聽力播放、逐步圖解 */
(() => {
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* 英文：每個字包成可以點的 <span>；____ 和 {40} 是空格，[[ ]] 是底線 */
const EN = /\[\[|\]\]|\{(\d+)\}|_{2,}|[A-Za-zÀ-ÿ]+(?:[’'][A-Za-zÀ-ÿ]+)*[’']?|[^]/g;
const en = s => String(s ?? '').replace(EN, (m, n) => m === '[[' ? '<u class="ul">' : m === ']]' ? '</u>' : n ? `<span class="blk">${n}</span>` : m[0] === '_' ? '<span class="bl">&nbsp;</span>' : /^[A-Za-zÀ-ÿ]/.test(m) ? `<span class="w">${esc(m)}</span>` : esc(m));
/* 中文說明：**粗體**，夾在裡面的英文也可以點；(A)～(D) 不算英文字 */
const zh = s => esc(s).replace(/&#39;/g, '’').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/&[a-z]+;|<[^>]+>|\([A-D]\)|[A-Za-z]+(?:’[A-Za-z]+)*(?:[ ,-]+[A-Za-z]+(?:’[A-Za-z]+)*)*/g, m => /^[&<(]/.test(m) ? m : `<span class="e">${m.replace(/[A-Za-z]+(?:’[A-Za-z]+)*/g, w => `<span class="w">${w}</span>`)}</span>`);

/* ---------- 字典：點英文字，跳出中文並念出來 ---------- */
const DICT = window.DICT || {}, FORMS = window.FORMS || {};
const look = w0 => { const w = w0.replace(/’/g, "'").replace(/'$/, ''), l = w.toLowerCase();
  const f = FORMS[w] || FORMS[l], b = f ? f[0] : DICT[w] ? w : l, d = DICT[b] || (DICT[l] && DICT[l]); return { w, b, tag: f ? f[1] : '', zh: d ? d[0] : '', em: d ? d[1] || '' : '' }; };
/* 專有名詞在單字卡上要大寫 */
const PN = new Set('monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december america american african asia austria austrian cameroon chechnya china chinese christmas confucius denver easter english europe formosa france french god halloween holland iceland icelander icelandic internet japan japanese kosovo lanka mr mrs ms dr oceania pittsburgh portland scandinavian sri syria syrian taiwan thanksgiving vienna york'.split(' ')), UP = new Set(['tv', 'uk', 'usa', 'pe']);
const cap = w => UP.has(w) ? w.toUpperCase() : PN.has(w) || /^i('|$)/.test(w) ? w[0].toUpperCase() + w.slice(1) : w;
let POP = null;
const hidePop = () => { if (POP) { POP.remove(); POP = null; document.querySelectorAll('.w.on').forEach(x => x.classList.remove('on')); } };
function showPop(el) {
  hidePop(); const r = look(el.textContent); el.classList.add('on');
  POP = document.createElement('div'); POP.className = 'dp0'; POP.setAttribute('role', 'status');
  POP.innerHTML = `${r.em ? `<span class="pe">${r.em}</span>` : ''}<span><b>${esc(r.w)}</b> <button data-say="${esc(r.w)}" aria-label="再念一次">🔊</button><br>${r.zh ? esc(r.zh) : '（人名、地名或特別的字）'}${r.tag ? `<small>${esc(cap(r.b))} 的${esc(r.tag)}</small>` : ''}</span>`;
  document.body.append(POP); const a = el.getBoundingClientRect(), p = POP.getBoundingClientRect();
  POP.style.left = Math.max(8, Math.min(innerWidth - p.width - 8, a.left + a.width / 2 - p.width / 2)) + scrollX + 'px';
  POP.style.top = (a.top - p.height - 10 > 60 ? a.top - p.height - 10 : a.bottom + 10) + scrollY + 'px'; say(r.w);
}
document.addEventListener('click', e => {
  const s = e.target.closest('[data-say]'); if (s) { e.stopPropagation(); return say(s.dataset.say, +(s.dataset.rate || 1)); }
  const au = e.target.closest('[data-au]'); if (au) { e.stopPropagation(); return playAu(au.dataset.au, au.dataset.txt); }
  const w = e.target.closest('.w'); if (w && !document.body.classList.contains('nodict') && !e.target.closest('button')) return showPop(w);
  if (!e.target.closest('.dp0')) hidePop();
});

/* ---------- 發音 ---------- */
const syn = window.speechSynthesis; let voice = null;
const pickV = () => { if (!syn) return; const v = syn.getVoices().filter(x => /^en/i.test(x.lang)), us = v.filter(x => /US/i.test(x.lang)); voice = us.find(x => /Google US|Samantha|Aria|Jenny|Ava|Allison/i.test(x.name)) || us[0] || v[0] || null; };
if (syn) { pickV(); try { syn.addEventListener('voiceschanged', pickV); } catch (e) { syn.onvoiceschanged = pickV; } }
const canSay = () => !!syn;
/* 長的段落分成幾小段念，有些瀏覽器一次念太長會中途停掉 */
const chunk = t => { const out = []; for (const p of t.match(/[^.!?]+[.!?]*["”’)]*\s*/g) || [t]) { const n = out.length - 1; if (n >= 0 && (out[n] + p).length < 170) out[n] += p; else out.push(p); } return out; };
function say(t, rate = 1) {
  stopAu(); if (!syn) return; const s = String(t).replace(/’/g, "'").replace(/_+|\{\d+\}/g, ' ');
  const go = () => { try { for (const p of chunk(s)) { const u = new SpeechSynthesisUtterance(p); u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = .92 * rate; syn.speak(u); } } catch (e) {} };
  try { if (syn.speaking || syn.pending) { syn.cancel(); setTimeout(go, 60); } else go(); } catch (e) {}
}

/* ---------- 音檔 ---------- */
const AU = new Audio(); AU.preload = 'none'; let seg = null, raf = 0;
const stopAu = () => { const o = seg; seg = null; try { AU.pause(); } catch (e) {} cancelAnimationFrame(raf); if (o && o.done) o.done(); };
/* 播放某一段：t0～t1 秒；tick 每一格回報目前秒數，done 播完或中斷時呼叫 */
function playSeg(src, { t0 = 0, t1 = 0, rate = 1, tick, done, fail } = {}) {
  stopAu(); if (syn) syn.cancel();
  const me = seg = { done };
  const url = new URL(src, location.href).href, go = () => {
    if (seg !== me) return; AU.playbackRate = rate; AU.preservesPitch = AU.webkitPreservesPitch = true;
    try { AU.currentTime = t0; } catch (e) {}
    const p = AU.play(); if (p) p.catch(e => { if (seg === me && e.name !== 'AbortError') { seg = null; done && done(); fail && fail(e); } });
    const loop = () => { if (seg !== me) return; const t = AU.currentTime; if ((t1 && t >= t1) || AU.ended) { seg = null; AU.pause(); done && done(true); return; } tick && tick(t); raf = requestAnimationFrame(loop); }; loop();
  };
  AU.onerror = () => { if (seg === me) { seg = null; done && done(); fail && fail(); } };
  if (AU.src !== url) { AU.src = url; AU.load(); AU.playbackRate = rate; AU.onloadedmetadata = go; const p = AU.play(); if (p) p.catch(() => {}); } else go();
}
const playAu = (id, txt) => playSeg(`audio/${id}.mp3`, { fail: () => txt && say(txt) });

/* ---------- 規則小圖 ---------- */
const sp2 = s => { const m = String(s).trim().match(/^([^\u3400-\u9fff（「①-⑨]*)([^]*)$/); return [m[1].trim(), m[2].trim()]; };
const fb = (s, i, c = '') => { const [a, b] = sp2(s); return `<span class="fb ${c}" style="--i:${i}">${a ? `<b>${esc(a)}</b>` : ''}${b ? `<i>${esc(b)}</i>` : ''}</span>`; };
const TL = {
  '過去': ['dot', 130, 3], '過去進行': ['band', 60, 200, 150], '現在': ['dots', 60, 420], '現在進行': ['band', 185, 305, 245], '未來': ['dot', 380, 3], '現在完成': ['band', 90, 245, 90], '過去習慣': ['dots', 40, 190], '過去完成': ['band', 40, 150, 160]
};
function timeline(type, a = '', b = '') {
  const T = (x, y, s, c, d) => `<text class="in" style="animation-delay:${d}s" x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-size="19" font-weight="700">${esc(s)}</text>`, k = TL[type] || TL['過去'], now = 245;
  let g = `<line class="draw" pathLength="1" x1="20" y1="100" x2="466" y2="100" stroke="#1d2b4f" stroke-width="4"/><path d="M462 91l14 9-14 9z" fill="#1d2b4f"/>` + T(90, 172, '過去', '#6b7590', .2) + T(now, 172, '現在', '#6b7590', .3) + T(400, 172, '未來', '#6b7590', .4) + `<line x1="${now}" y1="88" x2="${now}" y2="112" stroke="#6b7590" stroke-width="3"/>`;
  const lab = (x, y, s, c, d) => T(Math.max(s.length * 5.5 + 10, Math.min(470 - s.length * 5.5, x)), y, s, c, d);
  if (k[0] === 'dot') g += `<circle class="pop" style="animation-delay:.7s" cx="${k[1]}" cy="100" r="11" fill="#d6453d"/>` + lab(k[1], 66, a, '#d6453d', .9) + (b ? lab(type === '未來' ? 130 : now + 60, 140, b, '#2563c9', 1.3) : '');
  if (k[0] === 'band') { g += `<rect class="grow" style="animation-delay:.7s" x="${k[1]}" y="90" width="${k[2] - k[1]}" height="20" rx="10" fill="#f2a29c"/>` + lab((k[1] + k[2]) / 2, 66, a, '#d6453d', 1.1); if (b) g += `<circle class="pop" style="animation-delay:1.6s" cx="${k[3]}" cy="100" r="8" fill="#2563c9"/>` + lab(k[3], 140, b, '#2563c9', 1.8); }
  if (k[0] === 'dots') { for (let i = 0; i < 6; i++) g += `<circle class="pop" style="animation-delay:${.6 + i * .15}s" cx="${k[1] + (k[2] - k[1]) * i / 5}" cy="100" r="9" fill="#d6453d"/>`; g += lab((k[1] + k[2]) / 2, 66, a, '#d6453d', 1.5) + (b ? lab(type === '過去習慣' ? 330 : now, 140, b, '#2563c9', 1.8) : ''); }
  return `<svg viewBox="0 0 490 184" role="img" aria-label="時間軸：${esc(type)} ${esc(a)} ${esc(b)}">${g}</svg>`;
}
function rule(v) {
  const k = v[0], s = v.slice(1).trim();
  if (k === '時') return timeline(...s.split('|').map(x => x.trim()));
  if (k === '比') return `<div class="vs">${s.split(' ;; ').map((c, i) => { const j = c.indexOf('：'); return `<div class="fade" style="animation-delay:${i * .6}s"><b>${esc(c.slice(0, j))}</b><span>${zh(c.slice(j + 1))}</span></div>`; }).join('')}</div>`;
  if (k === '樣') return `<div class="smp">${s.split(' / ').map((c, i) => { const m = c.trim().match(/^(\S+)\s+([^]*?)([✔✘]?)$/); return `<span class="pop ${m[3] === '✔' ? 'y' : m[3] === '✘' ? 'n' : ''}" style="animation-delay:${i * .3}s"><big>${m[1]}</big>${m[2].includes('：') ? `<b>${zh(m[2].slice(0, m[2].indexOf('：')))}</b><span>${zh(m[2].slice(m[2].indexOf('：') + 1))}</span>` : `<span>${zh(m[2])}</span>`}${m[3] ? `<em>${m[3]}</em>` : ''}</span>`; }).join('')}</div>`;
  let i = 0; return `<div class="fml">${s.split(/\s(\+|→|=|≠|\/)\s/).map((t, j) => j % 2 ? `<span class="fo" style="--i:${i++}">${t}</span>` : fb(t, i++)).join('')}</div>`;
}

/* ---------- 逐步圖解 ---------- */
const L4 = 'ABCD';
const ck = (q, mode) => `<div class="cks ${mode}">${q.ch.map((c, i) => { const bk = /^_{2,}/.test(c[0]), fill = bk && mode === 'fill'; return `<span class="ck ${c[2] ? 'clue' : ''} ${bk ? 'bk' : ''}" style="--i:${i}"><b>${fill ? en(q.opts[q.ans]) + esc(c[0].replace(/_+/, '')) : en(c[0])}</b><i>${fill ? esc(q.oz[q.ans]) : esc(c[1])}</i></span>`; }).join('')}</div>`;
const pic = (q, k) => `<img src="img/L${q.y}-${q.n}${L4[k]}.png" alt="圖 ${L4[k]}">`;
function cmp(q, why = true) {
  const bad = q.opts ? q.opts.map((_, k) => k).filter(k => k !== q.ans) : [0, 1, 2].filter(k => k !== q.ans);
  const n = bad.length;
  return `<div class="cmp ${q.pic ? 'pics' + (n > 2 ? ' four' : '') : ''}">${[...Array(n + 1).keys()].map(k => { const ok = k === q.ans, d = ok ? n * .7 + .3 : bad.indexOf(k) * .7 + .3; return `<div class="co ${ok ? 'yes' : 'no'}" style="--d:${d}s"><span class="mk">${ok ? '✔' : '✘'}</span><div>${q.pic ? (q.s === 'L' ? pic(q, k) : q.opts && q.opts[k] ? q.opts[k] : '') : ''}<b>(${L4[k]}) ${q.pic ? '' : en(q.opts[k])}</b> <i>${zh(q.oz[k])}</i>${why ? `<p>${zh(q.why[k])}</p>` : ''}</div></div>`; }).join('')}</div>`;
}
const full = q => String(q.q).replace(/_{2,}/, () => q.opts[q.ans]);
const zhBlank = s => esc(s).replace(/【[^】]*】/g, '<span class="bl">&nbsp;</span>'), zhFill = s => zh(s).replace(/【/g, '<mark class="ans">').replace(/】/g, '</mark>');
const sayBtn = (t, id) => id ? `<button class="sb" data-au="${id}" data-txt="${esc(t)}">🔊 聽一次</button>` : canSay() ? `<button class="sb" data-say="${esc(t)}">🔊 聽一次</button>` : '';
const evHtml = q => q.ev.map((e, i) => e[0][0] === '@' ? `<div class="ev" style="--i:${i}"><img src="img/${e[0].slice(1)}" alt=""><p class="z">${zh(e[1])}</p></div>` : `<div class="ev" style="--i:${i}"><p class="e">${en(e[0]).replace(/<span class="blk">(\d+)<\/span>/g, (m, n) => +n === q.n ? '<span class="blk cur">' + n + '</span>' : m)}</p><p class="z">${esc(e[1])}</p></div>`).join('');
const trHtml = (q, cls = '') => `<div class="tr0 ${cls}">${q.tr.map((t, i) => t[0] === 'N' ? `<div class="tl nar">${esc(t[2])}</div>` : `<div class="tl ${t[3] ? 'key' : ''} sp${t[0][0]}" data-l="${i}"><span class="who">${{ M: '👨', B: '👦', W: '👩', G: '👧', Q: '❓', S: '🔈', M2: '🧔', W2: '👱‍♀️' }[t[0]]}</span><div><p class="e">${en(t[1])}</p><p class="z">${esc(t[2])}</p></div></div>`).join('')}</div>`;
function steps(q) {
  const S = [], ruleStep = t => q.vis && S.push({ t, h: zh(q.rule || q.clue), g: rule(q.vis) });
  if (q.s === 'L') {
    S.push({ t: '先看選項，猜會考什麼', h: q.pic ? '還沒播放以前，先比一比三張圖，找出<b>不一樣</b>的地方。' : '還沒播放以前，先把三個選項看懂，等一下就知道要聽什麼。', g: cmp(q, false).replace('class="cmp', 'class="cmp plain') });
    S.push({ t: '聽的時候，抓住這些字', h: zh(q.clue), g: trHtml(q, 'keys') });
    if (q.vis) S.push({ t: '想一想', h: q.rule ? zh(q.rule) : '把聽到的重點排在一起，答案就出來了。', g: rule(q.vis) });
    S.push({ t: '一個一個比選項', h: `把不對的刪掉，答案是 <b>(${L4[q.ans]})</b>。`, g: cmp(q) });
    return S;
  }
  if (q.ch) {
    S.push({ t: '先看懂這句話', h: zhBlank(q.zh), g: ck(q, 'all') });
    S.push({ t: '圈出線索', h: zh(q.clue), g: ck(q, 'clues') });
    if (q.vis) S.push({ t: q.rule ? '記住這個規則' : '想一想', h: q.rule ? zh(q.rule) : '把重點排在一起看，就很清楚了。', g: rule(q.vis) });
    S.push({ t: '一個一個比選項', h: `把不對的刪掉，剩下 <b>(${L4[q.ans]})</b>。`, g: cmp(q) });
    S.push({ t: '放回去念一次', h: zhFill(q.zh) + ' ' + sayBtn(full(q), q.au ? q.id : ''), g: ck(q, 'fill') });
    return S;
  }
  if (q.q) S.push({ t: '看懂題目在問什麼', h: '先把題目看懂，再回文章找。', g: `<div class="qbox"><p class="e">${en(q.q)}</p><p class="z">${esc(q.qz)}</p></div>` });
  S.push({ t: q.q ? '回文章找答案' : '看空格的前後', h: zh(q.clue), g: `<div class="evs">${evHtml(q)}</div>` });
  if (q.vis) S.push({ t: '想一想', h: q.rule ? zh(q.rule) : '把重點排在一起看，就很清楚了。', g: rule(q.vis) });
  S.push({ t: '一個一個比選項', h: `把不對的刪掉，答案是 <b>(${L4[q.ans]})</b>。`, g: cmp(q) });
  return S;
}

/* ---------- 文章 ---------- */
const nrm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function passage(p, { zhOn = false, q = null, cur = 0 } = {}) {
  const ev = q && q.ev ? q.ev.map(e => nrm(e[0])).filter(Boolean) : [];
  const hit = t => ev.some(e => e && (nrm(t).includes(e) || (nrm(t).length > 12 && e.includes(nrm(t)))));
  /* 克漏字：還沒作答時顯示題號，作答後把正確答案填進文章 */
  const fill = q && cur && q.opts && q.n === cur;
  const blank = h => h.replace(/<span class="blk">(\d+)<\/span>/g, (m, n) => +n === cur ? fill ? `<mark class="ans">${en(q.opts[q.ans])}</mark>` : `<span class="blk cur">${n}</span>` : m);
  const sn = l => `<span class="sn ${hit(l[1]) ? 'hit' : ''}"><span class="e">${blank(en(l[1]))}</span> <span class="z">${esc(l[2]).replace(/\{(\d+)\}/g, (m, n) => fill && +n === cur ? `<mark class="ans">${esc(q.oz[q.ans].replace(/（[^）]*）/g, ''))}</mark>` : `＿${n}＿`)}</span></span>`;
  let h = '', open = '', tb = '';
  const end = () => { if (open) { h += `</${open}>`; open = ''; } if (tb) { h += `<div class="scroll"><table class="tb">${tb}</table></div>`; tb = ''; } };
  for (const l of p.ls) {
    const k = l[0];
    if (k === '+' && open) { h += ' ' + sn(l); continue; }
    if (k === 't' || k === 'T') { if (!tb) end(); const c = k === 'T' ? 'th' : 'td'; tb += `<tr>${l[1].map(x => `<${c} class="${hit(x[0]) ? 'hit' : ''}"><span class="e">${en(x[0])}</span>${x[1] ? `<span class="z">${esc(x[1])}</span>` : ''}</${c}>`).join('')}</tr>`; continue; }
    if (k !== 'b') end();
    if (k === 'h') h += `<h4>${sn(l)}</h4>`;
    else if (k === 's') h += `<h5>${sn(l)}</h5>`;
    else if (k === '@') h += `<figure><img src="img/${l[1]}" alt="${esc(l[2] || '文章附圖')}">${l[2] ? `<figcaption>${zh(l[2])}</figcaption>` : ''}</figure>`;
    else if (k === 'c') { h += `<div class="cm"><img src="img/${l[1]}" alt="漫畫">`; open = 'div'; }
    else if (k === 'b') { if (!open) { h += '<div class="cm">'; open = 'div'; } h += `<div class="bub"><small>${esc(l[1])}</small>${sn(['b', l[2], l[3]])}</div>`; }
    else if (k === '-') { h += `<div class="li">${sn(l)}</div>`; }
    else if (k === 'x') h += '<hr>';
    else { h += `<p><button class="pp" data-say="${esc(l[1])}" aria-label="念這段">🔊</button>${sn(l)}`; open = 'p'; }
  }
  end();
  h = h.replace(/<p>(<button class="pp" data-say=")([^"]*)("[^]*?)<\/p>/g, (m, a, b, c) => { const t = [...c.matchAll(/<span class="e">([^]*?)<\/span> <span class="z">/g)].map(x => x[1].replace(/<[^>]+>/g, '')).join(' '); return `<p>${a}${t.replace(/"/g, '&quot;')}${c}</p>`; });
  if (p.nt && p.nt.length) h += `<div class="nts">📖 ${p.nt.map(n => `${en(n[0])} ${esc(n[1])}`).join('　')}</div>`;
  return `<div class="pbody ${zhOn ? 'zhon' : ''} ${p.ls.some(l => l[0] === 'c') ? 'comic' : ''}">${h}</div>`;
}
window.ENG = { esc, en, zh, look, cap, say, canSay, stopAu, playSeg, playAu, hidePop, steps, cmp, passage, trHtml, sayBtn, full, zhFill, zhBlank, rule, pic, DICT, FORMS };
})();
