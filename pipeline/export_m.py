import pickle, json, collections, numpy as np, os
B = pickle.load(open('/home/claude/work/base_merged.pkl', 'rb'))
A = pickle.load(open('/home/claude/work/analysis_m.pkl', 'rb'))
keep, persons, staff, works = B['keep'], B['persons'], B['staff_ids'], B['work_ids']
SID = B['studio_ids']; SI = {s: i for i, s in enumerate(SID)}
cw, cp, cm, starts, wyear = A['cw'], A['cp'], A['cm'], A['starts'], A['wyear']
GK = [k for k, _ in B['GROUPS']]; BIT = {k: 1 << i for i, k in enumerate(GK)}
OUT = '/home/claude/site2/'
X = pickle.load(open('/home/claude/work/kfsl_extra.pkl', 'rb')); os.makedirs(OUT, exist_ok=True)
def done(s): return (keep[s].get('fav') or {}).get('done', 0)

# works
PIX = {p: i for i, p in enumerate(staff)}
wrec = []
for wi, s in enumerate(works):
    v = keep[s]; fl = []
    for j in range(starts[wi], starts[wi + 1]):
        fl += [int(cp[j]), int(cm[j])]
    kf = 0
    if s in X['eps']:
        E = []
        for name, dte, flat in X['eps'][s]:
            E.append([name, dte, [v2 for k in range(0, len(flat), 2) if flat[k] in PIX for v2 in (PIX[flat[k]], flat[k + 1])]])
        kf = dict(s=[a_['slug'] for a_ in X['authors'][s]], e=E, a=[PIX[p] for p in X['added'].get(s, []) if p in PIX])
    wrec.append([s, v['n'], v['c'] if v['c'] != v['n'] else '', v['d'], v['p'], [SI[x] for x in B['studio_of'].get(s, [])], fl, done(s), kf])
# people
P = len(staff)
_sub = A['sub']; _cnt = collections.Counter(_sub.values())
_order = sorted(_cnt, key=lambda k: -_cnt[k]); TEAM = {k: t for t, k in enumerate(_order)}
comm = {i: TEAM[k] for i, k in _sub.items()}; PARENT = {TEAM[k]: k[0] for k in _order}
nw = np.bincount(cp, minlength=P); y0 = np.full(P, 9999); y1 = np.zeros(P, int); mall = np.zeros(P, int)
np.minimum.at(y0, cp, wyear[cw]); np.maximum.at(y1, cp, wyear[cw]); np.bitwise_or.at(mall, cp, cm)
prec = [[p, persons[p]['n'], persons[p]['c'] if persons[p]['c'] != persons[p]['n'] else '', comm.get(i, -1), int(nw[i]), int(y0[i]), int(y1[i]), int(mall[i])]
        for i, p in enumerate(staff)]
srec = [[s, persons[s]['n'], persons[s]['c'] if persons[s]['c'] != persons[s]['n'] else ''] for s in SID]

# ---- communities ----
members = collections.defaultdict(list)
for i, c in comm.items(): members[c].append(i)
ns = A['node_stats']
recent = (wyear[cw] >= 2017) & (wyear[cw] <= 2026)
comms = []
for c, mem in members.items():
    if len(mem) < 10: continue
    ms = set(mem)
    top = sorted(mem, key=lambda i: -ns[i]['str'])[:12]
    stc = collections.Counter(); wc = collections.Counter(); role = collections.Counter(); tot = 0
    for j in np.nonzero(recent & np.isin(cp, mem))[0]:
        s = works[cw[j]]; wc[s] += 1; tot += 1
        for x in B['studio_of'].get(s, []): stc[x] += 1
        for k in GK:
            if cm[j] & BIT[k]: role[k] += 1
    tw = sorted(wc, key=lambda s: (-wc[s], -done(s)))[:10]
    comms.append(dict(id=c, parent=PARENT[c], size=len(mem), top=top, studios=[[SI[s], n, round(n / tot, 3)] for s, n in stc.most_common(5)],
                      works=[[works.index(s) if False else s, wc[s]] for s in tw], roles=role.most_common(6), credits=tot))
