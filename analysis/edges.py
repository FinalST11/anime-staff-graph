"""What should a staff-to-staff edge mean? Tests competing edge definitions against data."""
import pickle, collections, numpy as np, json, math, itertools
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
B = pickle.load(open('/home/claude/work/base_merged.pkl', 'rb'))
keep, pmask, persons = B['keep'], B['pmask'], B['persons']
staff = B['staff_ids']; PI = {p: i for i, p in enumerate(staff)}; P = len(staff)
works = B['work_ids']; WI = {s: i for i, s in enumerate(works)}
wyear = np.array([int(keep[s]['d'][:4]) for s in works], dtype=np.int16)
G = [k for k, _ in B['GROUPS']]; BIT = {k: 1 << i for i, k in enumerate(G)}
bits = lambda *ks: sum(BIT[k] for k in ks)
KEY = bits('dir', 'comp', 'cd', 'cad', 'music', 'art', 'color', 'photo', 'sound', 'script', 'cg', 'edit')
SID = {s: i for i, s in enumerate(B['studio_ids'])}
wstudio = np.array([SID[B['studio_of'][s][0]] if B['studio_of'].get(s) else -1 for s in works], np.int32)
cw, cp, cm = [], [], []
for (p, s), m in pmask.items():
    if p in PI: cw.append(WI[s]); cp.append(PI[p]); cm.append(m)
cw = np.array(cw, np.int32); cp = np.array(cp, np.int32); cm = np.array(cm, np.int64)
o = np.lexsort((cp, cw)); cw, cp, cm = cw[o], cp[o], cm[o]
starts = np.searchsorted(cw, np.arange(len(works) + 1)); wsize = np.diff(starts)
nm = lambda i: (persons[staff[i]].get('c') or persons[staff[i]]['n'])
R = {}
def pairs(ymin, ymax):
    K, Y, Wn, SM, KK, HI, SA, ST = [], [], [], [], [], [], [], []
    for w in np.nonzero((wyear >= ymin) & (wyear <= ymax))[0]:
        mem = cp[starts[w]:starts[w + 1]]; ms = cm[starts[w]:starts[w + 1]]; n = len(mem)
        if n < 2: continue
        a, b = np.triu_indices(n, 1); ma, mb = ms[a], ms[b]
        K.append(mem[a].astype(np.int64) * P + mem[b]); Y.append(np.full(len(a), wyear[w], np.int16))
        Wn.append(np.full(len(a), 1.0 / (n - 1), np.float32)); SM.append(np.full(len(a), n <= 60, bool))
        KK.append(((ma & KEY) > 0) & ((mb & KEY) > 0))
        h = lambda x, y: (((x & bits('dir', 'adir')) > 0) & ((y & bits('ep', 'sb')) > 0)) | (((x & bits('ad', 'cad')) > 0) & ((y & bits('ka', 'ka2')) > 0)) | (((x & bits('cd')) > 0) & ((y & bits('cad', 'ad')) > 0))
        HI.append(h(ma, mb) | h(mb, ma)); SA.append((ma & mb & bits('ka', 'ka2', 'ad', 'ep', 'sb')) > 0)
        ST.append(np.full(len(a), wstudio[w], np.int32))
    c = lambda L: np.concatenate(L)
    return c(K), c(Y), c(Wn), c(SM), c(KK), c(HI), c(SA), c(ST)
def agg(T0, T):
    k, y, wn, sm, kk, hi, sa, st = pairs(T0, T)
    o = np.argsort(k, kind='stable'); k, y, wn, sm, kk, hi, sa, st = k[o], y[o], wn[o], sm[o], kk[o], hi[o], sa[o], st[o]
    uk, idx, cnt = np.unique(k, return_index=True, return_counts=True)
    f = lambda v: np.add.reduceat(v.astype(np.float64), idx)
    D = dict(uk=uk, cnt=cnt, newman=f(wn), small=f(sm), kk=f(kk), hier=f(hi), same=f(sa), last=np.maximum.reduceat(y, idx), rec=f(y >= T - 2))
    # distinct studios per pair
    o2 = np.lexsort((st, k)); ks, ss = k[o2], st[o2]
    first = np.ones(len(ks), bool); first[1:] = (ks[1:] != ks[:-1]) | (ss[1:] != ss[:-1])
    first &= ss >= 0
    D['nstu'] = np.add.reduceat(first.astype(np.int32), np.searchsorted(ks, uk))
    return D
def active(T0, T):
    a = np.zeros(P, np.int32); sel = (wyear[cw] >= T0) & (wyear[cw] <= T); np.add.at(a, cp[sel], 1); return a
def future(T1, T2):
    """future pairs: any co-credit, and 'close' co-credit (work <=60 staff or both in key positions)"""
    k, y, wn, sm, kk, hi, sa, st = pairs(T1, T2)
    return np.unique(k), np.unique(k[sm | kk | hi])
