"""Staff prediction for announced works: candidates from prequel / director collaborators / studio; per-role LR; backtest."""
import json, pickle, collections, math, numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

B = pickle.load(open('/home/claude/work/base_merged.pkl', 'rb'))
keep, pmask, studio_of = B['keep'], B['pmask'], B['studio_of']
G = [k for k, _ in B['GROUPS']]; BIT = {k: 1 << i for i, k in enumerate(G)}; LAB = dict(B['GROUPS'])
import os, datetime
TODAY = os.environ.get('SG_TODAY') or datetime.date.today().isoformat()
year = {s: int(v['d'][:4]) for s, v in keep.items()}
ROLES = ['dir', 'comp', 'script', 'cd', 'cad', 'ad', 'sb', 'ep', 'music', 'art', 'color', 'photo', 'sound', 'cg', 'edit']
GIVEN = ['dir']  # what is typically announced first besides the studio

credits = collections.defaultdict(dict)      # sid -> {pid: mask}
pworks = collections.defaultdict(list)       # pid -> [(year, sid, mask)]
for (p, s), m in pmask.items():
    if s in keep:
        credits[s][p] = m; pworks[p].append((year[s], s, m))
swork = collections.defaultdict(list)
for s, l in studio_of.items():
    if s in keep:
        for t in l: swork[t].append(s)

# prequel map
prequel = collections.defaultdict(list)
for line in open('/home/claude/data/dump/subject-relations.jsonlines'):
    r = json.loads(line)
    a, b, t = r['subject_id'], r['related_subject_id'], r['relation_type']
    if a in keep and b in keep:
        if t == 2: prequel[a].append(b)          # b is prequel of a
        elif t == 3: prequel[b].append(a)        # a has sequel b -> a is prequel of b
def last_prequel(s):
    c = [x for x in set(prequel.get(s, [])) if keep[x]['d'] and keep[x]['d'] < keep[s]['d']]
    return max(c, key=lambda x: keep[x]['d']) if c else None

def features(s, g, known, y, cutoff_date):
    """candidate -> feature vector for work s, role g; known = {pid: mask} assumed announced; only data before cutoff_date"""
    bit = BIT[g]; cand = collections.defaultdict(lambda: [0.0] * 7)
    pq = last_prequel(s)
    if pq:
        for p, m in credits[pq].items():
            if m & bit: cand[p][0] = 1
            cand[p][1] = 1 if p in cand or True else 0
        # only keep prequel people who are role holders or any-role people as weak signal
    for d in [p for p, m in known.items() if m & BIT['dir']]:
        for (yy, w, m) in pworks[d]:
            if keep[w]['d'] >= cutoff_date or w == s: continue
            for p, mm in credits[w].items():
                if p == d: continue
                if mm & bit: cand[p][2] += 1
                if p in cand: cand[p][3] += 1
    for t in studio_of.get(s, []):
        for w in swork[t]:
            if w == s or keep[w]['d'] >= cutoff_date or year[w] < y - 5: continue
            for p, mm in credits[w].items():
                if mm & bit: cand[p][4] += 1
    out = {}
    for p, f in cand.items():
        if p in known and known[p] & bit: continue
        if not (f[0] or f[2] or f[4]): continue  # need a role-related signal
        rc = [(yy, w) for (yy, w, m) in pworks[p] if m & bit and keep[w]['d'] < cutoff_date]
        recent = sum(1 for yy, _ in rc if yy >= y - 3)
        last = max((yy for yy, _ in rc), default=y - 15)
        x = [f[0], f[1], math.log1p(f[2]), math.log1p(f[3]), math.log1p(f[4]), math.log1p(recent), min(10, y - last)]
        out[p] = x
    return out

