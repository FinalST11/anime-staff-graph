{
const TODAY = '2026-12-18';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n.toLocaleString('zh-CN');
const pct = x => Math.round(x * 100) + '%';
const PLAT = {1:'TV',2:'OVA',3:'剧场版',5:'WEB'};
const COLORS = ['#D23A2A','#2B5EC2','#3E8E4F','#E08A1E','#7D4CB0','#1C8C8C','#8B5A2B','#D9578F','#8A8F2A','#56708A'];

let W, P, S, PRED, INS, W2, G, pw, byBgm, sByBgm, wBySid, teamInfo = {};
const last = { p: null, s: null, w: null }, crumbs = [];
let focus = null, mode = 'p', watch = [];
try { watch = JSON.parse(localStorage.getItem('staffgraph.watch') || '[]'); } catch (e) {}
const saveWatch = () => { try { localStorage.setItem('staffgraph.watch', JSON.stringify(watch)); } catch (e) {} };

async function getJSON(url, onBytes) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  const rd = r.body.getReader(); const chunks = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; onBytes(value.length); }
  const buf = new Uint8Array(n); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(buf));
}

const pname = i => P[i][2] || P[i][1];
const pfull = i => P[i][2] ? `${P[i][2]}（${P[i][1]}）` : P[i][1];
const sname = s => S[s][2] || S[s][1];
const wname = j => W[j][2] || W[j][1];
const wyear = j => +W[j][3].slice(0, 4);
const wlink = j => `<button class="lnk" data-wk="${j}">${esc(wname(j))}</button>`;
const wext = j => `<a href="https://bgm.tv/subject/${W[j][0]}" target="_blank" rel="noopener">Bangumi 页面</a>`;
const roles = m => G.filter((g, b) => m & (1 << b)).map(g => g[1]);
const teamName = t => teamInfo[t] ? teamInfo[t].label : '小型或零散群体';

const kf = j => W[j][8] || null;
// KFSL per-episode data: who appears in which menu; 'Overview' (series-level) staff count for every episode
function kfIdx(j) {
  const k = kf(j); if (!k) return null; if (k._i) return k._i;
  const ov = new Set(), known = new Set(), eps = [];
  for (const [name, , fl] of k.e) {
    const s = new Set(); for (let i = 0; i < fl.length; i += 2) { s.add(fl[i]); known.add(fl[i]); }
    if (name === 'Overview' || k.e.length === 1) s.forEach(x => ov.add(x)); else eps.push([name, s]);
  }
  return k._i = { ov, known, eps };
}
function sameEps(j, a, b) {
  const x = kfIdx(j); if (!x) return null;
  if (!x.known.has(a) || !x.known.has(b)) return null;
  if (x.ov.has(a) || x.ov.has(b) || !x.eps.length) return ['整部作品'];
  return x.eps.filter(([, s]) => s.has(a) && s.has(b)).map(e => e[0]);
}
const isAdded = (j, p) => { const k = kf(j); return !!(k && k.a.includes(p)); };
const kbadge = '<span class="tag" title="此署名由 KeyFrame Staff List 补充">KFSL</span>';
function plink(i, txt) { return `<button class="lnk" data-p="${i}">${esc(txt ?? pname(i))}</button>`; }

function init() {
  G = INS.meta.groups;
  byBgm = new Map(P.map((p, i) => [p[0], i]));
  pw = P.map(() => []);
  W.forEach((w, j) => { const f = w[6]; for (let k = 0; k < f.length; k += 2) pw[f[k]].push([j, f[k + 1]]); });
  sw = S.map(() => []); W.forEach((w, j) => { if (w[3] !== '未定档') for (const t of w[5]) sw[t].push(j); });
  sByBgm = new Map(S.map((x, i) => [x[0], i]));
  wBySid = new Map(W.map((w, j) => [w[0], j]));
  for (const c of INS.comms) {
    const st = c.studios.slice(0, 2).map(x => sname(x[0])).join(' / ');
    teamInfo[c.id] = { label: `${st || '无公司信息'} · ${pname(c.top[0])}等`, c };
  }
  const rf = $('rolef');
  rf.innerHTML += G.map((g, b) => `<option value="${1 << b}">${esc(g[1])}</option>`).join('');
  const m = INS.meta;
  $('lede').innerHTML = `Bangumi 2000–2027 年 <b>${fmt(m.nworks)}</b> 部动画，<b>${fmt(m.nstaff)}</b> 名制作人员，<b>${fmt(m.ncredits)}</b> 条署名`;
  renderStructure(); renderUpcoming(); renderStudios(); renderTeams(); renderEvals(); renderAbout(); renderWatch();
  if (!route()) setFocus(byBgm.get(12606) ?? 0, false);
}

// ---------- search ----------
$('q').addEventListener('input', () => {
  const q = $('q').value.trim().toLowerCase(), box = $('sug');
  if (!q || !P) { box.style.display = 'none'; return; }
  const hits = [];
  for (let i = 0; i < P.length && hits.length < 400; i++) if (P[i][1].toLowerCase().includes(q) || P[i][2].toLowerCase().includes(q)) hits.push(i);
  hits.sort((a, b) => P[b][4] - P[a][4]);
  const sh = []; for (let i = 0; i < S.length; i++) if (sw[i].length && (S[i][1].toLowerCase().includes(q) || S[i][2].toLowerCase().includes(q))) sh.push(i);
  sh.sort((a, b) => sw[b].length - sw[a].length);
  const wh = []; for (let j = 0; j < W.length && wh.length < 300; j++) if (W[j][1].toLowerCase().includes(q) || W[j][2].toLowerCase().includes(q)) wh.push(j);
  wh.sort((a, b) => W[b][7] - W[a][7]);
  const nw = Math.min(4, wh.length), ns = Math.min(3, sh.length);
  box.innerHTML = wh.slice(0, nw).map(j => `<button data-wk="${j}" role="option"><span>${esc(wname(j))} <span class="tag" style="border-color:var(--sky);color:var(--sky)">作品</span></span><span class="mute small">${[W[j][3].slice(0, 4), PLAT[W[j][4]], W[j][5].length ? sname(W[j][5][0]) : ''].filter(Boolean).map(esc).join(' · ')}</span></button>`).join('') + sh.slice(0, ns).map(i => `<button data-s="${i}" role="option"><span>${esc(sfull(i))} <span class="tag new">公司</span></span><span class="mute small">${sw[i].length} 部作品</span></button>`).join('') +
    hits.slice(0, 12 - nw - ns).map(i => `<button data-p="${i}" role="option"><span>${esc(pfull(i))}</span><span class="mute small">${P[i][4]} 部 · ${esc(roles(P[i][7]).slice(0, 2).join('/'))}</span></button>`).join('') || '<div class="mute small" style="padding:12px">没有找到</div>';
  box.style.display = 'block';
});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('sug').querySelector('button'); if (b) b.click(); } if (e.key === 'ArrowDown') { e.preventDefault(); $('sug').querySelector('button')?.focus(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (b) { e.preventDefault(); setFocus(+b.dataset.p); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const w = e.target.closest('[data-w]');
  if (w) { toggleWatch(+w.dataset.w); return; }
  const wk = e.target.closest('[data-wk]');
  if (wk) { e.preventDefault(); setWork(+wk.dataset.wk); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const sw2 = e.target.closest('[data-sharedwork]');
  if (sw2) { showSharedWork(+sw2.dataset.sharedwork); return; }
  const zb = e.target.closest('[data-zoom]');
  if (zb) { const z = zb.dataset.zoom; if (z === 'full') toggleFull(); else render.zoom?.(z); return; }
  const lc = e.target.closest('#teams [data-col]');
  if (lc) { const on = !lc.classList.contains('on'); for (const c of document.querySelectorAll('#teams .chip.on')) c.classList.remove('on'); if (on) lc.classList.add('on'); render.team?.(on ? lc.dataset.col : null); return; }
  const na = e.target.closest('#nav a, #home');
  if (na) { e.preventDefault(); const id = na.getAttribute('href').slice(1); (id ? $(id) : document.body).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
  const mo = e.target.closest('[data-more]');
  if (mo) { const t = $(mo.dataset.more); const on = t.classList.toggle('all'); mo.textContent = on ? '收起' : '显示全部'; return; }
  const md = e.target.closest('[data-mode]');
  if (md) { switchMode(md.dataset.mode); return; }
  const cb = e.target.closest('[data-crumb]');
  if (cb) { const [t, id] = cb.dataset.crumb.split(':'); go(t, +id); return; }
  const sb = e.target.closest('[data-s]');
  if (sb) { e.preventDefault(); setStudio(+sb.dataset.s); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const ss = e.target.closest('[data-sharedstaff]');
  if (ss) { showSharedStaff(+ss.dataset.sharedstaff); return; }
  const sh = e.target.closest('[data-shared]');
  if (sh) { showShared(+sh.dataset.shared); return; }
  if (!e.target.closest('#search')) $('sug').style.display = 'none';
});
for (const id of ['range', 'rolef', 'topn', 'sameep']) $(id).addEventListener('change', () => { if (focus != null) { draw(); panel(); } });
function route() {
  const h = location.hash.match(/^#([psw])-(-?\d+)$/); if (!h) return false;
  if (h[1] === 'w' && wBySid.has(+h[2])) { const j = wBySid.get(+h[2]); if (mode !== 'w' || j !== focus) setWork(j, false); return true; }
  if (h[1] === 'p' && byBgm.has(+h[2])) { const i = byBgm.get(+h[2]); if (mode !== 'p' || i !== focus) setFocus(i, false); return true; }
  if (h[1] === 's' && sByBgm.has(+h[2])) { const i = sByBgm.get(+h[2]); if (mode !== 's' || i !== focus) setStudio(i, false); return true; }
  return false;
}
addEventListener('hashchange', route);
function reveal() { const t = innerWidth < 900 ? $('gbox') : $('main'), r = t.getBoundingClientRect(); if (innerWidth < 900 || r.top < -80 || r.top > innerHeight * .4) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
function toggleFull() { const g = $('gbox'); g.classList.toggle('full'); document.body.style.overflow = g.classList.contains('full') ? 'hidden' : ''; if (focus != null) draw(); }
let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (focus != null) draw(); }, 200); });
document.addEventListener('keydown', e => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
  if (e.key === '/' && !typing) { e.preventDefault(); $('q').focus(); return; }
  if (e.key === 'Escape') { if ($('gbox').classList.contains('full')) toggleFull(); $('sug').style.display = 'none'; return; }
  if ((e.key === 'f' || e.key === 'F') && !typing && !e.metaKey && !e.ctrlKey) { toggleFull(); return; }
  if (!typing && (e.key === '+' || e.key === '=')) render.zoom?.('in');
  if (!typing && e.key === '-') render.zoom?.('out');
});
// arrow keys move through search suggestions
$('sug').addEventListener('keydown', e => {
  const bs = [...$('sug').querySelectorAll('button')], k = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); bs[Math.min(k + 1, bs.length - 1)]?.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); k <= 0 ? $('q').focus() : bs[k - 1].focus(); }
});

