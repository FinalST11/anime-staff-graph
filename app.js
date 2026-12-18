{
const TODAY = '2026-12-18';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n.toLocaleString('zh-CN');
const pct = x => Math.round(x * 100) + '%';
const PLAT = {1:'TV',2:'OVA',3:'剧场版',5:'WEB'};
const COLORS = ['#ff5c8a','#8fd3ff','#ffd166','#7ae582','#c792ea','#ff9f43','#4dd0e1','#f78fb3','#a3e635','#f472b6'];

let W, P, S, PRED, INS, G, pw, byBgm, sByBgm, teamInfo = {};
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
const wlink = j => `<a href="https://bgm.tv/subject/${W[j][0]}" target="_blank" rel="noopener">${esc(wname(j))}</a>`;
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
  sw = S.map(() => []); W.forEach((w, j) => { for (const t of w[5]) sw[t].push(j); });
  sByBgm = new Map(S.map((x, i) => [x[0], i]));
  for (const c of INS.comms) {
    const st = c.studios.slice(0, 2).map(x => sname(x[0])).join(' / ');
    teamInfo[c.id] = { label: `${st || '无公司信息'} · ${pname(c.top[0])}等`, c };
  }
  const rf = $('rolef');
  rf.innerHTML += G.map((g, b) => `<option value="${1 << b}">${esc(g[1])}</option>`).join('');
  const m = INS.meta;
  $('lede').textContent = `把 Bangumi 上 2000–2027 年 ${fmt(m.nworks)} 部动画（TV、WEB、OVA、剧场版）的制作人员表连成一张网：${fmt(m.nstaff)} 名制作人员、${fmt(m.ncredits)} 条署名。看谁和谁经常同署名，属于哪个班底，在哪些公司之间流动，以及接下来可能和谁再次合作。搜索框也能搜公司，进入公司视角，看它和哪些公司共用人员、人员从哪来到哪去。ufotable 的作品另外用 KeyFrame Staff List 的逐集数据做了补充。`;
  renderStructure(); renderStudios(); renderTeams(); renderEvals(); renderAbout(); renderWatch();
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
  box.innerHTML = sh.slice(0, 4).map(i => `<button data-s="${i}" role="option"><span>${esc(sfull(i))} <span class="tag new">公司</span></span><span class="mute small">${sw[i].length} 部作品</span></button>`).join('') +
    hits.slice(0, 12 - Math.min(4, sh.length)).map(i => `<button data-p="${i}" role="option"><span>${esc(pfull(i))}</span><span class="mute small">${P[i][4]} 部 · ${esc(roles(P[i][7]).slice(0, 2).join('/'))}</span></button>`).join('') || '<div class="mute small" style="padding:12px">没有找到</div>';
  box.style.display = 'block';
});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('sug').querySelector('button'); if (b) b.click(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (b) { e.preventDefault(); setFocus(+b.dataset.p); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const w = e.target.closest('[data-w]');
  if (w) { toggleWatch(+w.dataset.w); return; }
  const sb = e.target.closest('[data-s]');
  if (sb) { e.preventDefault(); setStudio(+sb.dataset.s); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const ss = e.target.closest('[data-sharedstaff]');
  if (ss) { showSharedStaff(+ss.dataset.sharedstaff); return; }
  const sh = e.target.closest('[data-shared]');
  if (sh) { showShared(+sh.dataset.shared); return; }
  if (!e.target.closest('#search')) $('sug').style.display = 'none';
});
for (const id of ['range', 'rolef', 'topn', 'sameep']) $(id).addEventListener('change', () => { if (focus != null) { draw(); mode === 's' ? renderStudio(focus) : renderSide(focus); } });
function route() {
  const h = location.hash.match(/^#([ps])-(-?\d+)$/); if (!h) return false;
  if (h[1] === 'p' && byBgm.has(+h[2])) { const i = byBgm.get(+h[2]); if (mode !== 'p' || i !== focus) setFocus(i, false); return true; }
  if (h[1] === 's' && sByBgm.has(+h[2])) { const i = sByBgm.get(+h[2]); if (mode !== 's' || i !== focus) setStudio(i, false); return true; }
  return false;
}
addEventListener('hashchange', route);

function setFocus(i, push = true) {
  focus = i; mode = 'p'; $('sameep').disabled = false;
  if (push) { history.replaceState(null, '', '#p-' + P[i][0]); track('p', P[i][0], '人物：' + pname(i)); }
  draw(); renderSide(i);
  if (push && innerWidth < 900) $('gbox').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  const gl = svg.append('g'), gn = svg.append('g'), gt = svg.append('g');
  const ls = gl.selectAll('line').data(links).join('line')
    .attr('stroke', d => d.ego ? '#8fd3ff' : '#3a6690').attr('stroke-opacity', d => d.ego ? .55 : .35)
    .attr('stroke-width', d => d.ego ? 1 + 4 * d.n / maxN : 1).style('cursor', d => d.ego ? 'pointer' : 'default')
    .on('click', (e, d) => d.ego && sp.onEdge(typeof d.target === 'object' ? d.target.id : d.target));
  const ns = gn.selectAll('circle').data(nodes).join('circle')
    .attr('r', r).attr('fill', d => sp.color(d.id)).attr('stroke', d => d.focal ? '#fff' : '#071d33').attr('stroke-width', d => d.focal ? 3 : 1.5)
    .style('cursor', 'pointer').attr('tabindex', 0).attr('role', 'button').attr('aria-label', d => sp.aria(d.id))
    .on('click', (e, d) => d.focal ? sp.onEdge(null) : sp.onNode(d.id))
    .on('keydown', (e, d) => { if (e.key === 'Enter' && !d.focal) sp.onNode(d.id); })
    .on('mousemove', (e, d) => { const t = $('tip'); t.style.display = 'block'; t.style.left = Math.min(e.clientX + 14, innerWidth - 290) + 'px'; t.style.top = e.clientY + 14 + 'px'; t.innerHTML = sp.tip(d); })
    .on('mouseleave', () => $('tip').style.display = 'none')
    .call(d3.drag().on('start', (e, d) => { if (!e.active) sim.alphaTarget(.2).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { const [px, py] = d3.pointer(e.sourceEvent, el); d.fx = cx + (px - cx) / kx; d.fy = cy + (py - cy) / ky; })
      .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); if (!d.focal) { d.fx = null; d.fy = null; } }));
  const labeled = new Set([sp.focal, ...sp.alters.slice(0, w < 600 ? 12 : 24).map(a => a[0])]);
  const ts = gt.selectAll('text').data(nodes.filter(d => labeled.has(d.id))).join('text')
    .text(d => sp.label(d.id)).attr('text-anchor', 'middle').attr('dy', d => -r(d) - 4).style('font-weight', d => d.focal ? 700 : 400);
  sim = d3.forceSimulation(nodes).alphaDecay(.045)
    .force('link', d3.forceLink(links).id(d => d.id).distance(60).strength(d => d.ego ? 0 : .03))
    .force('charge', d3.forceManyBody().strength(-220))
    .force('collide', d3.forceCollide(d => r(d) + 8))
    .force('radial', d3.forceRadial(d => d.focal ? 0 : (0.28 + 0.72 * d.rank / Math.max(1, nodes.length - 2)) * R, cx, cy).strength(.9))
    .on('tick', () => {
      for (const d of nodes) { d.x = Math.max(cx - (cx - 20) / kx, Math.min(cx + (cx - 20) / kx, d.x)); d.y = Math.max(cy - (cy - 24) / ky, Math.min(cy + (cy - 12) / ky, d.y)); }
      ls.attr('x1', d => X(d.source)).attr('y1', d => Y(d.source)).attr('x2', d => X(d.target)).attr('y2', d => Y(d.target));
      ns.attr('cx', X).attr('cy', Y); ts.attr('x', X).attr('y', Y);
    });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sim.stop(); for (let k = 0; k < 300; k++) sim.tick(); sim.on('tick')(); }
}
// team colour scale: the most frequent teams among the given ids get colours
function teamScale(teamOf, ids, focalId) {
  const tc = new Map();
  for (const id of ids) { const t = teamOf(id); if (t >= 0) tc.set(t, (tc.get(t) || 0) + 1); }
  const ft = teamOf(focalId); if (ft >= 0) tc.set(ft, (tc.get(ft) || 0) + 1000);
  const tops = [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, COLORS.length).map(x => x[0]).filter(t => teamInfo[t]);
  const col = t => { const k = tops.indexOf(t); return k >= 0 ? COLORS[k] : '#5b7a99'; };
  const legend = tops.map(t => `<span class="chip"><span class="dot" style="background:${col(t)}"></span>${esc(teamName(t))} <span class="mute">${(tc.get(t) % 1000) + (t === ft ? 1 : 0)}</span></span>`).join('') + '<span class="chip"><span class="dot" style="background:#5b7a99"></span>其他</span>';
  return { col, legend };
}
function draw() {
  if (mode === 's') return drawStudio();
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
  mode = 's'; focus = s; $('sameep').disabled = true;
  if (push) { history.replaceState(null, '', '#s-' + S[s][0]); track('s', S[s][0], '公司：' + sname(s)); }
  draw(); renderStudio(s);
  if (push && innerWidth < 900) $('gbox').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  if (tt.length) h += `<div class="sec"><h3>人员来自哪些班底</h3>${bars(tt.map(([t, n]) => [esc(teamName(t)), n, `${n} 人`]), tt[0][1])}<p class="note">在此公司有 2 部以上作品的 ${tsum} 人中。</p></div>`;
  // flows
  const A = primary(2014, 2018), B = primary(2021, 2025);
  const out = new Map(), inn = new Map(); let stay = 0;
  for (const [p, a] of A) { const b = B.get(p); if (b === undefined) continue; if (a === s && b === s) stay++; else if (a === s) out.set(b, [...(out.get(b) || []), p]); else if (b === s) inn.set(a, [...(inn.get(a) || []), p]); }
  const nout = [...out.values()].reduce((a, l) => a + l.length, 0), ninn = [...inn.values()].reduce((a, l) => a + l.length, 0);
  const fl = m => [...m.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([t, l]) => `<div class="row"><div>${slink(t)}<div class="note" style="margin:0">${l.slice(0, 3).map(p => plink(p)).join('、')}${l.length > 3 ? ' 等' : ''}</div></div><span>${l.length} 人</span></div>`).join('');
  if (stay + nout + ninn) h += `<div class="sec"><h3>人员流动（2014–2018 → 2021–2025 的主要公司）</h3>
    <p class="small" style="margin:4px 0">前一时期以它为主、后一时期仍活跃的 ${stay + nout} 人中，${stay} 人留下${stay + nout ? `（${pct(stay / (stay + nout))}）` : ''}，${nout} 人转为以别家为主；另有 ${ninn} 人从别家转来。</p>
    ${nout ? `<p class="small" style="margin:10px 0 2px"><b>流出到</b></p>${fl(out)}` : ''}${ninn ? `<p class="small" style="margin:10px 0 2px"><b>从哪里流入</b></p>${fl(inn)}` : ''}
    <p class="note">主要公司：该时期至少 3 部、且过半作品出自同一公司。改名、分社也会显示为流动。</p></div>`;
  // partners
  if (E.alters.length) h += `<div class="sec"><h3>共用人员最多的公司（${E.ya}–${E.yb}）</h3>${E.alters.slice(0, 8).map(([t, o]) => `<div class="row"><div>${slink(t)}</div><button class="lnk small" data-sharedstaff="${t}">${o.n} 人</button></div>`).join('')}<p class="note">点人数可看是哪些人；也可以点图里的连线。</p></div>`;
  h += `<div id="shared"></div>`;
  const up = works.filter(j => W[j][3] > TODAY).reverse(), recent = works.filter(j => W[j][3] <= TODAY).slice(0, 10);
  const li = j => `<li>${wlink(j)} <span class="mute">${W[j][3].slice(0, 7)} · ${esc(PLAT[W[j][4]] || '')}</span>${kf(j) ? ' ' + kbadge : ''}</li>`;
  if (up.length) h += `<div class="sec"><h3>已公布的未来作品</h3><ul class="wlist">${up.map(li).join('')}</ul></div>`;
  h += `<div class="sec"><h3>最近作品</h3><ul class="wlist">${recent.map(li).join('')}</ul>${kfs ? '<p class="note">带 KFSL 标记的作品合并了 KeyFrame Staff List 的逐集数据。</p>' : ''}</div>`;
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
    html += `<div class="mute" title="${tot} 部">${esc(G[b][1])}</div>` + ys.map(y => { const n = k.get(y) || 0; return `<div class="c" title="${y} ${esc(G[b][1])} ${n} 部" style="background:${n ? `rgba(143,211,255,${Math.min(1, .25 + n * .18)})` : '#0a2540'}"></div>`; }).join('');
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
  <div class="sec"><h3>职业轨迹</h3><div class="scroll">${careerHeat(i)}</div><p class="note">每格是一年里以该职位署名的作品数，颜色越亮越多。</p></div>`;
  if (upcoming.length) h += `<div class="sec"><h3>已公布的未来作品</h3><ul class="wlist">${wl(upcoming)}</ul></div>`;
  h += `<div class="sec"><h3>最近作品</h3><ul class="wlist">${wl(recent)}</ul></div>`;
  if (stop.length) h += `<div class="sec"><h3>常合作的制作公司</h3>${stop.map(([s, n]) => `<div class="row"><div>${slink(s)}<div class="barbox"><div class="bar" style="width:${n / stop[0][1] * 100}%"></div></div></div><span>${n} 部</span></div>`).join('')}</div>`;
  if (E && E.alters.length) h += `<div class="sec"><h3>共同署名最多（${E.ya}–${E.yb}）</h3>${E.alters.slice(0, 8).map(([q, o]) => `<div class="row"><div>${plink(q)} <span class="mute small">${esc(roles(P[q][7]).slice(0, 2).join('/'))}</span></div><button class="lnk small" data-shared="${q}">${o.n} 部 · 最近 ${o.last}</button></div>`).join('')}<p class="note">点次数可看共同作品；也可以点图里的连线。</p></div>`;
  h += `<div id="shared"></div>`;
  h += predHTML(i, pr);
  $('side').innerHTML = h;
}

function predHTML(i, pr) {
  const ev = INS.meta.collab_eval, sev = INS.meta.studio_ev;
  let h = `<div class="sec"><h3>预测（未来两年）</h3>`;
  if (!pr || (!pr.c.length && !pr.s.length && !pr.g.length)) return h + `<p class="note">近几年作品太少，没有可靠的预测。</p></div>`;
  if (pr.c.length) h += `<p class="small" style="margin:4px 0">最可能再次共同署名的人</p>` + pr.c.map(([q, pb, n, last, r3]) => `<div class="row"><div>${plink(q)}<div class="barbox"><div class="bar" style="width:${pb * 100}%;background:var(--pink)"></div></div><span class="note">已共同 ${n} 部，最近 ${last} 年，近三年 ${r3} 部</span></div><b>${pct(pb)}</b></div>`).join('') +
    `<p class="note">回测中模型给出的概率和实际比例基本一致（AUC ${ev.auc.toFixed(2)}）。但它排出的人选和"最近、最常合作的人"差不多，主要价值是给出可信的概率。</p>`;
  if (pr.s.length) h += `<p class="small" style="margin:12px 0 4px">下一部作品最可能来自的公司</p>` + pr.s.map(([s, v]) => `<div class="row"><div>${slink(s)}<div class="barbox"><div class="bar" style="width:${v * 100}%"></div></div></div><span>${pct(v)}</span></div>`).join('') +
    `<p class="note">按近五年作品加权（越近权重越高）。回测中排第一的公司命中 ${pct(sev.top1)}，前三名命中 ${pct(sev.top3)}。</p>`;
  for (const [label, pb, nlo, nlo3, flo] of pr.g) {
    const e = INS.meta.prog_eval.find(x => x.label === label);
    h += `<div class="card" style="margin-top:10px;padding:12px"><b>${esc(label)}</b>：未来三年首次担任的概率约 <b style="color:var(--pink)">${pct(pb)}</b>
      <div class="note">依据：低一级职位共 ${nlo} 部，近三年 ${nlo3} 部，${flo} 年起担任。历史上同类人员的平均比例是 ${pct(e.base)}。这个预测区分能力很弱（AUC ${e.auc.toFixed(2)}），更接近基准率参考。</div></div>`;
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
  $('studioList').innerHTML = `<table class="stack" style="width:100%;border-collapse:collapse"><thead><tr><th>公司</th><th>作品</th><th>参与人员</th><th>留任率</th><th>主要班底</th></tr></thead><tbody>${rows.slice(0, 40).map(r => `<tr><td>${slink(r.s)}<div class="barbox" style="max-width:220px"><div class="bar" style="width:${r.n / max * 100}%"></div></div></td><td>${r.n}</td><td>${fmt(r.staff)}</td><td>${r.ret == null ? '<span class="mute">—</span>' : pct(r.ret)}</td><td class="small">${esc(teamName(r.team))}</td></tr>`).join('')}</tbody></table>`;
}
function renderTeams() {
  const C = INS.comms;
  $('teamLede').textContent = `用 2017–2026 年的共同署名做社区发现（Leiden 算法，模块度 ${INS.meta.Q}），把近十年至少 3 部作品的人分成班底，过大的群再细分一层。共 ${C.length} 个十人以上的班底，下面按人数列出前 24 个。班底名取主要公司和核心成员，只是方便称呼。`;
  $('teamList').innerHTML = C.slice(0, 24).map(c => `<div class="card"><h3>${esc(teamName(c.id))}</h3>
    <div class="small mute">${fmt(c.size)} 人 · 近十年 ${fmt(c.credits)} 条署名</div>
    <p class="small" style="margin:8px 0 4px">核心成员：${c.top.slice(0, 6).map(i => plink(i)).join('、')}</p>
    <p class="small" style="margin:4px 0">公司：${c.studios.slice(0, 3).map(([s, n, sh]) => `${slink(s)} ${pct(sh)}`).join('，')}</p>
    <p class="small" style="margin:4px 0">代表作：${c.works.slice(0, 3).map(([sid]) => { const j = W.findIndex(w => w[0] === sid); return j >= 0 ? wlink(j) : ''; }).join('、')}</p>
    <div>${c.roles.slice(0, 4).map(([k, n]) => `<span class="tag">${esc((G.find(g => g[0] === k) || [k, k])[1])} ${fmt(n)}</span>`).join('')}</div></div>`).join('');
}

function renderEvals() {
  const ev = INS.meta.collab_eval, sev = INS.meta.studio_ev;
  const cal = ev.calib.map(([lo, hi, n, pm, ym]) => `<div class="row"><div>模型说 ${pct(lo)}–${pct(Math.min(hi, 1))}<div class="barbox"><div class="bar" style="width:${pm * 100}%;background:var(--sky)"></div></div><div class="barbox"><div class="bar" style="width:${ym * 100}%;background:var(--pink)"></div></div></div><span class="small">${pct(pm)} / <b>${pct(ym)}</b></span></div>`).join('');
  $('evals').innerHTML = `
  <div class="card"><h3>再次共同署名</h3><div class="big">${ev.auc.toFixed(2)}</div><div class="small mute">AUC（0.5 为随机，1 为完美）</div>
    <p class="small">用截至 ${ev.train_T} 年的数据训练，再用截至 ${ev.test_T} 年的数据预测 ${ev.test_T + 1}–${ev.test_T + 2} 年，共 ${fmt(ev.n_pairs)} 对近期都活跃的老搭档，其中 ${pct(ev.pos_rate)} 真的再次共同署名。</p>
    <p class="small">每人概率最高的 5 位里平均 ${pct(ev.p5)} 命中；直接挑"近三年、合作次数最多"的 5 位是 ${pct(ev.p5_naive)}。<b>排序上模型没有比简单规则强</b>，它的价值是给出校准过的概率。</p></div>
  <div class="card"><h3>概率校准</h3><p class="note" style="margin-top:0">蓝：模型给出的平均概率；粉：实际再合作比例。</p>${cal}</div>
  <div class="card"><h3>下一部作品的公司</h3><div class="big">${pct(sev.top1)}</div><div class="small mute">排第一的公司命中率（前三名 ${pct(sev.top3)}）</div>
    <p class="small">用截至 ${sev.T} 年近五年的作品，预测 ${sev.T + 1}–${sev.T + 2} 年的作品出自哪家公司，${fmt(sev.n)} 人参与评估。</p></div>
  ${INS.meta.prog_eval.map(e => `<div class="card"><h3>${esc(e.label)}</h3><div class="big">${pct(e.base)}</div><div class="small mute">三年内首次担任的历史比例</div>
    <p class="small">样本 ${fmt(e.n)} 人（近三年低一级职位至少 2 部、尚未担任过高一级职位）。模型 AUC 只有 ${e.auc.toFixed(2)}：仅凭署名数量很难预测谁会升职，页面上的这类数字请当作基准率参考。</p></div>`).join('')}`;
}

function renderAbout() {
  const m = INS.meta;
  $('about').innerHTML = `<p style="margin-top:0"><b>来源</b>：Bangumi 官方每周导出的 wiki 数据（${esc(m.dump)}，<a href="https://github.com/bangumi/Archive" target="_blank" rel="noopener">bangumi/Archive</a>），只用条目、人物和"条目—人物"职位关系，不含任何用户的收藏或评分。</p>
  <p><b>补充来源</b>：ufotable 相关的 ${m.kfsl.works} 部作品另外合并了 <a href="https://keyframe-staff-list.com/" target="_blank" rel="noopener">KeyFrame Staff List</a> 的制作人员表（${m.kfsl.lists} 份，由使用者从网站逐份下载），补充或细化了 ${fmt(m.kfsl.added)} 条"人员—作品"署名，新增 ${m.kfsl.kpeople} 位 Bangumi 中没有的人员（链接到 KFSL）。这些制作人员表由 KFSL 社区整理，作者包括 ${esc([...new Set(m.kfsl.authors.flatMap(a => a.split(/,\s*/)))].filter(a => a && a !== 'Unknown').join('、'))} 等，原始资料主要来自"アニメスタッフデータベース"。只收录官方署名，标为未署名（NC）的记录和导出文件中的识别用占位条目都已剔除。人名先按日文名对应，再用罗马字辅助核对，同名而无法确定的人保持分开。</p>
  <p><b>范围</b>：放送或上映日期在 2000–2027 年、平台为 TV / WEB / OVA / 剧场版、非 NSFW 的动画条目；收录 ${G.map(g => g[1]).join('、')} 这些职位；至少有 2 部作品署名的个人。制作公司取"动画制作"一栏。</p>
  <p><b>哪些是事实，哪些是推断</b>：作品数、共同作品、职业轨迹、已公布作品都直接来自署名记录，点开都能对照 Bangumi 原条目。班底、桥梁人物、人员流向是统计结果。概率是模型推断，回测结果见上一节。</p>
  <p><b>局限</b>：Bangumi 由用户编辑，原画、第二原画等职位的记录常不完整，越新的作品越可能没录全；2027 年及之后的条目通常只有主创。"共同署名"不等于直接共事。同名的人可能被合并，同一人也可能有多个条目。国产动画和日本动画的班底在分群结果里基本是分开的，所以搜索国内制作人员时，看到的多是国内公司的群。</p>`;
}

// ---------- load ----------
(async () => {
  let got = 0; const total = 12.2e6;
  const tick = n => { got += n; $('load').textContent = `正在载入数据… ${(got / 1e6).toFixed(1)} / 约 ${(total / 1e6).toFixed(0)} MB`; };
  try {
    [INS, S, P, W, PRED] = await Promise.all(['insights.json', 'studios.json', 'people.json', 'works.json', 'pred.json'].map(u => getJSON(u, tick)));
    $('load').textContent = `数据截至 ${INS.meta.dump.replace('dump-', '')}（Bangumi 官方导出）`;
    init();
  } catch (e) { $('load').textContent = '数据载入失败：' + e.message; console.error(e); }
})();
}
