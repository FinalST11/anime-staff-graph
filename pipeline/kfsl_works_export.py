"""Every KFSL ufotable list on the site: lists with no Bangumi entry become works, and every list gets its full staff table."""
import json, os, collections
rd = lambda f: json.load(open(f)) if open(f).read(1) == '[' else [json.loads(l) for l in open(f)]
SITE = '/home/claude/site2'
W = rd(f'{SITE}/works.json'); P = rd(f'{SITE}/people.json'); S = rd(f'{SITE}/studios.json'); W2 = json.load(open(f'{SITE}/works2.json'))
L = json.load(open('/home/claude/work/kfsl_lists.json'))
I = json.load(open(f'{SITE}/insights.json')); G = [g[0] for g in I['meta']['groups']]; BIT = {k: 1 << i for i, k in enumerate(G)}
PI = {p[0]: i for i, p in enumerate(P)}; WI = {w[0]: j for j, w in enumerate(W)}
UFO = next(i for i, s in enumerate(S) if s[1] == 'ufotable')
PLAT = {'TV': 1, 'OVA': 2, 'MOVIE': 3, 'ONA': 5, 'GAME': 101, 'MUSIC': 102, 'PV_CM': 103, 'SPECIAL': 104}
base = len(W) + len(W2.get('tbd', []))
kw, kfl = [], collections.defaultdict(list)
import shutil
shutil.rmtree(f'{SITE}/kfsl', ignore_errors=True); os.makedirs(f'{SITE}/kfsl')  # start clean so no stale tables survive
for slug in sorted(L):
    v = L[slug]
    with open(f'{SITE}/kfsl/{slug}.json', 'w') as fh:  # full table, loaded on demand
        json.dump(dict(t=v['t'], n=v['n'], f=v['f'], d=v['d'], au=v['au'], menus=v['menus'], rows=[[r[0], r[1], r[3], r[4], r[5], r[6], r[7], r[8], r[9]] + ([1] if len(r) > 10 and r[10] else []) for r in v['rows']]), fh, ensure_ascii=False, separators=(',', ':'))
    if v['sid'] is not None:
        if v['sid'] in WI: kfl[WI[v['sid']]].append(slug)
        continue
    j = base + len(kw); kfl[j].append(slug)
    tot = collections.defaultdict(int); per = [collections.defaultdict(int) for _ in v['menus']]
    for cat, role, groups, ja, en, aid, pid, isS, nc, eps, *_ in v['rows']:
        if isS or nc or not groups or pid not in PI: continue
        m = sum(BIT[g] for g in groups); tot[PI[pid]] |= m
        for e in eps: per[e][PI[pid]] |= m
    flat = lambda d: [x for p, m in sorted(d.items()) for x in (p, m)]
    kf = dict(s=[slug], e=[[v['menus'][i] or '—', '', flat(per[i])] for i in range(len(v['menus']))] if len(v['menus']) > 1 else [], a=sorted(tot), en=v['t'])
    kw.append([-(200000 + len(kw)), v['n'] or v['t'], '', v['d'], PLAT.get(v['f'], 104), [UFO], flat(tot), 0, kf])
W2['kw'] = kw; W2['kfl'] = {str(k): v for k, v in kfl.items()}
json.dump(W2, open(f'{SITE}/works2.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('lists', len(L), 'new works', len(kw), 'works with full table', len(kfl))