const panel = () => mode === 's' ? renderStudio(focus) : mode === 'w' ? renderWork(focus) : renderSide(focus);
function go(t, id) { t === 'p' ? setFocus(id) : t === 's' ? setStudio(id) : setWork(id); }
function switchMode(t) {
  const d = { p: last.p ?? byBgm.get(12606) ?? 0, s: last.s ?? sByBgm.get(3059) ?? 0, w: last.w ?? wBySid.get(245665) ?? 0 };
  go(t, d[t]);
}
// breadcrumb trail + mode tabs
function nav(t, id) {
  last[t] = id; $('side').scrollTop = 0;
  const k = crumbs.findIndex(c => c.t === t && c.id === id); if (k >= 0) crumbs.splice(k, 1);
  crumbs.push({ t, id }); while (crumbs.length > 8) crumbs.shift();
  const nm = c => c.t === 'p' ? pname(c.id) : c.t === 's' ? sname(c.id) : wname(c.id);
  const TL = { p: '人', s: '社', w: '作' };
  $('crumbs').innerHTML = crumbs.length > 1 ? '<span class="mute small">最近看过：</span>' + crumbs.slice(0, -1).reverse().map(c => `<button class="chip" data-crumb="${c.t}:${c.id}"><span class="tag" style="margin:0">${TL[c.t]}</span>${esc(nm(c).slice(0, 14))}</button>`).join('') : '';
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === t);
}
function setFocus(i, push = true) {
  focus = i; mode = 'p'; $('sameep').disabled = false; nav('p', i);
  if (push) { history.replaceState(null, '', '#p-' + P[i][0]); track('p', P[i][0], '人物：' + pname(i)); }
  draw(); renderSide(i);
  if (push) reveal();
}

function toggleWatch(i) {
  const id = P[i][0]; const k = watch.indexOf(id);
  if (k >= 0) watch.splice(k, 1); else watch.push(id);
  saveWatch(); renderWatch(); if (focus === i) renderSide(i);
}

// ---------- ego network ----------
function ego(f) {
  const [ya, yb] = $('range').value.split('-').map(Number), rf = +$('rolef').value, N = +$('topn').value, se = $('sameep').checked;
  const cnt = new Map();
  for (const [j] of pw[f]) {
    const y = wyear(j); if (y < ya || y > yb) continue;
    const fl = W[j][6];
    for (let k = 0; k < fl.length; k += 2) {
      const p = fl[k]; if (p === f || (rf && !(fl[k + 1] & rf))) continue;
      if (se) { const e = sameEps(j, f, p); if (e && !e.length) continue; }
      let o = cnt.get(p); if (!o) cnt.set(p, o = { n: 0, last: 0, w: [] });
      o.n++; o.last = Math.max(o.last, y); o.w.push(j);
    }
  }
  const alters = [...cnt.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, N);
  const sets = new Map(alters.map(([p]) => [p, new Set(pw[p].filter(([j]) => { const y = wyear(j); return y >= ya && y <= yb; }).map(x => x[0]))]));
  const links = alters.map(([p, o]) => ({ source: f, target: p, n: o.n, ego: true }));
  for (let a = 0; a < alters.length; a++) for (let b = a + 1; b < alters.length; b++) {
    const A = sets.get(alters[a][0]), B = sets.get(alters[b][0]); let n = 0;
    const [sm, lg] = A.size < B.size ? [A, B] : [B, A]; for (const x of sm) if (lg.has(x)) n++;
    if (n >= 2) links.push({ source: alters[a][0], target: alters[b][0], n, ego: false });
  }
  return { alters, links, cnt, ya, yb };
}

