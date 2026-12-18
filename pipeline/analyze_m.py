"""Graph analytics + backtested predictions. Outputs analysis.pkl"""
import pickle, collections, numpy as np, igraph as ig, json, math
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

B = pickle.load(open('/home/claude/work/base_merged.pkl', 'rb'))
keep, pmask, persons = B['keep'], B['pmask'], B['persons']
staff = B['staff_ids']; PI = {p: i for i, p in enumerate(staff)}; P = len(staff)
works = B['work_ids']; WI = {s: i for i, s in enumerate(works)}
wyear = np.array([int(keep[s]['d'][:4]) for s in works], dtype=np.int16)
GKEYS = [k for k, _ in B['GROUPS']]; BIT = {k: 1 << i for i, k in enumerate(GKEYS)}

# credit arrays
cw, cp, cm = [], [], []
for (p, s), m in pmask.items():
    if p in PI:
        cw.append(WI[s]); cp.append(PI[p]); cm.append(m)
cw = np.array(cw, np.int32); cp = np.array(cp, np.int32); cm = np.array(cm, np.int32)
order = np.lexsort((cp, cw)); cw, cp, cm = cw[order], cp[order], cm[order]
starts = np.searchsorted(cw, np.arange(len(works) + 1))
print('credits', len(cw))

def pairs_for(ymin, ymax):
    """all co-credit pairs (a<b) on works with year in [ymin,ymax]; returns keys, years, newman weights"""
    ks, ys, ws = [], [], []
    for w in np.nonzero((wyear >= ymin) & (wyear <= ymax))[0]:
        mem = cp[starts[w]:starts[w + 1]]
        n = len(mem)
        if n < 2:
            continue
        a, b = np.triu_indices(n, 1)
        ks.append(mem[a].astype(np.int64) * P + mem[b]); ys.append(np.full(len(a), wyear[w], np.int16))
        ws.append(np.full(len(a), 1.0 / (n - 1), np.float32))
    return np.concatenate(ks), np.concatenate(ys), np.concatenate(ws)

def aggregate(k, y, w, T):
    o = np.argsort(k, kind='stable'); k, y, w = k[o], y[o], w[o]
    uk, idx, cnt = np.unique(k, return_index=True, return_counts=True)
    last = np.maximum.reduceat(y, idx)
    rec3 = np.add.reduceat((y >= T - 2).astype(np.int32), idx)
    rec5 = np.add.reduceat((y >= T - 4).astype(np.int32), idx)
    wsum = np.add.reduceat(w, idx)
    return uk, cnt, last, rec3, rec5, wsum

def activity(T, span=3):
    a = np.zeros(P, np.int32)
    sel = (wyear[cw] >= T - span + 1) & (wyear[cw] <= T)
    np.add.at(a, cp[sel], 1); return a

def pair_dataset(T, horizon=2, label=True):
    k, y, w = pairs_for(2000, T)
    uk, cnt, last, rec3, rec5, wsum = aggregate(k, y, w, T)
    act = activity(T); a = uk // P; b = uk % P
    m = (act[a] > 0) & (act[b] > 0)           # both active recently
    uk, cnt, last, rec3, rec5, wsum, a, b = uk[m], cnt[m], last[m], rec3[m], rec5[m], wsum[m], a[m], b[m]
    X = np.column_stack([np.log1p(cnt), T - last, np.log1p(rec3), np.log1p(rec5), np.log1p(wsum * 10),
                         np.log1p(act[a]), np.log1p(act[b])]).astype(np.float32)
    yv = None
    if label:
        fk, _, _ = pairs_for(T + 1, T + horizon); yv = np.isin(uk, np.unique(fk)).astype(np.int8)
    return dict(uk=uk, X=X, y=yv, cnt=cnt, last=last, rec3=rec3)

