"""Undated ('未定档') announced works by major studios + studio-only staff predictions with backtest."""
import json, collections, math, pickle, numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
src = open('/home/claude/work/upcoming.py').read().split("print('building train")[0]
exec(src)
UM = pickle.load(open('/home/claude/work/upcoming_models.pkl', 'rb'))
D = '/home/claude/data/dump/'
POS2BIT = {}
from build_base_groups import GROUPS3
for i, (_, _, ps) in enumerate(GROUPS3):
    for p in ps: POS2BIT[p] = 1 << i
rd = lambda f: json.load(open(f)) if open(f).read(1) == '[' else [json.loads(l) for l in open(f)]
W, S, P = rd('/home/claude/site2/works.json'), rd('/home/claude/site2/studios.json'), rd('/home/claude/site2/people.json')
PI = {p[0]: i for i, p in enumerate(P)}; SI = {s[0]: i for i, s in enumerate(S)}; WI = {w[0]: j for j, w in enumerate(W)}
cnt = collections.Counter(t for w in W if w[3][:4].isdigit() and 2017 <= int(w[3][:4]) <= 2026 for t in w[5])
major = {S[t][0] for t, c in cnt.items() if c >= 8}

# ---- studio-only backtest (nothing announced but the studio) ----
def dataset0(y0, y1):
    rows = collections.defaultdict(lambda: ([], [], []))
    for s, v in keep.items():
        if not (y0 <= year[s] <= y1) or v['p'] not in (1, 3, 5) or not studio_of.get(s): continue
        cr = credits[s]
        for g in ROLES:
            truth = {p for p, m in cr.items() if m & BIT[g]}
            if not truth: continue
            F = features(s, g, {}, year[s], v['d'])
            X, Y, M = rows[g]
            for p, x in F.items(): X.append(x); Y.append(1 if p in truth else 0); M.append((s, p, len(truth)))
    return rows
TR, TE = dataset0(2021, 2023), dataset0(2024, 2025)
M0, E0 = {}, {}
for g in ROLES:
    if not TR[g][0] or not TE[g][0]: continue
    Xtr, Ytr, _ = map(np.array, TR[g][:2]) if False else (np.array(TR[g][0]), np.array(TR[g][1]), 0)
    Xte, Yte, Mte = np.array(TE[g][0]), np.array(TE[g][1]), TE[g][2]
    if Ytr.sum() < 20 or Yte.sum() < 10: continue
    m = LogisticRegression(max_iter=500).fit(Xtr, Ytr); pr = m.predict_proba(Xte)[:, 1]
    by = collections.defaultdict(list)
    for (s, p, nt), q, yv in zip(Mte, pr, Yte): by[s].append((q, yv, nt))
    t1 = [sorted(l, key=lambda z: -z[0])[0] for l in by.values()]
    cal = []
    for a, b in [(0, .2), (.2, .4), (.4, .6), (.6, .8), (.8, 1.01)]:
        sel = [z for z in t1 if a <= z[0] < b]
        if sel: cal.append([a, min(b, 1), len(sel), round(float(np.mean([z[0] for z in sel])), 3), round(float(np.mean([z[1] for z in sel])), 3)])
    E0[g] = dict(label=LAB[g], works=len(by), top1=round(float(np.mean([z[1] for z in t1])), 3),
                 rec3=round(float(np.mean([sum(z[1] for z in sorted(l, key=lambda z: -z[0])[:3]) / l[0][2] for l in by.values()])), 3),
                 auc=round(float(roc_auc_score(Yte, pr)), 3), calib=cal)
    M0[g] = LogisticRegression(max_iter=500).fit(np.vstack([Xtr, Xte]), np.concatenate([Ytr, Yte]))
    print('studio-only', g, E0[g]['top1'], E0[g]['auc'], cal[-1])