let sim;
// generic radial ego-graph renderer, shared by the person and company views
function render(sp) {
  const svg = d3.select('#svg'), el = $('svg');
  const w = el.clientWidth, h = el.clientHeight;
  svg.attr('viewBox', `0 0 ${w} ${h}`).selectAll('*').remove();
  if (sim) sim.stop();
  const nodes = [{ id: sp.focal, n: 0, focal: true, fx: w / 2, fy: h / 2 }, ...sp.alters.map(([id, o], k) => ({ id, n: o.n, last: o.last, rank: k }))];
  const maxN = Math.max(1, ...sp.alters.map(a => a[1].n));
  const r = d => d.focal ? 16 : 4 + 10 * Math.sqrt(d.n / maxN);
  const links = sp.links.map(l => ({ ...l }));
  const R = Math.min(w, h) / 2 - 36, cx = w / 2, cy = h / 2, kx = Math.max(1, (w / 2 - 56) / R), ky = Math.max(1, (h / 2 - 30) / R);
  const X = d => cx + (d.x - cx) * kx, Y = d => cy + (d.y - cy) * ky;
  const root = svg.append('g'), gl = root.append('g'), gn = root.append('g'), gt = root.append('g');
  let zk = 1;
  const zoom = d3.zoom().scaleExtent([.5, 5]).filter(e => e.type === 'wheel' ? (e.ctrlKey || e.metaKey) : e.type === 'touchstart' ? e.touches.length > 1 : !e.button).on('zoom', e => {
    root.attr('transform', e.transform); zk = e.transform.k;
    ts.style('font-size', d => ((d.focal ? 18 : 12) / zk) + 'px').style('stroke-width', (3 / zk) + 'px');
    ns.attr('stroke-width', d => (d.focal ? 3 : 1.5) / zk);
    cull();
  });
  svg.call(zoom).on('dblclick.zoom', null);
  render.zoom = how => how === 'fit' ? svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity) : svg.transition().duration(250).call(zoom.scaleBy, how === 'in' ? 1.5 : 1 / 1.5);
  const ls = gl.selectAll('line').data(links).join('line')
    .attr('stroke', d => d.ego ? '#5E636A' : '#9AA0A6').attr('stroke-opacity', d => d.ego ? .45 : .3)
    .attr('stroke-width', d => d.ego ? 1 + 4 * d.n / maxN : 1).style('cursor', d => d.ego ? 'pointer' : 'default')
    .on('click', (e, d) => d.ego && sp.onEdge(typeof d.target === 'object' ? d.target.id : d.target));
  const ns = gn.selectAll('circle').data(nodes).join('circle')
    .attr('r', r).attr('fill', d => sp.color(d.id)).attr('stroke', d => d.focal ? '#23262A' : '#fff').attr('stroke-width', d => d.focal ? 2.5 : 1.5)
    .style('cursor', 'pointer').attr('tabindex', 0).attr('role', 'button').attr('aria-label', d => sp.aria(d.id))
    .on('click', (e, d) => d.focal ? sp.onEdge(null) : sp.onNode(d.id))
    .on('keydown', (e, d) => { if (e.key === 'Enter' && !d.focal) sp.onNode(d.id); })
    .on('mousemove', (e, d) => { const t = $('tip'); t.style.display = 'block'; t.style.left = Math.min(e.clientX + 14, innerWidth - 290) + 'px'; t.style.top = e.clientY + 14 + 'px'; t.innerHTML = sp.tip(d); })
    .on('mouseenter', (e, d) => { hov = d.id; cull(); hl(d.id); })
    .on('mouseleave', () => { $('tip').style.display = 'none'; hov = null; cull(); hl(null); })
    .call(d3.drag().on('start', (e, d) => { if (!e.active) sim.alphaTarget(.2).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { const [px, py] = d3.pointer(e.sourceEvent, root.node()); d.fx = cx + (px - cx) / kx; d.fy = cy + (py - cy) / ky; })
      .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); if (!d.focal) { d.fx = null; d.fy = null; } }));
  const ts = gt.selectAll('text').data(nodes).join('text')
    .text(d => sp.label(d.id)).attr('text-anchor', 'middle').attr('dy', d => -r(d) - 4).style('font-weight', d => d.focal ? 400 : 400).attr('class', d => d.focal ? 'fl' : null).style('font-size', d => d.focal ? '18px' : null);
  // label culling: show as many labels as fit without overlapping (focal / hovered first, then by rank)
  let hov = null, tickN = 0;
  const lw = d => { let n = 0; for (const c of sp.label(d.id)) n += c.charCodeAt(0) > 255 ? 12 : 6.6; return d.focal ? n * 1.5 : n; };
  function cull() {
    const placed = [], order = nodes.slice().sort((a, b) => (b.id === hov) - (a.id === hov) || (b.focal | 0) - (a.focal | 0) || a.rank - b.rank);
    const vis = new Set();
    const T = d3.zoomTransform(el);
    for (const d of order) {
      const x = T.x + X(d) * zk, y = T.y + (Y(d) - r(d) - 4) * zk, wd = lw(d), bx = [x - wd / 2 - 2, y - 13, x + wd / 2 + 2, y + 2];
      const inside = bx[0] >= 0 && bx[2] <= w && bx[1] >= 0;
      if (d.focal || d.id === hov || (inside && !placed.some(p => bx[0] < p[2] && bx[2] > p[0] && bx[1] < p[3] && bx[3] > p[1]))) { placed.push(bx); vis.add(d.id); }
    }
    ts.style('display', d => vis.has(d.id) ? null : 'none');
  }
  sim = d3.forceSimulation(nodes).alphaDecay(.045)
    .force('link', d3.forceLink(links).id(d => d.id).distance(60).strength(d => d.ego ? 0 : .03))
    .force('charge', d3.forceManyBody().strength(-220))
    .force('collide', d3.forceCollide(d => r(d) + 8))
    .force('radial', d3.forceRadial(d => d.focal ? 0 : (0.28 + 0.72 * d.rank / Math.max(1, nodes.length - 2)) * R, cx, cy).strength(.9))
    .on('tick', () => {
      for (const d of nodes) { d.x = Math.max(cx - (cx - 20) / kx, Math.min(cx + (cx - 20) / kx, d.x)); d.y = Math.max(cy - (cy - 24) / ky, Math.min(cy + (cy - 12) / ky, d.y)); }
      ls.attr('x1', d => X(d.source)).attr('y1', d => Y(d.source)).attr('x2', d => X(d.target)).attr('y2', d => Y(d.target));
      ns.attr('cx', X).attr('cy', Y); ts.attr('x', X).attr('y', Y);
      if (++tickN % 8 === 0) cull();
    }).on('end', cull);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sim.stop(); for (let k = 0; k < 300; k++) sim.tick(); sim.on('tick')(); }
  // neighbour highlight (hover a node, or a name in the side panel)
  const nb = new Map(nodes.map(d => [d.id, new Set([d.id])]));
  for (const l of links) { const a = typeof l.source === 'object' ? l.source.id : l.source, b = typeof l.target === 'object' ? l.target.id : l.target; nb.get(a)?.add(b); nb.get(b)?.add(a); }
  function hl(id, set) {
    const S2 = set || (id == null ? null : nb.get(id)); if (id != null && !S2) return;
    ns.attr('opacity', d => !S2 || S2.has(d.id) ? 1 : .12).attr('stroke', d => d.id === id ? '#D23A2A' : d.focal ? '#23262A' : '#fff').attr('stroke-width', d => d.id === id ? 3 : d.focal ? 2.5 : 1.5);
    ls.attr('stroke-opacity', l => { if (!S2) return l.ego ? .45 : .3; const a = l.source.id ?? l.source, b = l.target.id ?? l.target; return set ? (S2.has(a) && S2.has(b) ? .7 : .04) : (a === id || b === id) ? .9 : .04; });
    ts.attr('opacity', d => !S2 || S2.has(d.id) ? 1 : .15);
  }
  render.hl = hl;
  // legend chips: click to highlight one team
  render.team = col => { if (col == null) return hl(null); hl(-1, new Set(nodes.filter(d => sp.color(d.id) === col || d.focal).map(d => d.id))); };
  cull();
}
// hovering a name in the side panel highlights the same node in the graph
document.addEventListener('mouseover', e => {
  if (!render.hl || !e.target.closest('#side, #teams')) return;
  const b = e.target.closest(mode === 'p' ? '[data-p]' : mode === 's' ? '[data-s]' : '[data-wk]');
  render.hl(b ? +b.dataset[mode === 'p' ? 'p' : mode === 's' ? 's' : 'wk'] : null);
});
// team colour scale: the most frequent teams among the given ids get colours
function teamScale(teamOf, ids, focalId) {
  const tc = new Map();
  for (const id of ids) { const t = teamOf(id); if (t >= 0) tc.set(t, (tc.get(t) || 0) + 1); }
  const ft = teamOf(focalId); if (ft >= 0) tc.set(ft, (tc.get(ft) || 0) + 1000);
  const tops = [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, COLORS.length).map(x => x[0]).filter(t => teamInfo[t]);
  const col = t => { const k = tops.indexOf(t); return k >= 0 ? COLORS[k] : '#B9BDC1'; };
  const legend = tops.map(t => `<span class="chip" role="button" tabindex="0" data-col="${col(t)}"><span class="dot" style="background:${col(t)}"></span>${esc(teamName(t))} <span class="mute">${(tc.get(t) % 1000) + (t === ft ? 1 : 0)}</span></span>`).join('') + '<span class="chip" role="button" tabindex="0" data-col="#B9BDC1"><span class="dot" style="background:#B9BDC1"></span>其他</span>';
  return { col, legend };
}
function draw() {
  if (mode === 's') return drawStudio();
  if (mode === 'w') return drawWork();
  const f = focus, E = ego(f);
  const T = teamScale(p => P[p][3], E.alters.map(a => a[0]), f);
  $('gnote').textContent = '越靠近中心，共同署名的作品越多；线越粗，作品越多。点圆点切换人物，点连线看共同作品。颜色是班底：';
  $('teams').innerHTML = E.alters.length ? T.legend : '<span class="mute small">这个时间范围内没有共同署名记录。</span>';
  render({ focal: f, alters: E.alters, links: E.links, color: p => T.col(P[p][3]), label: pname, aria: pfull,
    onNode: setFocus, onEdge: showShared,
    tip: d => `<b>${esc(pfull(d.id))}</b><br>${esc(roles(P[d.id][7]).slice(0, 4).join(' / '))}<br>${d.focal ? '' : `共同署名 ${d.n} 部，最近 ${d.last} 年<br>`}<span class="mute">${esc(teamName(P[d.id][3]))}</span>` });
  draw.E = E;
}