# ---------- A. noise diagnosis on the current display (raw counts 2017-2026) ----------
D = agg(2017, 2026)
R['A_pairs_total'] = int(len(D['uk']))
R['A_pairs_only_big_works'] = float(np.mean(D['small'] == 0))
R['A_pairs_one_work'] = float(np.mean(D['cnt'] == 1))
def top(i, score, n=10):
    a, b = D['uk'] // P, D['uk'] % P; m = (a == i) | (b == i); oth = np.where(a[m] == i, b[m], a[m]); s = score[m]
    o = np.argsort(-s, kind='stable')[:n]; return [int(x) for x in oth[o]]
samples = {}
for pid in [12606, 1459, 3003, 13125]:
    if pid not in PI: continue
    i = PI[pid]
    raw = top(i, D['cnt'] + 1e-3 * D['newman']); nw = top(i, D['newman']); cl = top(i, D['small'] + D['kk'] + D['hier'] + 1e-3 * D['newman'])
    samples[nm(i)] = dict(raw=[nm(x) for x in raw], newman=[nm(x) for x in nw], close=[nm(x) for x in cl], overlap_raw_newman=len(set(raw) & set(nw)), overlap_raw_close=len(set(raw) & set(cl)))
R['A_samples'] = samples
del D
# ---------- B. which edge definition predicts real future collaboration ----------
def dataset(T, H):
    D = agg(2000, T); act = active(T - 2, T); a, b = D['uk'] // P, D['uk'] % P
    m = (act[a] > 0) & (act[b] > 0)
    for k in list(D): D[k] = D[k][m]
    fa, fc = future(T + 1, T + H)
    D['y_any'] = np.isin(D['uk'], fa); D['y_close'] = np.isin(D['uk'], fc)
    D['X'] = np.column_stack([np.log1p(D['cnt']), np.log1p(D['newman'] * 10), np.log1p(D['small']), np.log1p(D['kk']), np.log1p(D['hier']), np.log1p(D['same']),
                              np.log1p(D['nstu']), T - D['last'], np.log1p(D['rec'])]).astype(np.float32)
    return D
FEATS = ['cnt', 'newman', 'small', 'kk', 'hier', 'same', 'nstu', 'recency(-last)', 'rec3']
tr, te = dataset(2018, 3), dataset(2021, 3)
R['B_test_pairs'] = int(len(te['uk'])); R['B_pos_any'] = float(te['y_any'].mean()); R['B_pos_close'] = float(te['y_close'].mean())
def p_at_k(score, y, uk, k=10):
    a, b = uk // P, uk % P; idx = np.concatenate([np.arange(len(a))] * 2); who = np.concatenate([a, b])
    o = np.lexsort((-score[idx], who)); who, idx = who[o], idx[o]
    st = np.searchsorted(who, np.unique(who)); en = np.append(st[1:], len(who)); h = []
    for s0, e0 in zip(st, en):
        if e0 - s0 >= 20 and y[idx[s0:e0]].sum() >= 1: h.append(y[idx[s0:min(e0, s0 + k)]].mean())
    return round(float(np.mean(h)), 4), len(h)
singles = {}
for name, sc in [('raw count', te['cnt'] + 1e-6 * te['newman']), ('newman (size-discounted)', te['newman']), ('small-work count', te['small'] + 1e-6 * te['newman']),
                 ('key-key count', te['kk'] + 1e-6 * te['newman']), ('hierarchy count', te['hier'] + 1e-6 * te['newman']), ('distinct studios', te['nstu'] + 1e-6 * te['newman']),
                 ('recent (last 3y) count', te['rec'] + 1e-6 * te['cnt'])]:
    singles[name] = dict(auc_any=round(roc_auc_score(te['y_any'], sc), 4), auc_close=round(roc_auc_score(te['y_close'], sc), 4),
                         p10_any=p_at_k(sc, te['y_any'], te['uk'])[0], p10_close=p_at_k(sc, te['y_close'], te['uk'])[0])
R['B_single'] = singles
rng = np.random.default_rng(0); sub = rng.choice(len(tr['uk']), size=min(3_000_000, len(tr['uk'])), replace=False)
models = {}
for tgt in ['y_any', 'y_close']:
    for name, cols in [('old model features (cnt,newman,recency)', [0, 1, 7, 8]), ('all edge features', list(range(9)))]:
        lr = LogisticRegression(max_iter=600).fit(tr['X'][sub][:, cols], tr[tgt][sub]); pr = lr.predict_proba(te['X'][:, cols])[:, 1]
        models[f'{tgt}|{name}'] = dict(auc=round(roc_auc_score(te[tgt], pr), 4), p10=p_at_k(pr, te[tgt], te['uk'])[0],
                                       coef=dict(zip([FEATS[c] for c in cols], [round(float(x), 3) for x in lr.coef_[0]])))
R['B_models'] = models
R['B_npersons'] = p_at_k(te['newman'], te['y_any'], te['uk'])[1]
del tr, te
json.dump(R, open('/home/claude/work/edges_AB.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(R, ensure_ascii=False, indent=1)[:6000])