# ---- undated works ----
und = {}
for l in open(D + 'subject.jsonlines'):
    d = json.loads(l)
    if d['type'] == 2 and not d.get('date') and not d.get('nsfw') and d['id'] >= 380000 and d['platform'] in (0, 1, 2, 3, 5): und[d['id']] = d
cr2 = collections.defaultdict(dict); st2 = collections.defaultdict(list)
for l in open(D + 'subject-persons.jsonlines'):
    r = json.loads(l); s = r['subject_id']
    if s not in und: continue
    if r['position'] == 67 and r['person_id'] in SI: st2[s].append(r['person_id'])
    b = POS2BIT.get(r['position'], 0)
    if b: cr2[s][r['person_id']] = cr2[s].get(r['person_id'], 0) | b
tbd = sorted([s for s in und if any(t in major for t in st2[s])], key=lambda s: -(und[s].get('favorite') or {}).get('wish', 0))
print('tbd works', len(tbd))
# relations (prequel of undated work can be a dated work)
rel = collections.defaultdict(lambda: [set(), set(), set()])
for l in open(D + 'subject-relations.jsonlines'):
    r = json.loads(l); a, b, t = r['subject_id'], r['related_subject_id'], r['relation_type']
    if a in und and (b in WI or b in und):
        k = 0 if t == 2 else 1 if t == 3 else 2 if t in (4, 5, 6, 10, 11, 12) else None
        if k is not None: rel[a][k].add(b)
NEWI = {s: len(W) + k for k, s in enumerate(tbd)}
idx = lambda s: WI.get(s, NEWI.get(s))
rows, up, relo = [], {}, {}
for s in tbd:
    d = und[s]
    fl = [v for p, m in cr2[s].items() if p in PI for v in (PI[p], m)]
    rows.append([s, d['name'], d.get('name_cn') if d.get('name_cn') and d['name_cn'] != d['name'] else '', '', d['platform'],
                 [SI[t] for t in st2[s]], fl, (d.get('favorite') or {}).get('wish', 0), 0])
    j = NEWI[s]
    rr = [[idx(x) for x in rel[s][k] if idx(x) is not None] for k in range(3)]
    if any(rr): relo[j] = rr
    # inject into globals used by features()
    keep[s] = dict(d='9999', p=d['platform'], n=d['name'], c='')
    year[s] = 2027; credits[s] = {p: m for p, m in cr2[s].items()}; studio_of[s] = st2[s]
    pq = [x for x in rel[s][0] if x in keep and keep[x]['d'] < '9999']
    prequel[s] = pq
    has_dir = any(m & BIT['dir'] for m in credits[s].values())
    models = UM['models'] if has_dir else M0
    out = {}
    for g, m in models.items():
        if any(mm & BIT[g] for mm in credits[s].values()): continue
        F = features(s, g, dict(credits[s]), 2027, '9999')
        F = {p: x for p, x in F.items() if p in PI}
        if not F: continue
        ps = list(F); q = m.predict_proba(np.array([F[p] for p in ps]))[:, 1]
        o = [i for i in np.argsort(-q)[:3] if q[i] >= .05]
        if o: out[g] = [[PI[ps[i]], round(float(q[i]), 3), int(F[ps[i]][0]), int(round(math.expm1(F[ps[i]][2]))), int(round(math.expm1(F[ps[i]][4])))] for i in o]
    lp = last_prequel(s) if pq else None
    up[j] = dict(pq=WI.get(lp) if lp else None, p=out, so=0 if has_dir else 1)
print('with predictions', sum(1 for v in up.values() if v['p']))
w2 = json.load(open('/home/claude/site2/works2.json'))
w2['tbd'] = rows; w2['ev0'] = E0
w2['rel'].update({str(k): v for k, v in relo.items()}); w2['up'].update({str(k): v for k, v in up.items()})
json.dump(w2, open('/home/claude/site2/works2.json', 'w'), ensure_ascii=False, separators=(',', ':'))
g = NEWI.get(401777); print('genshin', g, up.get(g))