// ---------- company view ----------
let sw, primCache = {};
const sfull = s => S[s][2] ? `${S[s][2]}（${S[s][1]}）` : S[s][1];
function slink(s, txt) { return `<button class="lnk" data-s="${s}">${esc(txt ?? sname(s))}</button>`; }
const inRange = (j, ya, yb) => { const y = wyear(j); return y >= ya && y <= yb; };
// staff of a studio within a year range: Map person -> {n works, m role mask, last}
function studioStaff(s, ya, yb, rf) {
  const out = new Map();
  for (const j of sw[s]) {
    if (!inRange(j, ya, yb)) continue;
    const fl = W[j][6], y = wyear(j);
    for (let k = 0; k < fl.length; k += 2) {
      if (rf && !(fl[k + 1] & rf)) continue;
      let o = out.get(fl[k]); if (!o) out.set(fl[k], o = { n: 0, m: 0, last: 0 });
      o.n++; o.m |= fl[k + 1]; o.last = Math.max(o.last, y);
    }
  }
  return out;
}
// dominant team of a studio's staff (people with 2+ works there in range)
const steamCache = new Map();
function studioTeam(s, ya, yb) {
  const key = s + ':' + ya + ':' + yb; if (steamCache.has(key)) return steamCache.get(key);
  const c = new Map();
  for (const [p, o] of studioStaff(s, ya, yb, 0)) if (o.n >= 2 && P[p][3] >= 0) c.set(P[p][3], (c.get(P[p][3]) || 0) + o.n);
  const t = c.size ? [...c.entries()].sort((a, b) => b[1] - a[1])[0][0] : -1;
  steamCache.set(key, t); return t;
}
function sego(s) {
  const [ya, yb] = $('range').value.split('-').map(Number), rf = +$('rolef').value, N = +$('topn').value;
  const staff = studioStaff(s, ya, yb, rf);
  const cnt = new Map();
  for (const p of staff.keys()) {
    const seen = new Set();
    for (const [j, m] of pw[p]) {
      if (!inRange(j, ya, yb) || (rf && !(m & rf))) continue;
      for (const t of W[j][5]) {
        if (t === s || seen.has(t)) continue; seen.add(t);
        let o = cnt.get(t); if (!o) cnt.set(t, o = { n: 0, last: 0, staff: [] });
        o.n++; o.staff.push(p);
      }
    }
    for (const [j] of pw[p]) if (inRange(j, ya, yb)) for (const t of W[j][5]) { const o = cnt.get(t); if (o) o.last = Math.max(o.last, wyear(j)); }
  }
  const alters = [...cnt.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, N);
  const sets = new Map(alters.map(([t]) => [t, new Set(studioStaff(t, ya, yb, rf).keys())]));
  const links = alters.map(([t, o]) => ({ source: s, target: t, n: o.n, ego: true }));
  for (let a = 0; a < alters.length; a++) for (let b = a + 1; b < alters.length; b++) {
    const A = sets.get(alters[a][0]), B = sets.get(alters[b][0]); let n = 0;
    const [sm, lg] = A.size < B.size ? [A, B] : [B, A]; for (const x of sm) if (lg.has(x)) n++;
    if (n >= 5) links.push({ source: alters[a][0], target: alters[b][0], n, ego: false });
  }
  return { alters, links, cnt, staff, ya, yb };
}
function drawStudio() {
  const s = focus, E = sego(s);
  const tOf = t => studioTeam(t, E.ya, E.yb);
  const T = teamScale(tOf, E.alters.map(a => a[0]), s);
  $('gnote').textContent = '中心是所选公司，周围是和它共用制作人员最多的公司：越靠近中心、线越粗，共用的人越多。点圆点切换公司，点连线看共用的人员。颜色是该公司人员最主要所属的班底：';
  $('teams').innerHTML = E.alters.length ? T.legend : '<span class="mute small">这个时间范围内没有记录。</span>';
  render({ focal: s, alters: E.alters, links: E.links, color: t => T.col(tOf(t)), label: sname, aria: sfull,
    onNode: setStudio, onEdge: showSharedStaff,
    tip: d => `<b>${esc(sfull(d.id))}</b><br>${d.focal ? `${E.staff.size} 位制作人员（当前范围）` : `共用制作人员 ${d.n} 人`}<br><span class="mute">${esc(teamName(tOf(d.id)))}</span>` });
  draw.E = E;
}
function primary(ya, yb) {
  const key = ya + '-' + yb; if (primCache[key]) return primCache[key];
  const out = new Map();
  for (let p = 0; p < P.length; p++) {
    const c = new Map(); let n = 0;
    for (const [j] of pw[p]) { if (!inRange(j, ya, yb) || !W[j][5].length) continue; n++; for (const t of W[j][5]) c.set(t, (c.get(t) || 0) + 1); }
    if (!n) continue;
    const [t, k] = [...c.entries()].sort((a, b) => b[1] - a[1])[0];
    if (k >= 3 && k / n >= .5) out.set(p, t);
  }
  return primCache[key] = out;
}
// page-view tracking for person / company views (only active where GoatCounter is loaded, i.e. the GitHub site)
function track(kind, id, title) {
  try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: location.pathname + '#' + kind + '-' + id, title, event: false }); } catch (e) {}
}
function setStudio(s, push = true) {
  mode = 's'; focus = s; $('sameep').disabled = true; nav('s', s);
  if (push) { history.replaceState(null, '', '#s-' + S[s][0]); track('s', S[s][0], '公司：' + sname(s)); }
  draw(); renderStudio(s);
  if (push) reveal();
}
function renderStudio(s) {
  const E = draw.E, works = sw[s].slice().sort((a, b) => W[a][3] < W[b][3] ? 1 : -1);
  const years = works.map(wyear), y0 = Math.min(...years), y1 = Math.max(...years);
  const byYear = new Map(); for (const y of years) byYear.set(y, (byYear.get(y) || 0) + 1);
  const ys = []; for (let y = Math.max(2000, y0); y <= Math.min(2027, y1); y++) ys.push(y);
  const ymax = Math.max(1, ...byYear.values());
  const kfs = works.some(j => kf(j));
  let h = `<div><h2>${esc(sname(s))}</h2><div class="mute">${S[s][2] ? esc(S[s][1]) + ' · ' : ''}动画制作公司 · <a href="https://bgm.tv/person/${S[s][0]}" target="_blank" rel="noopener">Bangumi 页面</a></div></div>
  <div class="facts"><div><b>${works.length}</b><span>部作品（动画制作）</span></div><div><b>${y0}–${Math.min(y1, 2027)}</b><span>作品年份</span></div><div><b>${fmt(E.staff.size)}</b><span>参与人员（${E.ya}–${E.yb}）</span></div></div>
  <div class="sec"><h3>每年作品数</h3><div style="display:flex;align-items:flex-end;gap:2px;height:64px">${ys.map(y => `<div title="${y}：${byYear.get(y) || 0} 部" style="flex:1;min-width:3px;height:${(byYear.get(y) || 0) / ymax * 100}%;background:var(--sky);border-radius:2px 2px 0 0;opacity:${byYear.get(y) ? 1 : .15}"></div>`).join('')}</div><div class="mute small" style="display:flex;justify-content:space-between"><span>${ys[0]}</span><span>${ys[ys.length - 1]}</span></div></div>`;
  // core people by role, within range
  const R = [['导演', ['dir']], ['人物设定 / 总作监', ['cd', 'cad']], ['作画监督', ['ad']], ['分镜 / 演出', ['sb', 'ep']], ['原画', ['ka']]];
  const all = studioStaff(s, E.ya, E.yb, 0);
  h += `<div class="sec"><h3>核心人员（${E.ya}–${E.yb}，按在此公司的作品数）</h3>` + R.map(([lab, keys]) => {
    const mask = keys.reduce((a, k) => a | (1 << G.findIndex(g => g[0] === k)), 0);
    const c = studioStaff(s, E.ya, E.yb, mask);
    const top = [...c.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 6);
    return top.length ? `<div style="margin:6px 0"><span class="tag">${esc(lab)}</span> ${top.map(([p, o]) => `${plink(p)} <span class="mute small">${o.n}</span>`).join('、')}</div>` : '';
  }).join('') + `</div>`;
  // teams
  const tc = new Map(); for (const [p, o] of all) if (o.n >= 2 && P[p][3] >= 0) tc.set(P[p][3], (tc.get(P[p][3]) || 0) + 1);
  const tt = [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5); const tsum = [...tc.values()].reduce((a, b) => a + b, 0);
  if (tt.length) h += `<div class="sec"><h3>人员来自哪些班底</h3>${bars(tt.map(([t, n]) => [esc(teamName(t)), n, `${n} 人`]), tt[0][1])}</div>`;
  // flows
  const A = primary(2014, 2018), B = primary(2021, 2025);
  const out = new Map(), inn = new Map(); let stay = 0;
  for (const [p, a] of A) { const b = B.get(p); if (b === undefined) continue; if (a === s && b === s) stay++; else if (a === s) out.set(b, [...(out.get(b) || []), p]); else if (b === s) inn.set(a, [...(inn.get(a) || []), p]); }
  const nout = [...out.values()].reduce((a, l) => a + l.length, 0), ninn = [...inn.values()].reduce((a, l) => a + l.length, 0);
  const fl = m => [...m.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([t, l]) => `<div class="row"><div>${slink(t)}<div class="note" style="margin:0">${l.slice(0, 3).map(p => plink(p)).join('、')}${l.length > 3 ? ' 等' : ''}</div></div><span>${l.length} 人</span></div>`).join('');
  if (stay + nout + ninn) h += `<div class="sec"><h3>人员流动（2014–2018 → 2021–2025 的主要公司）</h3>
    <p class="small" style="margin:4px 0">前一时期以它为主、后一时期仍活跃的 ${stay + nout} 人中，${stay} 人留下${stay + nout ? `（${pct(stay / (stay + nout))}）` : ''}，${nout} 人转为以别家为主；另有 ${ninn} 人从别家转来。</p>
    ${nout ? `<p class="small" style="margin:10px 0 2px"><b>流出到</b></p>${fl(out)}` : ''}${ninn ? `<p class="small" style="margin:10px 0 2px"><b>从哪里流入</b></p>${fl(inn)}` : ''}</div>`;
  // partners
  if (E.alters.length) h += `<div class="sec"><h3>共用人员最多的公司（${E.ya}–${E.yb}）</h3>${E.alters.slice(0, 8).map(([t, o]) => `<div class="row"><div>${slink(t)}</div><button class="lnk small" data-sharedstaff="${t}">${o.n} 人</button></div>`).join('')}</div>`;
  h += `<div id="shared"></div>`;
  const up = works.filter(j => W[j][3] > TODAY).reverse(), recent = works.filter(j => W[j][3] <= TODAY).slice(0, 10);
  const li = j => `<li>${wlink(j)} <span class="mute">${W[j][3].slice(0, 7)} · ${esc(PLAT[W[j][4]] || '')}</span>${kf(j) ? ' ' + kbadge : ''}</li>`;
  if (up.length) h += `<div class="sec"><h3>已公布的未来作品</h3><ul class="wlist">${up.map(li).join('')}</ul></div>`;
  h += `<div class="sec"><h3>最近作品</h3><ul class="wlist">${recent.map(li).join('')}</ul></div>`;
  $('side').innerHTML = h;
}
function showSharedStaff(t) {
  const box = $('shared'); if (!box) return;
  if (t == null) { box.innerHTML = ''; return; }
  const E = draw.E, o = E.cnt.get(t); if (!o) return;
  const other = studioStaff(t, E.ya, E.yb, 0);
  const rows = o.staff.map(p => [p, E.staff.get(p)?.n || 0, other.get(p)?.n || 0]).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2]));
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${esc(sname(focus))} 与 ${slink(t)} 共用的人员（${E.ya}–${E.yb}，${rows.length} 人）</h3>
    <ul class="wlist">${rows.slice(0, 40).map(([p, a, b]) => `<li>${plink(p)} <span class="mute small">${esc(roles(P[p][7]).slice(0, 2).join('/'))} · 这边 ${a} 部，那边 ${b} 部</span></li>`).join('')}</ul>${rows.length > 40 ? `<p class="note">只列出作品最多的 40 人。</p>` : ''}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
