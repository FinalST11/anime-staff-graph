{
let TODAY = '2026-12-18'; const TBD = '9999-99';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n.toLocaleString('en-US');
applyStatic(document.body);
const pct = x => Math.round(x * 100) + '%';
const PLAT = {1:'TV',2:'OVA',3:T("剧场版"),5:'WEB',101:T("游戏动画"),102:'MV',103:T("广告/PV"),104:T("特别篇")};
const COLORS = ['#D23A2A','#2B5EC2','#3E8E4F','#E08A1E','#7D4CB0','#1C8C8C','#8B5A2B','#D9578F','#8A8F2A','#56708A'];

let NEN = null, COMP = null, DEPT = null, dpw = null, W, P, S, PRED, INS, W2, G, pw, byBgm, sByBgm, wBySid, teamInfo = {};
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

const pname = i => LANG === 'zh' ? (P[i][2] || P[i][1]) : LANG === 'en' ? (NEN?.p[i] || (DEPT ? DEPT.people[dByP().get(i)]?.[1] : '') || P[i][1]) : P[i][1];
const pfull = i => { const a = pname(i); return a !== P[i][1] ? `${a}${T("（")}${P[i][1]}${T("）")}` : a; };
const sname = s => LANG === 'zh' ? (S[s][2] || S[s][1]) : LANG === 'en' ? (NEN?.s[s] || S[s][1]) : S[s][1];
const wname = j => LANG === 'zh' ? (W[j][2] || W[j][1]) : LANG === 'en' ? (NEN?.w[j] || W[j][1]) : W[j][1];
const wd = (j, n) => W[j][3] === TBD ? T("未定档") : W[j][3] ? W[j][3].slice(0, n) : T("年份不明");
const wyear = j => { const d = W[j][3]; return d && d !== TBD ? +d.slice(0, 4) : NaN; };  // NaN for undated: never inside a year range
const wlink = j => `<button class="lnk" data-wk="${j}">${esc(wname(j))}</button>`;
const kfslLink = sl => `<a href="https://keyframe-staff-list.com/staff/${encodeURIComponent(sl)}" target="_blank" rel="noopener">${T("KFSL 页面")}</a>`;
const wext = j => [W[j][0] > 0 ? `<a href="https://bgm.tv/subject/${W[j][0]}" target="_blank" rel="noopener">${T("Bangumi 页面")}</a>` : '', ...(W2?.kfl?.[j] || []).map(kfslLink)].filter(Boolean).join(' · ');
const roles = m => G.filter((g, b) => m & (1 << b)).map(g => g[1]);
const bare = n => n.replace(/[（(][^）)]*[）)]$/, '').trim();
// short studio name for team labels: drop city prefix and corporate suffixes of Chinese company names
const shortS = s => { const n = sname(s); if (!/有限|公司/.test(n)) return n;
  return n.replace(/(股份)?有限(责任)?公司$/, '').replace(/(文化传播|文化传媒|影视文化投资|文化科技|数字科技|动漫设计|动漫文化传播|动漫科技|文化发展|文化创意|科技|影业|文化|动漫|动画制作|动画)+$/, '').replace(/^(北京|上海|广州|杭州|重庆|深圳市?|天津市?|成都|长沙|长春|苏州|武汉|南京|广东|华强方特（深圳）)/, '') || n; };
const teamName = t => teamInfo[t] ? teamInfo[t].label : T("小型或零散群体");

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
  if (x.ov.has(a) || x.ov.has(b) || !x.eps.length) return [T("整部作品")];
  return x.eps.filter(([, s]) => s.has(a) && s.has(b)).map(e => e[0]);
}
const isAdded = (j, p) => { const k = kf(j); return !!(k && k.a.includes(p)); };
const kbadge = `<span class="tag" title="${T("此署名由 KeyFrame Staff List 补充")}">KFSL</span>`;
function plink(i, txt) { return `<button class="lnk" data-p="${i}">${esc(txt ?? pname(i))}</button>`; }

function init() {
  G = INS.meta.groups.map(([k, l, ...r]) => [k, T(l), ...r]);
  byBgm = new Map(P.map((p, i) => [p[0], i]));
  pw = P.map(() => []);
  W.forEach((w, j) => { const f = w[6]; for (let k = 0; k < f.length; k += 2) pw[f[k]].push([j, f[k + 1]]); });
  sw = S.map(() => []); W.forEach((w, j) => { if (w[3] !== TBD) for (const t of w[5]) sw[t].push(j); });
  sByBgm = new Map(S.map((x, i) => [x[0], i]));
  wBySid = new Map(W.map((w, j) => [w[0], j]));
  for (const c of INS.comms) {
    // name = lead studio (only if it holds ≥20% of the team's credits, else "multi-studio") + the director at the team's core, else its most representative work
    const st = c.conc.length ? c.conc.map(x => shortS(x)).join(' / ') : T("跨公司") + (c.anim >= .8 ? T("原画群") : '');
    const who = c.lead != null ? T("{0}组").replace('{0}', bare(pname(c.lead))) : c.rep.length ? (LANG === 'en' ? `“${wname(c.rep[0])}”` : LANG === 'ja' ? `『${wname(c.rep[0])}』` : `《${wname(c.rep[0])}》`) : '';
    teamInfo[c.id] = { label: `${st} · ${who}`, c };
  }
  const rf = $('rolef');
  rf.innerHTML += G.map((g, b) => `<option value="${1 << b}" data-l="${esc(g[1])}">${esc(g[1])}</option>`).join('');
  const m = INS.meta;
  $('lede').innerHTML = `${T("Bangumi 2000–2027 年")} <b>${fmt(m.nworks)}</b> ${T("部动画，")}<b>${fmt(m.nstaff)}</b> ${T("名制作人员，")}<b>${fmt(m.ncredits)}</b> ${T("条署名")}`;
  renderStructure(); renderUpcoming(); renderStudios(); renderTeams(); renderEvals(); renderAbout(); renderWatch();
  if (!route()) setFocus(byBgm.get(12606) ?? 0, false);
}