# ---------- collaboration backtest ----------
tr = pair_dataset(2020); te = pair_dataset(2022)
lr = LogisticRegression(max_iter=500, C=1.0)
rng = np.random.default_rng(0)
sub = rng.choice(len(tr['y']), size=min(3_000_000, len(tr['y'])), replace=False)
lr.fit(tr['X'][sub], tr['y'][sub])
pt = lr.predict_proba(te['X'])[:, 1]
auc = roc_auc_score(te['y'], pt)
# calibration bins
bins = [0, .05, .1, .2, .3, .5, .7, 1.01]; calib = []
for lo, hi in zip(bins[:-1], bins[1:]):
    s = (pt >= lo) & (pt < hi)
    if s.sum(): calib.append([lo, min(hi, 1), int(s.sum()), float(pt[s].mean()), float(te['y'][s].mean())])
# precision@k per person on test: of each active person's top-5 predicted partners, how many co-credited
a_te = te['uk'] // P; b_te = te['uk'] % P
def prec_at_k(probs, y, a, b, k=5, minpos=1):
    idx = np.concatenate([np.arange(len(a)), np.arange(len(a))]); who = np.concatenate([a, b])
    o = np.lexsort((-probs[idx], who)); who, idx = who[o], idx[o]
    st = np.searchsorted(who, np.unique(who)); en = np.append(st[1:], len(who))
    hits = []; base = []
    for s0, e0 in zip(st, en):
        yy = y[idx[s0:e0]]
        if yy.sum() >= minpos and e0 - s0 >= 10:
            hits.append(yy[:k].mean()); base.append(yy.mean())
    return float(np.mean(hits)), float(np.mean(base)), len(hits)
p5, base5, npers = prec_at_k(pt, te['y'], a_te, b_te)
# naive baseline: rank by shared count recency (rec3 then cnt)
naive = te['rec3'] * 1000 + te['cnt']
p5n, _, _ = prec_at_k(naive.astype(float), te['y'], a_te, b_te)
collab_eval = dict(auc=float(auc), calib=calib, p5=p5, p5_naive=p5n, base=base5, npers=npers,
                   n_pairs=int(len(te['y'])), pos_rate=float(te['y'].mean()), train_T=2020, test_T=2022)
print('collab', collab_eval)

# final model trained on T=2022 (labels 2023-24), applied at T=2026
lr2 = LogisticRegression(max_iter=500); sub = rng.choice(len(te['y']), size=min(3_000_000, len(te['y'])), replace=False)
lr2.fit(te['X'][sub], te['y'][sub])
cur = pair_dataset(2026, label=False)
pc = lr2.predict_proba(cur['X'])[:, 1]
a_c = cur['uk'] // P; b_c = cur['uk'] % P
# top 8 per person
collab_pred = collections.defaultdict(list)
idx = np.concatenate([np.arange(len(a_c))] * 2); who = np.concatenate([a_c, b_c]); oth = np.concatenate([b_c, a_c])
o = np.lexsort((-pc[idx], who)); who, idx, oth = who[o], idx[o], oth[o]
st = np.searchsorted(who, np.unique(who)); en = np.append(st[1:], len(who))
for s0, e0 in zip(st, en):
    for j in range(s0, min(e0, s0 + 8)):
        i = idx[j]
        collab_pred[int(who[j])].append([int(oth[j]), round(float(pc[i]), 3), int(cur['cnt'][i]), int(cur['last'][i]), int(cur['rec3'][i])])
del tr, te

# ---------- studio prediction ----------
studio_of = B['studio_of']; SI = {s: i for i, s in enumerate(B['studio_ids'])}
wst = [[SI[x] for x in studio_of.get(s, [])] for s in works]
def studio_scores(T, span=5):
    sc = collections.defaultdict(lambda: collections.defaultdict(float))
    sel = np.nonzero((wyear[cw] >= T - span + 1) & (wyear[cw] <= T))[0]
    for j in sel:
        for st_ in wst[cw[j]]:
            sc[int(cp[j])][st_] += 0.7 ** (T - wyear[cw[j]])
    return sc