let rT; new ResizeObserver(() => { clearTimeout(rT); rT = setTimeout(() => focus != null && draw(), 150); }).observe($('svg'));

// ---------- side panel ----------
function careerHeat(i) {
  const y0 = Math.max(2000, P[i][5]), y1 = Math.min(2027, P[i][6]);
  const rows = new Map();
  for (const [j, m] of pw[i]) G.forEach((g, b) => { if (m & (1 << b)) { const k = rows.get(b) || new Map(); k.set(wyear(j), (k.get(wyear(j)) || 0) + 1); rows.set(b, k); } });
  const ys = []; for (let y = y0; y <= y1; y++) ys.push(y);
  const order = [...rows.keys()].sort((a, b) => a - b);
  let html = `<div id="heat" style="grid-template-columns:6.5em repeat(${ys.length},minmax(9px,1fr));min-width:${110 + ys.length * 11}px">`;
  for (const b of order) {
    const k = rows.get(b); const tot = [...k.values()].reduce((a, c) => a + c, 0);
    html += `<div class="mute" title="${tot} 部">${esc(G[b][1])}</div>` + ys.map(y => { const n = k.get(y) || 0; return `<div class="c" title="${y} ${esc(G[b][1])} ${n} 部" style="background:${n ? `rgba(43,94,194,${Math.min(1, .22 + n * .18)})` : '#ECEEE9'}"></div>`; }).join('');
  }
  html += `<div></div><div class="mute" style="grid-column:span ${ys.length};display:flex;justify-content:space-between"><span>${y0}</span><span>${y1}</span></div></div>`;
  return html;
}

