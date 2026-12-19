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
for sid, d in X['dept'].items():
    if sid in WI: works[str(WI[sid])] = {k: [KI[x] for x in l] for k, l in d.items()}
json.dump(dict(people=people, works=works), open('/home/claude/site2/dept.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('dept people', len(people), 'linked', sum(1 for p in people if p[3] >= 0), 'works', len(works))
