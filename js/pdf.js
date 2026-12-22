// 錯題本：把每一題畫成圖片，依 A4 高度自動換頁，直接下載 PDF
window.makeNotebook = async function (qs, opt) {
  const paper = document.getElementById('paper'), L = 'ABCD';
  const name = q => `${q.y} 年第 ${q.n} 題`;
  const blocks = [`<h1>會考數學錯題本</h1><div>姓名：＿＿＿＿＿＿＿　日期：${new Date().toLocaleDateString('zh-TW')}　共 ${qs.length} 題</div>`];
  qs.forEach((q, i) => blocks.push(`<div class="hd">${i + 1}.　${name(q)}　${q.unit}　難度：${q.level.name}（通過率 ${q.pct}%）</div>
    ${q.passage ? `<div class="passage">${mk(q.passage)}</div>` : ''}<div class="stem">${mk(q.stem)}</div>${q.fig ? `<div class="figwrap">${q.fig}</div>` : ''}<div class="po">${q.opts.map((o, k) => `<div>(${L[k]}) ${mk(o)}</div>`).join('')}</div>
    ${opt.space ? '<div class="space">訂正區</div>' : ''}`));
  if (opt.solution) {
    blocks.push('<!--page--><h1>詳解</h1>');
    qs.forEach((q, i) => blocks.push(`<div class="hd">${i + 1}.　${name(q)}　答案：(${L[q.ans]})</div><div class="sol"><b>觀念：</b>${mk(q.idea)}${q.steps.map((s, k) => `<div><b>步驟 ${k + 1}　${s.t}</b><br>${mk(s.h)}</div>`).join('')}</div>`));
  }
  const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  const X = 15, TOP = 14, W = 180, MAX = 280; let y = TOP;
  try {
    for (const html of blocks) {
      paper.innerHTML = `<div class="blk">${html}</div>`;
      const c = await html2canvas(paper.firstChild, { scale: 2, backgroundColor: '#ffffff', logging: false });
      let h = c.height * W / c.width, w = W;
      if (h > MAX - TOP) { w = W * (MAX - TOP) / h; h = MAX - TOP; }
      if (y > TOP && (y + h > MAX || html.startsWith('<!--page-->'))) { pdf.addPage(); y = TOP; }
      pdf.addImage(c.toDataURL('image/jpeg', .92), 'JPEG', X, y, w, h); y += h;
    }
  } finally { paper.innerHTML = ''; }
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setFontSize(9); pdf.text(`${i} / ${n}`, 105, 290, { align: 'center' }); }
  pdf.save('會考數學錯題本.pdf');
};
