"""Export dept.json: KFSL-only department credits (photography, 3DCG, backgrounds, ...) on ufotable works, linked to site people where possible."""
import json, pickle
rd = lambda f: json.load(open(f)) if open(f).read(1) == '[' else [json.loads(l) for l in open(f)]
W = rd('/home/claude/site2/works.json'); P = rd('/home/claude/site2/people.json')
X = pickle.load(open('/home/claude/work/kfsl_extra.pkl', 'rb'))
WI = {w[0]: j for j, w in enumerate(W)}; PI = {p[0]: i for i, p in enumerate(P)}
keys = sorted(X['dpeople']); KI = {k: i for i, k in enumerate(keys)}
people = []
for k in keys:
    v = X['dpeople'][k]; people.append([v['ja'] or v['en'], v['en'] or '', v['aid'] or '', PI.get(v['pid'], -1) if v['pid'] is not None else -1])
works = {}
W2 = json.load(open('/home/claude/site2/works2.json'))
slugj = {sl: int(j) for j, sls in W2.get('kfl', {}).items() for sl in sls}
for sid, d in X['dept'].items():
    j = WI.get(sid) if isinstance(sid, int) else slugj.get(sid[5:])
    if j is not None: works[str(j)] = {k: [KI[x] for x in l] for k, l in d.items()}
# before someone's first 作画监督 credit: the 作监 they most often shared an episode with (kept only if >=60% of >=3 episodes)
import collections
B = pickle.load(open('/home/claude/work/base_merged.pkl', 'rb')); G = [k for k, _ in B['GROUPS']]; AD, KA = 1 << G.index('ad'), 1 << G.index('ka')
first_ad = {}
for (p, s), m in B['pmask'].items():
    if m & AD and s in B['keep']: y = int(B['keep'][s]['d'][:4]); first_ad[p] = min(first_ad.get(p, 9999), y)
eps_ka = collections.defaultdict(list)
for sid, el in X['eps'].items():
    y = int(B['keep'][sid]['d'][:4])
    for e in el:
        fl = e[2]; cr = {fl[i]: fl[i + 1] for i in range(0, len(fl), 2)}
        ads = {p for p, m in cr.items() if m & AD}
        for k_, m in cr.items():
            if m & KA and ads - {k_}: eps_ka[k_].append((y, ads - {k_}))
mentor = {}
for k_, l in eps_ka.items():
    if k_ not in first_ad or k_ not in PI: continue
    before = [a for y, a in l if y < first_ad[k_]]
    if len(before) < 3: continue
    c = collections.Counter(x for a in before for x in a); A, n = c.most_common(1)[0]
    if n / len(before) >= .6 and A in PI: mentor[str(PI[k_])] = [PI[A], n, len(before), first_ad[k_]]
print('mentor links', len(mentor))
json.dump(dict(people=people, works=works, mentor=mentor), open('/home/claude/site2/dept.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('dept people', len(people), 'linked', sum(1 for p in people if p[3] >= 0), 'works', len(works))
