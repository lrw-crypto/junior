// 錯題本：預覽、列印、下載 PDF 共用 notebookBlocks 產生的內容
window.notebookBlocks = function (qs, opt) {
  const L = 'ABCD', { esc, en, zh, passage, full, zhFill, pic } = ENG, name = q => `${q.y} 年${q.lab}`, out = [], P = (h, page) => out.push({ html: h, page });
  const WHO = { M: '男', M2: '男 2', B: '男孩', W: '女', W2: '女 2', G: '女孩', Q: '問題' };
  const flat = h => h.replace(/<span class="w">([^<]*)<\/span>/g, '$1');   /* 印在紙上不用可以點的字 */
  const pics = q => `<div class="pics ${q.s === 'L' ? '' : 'four'}">${[...Array(q.s === 'L' ? 3 : 4)].map((_, k) => `<div>(${L[k]}) ${q.s === 'L' ? pic(q, k) : q.opts[k]}</div>`).join('')}</div>`;
  P(`<h1>會考英語錯題本</h1><div>姓名/代稱：${esc(opt.user || '＿＿＿＿＿')}　日期：${new Date().toLocaleDateString('zh-TW')}　共 ${qs.length} 題　得分：＿＿＿</div>`);
  let g = '';
  qs.forEach((q, i) => {
    /* 文章只印一次；太長就拆成幾塊，才能自動換頁 */
    if (q.g && q.g !== g) {
      const p = PASSAGES[q.g]; let part = [], n = 0, first = true; const flush = end => { const keep = []; while (!end && part.length > 1 && 'hs'.includes(part[part.length - 1][0])) keep.unshift(part.pop()); if (!part.length) return; P(`${first ? `<div class="hd">閱讀文章（${q.y} 年第 ${p.a}${p.b > p.a ? `～${p.b}` : ''} 題）</div>` : ''}${flat(passage({ ...p, ls: part, nt: [] }, { cur: 0 }))}`); part = keep; n = 0; first = false; };   /* 小標題要和下面的內容在同一塊 */
      p.ls.forEach(l => { if (p.ls.some(x => x[0] === 'c')) { if (l[0] === 'c' && part.filter(x => x[0] === 'c').length === 4) flush(); return part.push(l); } if (l[0] !== '+' && (n > 420 || (l[0] === '@' && n > 120))) flush(); part.push(l); n += l[0] === '@' ? 330 : String(l[1]).length; });
      flush(true); if (p.nt && p.nt.length) out[out.length - 1].html += `<div class="nts">${p.nt.map(x => `${esc(x[0])} ${esc(x[1])}`).join('　')}</div>`;
    }
    g = q.g || '';
    const stem = q.s === 'L' ? `🎧 聽力題（到網站可以重聽）${q.pic ? '：選出符合的圖片。' : ''}` : q.q ? flat(en(q.q)) : `第 ${q.n} 格要填什麼？`;
    P(`<div class="hd">${i + 1}.　${name(q)}　${q.unit}　難度：${q.level.name}${q.pct == null ? '' : `（答對率 ${q.pct}%）`}</div><div class="stem e">${stem}</div>${q.fig ? `<div class="fig0"><img src="img/${q.fig}"></div>` : ''}
    ${q.pic ? pics(q) : `<div class="po e" ${q.opts.some(o => o.length > 32) ? 'style="grid-template-columns:1fr"' : ''}>${q.opts.map((o, k) => `<div>(${L[k]}) ${esc(o)}</div>`).join('')}</div>`}${opt.space ? '<div class="space">訂正區（把不會的單字寫下來）</div>' : ''}`);
  });
  if (opt.solution) {
    P(`<h1>解答與詳解</h1><p><b>答案速查：</b>${qs.map((q, i) => `${i + 1}. ${L[q.ans]}`).join('　')}</p>`, true);
    qs.forEach((q, i) => { P(`<div class="hd">${i + 1}.　${name(q)}　答案：(${L[q.ans]})</div><div class="sol">
      ${q.s === 'L' ? `<p><b>聽力原文：</b></p>${q.tr.map(t => `<p><span class="e">${WHO[t[0]] ? `<b>${WHO[t[0]]}：</b>` : ''}${esc(t[1])}</span> <span class="zz">${esc(t[2])}</span></p>`).join('')}` : `${q.q ? `<p><b>翻譯：</b>${q.zh ? flat(zhFill(q.zh)) : esc(q.qz)}</p>` : ''}${q.ev ? q.ev.filter(e => e[0][0] !== '@').map(e => `<p><b>找到這句：</b><span class="e">${flat(en(e[0]))}</span> <span class="zz">${esc(e[1])}</span></p>`).join('') : ''}`}
      <p><b>線索：</b>${flat(zh(q.clue))}</p></div>`); P(`<div class="sol">${q.oz.map((z, k) => `<p>${k === q.ans ? '✔' : '✘'} <b>(${L[k]})</b> ${q.pic ? '' : `<span class="e">${esc(q.opts[k])}</span> `}<span class="zz">${esc(z)}</span>：${flat(zh(q.why[k]))}</p>`).join('')}<p><b>記住這招：</b>${flat(zh(q.tip))}</p></div>`); });
  }
  return out;
};
// 把每一題畫成圖片，依 A4 高度自動換頁
window.makeNotebook = async function (qs, opt, progress) {
  const holder = document.createElement('div'); holder.className = 'paper offscreen'; holder.setAttribute('aria-hidden', 'true'); document.body.append(holder);
  const blocks = notebookBlocks(qs, opt), pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), X = 15, TOP = 14, W = 180, MAX = 280; let y = TOP;
  try {
    for (const [i, b] of blocks.entries()) {
      if (progress) progress(i + 1, blocks.length);
      holder.innerHTML = `<div class="blk0">${b.html}</div>`;
      await Promise.all([...holder.querySelectorAll('img')].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
      const c = await html2canvas(holder.firstChild, { scale: 2, backgroundColor: '#ffffff', logging: false });
      let h = c.height * W / c.width, w = W;
      const fit = m => { w *= m / h; h = m; };
      if (h > MAX - TOP) fit(MAX - TOP);
      // 剩下的空間差一點點就放得下（縮小不到 15%）時縮小放進去，不然換頁
      if (y > TOP) { const left = MAX - y; if (b.page || h * .85 > left) { pdf.addPage(); y = TOP; } else if (h > left) fit(left); }
      pdf.addImage(c.toDataURL('image/jpeg', .92), 'JPEG', X, y, w, h); y += h;
    }
  } finally { holder.remove(); }
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setFontSize(9); pdf.text(`${i} / ${n}`, 105, 290, { align: 'center' }); }
  pdf.save('會考英語錯題本.pdf');
};
