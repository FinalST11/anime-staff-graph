import numpy as np, json, collections, random, igraph as ig
src=open('/home/claude/work/edges.py').read()
exec(src.split('# ---------- A. noise')[0])
out={}
# 1. is "small work" really small, or an incompletely recorded entry?
plat = np.array([keep[s]['p'] for s in works]); rec = (wyear >= 2015) & (wyear <= 2025)
for p, lab in [(1,'TV'),(3,'剧场版'),(2,'OVA'),(5,'WEB')]:
    sel = rec & (plat == p); out.setdefault('1_small_share', {})[lab] = dict(works=int(sel.sum()), median_staff=float(np.median(wsize[sel])), share_le60=round(float(np.mean(wsize[sel] <= 60)), 3))
# of credits on <=60-staff TV entries, how many are key/director/storyboard roles vs animators
KEYX = KEY | bits('sb', 'ep', 'adir')
sm_tv = rec & (plat == 1) & (wsize <= 60); big_tv = rec & (plat == 1) & (wsize > 60)
def keyshare(mask):
    sel = np.isin(cw, np.nonzero(mask)[0]); return round(float(np.mean((cm[sel] & KEYX) > 0)), 3)
out['1_key_role_share_of_credits'] = dict(tv_le60=keyshare(sm_tv), tv_gt60=keyshare(big_tv))
# 2. predictive check at several thresholds + team lift with role-independent targets
exec(src[src.index('def dataset(T, H):'):src.index("tr, te = dataset(2018, 3)")])
exec(src[src.index('def p_at_k'):src.index('singles = {}')])
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, adjusted_rand_score
def fut_by_size(T1, T2):
    K, S = [], []
    for w in np.nonzero((wyear >= T1) & (wyear <= T2))[0]:
        mem = cp[starts[w]:starts[w + 1]]; n = len(mem)
        if n < 2: continue
        a, b = np.triu_indices(n, 1); K.append(mem[a].astype(np.int64) * P + mem[b]); S.append(np.full(len(a), n, np.int32))
    K = np.concatenate(K); S = np.concatenate(S); o = np.argsort(K); K, S = K[o], S[o]
    uk, idx = np.unique(K, return_index=True); return uk, np.minimum.reduceat(S, idx)  # smallest work size of each future pair
tr, te = dataset(2018, 3), dataset(2021, 3)
fk_tr, fs_tr = fut_by_size(2019, 2021); fk_te, fs_te = fut_by_size(2022, 2024)
rng = np.random.default_rng(0); sub = rng.choice(len(tr['uk']), size=min(3_000_000, len(tr['uk'])), replace=False)
for thr in [30, 60, 100]:
    ytr = np.isin(tr['uk'], fk_tr[fs_tr <= thr]); yte = np.isin(te['uk'], fk_te[fs_te <= thr]); r = {}
    for name, cols in [('raw cnt+recency', [0, 7, 8]), ('+size-discounted', [0, 1, 7, 8]), ('+all role features', list(range(9)))]:
        lr = LogisticRegression(max_iter=600).fit(tr['X'][sub][:, cols], ytr[sub]); pr = lr.predict_proba(te['X'][:, cols])[:, 1]
        r[name] = dict(auc=round(roc_auc_score(yte, pr), 4), p10=p_at_k(pr, yte, te['uk'])[0])
    out[f'2_target_small<={thr}'] = r
del tr, te
# 3. team lift with role-independent targets
D = agg(2015, 2021); act = active(2015, 2021); a, b = D['uk'] // P, D['uk'] % P
m = (D['cnt'] >= 2) & (act[a] >= 3) & (act[b] >= 3); ea, eb = a[m], b[m]
nodes = np.unique(np.concatenate([ea, eb])); NI = -np.ones(P, np.int64); NI[nodes] = np.arange(len(nodes))
g = ig.Graph(n=len(nodes), edges=np.column_stack([NI[ea], NI[eb]]).tolist())
fk, fs = fut_by_size(2022, 2025)
inn = (NI[fk // P] >= 0) & (NI[fk % P] >= 0); fk, fs = fk[inn], fs[inn]
rnd = np.random.default_rng(1); ra, rb = rnd.integers(0, len(nodes), 300000), rnd.integers(0, len(nodes), 300000)
W = {'raw': D['cnt'][m].astype(float), 'size-discounted (current)': D['newman'][m], 'typed': D['newman'][m] + D['kk'][m] + D['hier'][m]}
for name, w in W.items():
    res = []
    for seed in range(3):
        random.seed(seed); mb = np.array(g.community_leiden(objective_function='modularity', weights=list(w), n_iterations=-1).membership)
        base = np.mean(mb[ra] == mb[rb]); row = {}
        for tl, sel in [('any', np.ones(len(fk), bool)), ('small<=60', fs <= 60), ('big>150', fs > 150)]:
            row[tl] = float(np.mean(mb[NI[fk[sel] // P]] == mb[NI[fk[sel] % P]]) / base)
        res.append(row)
    out.setdefault('3_team_lift (mean of 3 seeds)', {})[name] = {k: round(float(np.mean([r[k] for r in res])), 2) for k in res[0]}
print(json.dumps(out, ensure_ascii=False, indent=1))
json.dump(out, open('/home/claude/work/review.json', 'w'), ensure_ascii=False, indent=1)
