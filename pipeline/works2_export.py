"""Export works2.json: series relations per work, staff predictions for announced works, backtest per role."""
import json, pickle, collections
rd = lambda f: json.load(open(f)) if open(f).read(1) == '[' else [json.loads(l) for l in open(f)]
W = rd('/home/claude/site2/works.json'); P = rd('/home/claude/site2/people.json')
U = pickle.load(open('/home/claude/work/upcoming_models.pkl', 'rb'))
WI = {w[0]: j for j, w in enumerate(W)}; PI = {p[0]: i for i, p in enumerate(P)}
rel = collections.defaultdict(lambda: [set(), set(), set()])
for line in open('/home/claude/data/dump/subject-relations.jsonlines'):
    r = json.loads(line); a, b, t = r['subject_id'], r['related_subject_id'], r['relation_type']
    if a in WI and b in WI:
        k = 0 if t == 2 else 1 if t == 3 else 2 if t in (4, 5, 6, 10, 11, 12) else None
        if k is not None: rel[WI[a]][k].add(WI[b])
        if k is not None: rel[WI[b]][{0: 1, 1: 0, 2: 2}[k]].add(WI[a])  # keep both directions
up = {}
for sid, v in U['preds'].items():
    if sid not in WI: continue
    p = {g: [[PI[x[0]], *x[1:]] for x in l if x[0] in PI] for g, l in v['p'].items()}
    up[WI[sid]] = dict(pq=WI.get(v['pq']), p={g: l for g, l in p.items() if l})
out = dict(rel={str(k): [sorted(x) for x in v] for k, v in rel.items()}, up={str(k): v for k, v in up.items()}, ev=U['evals'])
json.dump(out, open('/home/claude/site2/works2.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('rel', len(out['rel']), 'up', len(up), 'with preds', sum(1 for v in up.values() if v['p']))