def studio_eval(T, h=2):
    sc = studio_scores(T); fut = collections.defaultdict(set)
    sel = np.nonzero((wyear[cw] > T) & (wyear[cw] <= T + h))[0]
    for j in sel:
        fut[int(cp[j])].update(wst[cw[j]])
    hit1 = []; hit3 = []
    for p, d in sc.items():
        if fut.get(p) and sum(d.values()) > 0:
            r = sorted(d, key=d.get, reverse=True)
            hit1.append(r[0] in fut[p]); hit3.append(bool(set(r[:3]) & fut[p]))
    return dict(T=T, top1=float(np.mean(hit1)), top3=float(np.mean(hit3)), n=len(hit1))
studio_ev = studio_eval(2022); print('studio', studio_ev)
sc26 = studio_scores(2026)
studio_pred = {p: [[s, round(v / sum(d.values()), 3)] for s, v in sorted(d.items(), key=lambda x: -x[1])[:4]]
               for p, d in sc26.items()}

# ---------- role progression ----------
TRANS = [('ka', 'ad', '原画 → 作画监督'), ('ad', 'cd|cad', '作画监督 → 人物设定/总作画监督'),
         ('sb|ep', 'dir', '分镜/演出 → 导演')]
def bitsof(spec): return sum(BIT[x] for x in spec.split('|'))
def prog_data(T, lo, hi, h=3):
    lob, hib = bitsof(lo), bitsof(hi)
    first_hi = np.full(P, 9999, np.int16); first_lo = np.full(P, 9999, np.int16)
    m_hi = (cm & hib) > 0; m_lo = (cm & lob) > 0
    np.minimum.at(first_hi, cp[m_hi], wyear[cw[m_hi]]); np.minimum.at(first_lo, cp[m_lo], wyear[cw[m_lo]])
    n_lo = np.zeros(P, np.int32); n_lo3 = np.zeros(P, np.int32)
    s = m_lo & (wyear[cw] <= T); np.add.at(n_lo, cp[s], 1)
    s3 = s & (wyear[cw] >= T - 2); np.add.at(n_lo3, cp[s3], 1)
    elig = (n_lo3 >= 2) & (first_hi > T) & (first_lo <= T)
    X = np.column_stack([np.log1p(n_lo), np.log1p(n_lo3), T - first_lo]).astype(np.float32)
    y = ((first_hi > T) & (first_hi <= T + h)).astype(np.int8)
    return elig, X, y, n_lo, n_lo3, first_lo
prog_eval = []; prog_pred = collections.defaultdict(list)
for lo, hi, label in TRANS:
    e1, X1, y1, *_ = prog_data(2017, lo, hi); e2, X2, y2, *_ = prog_data(2020, lo, hi)
    m = LogisticRegression(max_iter=300).fit(X1[e1], y1[e1])
    pp = m.predict_proba(X2[e2])[:, 1]
    auc_ = roc_auc_score(y2[e2], pp) if 0 < y2[e2].mean() < 1 else float('nan')
    cal = []
    for a_, b_ in [(0, .1), (.1, .2), (.2, .35), (.35, 1.01)]:
        s = (pp >= a_) & (pp < b_)
        if s.sum(): cal.append([a_, min(b_, 1), int(s.sum()), float(pp[s].mean()), float(y2[e2][s].mean())])
    prog_eval.append(dict(label=label, lo=lo, hi=hi, auc=float(auc_), base=float(y2[e2].mean()), n=int(e2.sum()), calib=cal))
    m2 = LogisticRegression(max_iter=300).fit(X2[e2], y2[e2])
    e3, X3, _, n_lo, n_lo3, first_lo = prog_data(2026, lo, hi)
    p3 = m2.predict_proba(X3)[:, 1]
    for i in np.nonzero(e3)[0]:
        prog_pred[int(i)].append([label, round(float(p3[i]), 3), int(n_lo[i]), int(n_lo3[i]), int(first_lo[i])])
