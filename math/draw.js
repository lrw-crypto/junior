// 畫圖小工具：每個函式回傳一段 SVG。d = 幾秒後出現（動畫），最終位置就是寫的座標。
(function () {
  const C = { ink:'#1d2b4f', blue:'#2563c9', red:'#d6453d', green:'#1f8a5b', soft:'#dce8fb', pink:'#fbe0dc', mint:'#d8f0e3', grey:'#8a94ab' };
  const st = (d, more='') => `style="animation-delay:${d||0}s;${more}"`;
  // 文字裡的上標數字（²、⁷、¹⁰）換成大小一致的上標
  const sup = (s, z) => String(s).replace(/([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)([^⁻⁰¹²³⁴⁵⁶⁷⁸⁹]*)/g, (m, a, b) => `<tspan dy="${-.36*z}" font-size="${.62*z}">${[...a].map(c => c === '⁻' ? '−' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}</tspan>${b ? `<tspan dy="${.36*z}">${b}</tspan>` : ''}`);
  const T = (x, y, s, o={}) => `<text class="${o.c||'in'}" ${st(o.d, o.v||'')} x="${x}" y="${y}" font-size="${o.s||30}" font-weight="${o.w||700}" fill="${o.f||C.ink}" text-anchor="${o.a||'middle'}" font-family="'Noto Sans TC','Noto Sans CJK TC','PingFang TC','Microsoft JhengHei',sans-serif">${sup(s, o.s||30)}</text>`;
  const R = (x, y, w, h, o={}) => `<rect class="${o.c||'in'}" ${st(o.d, o.v||'')} x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r??6}" fill="${o.f||C.soft}" stroke="${o.k||C.blue}" stroke-width="${o.w??2}"/>`;
  const L = (x1, y1, x2, y2, o={}) => `<line class="${o.c||'draw'}"${o.dash?'':' pathLength="1"'} ${st(o.d)} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.k||C.ink}" stroke-width="${o.w||3}" stroke-linecap="round"${o.dash?` stroke-dasharray="${o.dash}"`:""}/>`;
  const P = (path, o={}) => `<path class="${o.c||'draw'}" pathLength="1" ${st(o.d)} d="${path}" fill="none" stroke="${o.k||C.ink}" stroke-width="${o.w||3}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const O = (x, y, r, o={}) => `<circle class="${o.c||'pop'}" ${st(o.d)} cx="${x}" cy="${y}" r="${r}" fill="${o.f||'none'}" stroke="${o.k||C.red}" stroke-width="${o.w??3}"/>`;
  // 分數，(x,y) 是分數線中心
  const F = (x, y, a, b, o={}) => { const s=o.s||28, w=(o.width||Math.max(String(a).length,String(b).length)*s*.62+8)/2;
    return `<g class="${o.c||'in'}" ${st(o.d, o.v||'')}><line x1="${x-w}" y1="${y}" x2="${x+w}" y2="${y}" stroke="${o.f||C.ink}" stroke-width="2.5"/>`+
      T(x, y-s*.32, a, {s, f:o.f, c:'n'}) + T(x, y+s*1.02, b, {s, f:o.f, c:'n'}) + '</g>'; };
  // 根號，x 是左邊界，y 是文字基線
  const Q = (x, y, txt, o={}) => { const s=o.s||34, w=o.width||String(txt).length*s*.6+8;
    return `<g class="${o.c||'in'}" ${st(o.d)}><path d="M${x} ${y-s*.32} l${s*.16} ${-s*.1} l${s*.22} ${s*.5} l${s*.26} ${-s*1.06} h${w}" fill="none" stroke="${o.f||C.ink}" stroke-width="2.6" stroke-linejoin="round"/>`+
      T(x+s*.66+w/2, y, txt, {s, f:o.f, c:'n'}) + '</g>'; };
  // 多邊形填色：pts = [[x,y],…]
  const G = (pts, o={}) => `<polygon class="${o.c||'fade'}" ${st(o.d)} points="${pts.map(p=>p.join(',')).join(' ')}" fill="${o.f||C.soft}" stroke="${o.k||'none'}" stroke-width="${o.w||3}" stroke-linejoin="round"/>`;
  // 角的弧線：在頂點 v，從方向 p 到方向 q；txt 是角度文字
  const A = (v, p, q, txt, o={}) => { const r=o.r||24, k=o.k||C.red;
    let a=Math.atan2(p[1]-v[1],p[0]-v[0]), b=Math.atan2(q[1]-v[1],q[0]-v[0]), df=b-a; while(df>Math.PI)df-=2*Math.PI; while(df<-Math.PI)df+=2*Math.PI;
    const m=a+df/2, tr=o.tr||r+18, at=t=>[v[0]+r*Math.cos(t),v[1]+r*Math.sin(t)].map(n=>n.toFixed(1)).join(' ');
    return P(`M${at(a)} A${r} ${r} 0 0 ${df>0?1:0} ${at(b)}`,{d:o.d,k,w:3,c:o.c})+(txt?T(v[0]+tr*Math.cos(m),v[1]+tr*Math.sin(m)+6,txt,{s:o.s||17,f:k,d:(o.d||0)+.3,c:o.c}):''); };
  const svg = (body, h=210) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 ${h}" width="480" height="${h}">${body}</svg>`;
  window.D = { C, T, R, L, P, O, F, Q, G, A, svg };

  // 題目文字的簡單記號：{f:3,7} 分數、{r:15} 根號、^{3} 次方、**重點**
  window.mk = s => String(s)
    
    .replace(/\{r:([^{}]+)\}/g, '<span class="root"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 24" width="12" height="24"><path d="M1 14 L4 12 L7 22 L11 1 L12 1" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><span>$1</span></span>')
    .replace(/\{s:([^{}]+)\}/g, '<span class="seg">$1</span>').replace(/\{a:([^{}]+)\}/g, '<span class="seg arc">$1</span>')
    .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
    .replace(/\{f:([^,{}]+),([^{}]+)\}/g, '<span class="frac"><span>$1</span><span>$2</span></span>')
    .replace(/\*\*(.+?)\*\*/g, '<b class="key">$1</b>');
})();