comms.sort(key=lambda d: -d['size'])
# bridges: high participation among strong nodes
strs = np.array([v['str'] for v in ns.values()]); thr = np.percentile(strs, 90)
br = sorted([i for i, v in ns.items() if v['str'] >= thr], key=lambda i: -ns[i]['part'])[:40]
bridges = [dict(i=i, part=round(ns[i]['part'], 3), ncl=ns[i]['ncl'], top=[], deg=ns[i]['deg']) for i in br]
hubs = sorted(ns, key=lambda i: -ns[i]['deg'])[:30]
hubs = [dict(i=i, deg=ns[i]['deg'], c=comm.get(i, -1)) for i in hubs]

# ---- studio flows: primary studio 2014-2018 vs 2021-2025 ----
def primary(ylo, yhi):
    d = collections.defaultdict(collections.Counter); n = collections.Counter()
    for j in np.nonzero((wyear[cw] >= ylo) & (wyear[cw] <= yhi))[0]:
        st = B['studio_of'].get(works[cw[j]], [])
        if st: n[int(cp[j])] += 1
        for x in st: d[int(cp[j])][x] += 1
    out = {}
    for p, cc in d.items():
        s, k = cc.most_common(1)[0]
        if k >= 3 and k / n[p] >= 0.5: out[p] = (s, k, n[p])
    return out
pa, pb = primary(2014, 2018), primary(2021, 2025)
flows = collections.defaultdict(list); stay = collections.Counter(); left = collections.Counter()
for p in set(pa) & set(pb):
    a, b = pa[p][0], pb[p][0]
    if a == b: stay[a] += 1
    else: flows[(a, b)].append(p); left[a] += 1
flist = sorted(flows.items(), key=lambda x: -len(x[1]))[:25]
flows_out = [[SI[a], SI[b], sorted(ps, key=lambda p: -nw[p])] for (a, b), ps in flist]
retention = []
for s in set(stay) | set(left):
    t = stay[s] + left[s]
    if t >= 15: retention.append([SI[s], stay[s], left[s], round(stay[s] / t, 3)])
retention.sort(key=lambda r: -(r[1] + r[2]))

# ---- predictions ----
pred = {}
for i in range(P):
    c = A['collab_pred'].get(i); s = A['studio_pred'].get(i); g = A['prog_pred'].get(i)
    if (c or s or g) and nw[i] >= 3:
        pred[i] = dict(c=c or [], s=s or [], g=g or [])

import collections as _c
_auth = _c.Counter(a_['author'] for l in X['authors'].values() for a_ in l if a_['author'])
kmeta = dict(works=len(X['eps']), lists=sum(len(l) for l in X['authors'].values()), added=sum(len(v) for v in X['added'].values()),
             kpeople=sum(1 for p in staff if p < 0), authors=[a_ for a_, _ in _auth.most_common()])
meta = dict(kfsl=kmeta, built=os.environ.get('SG_TODAY', ''), dump=os.environ.get('SG_DUMP', ''), nworks=len(works), nstaff=P, nstudios=len(SID), ncredits=int(len(cw)),
            groups=B['GROUPS'], Q=round(A['Q'], 3), ncomm=len(comms), collab_eval=A['collab_eval'], studio_ev=A['studio_ev'], prog_eval=A['prog_eval'])
ins = dict(meta=meta, comms=comms, bridges=bridges, hubs=hubs, flows=flows_out, retention=retention[:20])
def dump(name, obj):
    s = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    open(OUT + name, 'w').write(s); print(name, round(len(s.encode()) / 1e6, 2), 'MB')
# one array, record per line
def dump_lines(name, rows):
    s = '[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]'
    open(OUT + name, 'w').write(s); print(name, round(len(s.encode()) / 1e6, 2), 'MB')
dump_lines('works.json', wrec); dump_lines('people.json', prec); dump_lines('studios.json', srec)
dump('pred.json', {str(k): v for k, v in pred.items()}); dump('insights.json', ins)

# summary for checking
SN = lambda x: persons[SID[x]]['n']; PN = lambda i: persons[staff[i]]['c'] or persons[staff[i]]['n']
for c in comms[:15]:
    print(c['id'], c['size'], [SN(s) for s, _, _ in c['studios'][:3]], [PN(i) for i in c['top'][:5]], [keep[s]['c'] or keep[s]['n'] for s, _ in c['works'][:3]])
print('bridges', [(PN(b['i']), b['part']) for b in bridges[:10]])
print('flows', [(SN(a), SN(b), len(p)) for a, b, p in flows_out[:10]])
print('retention', [(SN(r[0]), r[1], r[2], r[3]) for r in retention[:10]])