// ---------- search ----------
$('q').addEventListener('input', () => {
  const q = $('q').value.trim().toLowerCase(), box = $('sug');
  if (!q || !P) { box.style.display = 'none'; return; }
  const hits = [];
  for (let i = 0; i < P.length && hits.length < 400; i++) if (P[i][1].toLowerCase().includes(q) || P[i][2].toLowerCase().includes(q) || (NEN?.p[i] || '').toLowerCase().includes(q)) hits.push(i);
  hits.sort((a, b) => P[b][4] - P[a][4]);
  const sh = []; for (let i = 0; i < S.length; i++) if (compSize(i) && (S[i][1].toLowerCase().includes(q) || S[i][2].toLowerCase().includes(q) || (NEN?.s[i] || '').toLowerCase().includes(q))) sh.push(i);
  sh.sort((a, b) => compSize(b) - compSize(a));
  const wh = []; for (let j = 0; j < W.length && wh.length < 300; j++) if (W[j][1].toLowerCase().includes(q) || W[j][2].toLowerCase().includes(q) || (NEN?.w[j] || '').toLowerCase().includes(q)) wh.push(j);
  wh.sort((a, b) => W[b][7] - W[a][7]);
  const dh = []; if (DEPT) for (let k = 0; k < DEPT.people.length && dh.length < 3; k++) { const p = DEPT.people[k]; if (p[3] < 0 && (p[0].toLowerCase().includes(q) || p[1].toLowerCase().includes(q))) dh.push(k); }
  const nw = Math.min(4, wh.length), ns = Math.min(3, sh.length);
  box.innerHTML = wh.slice(0, nw).map(j => `<button data-wk="${j}" role="option"><span>${esc(wname(j))} <span class="tag" style="border-color:var(--sky);color:var(--sky)">${T("作品")}</span></span><span class="mute small">${[wd(j, 4), PLAT[W[j][4]], W[j][5].length ? sname(W[j][5][0]) : ''].filter(Boolean).map(esc).join(' · ')}</span></button>`).join('') + sh.slice(0, ns).map(i => `<button data-s="${i}" role="option"><span>${esc(sfull(i))} <span class="tag new">${T("公司")}</span></span><span class="mute small">${compSize(i)} ${T("部作品")}</span></button>`).join('') +
    hits.slice(0, 12 - nw - ns).map(i => `<button data-p="${i}" role="option"><span>${esc(pfull(i))}</span><span class="mute small">${P[i][4]} ${T("部 ·")} ${esc(roles(P[i][7]).slice(0, 2).join('/'))}</span></button>`).join('') + dh.map(k => `<button data-k="${k}" role="option"><span>${esc(dname(k))}</span><span class="mute small">${esc([...new Set(deptIndex()[k].map(x => T(DLAB[x[1]])))].join('/'))} · KFSL</span></button>`).join('') || `<div class="mute small" style="padding:12px">${T("没有找到")}</div>`;
  box.style.display = 'block';
});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('sug').querySelector('button'); if (b) b.click(); } if (e.key === 'ArrowDown') { e.preventDefault(); $('sug').querySelector('button')?.focus(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (b) { e.preventDefault(); setFocus(+b.dataset.p); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const w = e.target.closest('[data-w]');
  if (w) { toggleWatch(+w.dataset.w); return; }
  const kfb = e.target.closest('[data-kfull]');
  if (kfb) { showFull(+kfb.dataset.kfull); return; }
  const kv = e.target.closest('[data-kv]');
  if (kv) { setDept(+kv.dataset.kv, true, true); return; }
  const dk = e.target.closest('[data-k]');
  if (dk) { e.preventDefault(); setDept(+dk.dataset.k); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const wk = e.target.closest('[data-wk]');
  if (wk) { e.preventDefault(); setWork(+wk.dataset.wk); $('sug').style.display = 'none'; $('q').value = ''; return; }
  const sw2 = e.target.closest('[data-sharedwork]');
  if (sw2) { showSharedWork(+sw2.dataset.sharedwork); return; }
  const lg = e.target.closest('[data-lang]');
  if (lg) { setLang(lg.dataset.lang); return; }
  const zb = e.target.closest('[data-zoom]');
  if (zb) { const z = zb.dataset.zoom; if (z === 'full') toggleFull(); else render.zoom?.(z); return; }
  const lc = e.target.closest('#teams [data-col]');
  if (lc) { const on = !lc.classList.contains('on'); for (const c of document.querySelectorAll('#teams .chip.on')) c.classList.remove('on'); if (on) lc.classList.add('on'); render.team?.(on ? lc.dataset.col : null); return; }
  const na = e.target.closest('#nav a, #home');
  if (na) { e.preventDefault(); const id = na.getAttribute('href').slice(1); (id ? $(id) : document.body).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
  const mo = e.target.closest('[data-more]');
  if (mo) { const t = $(mo.dataset.more); const on = t.classList.toggle('all'); mo.textContent = on ? T("收起") : T("显示全部"); return; }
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
$('lens').addEventListener('change', () => { lens = $('lens').value; if (mode === 's' && focus != null) { draw(); renderStudio(focus); } });
for (const id of ['range', 'rolef', 'topn', 'sameep', 'rel']) $(id).addEventListener('change', () => { if (focus != null) { draw(); panel(); } });
function route() {
  const h = location.hash.match(/^#([pswk])-(-?\d+)$/); if (!h) return false;
  if (h[1] === 'k' && DEPT.people[+h[2]]) { if (mode !== 'k' || +h[2] !== focus) setDept(+h[2], false, true); return true; }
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

const panel = () => mode === 's' ? renderStudio(focus) : mode === 'w' ? renderWork(focus) : mode === 'k' ? renderDept(focus) : renderSide(focus);
function go(t, id) { t === 'p' ? setFocus(id) : t === 's' ? setStudio(id) : t === 'k' ? setDept(id) : setWork(id); }
function switchMode(t) {
  const d = { p: last.p ?? byBgm.get(12606) ?? 0, s: last.s ?? sByBgm.get(3059) ?? 0, w: last.w ?? wBySid.get(245665) ?? 0 };
  go(t, d[t]);
}
// breadcrumb trail + mode tabs
function nav(t, id) {
  last[t] = id; $('side').scrollTop = 0; $('gbox').dataset.view = t;
  const k = crumbs.findIndex(c => c.t === t && c.id === id); if (k >= 0) crumbs.splice(k, 1);
  crumbs.push({ t, id }); while (crumbs.length > 8) crumbs.shift();
  const nm = c => c.t === 'p' ? pname(c.id) : c.t === 's' ? sname(c.id) : c.t === 'k' ? dname(c.id) : wname(c.id);
  const TL = { p: T('tag.p'), s: T('tag.s'), w: T('tag.w'), k: T('tag.p') };
  $('crumbs').innerHTML = crumbs.length > 1 ? `<span class="mute small">${T("最近看过：")}</span>` + crumbs.slice(0, -1).reverse().map(c => `<button class="chip" data-crumb="${c.t}:${c.id}"><span class="tag" style="margin:0">${TL[c.t]}</span>${esc(nm(c).slice(0, 14))}</button>`).join('') : '';
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === t);
}
function setFocus(i, push = true) {
  focus = i; mode = 'p'; $('sameep').disabled = false; nav('p', i);
  if (push) { history.replaceState(null, '', '#p-' + P[i][0]); track('p', P[i][0], T("人物：") + pname(i)); }
  draw(); renderSide(i);
  if (push) reveal();
}

function toggleWatch(i) {
  const id = P[i][0]; const k = watch.indexOf(id);
  if (k >= 0) watch.splice(k, 1); else watch.push(id);
  saveWatch(); renderWatch(); if (focus === i) renderSide(i);
}

// ---------- ego network ----------
// ---------- what a staff-to-staff link means ----------
// strength: each shared credit counts 1/(people credited on that work − 1), so a credit among a few recorded main staff
// weighs more than one among hundreds on a big film (backtests: this predicts real re-collaboration and gives better teams)
// type: describes the relationship from the two people's roles on the shared work; descriptive only, not used for ranking
const KEYM = () => G.reduce((m, g, b) => ['dir', 'comp', 'cd', 'cad', 'music', 'art', 'color', 'photo', 'sound', 'script', 'cg', 'edit'].includes(g[0]) ? m | (1 << b) : m, 0);
const gb = (...ks) => ks.reduce((m, k) => m | (1 << G.findIndex(g => g[0] === k)), 0);
let RB = null;
function relType(a, b) {
  if (!RB) RB = { key: KEYM(), top: gb('dir', 'adir'), sbep: gb('ep', 'sb'), ad: gb('ad', 'cad'), ka: gb('ka', 'ka2'), cd: gb('cd'), same: gb('ka', 'ka2', 'ad', 'ep', 'sb') };
  if ((a & RB.key) && (b & RB.key)) return 'kk';
  const h = (x, y) => ((x & RB.top) && (y & RB.sbep)) || ((x & RB.ad) && (y & RB.ka)) || ((x & RB.cd) && (y & RB.ad));
  if (h(a, b) || h(b, a)) return 'hier';
  if (a & b & RB.same) return 'same';
  return 'other';
}
function myMask(j, f) { const fl = W[j][6]; for (let k = 0; k < fl.length; k += 2) if (fl[k] === f) return fl[k + 1]; return 0; }
const REL = { kk: '主创搭档', hier: '同作品中的上下级职位', same: '同部门', other: '其他' };
const RCOL = { kk: '#D23A2A', hier: '#2B5EC2', same: '#3E8E4F', other: '#9AA0A6' };
// label = the most significant relationship the pair has had (key partners > senior/junior > same department); counts of each are in the tooltip
const domRel = o => ['kk', 'hier', 'same'].find(t => o.ty[t] > 0) || 'other';
const relText = o => ['kk', 'hier', 'same', 'other'].filter(t => o.ty[t]).map(t => `${T(REL[t])} ${o.ty[t]}`).join(' · ');

function ego(f) {
  const [ya, yb] = $('range').value.split('-').map(Number), rf = +$('rolef').value, N = +$('topn').value, se = $('sameep').checked, rel = $('rel').value;
  const cnt = new Map();
  for (const [j] of pw[f]) {
    const y = wyear(j); if (!(y >= ya && y <= yb)) continue;
    const fl = W[j][6];
    for (let k = 0; k < fl.length; k += 2) {
      const p = fl[k]; if (p === f || (rf && !(fl[k + 1] & rf))) continue;
      if (se) { const e = sameEps(j, f, p); if (e && !e.length) continue; }
      const ty = relType(myMask(j, f), fl[k + 1]);
      if (rel !== 'all' && ty !== rel) continue;
      let o = cnt.get(p); if (!o) cnt.set(p, o = { n: 0, v: 0, last: 0, w: [], ty: { kk: 0, hier: 0, same: 0, other: 0 }, tw: { kk: 0, hier: 0, same: 0, other: 0 } });
      const wt = 1 / Math.max(1, fl.length / 2 - 1);  // a credit shared with fewer people counts more
      o.n++; o.v += wt; o.last = Math.max(o.last, y); o.w.push(j); o.ty[ty]++; o.tw[ty] += wt;
    }
  }
  const alters = [...cnt.entries()].sort((a, b) => b[1].v - a[1].v || b[1].n - a[1].n).slice(0, N);
  const sets = new Map(alters.map(([p]) => [p, new Set(pw[p].filter(([j]) => { const y = wyear(j); return y >= ya && y <= yb; }).map(x => x[0]))]));
  const links = alters.map(([p, o]) => ({ source: f, target: p, n: o.n, v: o.v, ego: true, ty: domRel(o) }));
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
  const nodes = [{ id: sp.focal, n: 0, focal: true, fx: w / 2, fy: h / 2 }, ...sp.alters.map(([id, o], k) => ({ id, n: o.v ?? o.n, cnt: o.n, last: o.last, rank: k }))];
  const maxN = Math.max(1, ...sp.alters.map(a => a[1].v ?? a[1].n)), maxL = Math.max(1e-9, ...sp.links.filter(l => l.ego).map(l => l.v ?? l.n));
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
  // arrowheads (one marker per colour) sit at the middle of directed edges
  const defs = svg.append('defs'), mk = new Map();
  const marker = c => { if (!mk.has(c)) { const id = 'arr' + mk.size; defs.append('marker').attr('id', id).attr('viewBox', '0 -5 10 10').attr('refX', 5).attr('refY', 0).attr('markerWidth', 7).attr('markerHeight', 7).attr('markerUnits', 'userSpaceOnUse').attr('orient', 'auto').append('path').attr('d', 'M0,-4L9,0L0,4Z').attr('fill', c); mk.set(c, id); } return `url(#${mk.get(c)})`; };
  const ecol = l => sp.ecol ? sp.ecol(l) : l.ego ? '#5E636A' : '#9AA0A6';
  const ls = gl.selectAll('path').data(links).join('path').attr('fill', 'none')
    .attr('stroke', ecol).attr('stroke-opacity', d => d.ego ? (sp.ecol ? .6 : .45) : .3)
    .attr('marker-mid', d => d.dir ? marker(ecol(d)) : null)
    .attr('stroke-width', d => d.ego ? 1 + 4 * (d.v ?? d.n) / maxL : 1).style('cursor', d => d.ego ? 'pointer' : 'default')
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
    const ZT = d3.zoomTransform(el);
    for (const d of order) {
      const x = ZT.x + X(d) * zk, y = ZT.y + (Y(d) - r(d) - 4) * zk, wd = lw(d), bx = [x - wd / 2 - 2, y - 13, x + wd / 2 + 2, y + 2];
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
      ls.attr('d', d => { let a = d.source, b = d.target; if (d.dir < 0) [a, b] = [b, a]; const x1 = X(a), y1 = Y(a), x2 = X(b), y2 = Y(b); return `M${x1},${y1}L${(x1 + x2) / 2},${(y1 + y2) / 2}L${x2},${y2}`; });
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
    ls.attr('stroke-opacity', l => { if (!S2) return l.ego ? (sp.ecol ? .6 : .45) : .3; const a = l.source.id ?? l.source, b = l.target.id ?? l.target; return set ? (S2.has(a) && S2.has(b) ? .7 : .04) : (a === id || b === id) ? .9 : .04; });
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
  const legend = tops.map(t => `<span class="chip" role="button" tabindex="0" data-col="${col(t)}"><span class="dot" style="background:${col(t)}"></span>${esc(teamName(t))} <span class="mute">${(tc.get(t) % 1000) + (t === ft ? 1 : 0)}</span></span>`).join('') + `<span class="chip" role="button" tabindex="0" data-col="#B9BDC1"><span class="dot" style="background:#B9BDC1"></span>${T("其他")}</span>`;
  return { col, legend };
}
// show how many people each "their role" option would give, and grey out empty ones
function roleCounts() {
  const [ya, yb] = $('range').value.split('-').map(Number), c = new Array(G.length).fill(0);
  if (mode === 'p') {
    const seen = G.map(() => new Set());
    for (const [j] of pw[focus]) { if (!inRange(j, ya, yb)) continue; const fl = W[j][6];
      for (let k = 0; k < fl.length; k += 2) if (fl[k] !== focus) for (let b = 0; b < G.length; b++) if (fl[k + 1] & (1 << b)) seen[b].add(fl[k]); }
    seen.forEach((x, b) => c[b] = x.size);
  } else if (mode === 'w') { const fl = W[focus][6]; for (let k = 0; k < fl.length; k += 2) for (let b = 0; b < G.length; b++) if (fl[k + 1] & (1 << b)) c[b]++; }
  else if (lens === 'share') { for (const [, o] of studioStaff(focus, ya, yb, 0)) for (let b = 0; b < G.length; b++) if (o.m & (1 << b)) c[b]++; }
  for (const o of $('rolef').options) { if (o.value === '0') continue; const b = Math.log2(+o.value), n = c[b];
    o.textContent = `${o.dataset.l} (${n})`; o.disabled = n === 0 && !o.selected; }
}
function draw() {
  $('gbox').dataset.lens = lens;
  if (focus != null) roleCounts();
  if (mode === 's') return drawStudio();
  if (mode === 'w') return drawWork();
  if (mode === 'k') return drawDept();
  const f = focus, E = ego(f);
  const TS = teamScale(p => P[p][3], E.alters.map(a => a[0]), f);
  
  $('teams').innerHTML = E.alters.length ? TS.legend : `<span class="mute small">${+$('rolef').value ? T("这个时间范围内没有担任此职位的合作者。") : T("这个时间范围内没有共同署名记录。")}</span>`;
  if (E.alters.length) $('teams').innerHTML += `<span class="mute small" style="margin-left:8px">${T("线")}：</span>` + ['kk', 'hier', 'same', 'other'].map(t => `<span class="small" style="white-space:nowrap"><span style="display:inline-block;width:14px;height:3px;background:${RCOL[t]};vertical-align:middle;margin:0 4px 0 6px"></span>${esc(T(REL[t]))}</span>`).join('');
  render({ focal: f, alters: E.alters, links: E.links, color: p => TS.col(P[p][3]), label: pname, aria: pfull, ecol: l => l.ego ? RCOL[l.ty] : '#C9CCC6',
    onNode: setFocus, onEdge: showShared,
    tip: d => { const o = E.cnt.get(d.id); return `<b>${esc(pfull(d.id))}</b><br>${esc(roles(P[d.id][7]).slice(0, 4).join(' / '))}<br>${d.focal ? '' : `${T("共同署名")} ${o.n} ${T("部，最近")} ${o.last} ${T("年")} · ${T("合作强度")} ${o.v.toFixed(2)}<br>${relText(o)}<br>`}<span class="mute">${esc(teamName(P[d.id][3]))}</span>`; } });
  draw.E = E;
}

// ---------- company view ----------
let sw, primCache = {};
const sfull = s => { const a = sname(s); return a !== S[s][1] ? `${a}${T("（")}${S[s][1]}${T("）")}` : a; };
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
// ---------- company relations: who outsources to whom, who funds whom, where staff moved, shared staff ----------
const CT = { g: '制作协力', k: '作画外包', d: '动画·上色', b: '背景美术', p: '摄影', c: '3DCG', up: '发包方', f: '出资方', fo: '它出资的制作公司', fin: '流入自', fout: '流出到' };
const CCOL = { g: '#D23A2A', k: '#E08A1E', d: '#8B5A2B', b: '#3E8E4F', p: '#1C8C8C', c: '#7D4CB0', up: '#2B5EC2', f: '#2B5EC2', fo: '#D23A2A', fin: '#2B5EC2', fout: '#D23A2A' };
let CR = null, lens = 'sub';
function compIndex() {
  if (CR) return CR;
  const mk = () => S.map(() => new Map());
  const hire = mk(), hiredBy = mk(), fundIn = mk(), fundOut = mk();
  const add = (m, k, j, t) => { let o = m.get(k); if (!o) m.set(k, o = []); o.push([j, t]); };
  for (const jk in COMP.w) {
    const j = +jk, fl = COMP.w[jk], st = W[j][5];
    for (let k = 0; k < fl.length; k += 2) { const c = fl[k], t = fl[k + 1];
      for (const s0 of st) { if (t === 'f') { add(fundIn[s0], c, j, t); add(fundOut[c], s0, j, t); } else { add(hire[s0], c, j, t); add(hiredBy[c], s0, j, t); } } }
  }
  return CR = { hire, hiredBy, fundIn, fundOut };
}
const compSize = i => (sw[i]?.length || 0) + (CR ? CR.hiredBy[i].size + CR.fundOut[i].size : 0);
// summarise a relation map within the year range: id -> {n works, types, works}
function relSum(m, ya, yb) {
  const out = new Map();
  for (const [c, l] of m) {
    const ws = new Set(), t = {};
    for (const [j, ty] of l) if (inRange(j, ya, yb)) { ws.add(j); t[ty] = (t[ty] || 0) + 1; }
    if (ws.size) out.set(c, { n: ws.size, t, w: [...ws] });
  }
  return out;
}
const domType = t => Object.entries(t).sort((a, b) => b[1] - a[1])[0][0];
const staffCountCache = {};
function staffCounts(ya, yb) {
  const key = ya + '-' + yb; if (staffCountCache[key]) return staffCountCache[key];
  const sets = new Map();
  W.forEach((w, j) => { if (!inRange(j, ya, yb)) return; for (const t of w[5]) { let x = sets.get(t); if (!x) sets.set(t, x = new Set()); const fl = w[6]; for (let k = 0; k < fl.length; k += 2) x.add(fl[k]); } });
  const out = new Map(); for (const [t, x] of sets) out.set(t, x.size); return staffCountCache[key] = out;
}
function flowsOf(s) {
  const A = primary(2014, 2018), B = primary(2021, 2025);
  const out = new Map(), inn = new Map(); let stay = 0;
  for (const [p, a] of A) { const b = B.get(p); if (b === undefined) continue; if (a === s && b === s) stay++; else if (a === s) out.set(b, [...(out.get(b) || []), p]); else if (b === s) inn.set(a, [...(inn.get(a) || []), p]); }
  return { out, inn, stay };
}
function compEgo(s) {
  const [ya, yb] = $('range').value.split('-').map(Number), N = +$('topn').value;
  const R0 = compIndex(), al = new Map();
  const put = (m, kind) => { for (const [c, o] of m) { if (c === s) continue; const x = al.get(c); if (x) { x.n += o.n; x.kinds.push(kind); x.w = [...new Set([...x.w, ...o.w])]; Object.assign(x.t, o.t); } else al.set(c, { ...o, kind, kinds: [kind] }); } };
  if (lens === 'sub') { put(relSum(R0.hire[s], ya, yb), 'out'); put(relSum(R0.hiredBy[s], ya, yb), 'in'); }
  else if (lens === 'fund') { put(relSum(R0.fundIn[s], ya, yb), 'in'); put(relSum(R0.fundOut[s], ya, yb), 'out'); }
  else if (lens === 'flow') { const F = flowsOf(s); for (const [c, l] of F.out) al.set(c, { n: l.length, p: l, kind: 'out', kinds: ['out'] }); for (const [c, l] of F.inn) { const x = al.get(c); if (x) { x.n += l.length; x.pin = l; x.kinds.push('in'); } else al.set(c, { n: l.length, pin: l, kind: 'in', kinds: ['in'] }); } }
  const col = (c, o) => lens === 'sub' ? (o.kinds.includes('out') ? CCOL[domType(Object.fromEntries(Object.entries(o.t).filter(([k]) => k !== 'f')))] : CCOL.up)
    : lens === 'fund' ? (o.kind === 'in' ? CCOL.f : CCOL.fo) : (o.kind === 'in' ? CCOL.fin : CCOL.fout);
  const alters = [...al.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, N);
  const links = alters.map(([c, o]) => ({ source: s, target: c, n: o.n, ego: true, dir: o.kinds.length > 1 ? 0 : o.kind === 'out' ? 1 : -1, col: col(c, o) }));
  return { alters, links, al, col, ya, yb };
}
function drawStudio() {
  const s = focus;
  if (lens === 'share') {
    const E = sego(s), sc = staffCounts(E.ya, E.yb), me = Math.max(1, E.staff.size);
    // rank by size-adjusted overlap (cosine), not raw counts, so big studios don't win by size alone
    const all = [...E.cnt.entries()].filter(([, o]) => o.n >= 3).map(([t, o]) => [t, { ...o, cos: o.n / Math.sqrt(me * Math.max(1, sc.get(t) || 1)) }]).sort((a, b) => b[1].cos - a[1].cos).slice(0, +$('topn').value);
    E.alters = all; E.links = all.map(([t, o]) => ({ source: s, target: t, n: o.n, ego: true }));
    const tOf = t => studioTeam(t, E.ya, E.yb), TS = teamScale(tOf, all.map(a => a[0]), s);
    $('teams').innerHTML = all.length ? TS.legend : `<span class="mute small">${T("这个时间范围内没有记录。")}</span>`;
    render({ focal: s, alters: all, links: E.links, color: t => TS.col(tOf(t)), label: sname, aria: sfull, onNode: setStudio, onEdge: showSharedStaff,
      tip: d => `<b>${esc(sfull(d.id))}</b><br>${d.focal ? `${E.staff.size} ${T("位制作人员（当前范围）")}` : `${T("共用制作人员")} ${d.n} ${T("人")} · ${T("重合度")} ${(E.cnt.get(d.id) && all.find(a => a[0] === d.id)?.[1].cos * 100 || 0).toFixed(1)}%`}` });
    draw.E = E; return;
  }
  const E = compEgo(s); E.staff = studioStaff(s, E.ya, E.yb, 0); E.cnt = new Map();
  const kinds = lens === 'sub' ? ['g', 'k', 'd', 'b', 'p', 'c', 'up'] : lens === 'fund' ? ['f', 'fo'] : ['fout', 'fin'];
  const used = new Set(E.alters.map(([c, o]) => E.col(c, o)));
  $('teams').innerHTML = E.alters.length ? kinds.filter(k => used.has(CCOL[k])).filter((k, i, a) => a.findIndex(x => CCOL[x] === CCOL[k]) === i).map(k => `<span class="chip" role="button" tabindex="0" data-col="${CCOL[k]}"><span class="dot" style="background:${CCOL[k]}"></span>${esc(T(CT[k]))}${lens === 'sub' && k === 'up' ? ' ' + T('（委托此公司）') : ''}</span>`).join('')
    : `<span class="mute small">${T(lens === 'flow' ? "没有可统计的人员流动。" : "这个时间范围内没有记录。")}</span>`;
  const colOf = new Map(E.alters.map(([c, o]) => [c, E.col(c, o)]));
  render({ focal: s, alters: E.alters, links: E.links, color: c => c === s ? '#23262A' : colOf.get(c), ecol: l => l.ego ? l.col : '#9AA0A6', label: sname, aria: sfull,
    onNode: setStudio, onEdge: showRel,
    tip: d => { if (d.focal) return `<b>${esc(sfull(d.id))}</b>`; const o = E.al.get(d.id);
      const what = lens === 'flow' ? `${o.p ? `${T("流出到")} ${o.p.length} ${T("人")}` : ''}${o.p && o.pin ? '; ' : ''}${o.pin ? `${T("流入自")} ${o.pin.length} ${T("人")}` : ''}`
        : `${o.kinds.includes('out') ? (lens === 'sub' ? T("此公司外包给它") : T("此公司出资")) : ''}${o.kinds.length > 1 ? '; ' : ''}${o.kinds.includes('in') ? (lens === 'sub' ? T("它委托此公司") : T("它出资")) : ''} · ${o.n} ${T("部")}<br>${Object.entries(o.t).map(([k, v]) => `${esc(T(CT[k] || k))} ${v}`).join(' · ')}`;
      return `<b>${esc(sfull(d.id))}</b><br>${what}`; } });
  draw.E = E;
}
// list behind one company-to-company edge

function showRel(c) {
  const box = $('shared'); if (!box) return;
  if (c == null) { box.innerHTML = ''; return; }
  const o = draw.E.al.get(c); if (!o) return;
  let body;
  if (lens === 'flow') {
    const li = (l, lab) => l && l.length ? `<p class="small" style="margin:8px 0 2px"><b>${lab}</b></p><ul class="wlist">${l.map(p => `<li>${plink(p)} <span class="mute small">${esc(roles(P[p][7]).slice(0, 2).join('/'))}</span></li>`).join('')}</ul>` : '';
    body = li(o.p, `${T("流出到")} ${esc(sname(c))}`) + li(o.pin, `${T("流入自")} ${esc(sname(c))}`);
  } else {
    const R0 = compIndex(), [ya, yb] = [draw.E.ya, draw.E.yb], s = focus;
    const pairs = lens === 'sub' ? [...(R0.hire[s].get(c) || []).map(x => [...x, 1]), ...(R0.hiredBy[s].get(c) || []).map(x => [...x, -1])]
      : [...(R0.fundIn[s].get(c) || []).map(x => [...x, -1]), ...(R0.fundOut[s].get(c) || []).map(x => [...x, 1])];
    const by = new Map(); for (const [j, t, d] of pairs) if (inRange(j, ya, yb)) { const x = by.get(j) || { t: new Set(), d }; x.t.add(t); by.set(j, x); }
    const rows = [...by.entries()].sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1);
    body = `<ul class="wlist">${rows.slice(0, 60).map(([j, x]) => `<li>${wlink(j)} <span class="mute small">${wd(j, 4)} · ${[...x.t].map(t => esc(T(CT[t] || t))).join('/')}${lens === 'sub' ? ' · ' + T(x.d > 0 ? "此公司外包给它" : "它委托此公司") : ''}</span></li>`).join('')}</ul>`;
  }
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${esc(sname(focus))} — ${slink(c)}</h3>${body}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
  { const R0 = compIndex(), hasSub = R0.hire[s].size + R0.hiredBy[s].size, hasFund = R0.fundIn[s].size + R0.fundOut[s].size;
    if (lens === 'sub' && !hasSub && hasFund) lens = 'fund'; else if (lens === 'fund' && !hasFund && hasSub) lens = 'sub';
    if (!sw[s].length && (lens === 'flow' || lens === 'share')) lens = hasSub ? 'sub' : 'fund';
    $('lens').value = lens; }
  if (push) { history.replaceState(null, '', '#s-' + S[s][0]); track('s', S[s][0], T("公司：") + sname(s)); }
  draw(); renderStudio(s);
  if (push) reveal();
}
function renderStudio(s) {
  const E = draw.E, works = sw[s].slice().sort((a, b) => W[a][3] < W[b][3] ? 1 : -1);
  const years = works.map(wyear).filter(Number.isFinite), y0 = Math.min(...years), y1 = Math.max(...years);
  const byYear = new Map(); for (const y of years) byYear.set(y, (byYear.get(y) || 0) + 1);
  const ys = []; for (let y = Math.max(2000, y0); y <= Math.min(2027, y1); y++) ys.push(y);
  const ymax = Math.max(1, ...byYear.values());
  const kfs = works.some(j => kf(j));
  const R0 = compIndex(), [ra, rb] = [E.ya, E.yb], isStudio = works.length > 0;
  const hire = relSum(R0.hire[s], ra, rb), hiredBy = relSum(R0.hiredBy[s], ra, rb), fIn = relSum(R0.fundIn[s], ra, rb), fOut = relSum(R0.fundOut[s], ra, rb);
  const relRows = (m, max, tags = true) => [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, max).map(([c, o]) => `<div class="row"><div>${slink(c)} ${!tags ? '' : Object.keys(o.t).map(t => `<span class="tag" style="border-color:${CCOL[t]};color:${CCOL[t]}">${esc(T(CT[t] || t))}</span>`).join('')}</div><span>${o.n} ${T("部")}</span></div>`).join('');
  const kindLab = isStudio ? T("动画制作公司 ·") : (fOut.size > hiredBy.size ? T("出资公司 ·") : T("协力公司 ·"));
  const partnerWorks = new Set([...[...hiredBy.values()].flatMap(o => o.w), ...[...fOut.values()].flatMap(o => o.w)]);
  let h = `<div><h2>${esc(sname(s))}</h2><div class="mute">${sname(s) !== S[s][1] ? esc(S[s][1]) + ' · ' : ''}${kindLab} <a href="https://bgm.tv/person/${S[s][0]}" target="_blank" rel="noopener">${T("Bangumi 页面")}</a></div></div>
`;
  if (isStudio) h += `<div class="facts"><div><b>${works.length}</b><span>${T("部作品（动画制作）")}</span></div><div><b>${years.length ? y0 + '–' + Math.min(y1, 2027) : '—'}</b><span>${T("作品年份")}</span></div><div><b>${fmt(E.staff.size)}</b><span>${T("参与人员（")}${E.ya}–${E.yb}${T("）")}</span></div></div>
  <div class="sec"><h3>${T("每年作品数")}</h3><div style="display:flex;align-items:flex-end;gap:2px;height:64px">${ys.map(y => `<div title="${y}${T("：")}${byYear.get(y) || 0} ${T("部")}" style="flex:1;min-width:3px;height:${(byYear.get(y) || 0) / ymax * 100}%;background:var(--sky);border-radius:2px 2px 0 0;opacity:${byYear.get(y) ? 1 : .15}"></div>`).join('')}</div><div class="mute small" style="display:flex;justify-content:space-between"><span>${ys[0]}</span><span>${ys[ys.length - 1]}</span></div></div>`;
  else h += `<div class="facts"><div><b>${partnerWorks.size}</b><span>${T("部参与作品")}（${ra}–${rb}）</span></div><div><b>${hiredBy.size}</b><span>${T("家委托它的制作公司")}</span></div><div><b>${fOut.size}</b><span>${T("家受它出资的制作公司")}</span></div></div>`;
  if (isStudio) {
  // core people by role, within range
  const R = [[T("导演"), ['dir']], [T("人物设定 / 总作监"), ['cd', 'cad']], [T("作画监督"), ['ad']], [T("分镜 / 演出"), ['sb', 'ep']], [T("原画"), ['ka']]];
  const all = studioStaff(s, E.ya, E.yb, 0);
  h += `<div class="sec"><h3>${T("核心人员（")}${E.ya}–${E.yb}${T("，按在此公司的作品数）")}</h3>` + R.map(([lab, keys]) => {
    const mask = keys.reduce((a, k) => a | (1 << G.findIndex(g => g[0] === k)), 0);
    const c = studioStaff(s, E.ya, E.yb, mask);
    const top = [...c.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 6);
    return top.length ? `<div style="margin:6px 0"><span class="tag">${esc(lab)}</span> ${top.map(([p, o]) => `${plink(p)} <span class="mute small">${o.n}</span>`).join(T("、"))}</div>` : '';
  }).join('') + `</div>`;
  // teams
  const tc = new Map(); for (const [p, o] of all) if (o.n >= 2 && P[p][3] >= 0) tc.set(P[p][3], (tc.get(P[p][3]) || 0) + 1);
  const tt = [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5); const tsum = [...tc.values()].reduce((a, b) => a + b, 0);
  if (tt.length) h += `<div class="sec"><h3>${T("人员来自哪些班底")}</h3>${bars(tt.map(([t, n]) => [esc(teamName(t)), n, `${n} ${T("人")}`]), tt[0][1])}</div>`;
  // flows
  const A = primary(2014, 2018), B = primary(2021, 2025);
  const out = new Map(), inn = new Map(); let stay = 0;
  for (const [p, a] of A) { const b = B.get(p); if (b === undefined) continue; if (a === s && b === s) stay++; else if (a === s) out.set(b, [...(out.get(b) || []), p]); else if (b === s) inn.set(a, [...(inn.get(a) || []), p]); }
  const nout = [...out.values()].reduce((a, l) => a + l.length, 0), ninn = [...inn.values()].reduce((a, l) => a + l.length, 0);
  const fl = m => [...m.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([t, l]) => `<div class="row"><div>${slink(t)}<div class="note" style="margin:0">${l.slice(0, 3).map(p => plink(p)).join(T("、"))}${l.length > 3 ? (" " + T("等") + "") : ''}</div></div><span>${l.length} ${T("人")}</span></div>`).join('');
  if (stay + nout + ninn) h += `<div class="sec"><h3>${T("人员流动（2014–2018 → 2021–2025 的主要公司）")}</h3>
    <p class="small" style="margin:4px 0">${T("前一时期以它为主、后一时期仍活跃的")} ${stay + nout} ${T("人中，")}${stay} ${T("人留下")}${stay + nout ? `${T("（")}${pct(stay / (stay + nout))}${T("）")}` : ''}${T("，")}${nout} ${T("人转为以别家为主；另有")} ${ninn} ${T("人从别家转来。")}</p>
    ${nout ? `<p class="small" style="margin:10px 0 2px"><b>${T("流出到")}</b></p>${fl(out)}` : ''}${ninn ? `<p class="small" style="margin:10px 0 2px"><b>${T("从哪里流入")}</b></p>${fl(inn)}` : ''}</div>`;
  }
  // company relations
  if (hire.size) h += `<div class="sec"><h3>${T("外包给谁")}（${ra}–${rb}）</h3>${relRows(hire, 8)}</div>`;
  if (hiredBy.size) h += `<div class="sec"><h3>${T(isStudio ? "替谁做（接受外包）" : "委托它的制作公司")}（${ra}–${rb}）</h3>${relRows(hiredBy, 8)}</div>`;
  if (fIn.size) h += `<div class="sec"><h3>${T("出资方（製作委员会）")}（${ra}–${rb}）</h3>${relRows(fIn, 8, false)}</div>`;
  if (fOut.size) h += `<div class="sec"><h3>${T("它出资的作品的制作公司")}（${ra}–${rb}）</h3>${relRows(fOut, 8, false)}</div>`;
  if (false) h += `<div class="sec"><h3>${T("共用人员最多的公司（")}${E.ya}–${E.yb}${T("）")}</h3>${E.alters.slice(0, 8).map(([t, o]) => `<div class="row"><div>${slink(t)}</div><button class="lnk small" data-sharedstaff="${t}">${o.n} ${T("人")}</button></div>`).join('')}</div>`;
  h += `<div id="shared"></div>`;
  const pool = isStudio ? works : [...partnerWorks].sort((a, b) => W[a][3] < W[b][3] ? 1 : -1);
  const up = pool.filter(j => W[j][3] > TODAY).reverse(), recent = pool.filter(j => W[j][3] <= TODAY).slice(0, 10);
  const li = j => `<li>${wlink(j)} <span class="mute">${wd(j, 7)} · ${esc(PLAT[W[j][4]] || '')}</span>${kf(j) ? ' ' + kbadge : ''}</li>`;
  if (up.length) h += `<div class="sec"><h3>${T("已公布的未来作品")}</h3><ul class="wlist">${up.map(li).join('')}</ul></div>`;
  h += `<div class="sec"><h3>${T("最近作品")}</h3><ul class="wlist">${recent.map(li).join('')}</ul></div>`;
  $('side').innerHTML = h;
}
function showSharedStaff(t) {
  const box = $('shared'); if (!box) return;
  if (t == null) { box.innerHTML = ''; return; }
  const E = draw.E, o = E.cnt.get(t); if (!o) return;
  const other = studioStaff(t, E.ya, E.yb, 0);
  const rows = o.staff.map(p => [p, E.staff.get(p)?.n || 0, other.get(p)?.n || 0]).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2]));
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${esc(sname(focus))} ${T("与")} ${slink(t)} ${T("共用的人员（")}${E.ya}–${E.yb}${T("，")}${rows.length} ${T("人）")}</h3>
    <ul class="wlist">${rows.slice(0, 40).map(([p, a, b]) => `<li>${plink(p)} <span class="mute small">${esc(roles(P[p][7]).slice(0, 2).join('/'))} ${T("· 这边")} ${a} ${T("部，那边")} ${b} ${T("部")}</span></li>`).join('')}</ul>${rows.length > 40 ? `<p class="note">${T("只列出作品最多的 40 人。")}</p>` : ''}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
let rT; new ResizeObserver(() => { clearTimeout(rT); rT = setTimeout(() => focus != null && draw(), 150); }).observe($('svg'));

// ---------- side panel ----------
function careerHeat(i) {
  const y0 = Math.max(2000, P[i][5]), y1 = Math.min(2027, P[i][6]);
  const rows = new Map();
  for (const [j, m] of pw[i]) G.forEach((g, b) => { if (m & (1 << b)) { const k = rows.get(b) || new Map(); const y = wyear(j); if (Number.isFinite(y)) { k.set(y, (k.get(y) || 0) + 1); rows.set(b, k); } } });
  const ys = []; for (let y = y0; y <= y1; y++) ys.push(y);
  const order = [...rows.keys()].sort((a, b) => a - b);
  let html = `<div id="heat" style="grid-template-columns:6.5em repeat(${ys.length},minmax(9px,1fr));min-width:${110 + ys.length * 11}px">`;
  for (const b of order) {
    const k = rows.get(b); const tot = [...k.values()].reduce((a, c) => a + c, 0);
    html += `<div class="mute" title="${tot} ${T("部")}">${esc(G[b][1])}</div>` + ys.map(y => { const n = k.get(y) || 0; return `<div class="c" title="${y} ${esc(G[b][1])} ${n} ${T("部")}" style="background:${n ? `rgba(43,94,194,${Math.min(1, .22 + n * .18)})` : '#ECEEE9'}"></div>`; }).join('');
  }
  html += `<div></div><div class="mute" style="grid-column:span ${ys.length};display:flex;justify-content:space-between"><span>${y0}</span><span>${y1}</span></div></div>`;
  return html;
}

const p4of = i => P[i][4];
function renderSide(i) {
  const dk = dByP().get(i), dw = dk != null ? new Set(deptIndex()[dk].map(x => x[0])).size : 0, deptFirst = dw > p4of(i);
  const p = P[i], mine = pw[i], E = draw.E;
  const rc = new Map(); for (const [, m] of mine) G.forEach((g, b) => { if (m & (1 << b)) rc.set(b, (rc.get(b) || 0) + 1); });
  const rtop = [...rc.entries()].sort((a, b) => b[1] - a[1]);
  const sc = new Map(); for (const [j] of mine) for (const s of W[j][5]) sc.set(s, (sc.get(s) || 0) + 1);
  const stop = [...sc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const upcoming = mine.filter(([j]) => W[j][3] > TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? -1 : 1);
  const recent = mine.filter(([j]) => W[j][3] <= TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1).slice(0, 6);
  const watched = watch.includes(p[0]);
  const pr = PRED[i];
  const wl = (arr) => arr.map(([j, m]) => `<li>${wlink(j)} <span class="mute">${wd(j, 7)} · ${esc(PLAT[W[j][4]] || '')} · ${esc(roles(m).join('/'))}</span>${isAdded(j, i) ? ' ' + kbadge : ''}</li>`).join('');
  let h = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:start">
    <div><h2>${esc(pname(i))}</h2><div class="mute">${pname(i) !== p[1] ? esc(p[1]) + ' · ' : ''}${p[0] < 0 ? `<a href="https://keyframe-staff-list.com/person/${-p[0]}" target="_blank" rel="noopener">${T("KFSL 页面")}</a> ${T("· 仅见于 KFSL")}` : `<a href="https://bgm.tv/person/${p[0]}" target="_blank" rel="noopener">${T("Bangumi 页面")}</a>`}</div></div>
    <button class="btn ${watched ? 'on' : ''}" data-w="${i}" aria-pressed="${watched}">${watched ? T("已关注") : T("关注")}</button></div>
  <div class="facts"><div><b>${p[4]}${dw ? ` <span class="mute" style="font-size:16px">+ ${dw}</span>` : ''}</b><span>${T("部作品")}${dw ? ' ' + T("（+ 其他部门）") : ''}</span></div><div><b>${p[5]}–${Math.min(p[6], 2027)}</b><span>${T("署名年份")}</span></div><div><b>${E ? E.cnt.size : 0}</b><span>${T("合作者（当前时间范围）")}</span></div></div>
  <div>${rtop.slice(0, 6).map(([b, n]) => `<span class="tag">${esc(G[b][1])} ${n}</span>`).join('')}</div>
  <p class="small" style="margin:10px 0 0">${T("所属班底：")}<b>${esc(teamName(p[3]))}</b>${p[3] < 0 ? T("（近十年作品不足 3 部，未参与分群）") : ''}</p>
  <div class="sec"><h3>${T("职业轨迹")}</h3><div class="tbl">${careerHeat(i)}</div></div>`;
  if (deptFirst) h += deptForPerson(i);
  if (upcoming.length) h += `<div class="sec"><h3>${T("已公布的未来作品")}</h3><ul class="wlist">${wl(upcoming)}</ul></div>`;
  h += `<div class="sec"><h3>${T("最近作品")}</h3><ul class="wlist">${wl(recent)}</ul></div>`;
  if (stop.length) h += `<div class="sec"><h3>${T("常合作的制作公司")}</h3>${stop.map(([s, n]) => `<div class="row"><div>${slink(s)}<div class="barbox"><div class="bar" style="width:${n / stop[0][1] * 100}%"></div></div></div><span>${n} ${T("部")}</span></div>`).join('')}</div>`;
  if (E && E.alters.length) h += `<div class="sec"><h3 title="${esc(T("按合作强度排序：同一条署名里人越少，这次合作分量越重。"))}">${T("合作最紧密（")}${E.ya}–${E.yb}${T("）")}</h3>${E.alters.slice(0, 8).map(([q, o]) => `<div class="row"><div>${plink(q)} <span class="mute small">${esc(T(REL[domRel(o)]))}</span></div><button class="lnk small" data-shared="${q}">${o.n} ${T("部 · 最近")} ${o.last}</button></div>`).join('')}</div>`;
  if (!deptFirst) h += deptForPerson(i);
  h += mentorHTML(i);
  h += `<div id="shared"></div>`;
  h += predHTML(i, pr);
  $('side').innerHTML = h;
}

function predHTML(i, pr) {
  const ev = INS.meta.collab_eval, sev = INS.meta.studio_ev;
  let h = `<div class="sec"><h3>${T("预测（未来两年）")}</h3>`;
  if (!pr || (!pr.c.length && !pr.s.length && !pr.g.length)) return h + `<p class="note">${T("近几年作品太少，没有可靠的预测。")}</p></div>`;
  if (pr.c.length) h += `<p class="small" style="margin:4px 0">${T("最可能再次共同署名的人")}</p>` + pr.c.map(([q, pb, n, last, r3]) => `<div class="row"><div>${plink(q)}<div class="barbox"><div class="bar" style="width:${pb * 100}%;background:var(--pink)"></div></div><span class="note">${T("已共同")} ${n} ${T("部，最近")} ${last} ${T("年，近三年")} ${r3} ${T("部")}</span></div><b>${pct(pb)}</b></div>`).join('') +
    '';
  if (pr.s.length) h += `<p class="small" style="margin:12px 0 4px">${T("下一部作品最可能来自的公司")}</p>` + pr.s.map(([s, v]) => `<div class="row"><div>${slink(s)}<div class="barbox"><div class="bar" style="width:${v * 100}%"></div></div></div><span>${pct(v)}</span></div>`).join('') +
    '';
  for (const [label, pb, nlo, nlo3, flo] of pr.g) {
    const e = INS.meta.prog_eval.find(x => x.label === label);
    h += `<div class="card" style="margin-top:10px;padding:12px"><b>${esc(T(label))}</b>${T("：未来三年首次担任的概率约")} <b style="color:var(--pink)">${pct(pb)}</b>
      <div class="note">${T("基准率")} ${pct(e.base)}</div></div>`;
  }
  return h + `</div>`;
}

function showShared(q) {
  const box = $('shared'); if (!box) return;
  if (q == null) { box.innerHTML = ''; return; }
  const E = draw.E, o = E.cnt.get(q); if (!o) return;
  const ws = [...o.w].sort((a, b) => W[a][3] < W[b][3] ? 1 : -1);
  const role = (p, j) => { const fl = W[j][6]; for (let k = 0; k < fl.length; k += 2) if (fl[k] === p) return roles(fl[k + 1]).join('/'); return ''; };
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${T("shared.with")} ${plink(q)} ${T("的共同作品（")}${E.ya}–${E.yb}${T("，")}${ws.length} ${T("部）")}</h3><ul class="wlist">${ws.map(j => { const e = sameEps(j, focus, q); return `<li>${wlink(j)} <span class="mute">${wd(j, 4)} · ${esc(pname(focus))}${T("：")}${esc(role(focus, j))}${T("；")}${esc(pname(q))}${T("：")}${esc(role(q, j))}</span>${(isAdded(j, focus) || isAdded(j, q)) ? ' ' + kbadge : ''}${e ? `<br><span class="small" style="color:var(--pink)">${e.length ? T("同集：") + esc(e.slice(0, 12).join(T("、"))) + (e.length > 12 ? (" " + T("等") + "") : '') : T("按集数据中没有同一集")}</span>` : ''}</li>`; }).join('')}</ul></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- watchlist ----------
function renderWatch() {
  const ids = watch.filter(id => byBgm?.has(id));
  if (!P) return;
  if (!ids.length) { $('watch').innerHTML = `<div class="card"><h3>${T("还没有关注任何人")}</h3><p class="small mute">${T("搜索或在关系图上点一个人，再点右上角的")}"${T("关注")}"${T("。可以先试试：")}${[12606, 12621, 3557, 2061].filter(x => byBgm.has(x)).map(x => plink(byBgm.get(x))).join(T("、"))}</p></div>`; return; }
  $('watch').innerHTML = ids.map(id => {
    const i = byBgm.get(id), mine = pw[i], pr = PRED[i];
    const up = mine.filter(([j]) => W[j][3] > TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? -1 : 1);
    const last = mine.filter(([j]) => W[j][3] <= TODAY).sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1)[0];
    return `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><h3>${plink(i)}</h3><button class="lnk small" data-w="${i}">${T("取消关注")}</button></div>
      <div class="small mute">${esc(roles(P[i][7]).slice(0, 3).join(' / '))} · ${P[i][4]} ${T("部")}</div>
      ${last ? `<p class="small" style="margin:8px 0 0">${T("最近：")}${wlink(last[0])} <span class="mute">${wd(last[0], 7)} · ${esc(roles(last[1]).join('/'))}</span></p>` : ''}
      ${up.length ? `<p class="small" style="margin:6px 0 0"><span class="tag new">${T("已公布")}</span>${up.map(([j, m]) => `${wlink(j)} <span class="mute">${wd(j, 7)} · ${esc(roles(m).join('/'))}</span>`).join(T("；"))}</p>` : ''}
      ${pr && pr.c.length ? `<p class="small" style="margin:6px 0 0">${T("最可能再合作：")}${pr.c.slice(0, 3).map(([q, pb]) => `${plink(q)} ${pct(pb)}`).join(T("，"))}</p>` : ''}
      ${pr && pr.s.length ? `<p class="small" style="margin:6px 0 0">${T("下一部最可能的公司：")}${slink(pr.s[0][0])} ${pct(pr.s[0][1])}</p>` : ''}
      ${pr && pr.g.length ? `<p class="small" style="margin:6px 0 0">${pr.g.map(([l, pb]) => `${esc(l)}${T("：")}${pct(pb)}`).join(T("；"))}</p>` : ''}</div>`;
  }).join('');
}

// ---------- structure ----------
function bars(rows, max) { return rows.map(([l, v, t]) => `<div class="row"><div>${l}<div class="barbox"><div class="bar" style="width:${v / max * 100}%"></div></div></div><span>${t}</span></div>`).join(''); }
function renderStructure() {
  const F = INS.flows, R = INS.retention;
  const a1 = R.find(r => r[0] === F[0][0]);
  $('flowTitle').textContent = a1 ? `${sname(F[0][0])} ${T("的主要人员，")}${pct(a1[3])} ${T("留了下来；")}${F[0][2].length} ${T("人去了")} ${sname(F[0][1])}` : T("行业结构");
  
  $('flows').innerHTML = bars(F.slice(0, 10).map(([a, b, ps]) => [`${slink(a)} → ${slink(b)}<div class="note" style="margin:2px 0 0">${ps.slice(0, 3).map(i => plink(i)).join(T("、"))}${ps.length > 3 ? (" " + T("等") + "") : ''}</div>`, ps.length, ps.length + (" " + T("人") + "")]), F[0][2].length);
  $('ret').innerHTML = bars(R.slice(0, 12).map(([s, st, lf, r]) => [slink(s), r, `${pct(r)} <span class="mute small">(${st}/${st + lf})</span>`]), 1);
  $('bridges').innerHTML = INS.bridges.slice(0, 10).map(b => `<div class="row"><div>${plink(b.i)} <span class="mute small">${esc(roles(P[b.i][7]).slice(0, 2).join('/'))}</span><div class="note" style="margin:0">${T("合作分布在")} ${b.ncl} ${T("个大群（第一层分群，各占 10% 以上）")}</div></div><b>${b.part.toFixed(2)}</b></div>`).join('');
  const snd = INS.bridges.slice(0, 10).filter(b => { const m = P[b.i][7], top = G.findIndex(g => g[0] === 'sound'), mu = G.findIndex(g => g[0] === 'music'); return (m & (1 << top)) || (m & (1 << mu)); }).length;
  
  $('hubs').innerHTML = bars(INS.hubs.slice(0, 10).map(x => [`${plink(x.i)} <span class="mute small">${esc(roles(P[x.i][7]).slice(0, 2).join('/'))}</span>`, x.deg, fmt(x.deg) + (" " + T("人") + "")]), INS.hubs[0].deg);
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
  
  const max = rows[0].n;
  $('studioList').innerHTML = `<table class="stack" style="width:100%;border-collapse:collapse"><thead><tr><th>${T("公司")}</th><th>${T("作品")}</th><th>${T("参与人员")}</th><th>${T("留任率")}</th><th>${T("主要班底")}</th></tr></thead><tbody>${rows.slice(0, 40).map((r, k) => `<tr${k >= 12 ? ' class="more"' : ''}><td>${slink(r.s)}<div class="barbox" style="max-width:220px"><div class="bar" style="width:${r.n / max * 100}%"></div></div></td><td>${r.n}</td><td>${fmt(r.staff)}</td><td>${r.ret == null ? '<span class="mute">—</span>' : pct(r.ret)}</td><td class="small">${esc(teamName(r.team))}</td></tr>`).join('')}</tbody></table>`;
}
function renderTeams() {
  const C = INS.comms;
  
  $('teamList').innerHTML = C.slice(0, 24).map((c, k) => `<div class="card${k >= 9 ? ' more' : ''}"><h3>${esc(teamName(c.id))}</h3>
    <div class="small mute">${fmt(c.size)} ${T("人 · 近十年")} ${fmt(c.credits)} ${T("条署名")}</div>
    <p class="small" style="margin:8px 0 4px">${T("核心成员：")}${(c.lead != null ? [c.lead, ...c.top.filter(x => x !== c.lead)] : c.top).slice(0, 6).map(i => plink(i)).join(T("、"))}</p>
    <p class="small" style="margin:4px 0">${T("公司：")}${c.studios.slice(0, 3).map(([s, n, sh]) => `${slink(s)} ${pct(sh)}`).join(T("，"))}</p>
    <p class="small" style="margin:4px 0">${T("代表作：")}${c.rep.map(j => wlink(j)).join(T("、"))}</p></div>`).join('');
}

function renderEvals() {
  const ev = INS.meta.collab_eval, sev = INS.meta.studio_ev;
  const cal = ev.calib.map(([lo, hi, n, pm, ym]) => `<div class="row"><div>${T("模型说")} ${pct(lo)}–${pct(Math.min(hi, 1))}<div class="barbox"><div class="bar" style="width:${pm * 100}%;background:var(--sky)"></div></div><div class="barbox"><div class="bar" style="width:${ym * 100}%;background:var(--pink)"></div></div></div><span class="small">${pct(pm)} / <b>${pct(ym)}</b></span></div>`).join('');
  $('evals').innerHTML = `
  <div class="card"><h3>${T("再次共同署名")}</h3><div class="big">${ev.auc.toFixed(2)}</div><div class="small mute">${T("AUC（0.5 为随机，1 为完美）")}</div></div>
  <div class="card"><h3>${T("概率校准")}</h3><p class="note" style="margin-top:0">${T("蓝")} = ${T("预测，粉")} = ${T("实际")}</p>${cal}</div>
  <div class="card"><h3>${T("下一部作品的公司")}</h3><div class="big">${pct(sev.top1)}</div><div class="small mute">${T("排第一的公司命中率（前三名")} ${pct(sev.top3)}${T("）")}</div></div>
  ${INS.meta.prog_eval.map(e => `<div class="card"><h3>${esc(T(e.label))}</h3><div class="big">${pct(e.base)}</div><div class="small mute">${T("三年内晋升的基准率")}</div></div>`).join('')}
  <div class="card" style="grid-column:1/-1"><h3>${T("未上映作品的人员预测")}</h3>
    <div class="tbl"><table><thead><tr><th>${T("职位")}</th><th>${T("测试作品")}</th><th>${T("概率最高者命中")}</th><th>${T("实际担任者落在前三名的比例")}</th><th>${T("模型给 ≥80% 时实际命中")}</th><th>${T("只知道公司时 ≥80% 命中")}</th></tr></thead><tbody>${Object.entries(W2.ev).map(([key, e]) => { const hi = e.calib.find(c => c[0] >= .8), h0 = W2.ev0?.[key]?.calib.find(c => c[0] >= .8); return `<tr><td>${esc(glabel(key))}</td><td>${e.works}</td><td>${pct(e.top1)}</td><td>${pct(e.rec3)}</td><td>${hi && hi[2] >= 10 ? `${pct(hi[4])} <span class="mute small">(${hi[2]})</span>` : `<span class="mute">${T("样本太少")}</span>`}</td><td>${h0 && h0[2] >= 10 ? `${pct(h0[4])} <span class="mute small">(${h0[2]})</span>` : `<span class="mute">${T("样本太少")}</span>`}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}

function renderAbout() {
  const m = INS.meta;
  $('about').innerHTML = `${T("数据：")}<a href="https://github.com/bangumi/Archive" target="_blank" rel="noopener">Bangumi</a>${T("（")}${esc(m.dump)}${T("）· ufotable 部分补充自")} <a href="https://keyframe-staff-list.com/" target="_blank" rel="noopener">KeyFrame Staff List</a>${T("（")}${esc([...new Set(m.kfsl.authors.flatMap(a => a.split(/,\s*/)))].filter(a => a && a !== 'Unknown').slice(0, 4).join(T("、")))} ${T("等整理）")}`;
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
    const y = wyear(k); if (!(y >= ya && y <= yb)) continue;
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
  const TS = teamScale(workTeam, E.alters.map(a => a[0]), j);
  
  $('teams').innerHTML = E.alters.length ? TS.legend : `<span class="mute small">${isUp(j) ? T("这部作品尚未上映，已公布的人员较少，还没有足够的共同署名。") : T("这个时间范围内没有共用人员的作品。")}</span>`;
  render({ focal: j, alters: E.alters, links: E.links, color: k => TS.col(workTeam(k)), label: k => wname(k).slice(0, 14), aria: wname,
    onNode: setWork, onEdge: showSharedWork,
    tip: d => `<b>${esc(wname(d.id))}</b><br>${wd(d.id, 7)} · ${esc(PLAT[W[d.id][4]] || '')}${W[d.id][5].length ? ' · ' + esc(sname(W[d.id][5][0])) : ''}<br>${d.focal ? `${E.staff.size} ${T("位制作人员")}` : `${T("共用制作人员")} ${d.n} ${T("人")}`}` });
  draw.E = E;
}
function setWork(j, push = true) {
  mode = 'w'; focus = j; $('sameep').disabled = true; nav('w', j);
  if (push) { history.replaceState(null, '', '#w-' + W[j][0]); track('w', W[j][0], T("作品：") + wname(j)); }
  draw(); renderWork(j);
  if (push) reveal();
}
function renderWork(j) {
  const w = W[j], E = draw.E, staff = workStaff(j, 0), up = isUp(j), k = kf(j);
  const rel = W2.rel[j], pred = W2.up[j];
  const names = (key, max) => { const b = gbit(key), l = [...staff.entries()].filter(([, m]) => m & b).map(([p]) => p); return [l, l.slice(0, max).map(p => plink(p)).join(T("、")) + (l.length > max ? ` ${T("等")} ${l.length} ${T("人")}` : '')]; };
  let h = `<div><h2>${esc(wname(j))}</h2><div class="mute">${wname(j) !== w[1] ? esc(w[1]) + ' · ' : ''}${[wd(j, 10), esc(PLAT[w[4]] || ''), w[5].map(t => slink(t)).join(' / '), wext(j)].filter(Boolean).join(' · ')}</div>
    <div style="margin-top:6px">${up ? `<span class="tag new">${T("尚未上映")}</span>` : ''}${k ? kbadge : ''}</div></div>
  <div class="facts"><div><b>${staff.size}</b><span>${T("位制作人员（收录职位）")}</span></div><div><b>${names('ka', 0)[0].length}</b><span>${T("位原画")}</span></div><div><b>${k ? k.e.filter(e => e[0] !== 'Overview').length : '—'}</b><span>${k ? T("个分集/段落（KFSL）") : T("分集数据")}</span></div></div>`;
  const mainRows = MAIN.map(key => { const [l, t] = names(key, 6); return l.length ? `<div style="margin:5px 0"><span class="tag">${esc(glabel(key))}</span> ${t}</div>` : ''; }).join('');
  h += `<div class="sec"><h3>${T("主要制作人员")}</h3>${mainRows || `<p class="note">${T("还没有公布主要制作人员。")}</p>`}</div>`;
  const manyRows = MANY.map(key => { const [l, t] = names(key, 40); return l.length ? `<details style="margin:4px 0"><summary class="small" style="cursor:pointer;min-height:32px"><span class="tag">${esc(glabel(key))}</span>${l.length} ${T("人")}</summary><div class="small" style="padding:4px 0 8px">${t}</div></details>` : ''; }).join('');
  if (manyRows) h += `<div class="sec"><h3>${T("作画、分镜等多人职位")}</h3>${manyRows}</div>`;
  if (rel && (rel[0].length || rel[1].length || rel[2].length)) {
    const chip = l => l.slice().sort((a, b) => W[a][3] < W[b][3] ? -1 : 1).map(x => `<div class="row"><div>${wlink(x)}</div><span class="mute small">${wd(x, 4)}</span></div>`).join('');
    h += `<div class="sec"><h3>${T("系列关系")}</h3>${rel[0].length ? `<p class="small" style="margin:4px 0"><b>${T("前作")}</b></p>${chip(rel[0])}` : ''}${rel[1].length ? `<p class="small" style="margin:8px 0 4px"><b>${T("续作")}</b></p>${chip(rel[1])}` : ''}${rel[2].length ? `<p class="small" style="margin:8px 0 4px"><b>${T("番外、总集篇等")}</b></p>${chip(rel[2])}` : ''}</div>`;
  }
  if (up) {
    h += `<div class="sec"><h3>${T("人员预测（尚未公布的职位）")}</h3>`;
    const roles = pred ? Object.entries(pred.p) : [];
    if (roles.length && pred.so) h += `<p class="note" style="margin-top:0">${T("仅依据制作公司")}${roles.every(([, l]) => l[0][1] < .3) ? T("，可靠性低") : ''}${T("。")}</p>`;
    if (!roles.length) h += `<p class="note">${T("信息不足，暂无预测。")}</p>`;
    else {
      h += roles.sort((a, b) => MAIN.indexOf(a[0]) - MAIN.indexOf(b[0])).map(([key, l]) => {
        const ev = l[0][1] >= .5 && (pred.so ? W2.ev0 : W2.ev)[key]; const hi = ev && ev.calib.find(c => c[0] >= .8);
        return `<div class="card" style="padding:10px 12px;margin:8px 0"><b>${esc(glabel(key))}</b>${l.map(([p, pb, inpq, dc, sc]) => `<div class="row"><div>${plink(p)}<div class="barbox"><div class="bar" style="width:${pb * 100}%;background:var(--pink)"></div></div><span class="note">${[inpq ? T("前作同职") : '', dc ? `${T("导演合作")} ${dc}` : '', sc ? `${T("该社")} ${sc} ${T("部")}` : ''].filter(Boolean).join(' · ')}</span></div><b>${pct(pb)}</b></div>`).join('')}
          ${ev ? `<p class="note" style="margin:4px 0 0">${hi ? `${T("回测：≥80% 时命中")} ${pct(hi[4])}` : `${T("回测：首选命中")} ${pct(ev.top1)}`}</p>` : ''}</div>`;
      }).join('');
    }
    h += `</div>`;
  }
  const tc = new Map(); for (const [p] of staff) { const t = P[p][3]; if (t >= 0) tc.set(t, (tc.get(t) || 0) + 1); }
  const tt = [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (tt.length) h += `<div class="sec"><h3>${T("人员来自哪些班底")}</h3>${bars(tt.map(([t, n]) => [esc(teamName(t)), n, `${n} ${T("人")}`]), tt[0][1])}</div>`;
  if (k && k.e.length > 1) {
    const rowsE = k.e.filter(e => e[0] !== 'Overview').map(([name, , fl]) => {
      const pick = key => { const b = gbit(key), o = []; for (let i = 0; i < fl.length; i += 2) if (fl[i + 1] & b) o.push(fl[i]); return o; };
      const cell = l => l.slice(0, 4).map(p => plink(p)).join(T("、")) + (l.length > 4 ? ` ${T("等")}${l.length}${T("人")}` : '');
      return `<tr><td>${esc(name)}</td><td>${cell(pick('sb'))}</td><td>${cell(pick('ep'))}</td><td>${cell(pick('ad'))}</td></tr>`;
    }).join('');
    h += `<div class="sec"><details><summary style="cursor:pointer;min-height:36px"><b>${T("逐集人员表")}</b> <span class="mute small">${T("来自 KeyFrame Staff List")}</span></summary>
      <div class="tbl"><table class="small" style="margin-top:6px"><thead><tr><th style="text-align:start">${T("集")}</th><th style="text-align:start">${T("分镜")}</th><th style="text-align:start">${T("演出")}</th><th style="text-align:start">${T("作画监督")}</th></tr></thead><tbody>${rowsE}</tbody></table></div></details></div>`;
  }
  if (E.alters.length) h += `<div class="sec"><h3>${T("共用人员最多的作品")}</h3>${E.alters.slice(0, 8).map(([x, o]) => `<div class="row"><div>${wlink(x)} <span class="mute small">${wd(x, 4)}</span></div><button class="lnk small" data-sharedwork="${x}">${o.n} ${T("人")}</button></div>`).join('')}</div>`;
  h += deptForWork(j);
  if (W2.kfl?.[j]) h += `<div class="sec"><h3>${T("KFSL 完整人员表")}</h3><div id="kfull"><button class="btn" data-kfull="${j}">${T("显示全部署名")}</button></div></div>`;
  h += `<div id="shared"></div>`;
  $('side').innerHTML = h;
}
function showSharedWork(x) {
  const box = $('shared'); if (!box) return;
  if (x == null) { box.innerHTML = ''; return; }
  const a = workStaff(focus, 0), b = workStaff(x, 0);
  const rows = [...a.keys()].filter(p => b.has(p)).sort((p, q) => P[q][4] - P[p][4]);
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${esc(wname(focus))} ${T("与")} ${wlink(x)} ${T("共用的人员（")}${rows.length} ${T("人）")}</h3>
    <ul class="wlist">${rows.slice(0, 60).map(p => `<li>${plink(p)} <span class="mute small">${T("这边：")}${esc(roles(a.get(p)).join('/'))}${T("；那边：")}${esc(roles(b.get(p)).join('/'))}</span></li>`).join('')}</ul>${rows.length > 60 ? `<p class="note">${T("只列出作品最多的 60 人。")}</p>` : ''}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function renderUpcoming() {
  const all = W.map((w, j) => j).filter(j => isUp(j)), ups = all.filter(j => W[j][3] !== TBD).sort((a, b) => W[a][3] < W[b][3] ? -1 : 1), tbd = all.filter(j => W[j][3] === TBD);
  const withP = ups.filter(j => W2.up[j] && Object.keys(W2.up[j].p).length).length;
  
  const top = (j, key) => { const p = W2.up[j]?.p[key]; return p && p.length && p[0][1] >= .3 ? `${plink(p[0][0])} <span class="mute small">${pct(p[0][1])}</span>` : ''; };
  const ann = (j, key) => { const st = workStaff(j, gbit(key)); return [...st.keys()].slice(0, 2).map(p => plink(p)).join(T("、")); };
  const cell = (j, key) => ann(j, key) || (top(j, key) ? `<span class="tag new" style="margin-right:4px">${T("预测")}</span>${top(j, key)}` : '<span class="mute">—</span>');
  const tbl = (L, id) => `<table><thead><tr><th>${T("上映")}</th><th>${T("作品")}</th><th>${T("制作公司")}</th><th>${T("导演")}</th><th>${T("系列构成")}</th><th>${T("人物设定")}</th><th>${T("音乐")}</th></tr></thead><tbody>${L.slice(0, 60).map((j, k) => `<tr${k >= 12 ? ' class="more"' : ''}><td class="small">${wd(j, 10)}</td><td>${wlink(j)}</td><td class="small">${W[j][5].map(t => slink(t)).join(' / ') || `<span class="mute">${T("未公布")}</span>`}</td><td class="small">${ann(j, 'dir') || `<span class="mute">${T("未公布")}</span>`}</td><td class="small">${cell(j, 'comp')}</td><td class="small">${cell(j, 'cd')}</td><td class="small">${cell(j, 'music')}</td></tr>`).join('')}</tbody></table>`;
  $('upList').innerHTML = tbl(ups);
  $('tbdList').innerHTML = tbl(tbd);
}

// ---------- KFSL-only departments (ufotable works): photography, 3DCG, tools, backgrounds, ink & paint, in-between, production desk, AD assistants ----------
const DEPTS = ['photo_s', 'tool', 'cg_s', 'bg', 'paint', 'douga', 'adhelp', 'desk', 'edit_s'];
// one line per work, departments joined
const byWork = l => { const m = new Map(); for (const [j, d] of l) m.set(j, [...(m.get(j) || []), d]); return [...m.entries()].sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1); };
const DLAB = { photo_s: '摄影（合成）', tool: '工具开发', cg_s: '3DCG', bg: '背景', paint: '上色·检查', douga: '动画（中割）', adhelp: '作监补佐', desk: '制作进行', edit_s: '编辑' };
const dname = k => { const p = DEPT.people[k]; return p[3] >= 0 ? pname(p[3]) : (LANG === 'en' && p[1] ? p[1] : p[0]); };
const dlink = k => { const p = DEPT.people[k]; return p[3] >= 0 ? plink(p[3]) : `<button class="lnk" data-k="${k}">${esc(dname(k))}</button>`; };
function deptIndex() {
  if (dpw) return dpw;
  dpw = DEPT.people.map(() => []);
  for (const j in DEPT.works) for (const [d, l] of Object.entries(DEPT.works[j])) for (const k of l) dpw[k].push([+j, d]);
  return dpw;
}
const dByP = () => { if (!deptIndex.byP) { deptIndex.byP = new Map(); DEPT.people.forEach((p, k) => { if (p[3] >= 0) deptIndex.byP.set(p[3], k); }); } return deptIndex.byP; };
function mentorHTML(i) {
  const M = DEPT?.mentor; if (!M) return '';
  const me = M[i], mine = Object.entries(M).filter(([, v]) => v[0] === i);
  if (!me && !mine.length) return '';
  let h = `<div class="sec"><h3>${T("同集作监关系")} <span class="mute small">${T("ufotable 逐集数据")}</span></h3>`;
  if (me) h += `<p class="small" style="margin:4px 0">${T("升任作监前，最常同集的作监")}：${plink(me[0])}（${me[2]} ${T("集中的")} ${me[1]} ${T("集")}）</p>`;
  if (mine.length) h += `<p class="small" style="margin:4px 0">${T("在同集担任作监、后来也升任作监的人")}：${mine.map(([k, v]) => `${plink(+k)}（${v[3]}）`).join(T("、"))}</p>`;
  return h + `</div>`;
}
function deptForWork(j) {
  const d = DEPT.works[j]; if (!d) return '';
  return `<div class="sec"><h3>${T("其他部门")} <span class="mute small">${T("仅 KFSL 记录")}</span></h3>` + DEPTS.filter(x => d[x]).map(x =>
    `<details style="margin:4px 0"><summary class="small" style="cursor:pointer;min-height:32px"><span class="tag">${esc(T(DLAB[x]))}</span>${d[x].length} ${T("人")}</summary><div class="small" style="padding:4px 0 8px">${d[x].map(dlink).join(T("、"))}</div></details>`).join('') + `</div>`;
}
function deptForPerson(i) {
  const k = dByP().get(i); if (k == null) return '';
  const l = deptIndex()[k]; if (!l.length) return '';
  return `<div class="sec"><h3>${T("其他部门的工作")} <span class="mute small">${T("仅 KFSL 记录")}</span></h3><p style="margin:4px 0 8px"><button class="btn" data-kv="${k}">${T("看同部门同事关系图")}</button></p><ul class="wlist">${byWork(l).map(([j, ds]) => `<li>${wlink(j)} <span class="mute small">${wd(j, 4)} · ${ds.map(d => esc(T(DLAB[d]))).join('/')}</span></li>`).join('')}</ul></div>`;
}
// colleagues = people credited in the same department on the same work
function dego(k) {
  const [ya, yb] = $('range').value.split('-').map(Number), N = +$('topn').value, cnt = new Map();
  for (const [j, d] of deptIndex()[k]) { if (!inRange(j, ya, yb)) continue;
    for (const q of DEPT.works[j][d]) if (q !== k) { const o = cnt.get(q) || { n: 0, d: new Set(), w: [] }; o.n++; o.d.add(d); o.w.push(j); cnt.set(q, o); } }
  const alters = [...cnt.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, N);
  return { alters, links: alters.map(([q, o]) => ({ source: k, target: q, n: o.n, ego: true })), cnt, ya, yb };
}
const DCOL = { photo_s: '#1C8C8C', tool: '#7D4CB0', cg_s: '#2B5EC2', bg: '#3E8E4F', paint: '#8B5A2B', douga: '#E08A1E', adhelp: '#D23A2A', desk: '#56708A', edit_s: '#D9578F' };
const mainDept = k => { const c = {}; for (const [, d] of deptIndex()[k]) c[d] = (c[d] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; };
function drawDept() {
  const k = focus, E = dego(k), used = new Set(E.alters.map(([q]) => mainDept(q)));
  $('teams').innerHTML = E.alters.length ? DEPTS.filter(d => used.has(d)).map(d => `<span class="chip" role="button" tabindex="0" data-col="${DCOL[d]}"><span class="dot" style="background:${DCOL[d]}"></span>${esc(T(DLAB[d]))}</span>`).join('') : `<span class="mute small">${T("这个时间范围内没有记录。")}</span>`;
  render({ focal: k, alters: E.alters, links: E.links, color: q => DCOL[mainDept(q)] || '#B9BDC1', label: q => dname(q).slice(0, 12), aria: dname,
    onNode: q => setDept(q, true, true), onEdge: showDeptShared,
    tip: d => `<b>${esc(dname(d.id))}</b><br>${d.focal ? esc(T(DLAB[mainDept(d.id)] || '')) : `${T("同部门共事")} ${d.n} ${T("部")} · ${[...E.cnt.get(d.id).d].map(x => esc(T(DLAB[x]))).join('/')}`}` });
  draw.E = E;
}
function setDept(k, push = true, force = false) {
  const p = DEPT.people[k]; if (p[3] >= 0 && !force) return setFocus(p[3], push);
  mode = 'k'; focus = k; $('sameep').disabled = true; nav('k', k);
  if (push) { history.replaceState(null, '', '#k-' + k); track('k', k, T("人物：") + dname(k)); }
  draw(); renderDept(k);
  if (push) reveal();
}
function renderDept(k) {
  const p = DEPT.people[k], l = deptIndex()[k].slice().sort((a, b) => W[a[0]][3] < W[b[0]][3] ? 1 : -1), E = draw.E;
  const ys = l.map(([j]) => wyear(j)).filter(Number.isFinite);
  let h = `<div><h2>${esc(dname(k))}</h2><div class="mute">${p[1] && p[1] !== dname(k) ? esc(p[1]) + ' · ' : ''}${esc([...new Set(l.map(x => T(DLAB[x[1]])))].join(' / '))}${p[2] ? ` · <a href="https://keyframe-staff-list.com/person/${encodeURIComponent(p[2])}" target="_blank" rel="noopener">${T("KFSL 页面")}</a>` : ''}</div>
    <div style="margin-top:6px"><span class="tag">${T("仅 KFSL 记录")}</span>${p[3] >= 0 ? ` <button class="lnk small" data-p="${p[3]}">${T("主要职位的人物页")}</button>` : ''}</div></div>
    <div class="facts"><div><b>${new Set(l.map(x => x[0])).size}</b><span>${T("部作品")}</span></div><div><b>${ys.length ? Math.min(...ys) + '–' + Math.max(...ys) : '—'}</b><span>${T("署名年份")}</span></div><div><b>${E.cnt.size}</b><span>${T("位同部门同事")}</span></div></div>
    <div class="sec"><h3>${T("参与作品")}</h3><ul class="wlist">${byWork(l).map(([j, ds]) => `<li>${wlink(j)} <span class="mute small">${wd(j, 4)} · ${ds.map(d => esc(T(DLAB[d]))).join('/')}</span></li>`).join('')}</ul></div>`;
  if (E.alters.length) h += `<div class="sec"><h3>${T("最常一起的同部门同事")}</h3>${E.alters.slice(0, 10).map(([q, o]) => `<div class="row"><div>${dlink(q)}</div><span>${o.n} ${T("部")}</span></div>`).join('')}</div>`;
  h += `<div class="note">${T("这些署名只来自 KeyFrame Staff List 对 ufotable 作品的记录，Bangumi 上没有对应条目。")}</div><div id="shared"></div>`;
  $('side').innerHTML = h;
}
function showDeptShared(q) {
  const box = $('shared'); if (!box) return; if (q == null) { box.innerHTML = ''; return; }
  const o = draw.E.cnt.get(q); if (!o) return;
  box.innerHTML = `<div class="sec card" style="padding:12px"><h3>${esc(dname(focus))} — ${dlink(q)}</h3><ul class="wlist">${[...new Set(o.w)].map(j => `<li>${wlink(j)} <span class="mute small">${wd(j, 4)}</span></li>`).join('')}</ul></div>`;
}

// ---------- full KFSL staff table (every role, person and company; uncredited marked), loaded on demand ----------
let deptByAid = null;
async function showFull(j) {
  const box = $('kfull'); if (!box) return;
  box.innerHTML = `<span class="mute small">${T("正在载入数据…")}</span>`;
  if (!deptByAid) { deptByAid = new Map(); DEPT.people.forEach((p, k) => { if (p[2]) deptByAid.set(p[2], k); }); }
  const sByName = new Map(S.map((s, i) => [s[1], i]));
  let h = '';
  for (const sl of W2.kfl[j]) {
    let d; try { d = await (await fetch(`kfsl/${encodeURIComponent(sl)}.json`)).json(); } catch (e) { h += `<p class="note">${T("数据载入失败：")}${esc(sl)}</p>`; continue; }
    const who = r => { const [, , ja, en, aid, pid, isS] = r; const nm = LANG === 'en' && en ? en : (ja || en);
      if (isS) { const si = sByName.get(ja) ?? sByName.get(en); return si != null ? slink(si) : esc(nm); }
      if (pid != null && byBgm.has(pid)) return plink(byBgm.get(pid));
      if (aid && deptByAid.has(aid)) return dlink(deptByAid.get(aid));
      return aid ? `<a href="https://keyframe-staff-list.com/person/${encodeURIComponent(aid)}" target="_blank" rel="noopener">${esc(nm)}</a>` : esc(nm); };
    const cats = new Map(); for (const r of d.rows) { if (!cats.has(r[0])) cats.set(r[0], []); cats.get(r[0]).push(r); }
    const multi = d.menus.length > 1;
    h += `${W2.kfl[j].length > 1 ? `<p class="small" style="margin:8px 0 2px"><b>${esc(d.t)}</b></p>` : ''}<p class="note" style="margin:2px 0 6px">${d.rows.length} ${T("条署名")}${d.au ? ` · ${T("整理")}：${esc(d.au)}` : ''} · ${kfslLink(sl)}</p>`;
    h += [...cats.entries()].map(([cat, rows]) => {
      const byRole = new Map(); for (const r of rows) { if (!byRole.has(r[1])) byRole.set(r[1], []); byRole.get(r[1]).push(r); }
      return `<details style="margin:3px 0"><summary class="small" style="cursor:pointer;min-height:32px"><b>${esc(cat)}</b> <span class="mute">${rows.length}</span></summary><div class="tbl"><table class="small"><tbody>${[...byRole.entries()].map(([role, rs]) =>
        `<tr><td style="white-space:nowrap;color:var(--mute)">${esc(role)}</td><td>${rs.map(r => `${who(r)}${r[7] ? ` <span class="tag">${T("未署名")}</span>` : ''}${r[9] ? ` <span class="tag" style="border-color:var(--pink);color:var(--pink)" title="${esc(T("KFSL 原表此条有误，不计入关系图"))}">${T("存疑")}</span>` : ''}${multi && r[8].length < d.menus.length ? ` <span class="mute">(${r[8].map(e => esc(d.menus[e])).join(', ')})</span>` : ''}`).join(T("、"))}</td></tr>`).join('')}</tbody></table></div></details>`;
    }).join('');
  }
  box.innerHTML = h;
}

// ---------- load ----------
(async () => {
  let got = 0; const total = 13.2e6;
  const tick = n => { got += n; $('load').textContent = `${T("正在载入数据…")} ${(got / 1e6).toFixed(1)} ${T("/ 约")} ${(total / 1e6).toFixed(0)} MB`; };
  try {
    [INS, S, P, W, PRED, W2, COMP, DEPT] = await Promise.all(['insights.json', 'studios.json', 'people.json', 'works.json', 'pred.json', 'works2.json', 'comp.json', 'dept.json'].map(u => getJSON(u, tick)));
    for (const r of COMP.extra) S.push(r);
    $('load').textContent = `${T("数据截至")} ${INS.meta.dump.replace('dump-', '')}${T("（Bangumi 官方导出）")}`;
    if (INS.meta.built) TODAY = INS.meta.built;
    for (const r of W2.tbd || []) { r[3] = TBD; W.push(r); }
    for (const r of W2.kw || []) W.push(r);  // ufotable works known only from KFSL (game animation, CMs, MVs, specials)
    if (LANG === 'en') try { NEN = await getJSON('names_en.json', () => {}); } catch (e) {}
    init();
  } catch (e) { $('load').textContent = T("数据载入失败：") + e.message; console.error(e); }
})();
}