function renderSide(i) {
  const p = P[i], mine = pw[i], E = draw.E;
  const rc = new Map(); for (const [, m] of mine) G.forEach((g, b) => { if (m & (1 << b)) rc.set(b, (rc.get(b) || 0) + 1); });
  const rtop = [...rc.entries()].sort((a, b) => b[1] - a[1]);
  const sc = new Map(); for (const [j] of mine) for (const s of W[j][5]) sc.set(s, (sc.get(s) || 0) + 1);
  const stop = [...sc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const upcoming = mine.filter(([j]) => W[j][3] > TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? -1 : 1);
  const recent = mine.filter(([j]) => W[j][3] <= TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1).slice(0, 6);
  const watched = watch.includes(p[0]);
  const pr = PRED[i];
  const wl = (arr) => arr.map(([j, m]) => `<li>${wlink(j)} <span class="mute">${W[j][3].slice(0, 7)} · ${esc(PLAT[W[j][4]] || '')} · ${esc(roles(m).join('/'))}</span>${isAdded(j, i) ? ' ' + kbadge : ''}</li>`).join('');
  let h = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:start">
    <div><h2>${esc(pname(i))}</h2><div class="mute">${p[2] ? esc(p[1]) + ' · ' : ''}${p[0] < 0 ? `<a href="https://keyframe-staff-list.com/person/${-p[0]}" target="_blank" rel="noopener">KFSL 页面</a> · 仅见于 KFSL` : `<a href="https://bgm.tv/person/${p[0]}" target="_blank" rel="noopener">Bangumi 页面</a>`}</div></div>
    <button class="btn ${watched ? 'on' : ''}" data-w="${i}" aria-pressed="${watched}">${watched ? '已关注' : '关注'}</button></div>
  <div class="facts"><div><b>${p[4]}</b><span>部作品</span></div><div><b>${p[5]}–${Math.min(p[6], 2027)}</b><span>署名年份</span></div><div><b>${E ? E.cnt.size : 0}</b><span>合作者（当前时间范围）</span></div></div>
  <div>${rtop.slice(0, 6).map(([b, n]) => `<span class="tag">${esc(G[b][1])} ${n}</span>`).join('')}</div>
  <p class="small" style="margin:10px 0 0">所属班底：<b>${esc(teamName(p[3]))}</b>${p[3] < 0 ? '（近十年作品不足 3 部，未参与分群）' : ''}</p>
  <div class="sec"><h3>职业轨迹</h3><div class="tbl">${careerHeat(i)}</div></div>`;
  if (upcoming.length) h += `<div class="sec"><h3>已公布的未来作品</h3><ul class="wlist">${wl(upcoming)}</ul></div>`;
  h += `<div class="sec"><h3>最近作品</h3><ul class="wlist">${wl(recent)}</ul></div>`;
  if (stop.length) h += `<div class="sec"><h3>常合作的制作公司</h3>${stop.map(([s, n]) => `<div class="row"><div>${slink(s)}<div class="barbox"><div class="bar" style="width:${n / stop[0][1] * 100}%"></div></div></div><span>${n} 部</span></div>`).join('')}</div>`;
  if (E && E.alters.length) h += `<div class="sec"><h3>共同署名最多（${E.ya}–${E.yb}）</h3>${E.alters.slice(0, 8).map(([q, o]) => `<div class="row"><div>${plink(q)} <span class="mute small">${esc(roles(P[q][7]).slice(0, 2).join('/'))}</span></div><button class="lnk small" data-shared="${q}">${o.n} 部 · 最近 ${o.last}</button></div>`).join('')}</div>`;
  h += `<div id="shared"></div>`;
  h += predHTML(i, pr);
  $('side').innerHTML = h;
}

function predHTML(i, pr) {
  const ev = INS.meta.collab_eval, sev = INS.meta.studio_ev;
  let h = `<div class="sec"><h3>预测（未来两年）</h3>`;
  if (!pr || (!pr.c.length && !pr.s.length && !pr.g.length)) return h + `<p class="note">近几年作品太少，没有可靠的预测。</p></div>`;
  if (pr.c.length) h += `<p class="small" style="margin:4px 0">最可能再次共同署名的人</p>` + pr.c.map(([q, pb, n, last, r3]) => `<div class="row"><div>${plink(q)}<div class="barbox"><div class="bar" style="width:${pb * 100}%;background:var(--pink)"></div></div><span class="note">已共同 ${n} 部，最近 ${last} 年，近三年 ${r3} 部</span></div><b>${pct(pb)}</b></div>`).join('') +
    '';
  if (pr.s.length) h += `<p class="small" style="margin:12px 0 4px">下一部作品最可能来自的公司</p>` + pr.s.map(([s, v]) => `<div class="row"><div>${slink(s)}<div class="barbox"><div class="bar" style="width:${v * 100}%"></div></div></div><span>${pct(v)}</span></div>`).join('') +
    '';
  for (const [label, pb, nlo, nlo3, flo] of pr.g) {
    const e = INS.meta.prog_eval.find(x => x.label === label);
    h += `<div class="card" style="margin-top:10px;padding:12px"><b>${esc(label)}</b>：未来三年首次担任的概率约 <b style="color:var(--pink)">${pct(pb)}</b>
      <div class="note">基准率 ${pct(e.base)}</div></div>`;
  }
  return h + `</div>`;
}

function showShared(q) {
  const box = $('shared'); if (!box) return;
  if (q == null) { box.innerHTML = ''; return; }
  const E = draw.E, o = E.cnt.get(q); if (!o) return;
  const ws = [...o.w].sort((a, b) => W[a][3] < W[b][3] ? 1 : -1);
  const role = (p, j) => { const fl = W[j][6]; for (let k = 0; k < fl.length; k += 2) if (fl[k] === p) return roles(fl[k + 1]).join('/'); return ''; };
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>与 ${plink(q)} 的共同作品（${E.ya}–${E.yb}，${ws.length} 部）</h3><ul class="wlist">${ws.map(j => { const e = sameEps(j, focus, q); return `<li>${wlink(j)} <span class="mute">${W[j][3].slice(0, 4)} · ${esc(pname(focus))}：${esc(role(focus, j))}；${esc(pname(q))}：${esc(role(q, j))}</span>${(isAdded(j, focus) || isAdded(j, q)) ? ' ' + kbadge : ''}${e ? `<br><span class="small" style="color:var(--pink)">${e.length ? '同集：' + esc(e.slice(0, 12).join('、')) + (e.length > 12 ? ' 等' : '') : '按集数据中没有同一集'}</span>` : ''}</li>`; }).join('')}</ul><p class="note">"共同作品"指两人出现在同一条目的制作人员表里。ufotable 的作品有 KFSL 的逐集数据，会额外标出同在哪几集。</p></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- watchlist ----------
function renderWatch() {
  const ids = watch.filter(id => byBgm?.has(id));
  if (!P) return;
  if (!ids.length) { $('watch').innerHTML = `<div class="card"><h3>还没有关注任何人</h3><p class="small mute">搜索或在关系图上点一个人，再点右上角的"关注"。可以先试试：${[12606, 12621, 3557, 2061].filter(x => byBgm.has(x)).map(x => plink(byBgm.get(x))).join('、')}</p></div>`; return; }
  $('watch').innerHTML = ids.map(id => {
    const i = byBgm.get(id), mine = pw[i], pr = PRED[i];
    const up = mine.filter(([j]) => W[j][3] > TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? -1 : 1);
    const last = mine.filter(([j]) => W[j][3] <= TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1)[0];
    return `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><h3>${plink(i)}</h3><button class="lnk small" data-w="${i}">取消关注</button></div>
      <div class="small mute">${esc(roles(P[i][7]).slice(0, 3).join(' / '))} · ${P[i][4]} 部</div>
      ${last ? `<p class="small" style="margin:8px 0 0">最近：${wlink(last[0])} <span class="mute">${W[last[0]][3].slice(0, 7)} · ${esc(roles(last[1]).join('/'))}</span></p>` : ''}
      ${up.length ? `<p class="small" style="margin:6px 0 0"><span class="tag new">已公布</span>${up.map(([j, m]) => `${wlink(j)} <span class="mute">${W[j][3].slice(0, 7)} · ${esc(roles(m).join('/'))}</span>`).join('；')}</p>` : ''}
      ${pr && pr.c.length ? `<p class="small" style="margin:6px 0 0">最可能再合作：${pr.c.slice(0, 3).map(([q, pb]) => `${plink(q)} ${pct(pb)}`).join('，')}</p>` : ''}
      ${pr && pr.s.length ? `<p class="small" style="margin:6px 0 0">下一部最可能的公司：${slink(pr.s[0][0])} ${pct(pr.s[0][1])}</p>` : ''}
      ${pr && pr.g.length ? `<p class="small" style="margin:6px 0 0">${pr.g.map(([l, pb]) => `${esc(l)}：${pct(pb)}`).join('；')}</p>` : ''}</div>`;
  }).join('');
}

// ---------- structure ----------
function bars(rows, max) { return rows.map(([l, v, t]) => `<div class="row"><div>${l}<div class="barbox"><div class="bar" style="width:${v / max * 100}%"></div></div></div><span>${t}</span></div>`).join(''); }
function renderStructure() {
  const F = INS.flows, R = INS.retention;
  const a1 = R.find(r => r[0] === F[0][0]);
  $('flowTitle').textContent = a1 ? `${sname(F[0][0])} 的主要人员，${pct(a1[3])} 留了下来；${F[0][2].length} 人去了 ${sname(F[0][1])}` : '行业结构';
  $('flowLede').textContent = a1 ? `在 2014–2018 年以 ${sname(a1[0])} 为主要公司、且 2021–2025 年仍活跃的 ${a1[1] + a1[2]} 人中，${a1[1]} 人仍以它为主，${a1[2]} 人转为以别家为主，其中 ${F[0][2].length} 人去了 ${sname(F[0][1])}。这是全站最大的一股人员流动。下面同时列出其他公司的流向、留任率，以及把不同班底连在一起的人。` : '';
  $('flows').innerHTML = bars(F.slice(0, 10).map(([a, b, ps]) => [`${slink(a)} → ${slink(b)}<div class="note" style="margin:2px 0 0">${ps.slice(0, 3).map(i => plink(i)).join('、')}${ps.length > 3 ? ' 等' : ''}</div>`, ps.length, ps.length + ' 人']), F[0][2].length);
  $('ret').innerHTML = bars(R.slice(0, 12).map(([s, st, lf, r]) => [slink(s), r, `${pct(r)} <span class="mute small">(${st}/${st + lf})</span>`]), 1);
  $('bridges').innerHTML = INS.bridges.slice(0, 10).map(b => `<div class="row"><div>${plink(b.i)} <span class="mute small">${esc(roles(P[b.i][7]).slice(0, 2).join('/'))}</span><div class="note" style="margin:0">合作分布在 ${b.ncl} 个大群（第一层分群，各占 10% 以上）</div></div><b>${b.part.toFixed(2)}</b></div>`).join('');
  const snd = INS.bridges.slice(0, 10).filter(b => { const m = P[b.i][7], top = G.findIndex(g => g[0] === 'sound'), mu = G.findIndex(g => g[0] === 'music'); return (m & (1 << top)) || (m & (1 << mu)); }).length;
  $('bridgeNote').textContent = `前 10 名里有 ${snd} 位做过音响监督或音乐。这类职位通常按项目接活、不固定在某家动画公司，合作对象因此横跨各个群（这是解读，不是数据本身能证明的）。`;
  $('hubs').innerHTML = bars(INS.hubs.slice(0, 10).map(x => [`${plink(x.i)} <span class="mute small">${esc(roles(P[x.i][7]).slice(0, 2).join('/'))}</span>`, x.deg, fmt(x.deg) + ' 人']), INS.hubs[0].deg);
}

function renderStudios() {
  const ya = 2017, yb = 2026, A = primary(2014, 2018), B = primary(2021, 2025);
  const rows = [];
  for (let s = 0; s < S.length; s++) {
    const n = sw[s].filter(j => inRange(j, ya, yb)).length; if (n < 8) continue;
    let stay = 0, left = 0; for (const [p, a] of A) if (a === s && B.has(p)) (B.get(p) === s ? stay++ : left++);
    const staff = studioStaff(s, ya, yb, 0).size; if (staff < 150) continue;
    rows.push({ s, n, staff, ret: stay + left >= 10 ? stay / (stay + left) : null, team: studioTeam(s, ya, yb) });
  }
  rows.sort((a, b) => b.n - a.n);
  $('studioLede').textContent = `2017–2026 年有 ${rows.length} 家公司以"动画制作"署名至少 8 部作品、且记录中的参与人员不少于 150 人。下面按作品数列出前 40 家，点公司名进入公司视角：看它和哪些公司共用人员、核心人员是谁、人员从哪来到哪去。`;
  const max = rows[0].n;
  $('studioList').innerHTML = `<table class="stack" style="width:100%;border-collapse:collapse"><thead><tr><th>公司</th><th>作品</th><th>参与人员</th><th>留任率</th><th>主要班底</th></tr></thead><tbody>${rows.slice(0, 40).map((r, k) => `<tr${k >= 12 ? ' class="more"' : ''}><td>${slink(r.s)}<div class="barbox" style="max-width:220px"><div class="bar" style="width:${r.n / max * 100}%"></div></div></td><td>${r.n}</td><td>${fmt(r.staff)}</td><td>${r.ret == null ? '<span class="mute">—</span>' : pct(r.ret)}</td><td class="small">${esc(teamName(r.team))}</td></tr>`).join('')}</tbody></table>`;
}
function renderTeams() {
  const C = INS.comms;
  $('teamLede').textContent = `用 2017–2026 年的共同署名做社区发现（Leiden 算法，模块度 ${INS.meta.Q}），把近十年至少 3 部作品的人分成班底，过大的群再细分一层。共 ${C.length} 个十人以上的班底，下面按人数列出前 24 个。班底名取主要公司和核心成员，只是方便称呼。`;
  $('teamList').innerHTML = C.slice(0, 24).map((c, k) => `<div class="card${k >= 9 ? ' more' : ''}"><h3>${esc(teamName(c.id))}</h3>
    <div class="small mute">${fmt(c.size)} 人 · 近十年 ${fmt(c.credits)} 条署名</div>
    <p class="small" style="margin:8px 0 4px">核心成员：${c.top.slice(0, 6).map(i => plink(i)).join('、')}</p>
    <p class="small" style="margin:4px 0">公司：${c.studios.slice(0, 3).map(([s, n, sh]) => `${slink(s)} ${pct(sh)}`).join('，')}</p>
    <p class="small" style="margin:4px 0">代表作：${c.works.slice(0, 3).map(([sid]) => { const j = W.findIndex(w => w[0] === sid); return j >= 0 ? wlink(j) : ''; }).join('、')}</p></div>`).join('');
}

function renderEvals() {
  const ev = INS.meta.collab_eval, sev = INS.meta.studio_ev;
  const cal = ev.calib.map(([lo, hi, n, pm, ym]) => `<div class="row"><div>模型说 ${pct(lo)}–${pct(Math.min(hi, 1))}<div class="barbox"><div class="bar" style="width:${pm * 100}%;background:var(--sky)"></div></div><div class="barbox"><div class="bar" style="width:${ym * 100}%;background:var(--pink)"></div></div></div><span class="small">${pct(pm)} / <b>${pct(ym)}</b></span></div>`).join('');
  $('evals').innerHTML = `
  <div class="card"><h3>再次共同署名</h3><div class="big">${ev.auc.toFixed(2)}</div><div class="small mute">AUC（0.5 为随机，1 为完美）</div></div>
  <div class="card"><h3>概率校准</h3><p class="note" style="margin-top:0">蓝 = 预测，粉 = 实际</p>${cal}</div>
  <div class="card"><h3>下一部作品的公司</h3><div class="big">${pct(sev.top1)}</div><div class="small mute">排第一的公司命中率（前三名 ${pct(sev.top3)}）</div></div>
  ${INS.meta.prog_eval.map(e => `<div class="card"><h3>${esc(e.label)}</h3><div class="big">${pct(e.base)}</div><div class="small mute">三年内晋升的基准率</div></div>`).join('')}
  <div class="card" style="grid-column:1/-1"><h3>未上映作品的人员预测</h3>
    <div class="tbl"><table><thead><tr><th>职位</th><th>测试作品</th><th>概率最高者命中</th><th>实际担任者落在前三名的比例</th><th>模型给 ≥80% 时实际命中</th><th>只知道公司时 ≥80% 命中</th></tr></thead><tbody>${Object.entries(W2.ev).map(([key, e]) => { const hi = e.calib.find(c => c[0] >= .8), h0 = W2.ev0?.[key]?.calib.find(c => c[0] >= .8); return `<tr><td>${esc(e.label)}</td><td>${e.works}</td><td>${pct(e.top1)}</td><td>${pct(e.rec3)}</td><td>${hi && hi[2] >= 10 ? `${pct(hi[4])} <span class="mute small">(${hi[2]})</span>` : '<span class="mute">样本太少</span>'}</td><td>${h0 && h0[2] >= 10 ? `${pct(h0[4])} <span class="mute small">(${h0[2]})</span>` : '<span class="mute">样本太少</span>'}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}

function renderAbout() {
  const m = INS.meta;
  $('about').innerHTML = `数据：<a href="https://github.com/bangumi/Archive" target="_blank" rel="noopener">Bangumi</a>（${esc(m.dump)}）· ufotable 部分补充自 <a href="https://keyframe-staff-list.com/" target="_blank" rel="noopener">KeyFrame Staff List</a>（${esc([...new Set(m.kfsl.authors.flatMap(a => a.split(/,\s*/)))].filter(a => a && a !== 'Unknown').slice(0, 4).join('、'))} 等整理）`;
}

// ---------- work view ----------
const MAIN = ['dir', 'adir', 'comp', 'script', 'cd', 'cad', 'music', 'art', 'color', 'photo', 'sound', 'cg', 'edit'];
const MANY = ['sb', 'ep', 'ad', 'lo', 'ka', 'ka2'];
const gbit = k => 1 << G.findIndex(g => g[0] === k);
const glabel = k => (G.find(g => g[0] === k) || [k, k])[1];
const isUp = j => W[j][3] > TODAY;
function workStaff(j, rf) { const fl = W[j][6], out = new Map(); for (let k = 0; k < fl.length; k += 2) if (!rf || fl[k + 1] & rf) out.set(fl[k], fl[k + 1]); return out; }
function workTeam(j) {
  const c = new Map(); for (const [p] of workStaff(j, 0)) { const t = P[p][3]; if (t >= 0) c.set(t, (c.get(t) || 0) + 1); }
  return c.size ? [...c.entries()].sort((a, b) => b[1] - a[1])[0][0] : -1;
}
function wego(j) {
  const [ya, yb] = $('range').value.split('-').map(Number), rf = +$('rolef').value, N = +$('topn').value;
  const staff = workStaff(j, rf), cnt = new Map();
  for (const p of staff.keys()) for (const [k, m] of pw[p]) {
    if (k === j || (rf && !(m & rf))) continue;
    const y = wyear(k); if (y < ya || y > yb) continue;
    let o = cnt.get(k); if (!o) cnt.set(k, o = { n: 0, last: y, staff: [] });
    o.n++; o.staff.push(p);
  }
  const alters = [...cnt.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, N);
  const sets = new Map(alters.map(([k]) => [k, new Set(workStaff(k, rf).keys())]));
  const links = alters.map(([k, o]) => ({ source: j, target: k, n: o.n, ego: true }));
  for (let a = 0; a < alters.length; a++) for (let b = a + 1; b < alters.length; b++) {
    const A = sets.get(alters[a][0]), B = sets.get(alters[b][0]); let n = 0;
    const [sm, lg] = A.size < B.size ? [A, B] : [B, A]; for (const x of sm) if (lg.has(x)) n++;
    if (n >= 5) links.push({ source: alters[a][0], target: alters[b][0], n, ego: false });
  }
  return { alters, links, cnt, staff, ya, yb };
}
function drawWork() {
  const j = focus, E = wego(j);
  const T = teamScale(workTeam, E.alters.map(a => a[0]), j);
  $('gnote').textContent = '中心是所选作品，周围是和它共用制作人员最多的作品：越靠近中心、线越粗，共用的人越多（同系列的前作续作通常最近）。点圆点切换作品，点连线看共用的人员。颜色是该作品人员最主要所属的班底：';
  $('teams').innerHTML = E.alters.length ? T.legend : `<span class="mute small">${isUp(j) ? '这部作品尚未上映，已公布的人员较少，还没有足够的共同署名。' : '这个时间范围内没有共用人员的作品。'}</span>`;
  render({ focal: j, alters: E.alters, links: E.links, color: k => T.col(workTeam(k)), label: k => wname(k).slice(0, 14), aria: wname,
    onNode: setWork, onEdge: showSharedWork,
    tip: d => `<b>${esc(wname(d.id))}</b><br>${W[d.id][3].slice(0, 7)} · ${esc(PLAT[W[d.id][4]] || '')}${W[d.id][5].length ? ' · ' + esc(sname(W[d.id][5][0])) : ''}<br>${d.focal ? `${E.staff.size} 位制作人员` : `共用制作人员 ${d.n} 人`}` });
  draw.E = E;
}
function setWork(j, push = true) {
  mode = 'w'; focus = j; $('sameep').disabled = true; nav('w', j);
  if (push) { history.replaceState(null, '', '#w-' + W[j][0]); track('w', W[j][0], '作品：' + wname(j)); }
  draw(); renderWork(j);
  if (push) reveal();
}
function renderWork(j) {
  const w = W[j], E = draw.E, staff = workStaff(j, 0), up = isUp(j), k = kf(j);
  const rel = W2.rel[j], pred = W2.up[j];
  const names = (key, max) => { const b = gbit(key), l = [...staff.entries()].filter(([, m]) => m & b).map(([p]) => p); return [l, l.slice(0, max).map(p => plink(p)).join('、') + (l.length > max ? ` 等 ${l.length} 人` : '')]; };
  let h = `<div><h2>${esc(wname(j))}</h2><div class="mute">${w[2] ? esc(w[1]) + ' · ' : ''}${[w[3], esc(PLAT[w[4]] || ''), w[5].map(t => slink(t)).join(' / '), wext(j)].filter(Boolean).join(' · ')}</div>
    <div style="margin-top:6px">${up ? '<span class="tag new">尚未上映</span>' : ''}${k ? kbadge : ''}</div></div>
  <div class="facts"><div><b>${staff.size}</b><span>位制作人员（收录职位）</span></div><div><b>${names('ka', 0)[0].length}</b><span>位原画</span></div><div><b>${k ? k.e.filter(e => e[0] !== 'Overview').length : '—'}</b><span>${k ? '个分集/段落（KFSL）' : '分集数据'}</span></div></div>`;
  const mainRows = MAIN.map(key => { const [l, t] = names(key, 6); return l.length ? `<div style="margin:5px 0"><span class="tag">${esc(glabel(key))}</span> ${t}</div>` : ''; }).join('');
  h += `<div class="sec"><h3>主要制作人员</h3>${mainRows || '<p class="note">还没有公布主要制作人员。</p>'}</div>`;
  const manyRows = MANY.map(key => { const [l, t] = names(key, 40); return l.length ? `<details style="margin:4px 0"><summary class="small" style="cursor:pointer;min-height:32px"><span class="tag">${esc(glabel(key))}</span>${l.length} 人</summary><div class="small" style="padding:4px 0 8px">${t}</div></details>` : ''; }).join('');
  if (manyRows) h += `<div class="sec"><h3>作画、分镜等多人职位</h3>${manyRows}</div>`;
  if (rel && (rel[0].length || rel[1].length || rel[2].length)) {
    const chip = l => l.slice().sort((a, b) => W[a][3] < W[b][3] ? -1 : 1).map(x => `<div class="row"><div>${wlink(x)}</div><span class="mute small">${W[x][3].slice(0, 4)}</span></div>`).join('');
    h += `<div class="sec"><h3>系列关系</h3>${rel[0].length ? `<p class="small" style="margin:4px 0"><b>前作</b></p>${chip(rel[0])}` : ''}${rel[1].length ? `<p class="small" style="margin:8px 0 4px"><b>续作</b></p>${chip(rel[1])}` : ''}${rel[2].length ? `<p class="small" style="margin:8px 0 4px"><b>番外、总集篇等</b></p>${chip(rel[2])}` : ''}</div>`;
  }
  if (up) {
    h += `<div class="sec"><h3>人员预测（尚未公布的职位）</h3>`;
    const roles = pred ? Object.entries(pred.p) : [];
    if (roles.length && pred.so) h += `<p class="note" style="margin-top:0">仅依据制作公司${roles.every(([, l]) => l[0][1] < .3) ? '，可靠性低' : ''}。</p>`;
    if (!roles.length) h += `<p class="note">信息不足，暂无预测。</p>`;
    else {
      h += roles.sort((a, b) => MAIN.indexOf(a[0]) - MAIN.indexOf(b[0])).map(([key, l]) => {
        const ev = l[0][1] >= .5 && (pred.so ? W2.ev0 : W2.ev)[key]; const hi = ev && ev.calib.find(c => c[0] >= .8);
        return `<div class="card" style="padding:10px 12px;margin:8px 0"><b>${esc(glabel(key))}</b>${l.map(([p, pb, inpq, dc, sc]) => `<div class="row"><div>${plink(p)}<div class="barbox"><div class="bar" style="width:${pb * 100}%;background:var(--pink)"></div></div><span class="note">${[inpq ? '前作同职' : '', dc ? `导演合作 ${dc}` : '', sc ? `该社 ${sc} 部` : ''].filter(Boolean).join(' · ')}</span></div><b>${pct(pb)}</b></div>`).join('')}
          ${ev ? `<p class="note" style="margin:4px 0 0">${hi ? `回测：≥80% 时命中 ${pct(hi[4])}` : `回测：首选命中 ${pct(ev.top1)}`}</p>` : ''}</div>`;
      }).join('');
    }
    h += `</div>`;
  }
  const tc = new Map(); for (const [p] of staff) { const t = P[p][3]; if (t >= 0) tc.set(t, (tc.get(t) || 0) + 1); }
  const tt = [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (tt.length) h += `<div class="sec"><h3>人员来自哪些班底</h3>${bars(tt.map(([t, n]) => [esc(teamName(t)), n, `${n} 人`]), tt[0][1])}</div>`;
  if (k && k.e.length > 1) {
    const rowsE = k.e.filter(e => e[0] !== 'Overview').map(([name, , fl]) => {
      const pick = key => { const b = gbit(key), o = []; for (let i = 0; i < fl.length; i += 2) if (fl[i + 1] & b) o.push(fl[i]); return o; };
      const cell = l => l.slice(0, 4).map(p => plink(p)).join('、') + (l.length > 4 ? ` 等${l.length}人` : '');
      return `<tr><td>${esc(name)}</td><td>${cell(pick('sb'))}</td><td>${cell(pick('ep'))}</td><td>${cell(pick('ad'))}</td></tr>`;
    }).join('');
    h += `<div class="sec"><details><summary style="cursor:pointer;min-height:36px"><b>逐集人员表</b> <span class="mute small">来自 KeyFrame Staff List</span></summary>
      <div class="tbl"><table class="small" style="margin-top:6px"><thead><tr><th style="text-align:start">集</th><th style="text-align:start">分镜</th><th style="text-align:start">演出</th><th style="text-align:start">作画监督</th></tr></thead><tbody>${rowsE}</tbody></table></div></details></div>`;
  }
  if (E.alters.length) h += `<div class="sec"><h3>共用人员最多的作品</h3>${E.alters.slice(0, 8).map(([x, o]) => `<div class="row"><div>${wlink(x)} <span class="mute small">${W[x][3].slice(0, 4)}</span></div><button class="lnk small" data-sharedwork="${x}">${o.n} 人</button></div>`).join('')}</div>`;
  h += `<div id="shared"></div>`;
  $('side').innerHTML = h;
}
function showSharedWork(x) {
  const box = $('shared'); if (!box) return;
  if (x == null) { box.innerHTML = ''; return; }
  const a = workStaff(focus, 0), b = workStaff(x, 0);
  const rows = [...a.keys()].filter(p => b.has(p)).sort((p, q) => P[q][4] - P[p][4]);
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${esc(wname(focus))} 与 ${wlink(x)} 共用的人员（${rows.length} 人）</h3>
    <ul class="wlist">${rows.slice(0, 60).map(p => `<li>${plink(p)} <span class="mute small">这边：${esc(roles(a.get(p)).join('/'))}；那边：${esc(roles(b.get(p)).join('/'))}</span></li>`).join('')}</ul>${rows.length > 60 ? '<p class="note">只列出作品最多的 60 人。</p>' : ''}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function renderUpcoming() {
  const all = W.map((w, j) => j).filter(j => isUp(j)), ups = all.filter(j => W[j][3] !== '未定档').sort((a, b) => W[a][3] < W[b][3] ? -1 : 1), tbd = all.filter(j => W[j][3] === '未定档');
  const withP = ups.filter(j => W2.up[j] && Object.keys(W2.up[j].p).length).length;
  $('upLede').textContent = `Bangumi 上已公布、上映日期在今天之后的作品共 ${ups.length} 部，其中 ${withP} 部已有足够信息（至少导演和制作公司）给出人员预测。点作品名可看完整的已公布人员、系列关系和每个职位的预测依据。`;
  const top = (j, key) => { const p = W2.up[j]?.p[key]; return p && p.length && p[0][1] >= .3 ? `${plink(p[0][0])} <span class="mute small">${pct(p[0][1])}</span>` : ''; };
  const ann = (j, key) => { const st = workStaff(j, gbit(key)); return [...st.keys()].slice(0, 2).map(p => plink(p)).join('、'); };
  const cell = (j, key) => ann(j, key) || (top(j, key) ? `<span class="tag new" style="margin-right:4px">预测</span>${top(j, key)}` : '<span class="mute">—</span>');
  const tbl = (L, id) => `<table><thead><tr><th>上映</th><th>作品</th><th>制作公司</th><th>导演</th><th>系列构成</th><th>人物设定</th><th>音乐</th></tr></thead><tbody>${L.slice(0, 60).map((j, k) => `<tr${k >= 12 ? ' class="more"' : ''}><td class="small">${W[j][3]}</td><td>${wlink(j)}</td><td class="small">${W[j][5].map(t => slink(t)).join(' / ') || '<span class="mute">未公布</span>'}</td><td class="small">${ann(j, 'dir') || '<span class="mute">未公布</span>'}</td><td class="small">${cell(j, 'comp')}</td><td class="small">${cell(j, 'cd')}</td><td class="small">${cell(j, 'music')}</td></tr>`).join('')}</tbody></table>`;
  $('upList').innerHTML = tbl(ups);
  $('tbdList').innerHTML = tbl(tbd);
}

// ---------- load ----------
(async () => {
  let got = 0; const total = 12.4e6;
  const tick = n => { got += n; $('load').textContent = `正在载入数据… ${(got / 1e6).toFixed(1)} / 约 ${(total / 1e6).toFixed(0)} MB`; };
  try {
    [INS, S, P, W, PRED, W2] = await Promise.all(['insights.json', 'studios.json', 'people.json', 'works.json', 'pred.json', 'works2.json'].map(u => getJSON(u, tick)));
    $('load').textContent = `数据截至 ${INS.meta.dump.replace('dump-', '')}（Bangumi 官方导出）`;
    for (const r of W2.tbd || []) { r[3] = '未定档'; W.push(r); }
    init();
  } catch (e) { $('load').textContent = '数据载入失败：' + e.message; console.error(e); }
})();
}