def dataset(y0, y1):
    rows = collections.defaultdict(lambda: ([], [], []))
    for s, v in keep.items():
        if not (y0 <= year[s] <= y1) or v['p'] not in (1, 3, 5): continue
        cr = credits[s]
        known = {p: m & sum(BIT[g] for g in GIVEN) for p, m in cr.items() if m & sum(BIT[g] for g in GIVEN)}
        if not known or not studio_of.get(s): continue
        for g in ROLES:
            if g in GIVEN: continue
            truth = {p for p, m in cr.items() if m & BIT[g]}
            if not truth: continue
            F = features(s, g, known, year[s], v['d'])
            X, Y, M = rows[g]
            for p, x in F.items():
                X.append(x); Y.append(1 if p in truth else 0); M.append((s, p, len(truth)))
    return rows

print('building train 2021-2023 ...'); TR = dataset(2021, 2023)
print('building test 2024-2025 ...'); TE = dataset(2024, 2025)
models, evals = {}, {}
for g in ROLES:
    if g in GIVEN or not TR[g][0] or not TE[g][0]: continue
    Xtr, Ytr, _ = TR[g]; Xte, Yte, Mte = TE[g]
    Xtr, Ytr, Xte, Yte = np.array(Xtr), np.array(Ytr), np.array(Xte), np.array(Yte)
    if Ytr.sum() < 20 or Yte.sum() < 10: continue
    m = LogisticRegression(max_iter=500, class_weight=None).fit(Xtr, Ytr)
    pr = m.predict_proba(Xte)[:, 1]
    # per work: top-1 precision, and recall within top-3 of true staff
    by = collections.defaultdict(list)
    for (s, p, nt), q, yv in zip(Mte, pr, Yte): by[s].append((q, yv, nt))
    top1 = []; rec3 = []; cal = []
    for s, l in by.items():
        l.sort(key=lambda z: -z[0]); nt = l[0][2]
        top1.append(l[0][1]); rec3.append(sum(z[1] for z in l[:3]) / nt)
    # calibration of top-1 picks
    bins = [(0, .2), (.2, .4), (.4, .6), (.6, .8), (.8, 1.01)]
    t1 = [(sorted(l, key=lambda z: -z[0])[0]) for l in by.values()]
    for a, b in bins:
        sel = [z for z in t1 if a <= z[0] < b]
        if sel: cal.append([a, min(b, 1), len(sel), round(float(np.mean([z[0] for z in sel])), 3), round(float(np.mean([z[1] for z in sel])), 3)])
    # coverage: share of works where any true staff member was a candidate
    evals[g] = dict(label=LAB[g], works=len(by), top1=round(float(np.mean(top1)), 3), rec3=round(float(np.mean(rec3)), 3),
                    auc=round(float(roc_auc_score(Yte, pr)), 3), calib=cal)
    # refit on all for final
    models[g] = LogisticRegression(max_iter=500).fit(np.vstack([Xtr, Xte]), np.concatenate([Ytr, Yte]))
    print(g, evals[g])

# coverage of the candidate generator (how often truth is reachable at all)
pickle.dump(dict(models=models, evals=evals), open('/home/claude/work/upcoming_models.pkl', 'wb'))

# ---- predict for announced works ----
preds = {}
for s, v in keep.items():
    if v['d'] <= TODAY: continue
    cr = credits[s]; y = year[s]
    known = dict(cr)
    out = {}
    for g, m in models.items():
        if any(mm & BIT[g] for mm in cr.values()): continue   # role already announced
        F = features(s, g, known, y, TODAY)
        if not F: continue
        ps = list(F); X = np.array([F[p] for p in ps]); q = m.predict_proba(X)[:, 1]
        o = np.argsort(-q)[:3]
        out[g] = [[int(ps[i]), round(float(q[i]), 3), int(F[ps[i]][0]), int(round(math.expm1(F[ps[i]][2]))), int(round(math.expm1(F[ps[i]][4])))] for i in o if q[i] >= .05]
        if not out[g]: del out[g]
    preds[s] = dict(pq=last_prequel(s), p=out)
pickle.dump(dict(models=models, evals=evals, preds=preds), open('/home/claude/work/upcoming_models.pkl', 'wb'))
print('upcoming works with predictions:', sum(1 for v in preds.values() if v['p']), 'of', len(preds))
