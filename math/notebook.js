// 錯題本：預覽、列印、下載 PDF 共用 notebookBlocks 產生的內容
window.notebookBlocks = function (qs, opt) {
  const L = 'ABCD', name = q => `${q.y} 年${q.free ? '非選擇題' : ''}第 ${q.n} 題`, out = [];
  out.push({ html: `<h1>會考數學錯題本</h1><div>姓名/代稱：${String(opt.user || '＿＿＿＿＿').replace(/[&<>"]/g, '')}　日期：${new Date().toLocaleDateString('zh-TW')}　共 ${qs.length} 題　得分：＿＿＿</div>` });
  qs.forEach((q, i) => out.push({ html: `<div class="hd">${i + 1}.　${name(q)}　${q.unit}　${q.free ? '滿分 3 級分' : `難度：${q.level.name}（答對率 ${q.pct}%）`}</div>
    ${q.passage ? `<div class="passage">${mk(q.passage)}</div>` : ''}<div class="stem">${mk(q.stem)}</div>${q.fig ? `<div class="figwrap">${q.fig}</div>` : ''}
    ${q.free ? '' : `<div class="po">${q.opts.map((o, k) => `<div>(${L[k]}) ${mk(o)}</div>`).join('')}</div>`}${opt.space || q.free ? `<div class="space ${q.free ? 'tall' : ''}">${q.free ? '作答區' : '訂正區'}</div>` : ''}` }));
  if (opt.solution) {
    out.push({ page: true, html: `<h1>解答與詳解</h1><p><b>答案速查：</b>${qs.map((q, i) => `${i + 1}. ${q.free ? mk(q.sol) : L[q.ans]}`).join('　')}</p>` });
    qs.forEach((q, i) => out.push({ html: `<div class="hd">${i + 1}.　${name(q)}　答案：${q.free ? mk(q.sol) : `(${L[q.ans]})`}</div><div class="sol"><b>觀念：</b>${mk(q.idea)}${q.steps.map((s, k) => `<div><b>步驟 ${k + 1}　${s.t}</b><br>${mk(s.h)}</div>`).join('')}${q.free ? `<div><b>拿 3 級分要寫到：</b>${q.key.map(mk).join('；')}</div>` : ''}</div>` }));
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
  pdf.save('會考數學錯題本.pdf');
};