print('prog', prog_eval)

# ---------- communities (2017-2026) ----------
k, y, w = pairs_for(2017, 2026)
uk, cnt, last, rec3, rec5, wsum = aggregate(k, y, w, 2026)
del k, y, w
act10 = activity(2026, 10)
m = (cnt >= 2) & (act10[uk // P] >= 3) & (act10[uk % P] >= 3)
ea, eb, ew = (uk[m] // P).astype(np.int64), (uk[m] % P).astype(np.int64), wsum[m].astype(float)
nodes = np.unique(np.concatenate([ea, eb])); NI = {int(n): i for i, n in enumerate(nodes)}
g = ig.Graph(n=len(nodes), edges=list(zip([NI[int(x)] for x in ea], [NI[int(x)] for x in eb])))
g.es['weight'] = ew
print('community graph', g.vcount(), g.ecount())
best = None
for seed in range(3):
    import random; random.seed(seed)
    cl = g.community_leiden(objective_function='modularity', weights='weight', resolution=1.0, n_iterations=-1)
    q = g.modularity(cl.membership, weights='weight')
    if best is None or q > best[1]: best = (cl.membership, q)
memb, Q = best
print('modularity', Q, 'ncomm', len(set(memb)))
comm = {int(nodes[i]): c for i, c in enumerate(memb)}
# second level: split communities over 600 members
sub = {}
cnt_c = collections.Counter(memb); nxt = 0
for c, sz in cnt_c.items():
    vs = [v for v in range(len(nodes)) if memb[v] == c]
    if sz > 600:
        sg = g.induced_subgraph(vs)
        bestq = None
        for seed in range(3):
            random.seed(100 + seed)
            cl2 = sg.community_leiden(objective_function='modularity', weights='weight', n_iterations=-1)
            q2 = sg.modularity(cl2.membership, weights='weight')
            if bestq is None or q2 > bestq[1]: bestq = (cl2.membership, q2)
        for v, s2 in zip(vs, bestq[0]): sub[int(nodes[v])] = (c, s2)
        print('split', c, sz, 'into', len(set(bestq[0])), 'q', round(bestq[1], 3))
    else:
        for v in vs: sub[int(nodes[v])] = (c, 0)
# strength & participation coefficient
strength = np.array(g.strength(weights='weight'))
kc = collections.defaultdict(lambda: collections.defaultdict(float))
for e in g.es:
    s_, t_ = e.tuple; wt = e['weight']
    kc[s_][memb[t_]] += wt; kc[t_][memb[s_]] += wt
part = np.zeros(len(nodes)); ncomm_link = np.zeros(len(nodes), int)
for v in range(len(nodes)):
    d = kc[v]; tot = sum(d.values())
    part[v] = 1 - sum((x / tot) ** 2 for x in d.values()) if tot else 0
    ncomm_link[v] = sum(1 for x in d.values() if x / tot >= 0.1) if tot else 0
node_stats = {int(nodes[v]): dict(str=float(strength[v]), part=float(part[v]), deg=int(g.degree(v)),
                                  ncl=int(ncomm_link[v]), top=sorted(((c, x / sum(kc[v].values())) for c, x in kc[v].items()), key=lambda z: -z[1])[:4])
              for v in range(len(nodes))}

pickle.dump(dict(collab_eval=collab_eval, collab_pred=dict(collab_pred), studio_ev=studio_ev, studio_pred=studio_pred,
                 prog_eval=prog_eval, prog_pred=dict(prog_pred), comm=comm, sub=sub, Q=Q, node_stats=node_stats,
                 lr_coef=lr2.coef_.tolist(), lr_int=lr2.intercept_.tolist(),
                 cw=cw, cp=cp, cm=cm, starts=starts, wyear=wyear),
            open('/home/claude/work/analysis_m.pkl', 'wb'))
print('done')
