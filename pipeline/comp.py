"""Company relations per work: who subcontracts (制作协力/作画/仕上/背景/撮影/3DCG) and who funds (製作)."""
import json, collections, re
D = '/home/claude/data/dump/'
rd = lambda f: json.load(open(f)) if open(f).read(1) == '[' else [json.loads(l) for l in open(f)]
S, W = rd('/home/claude/site2/studios.json'), rd('/home/claude/site2/works.json')
W2 = json.load(open('/home/claude/site2/works2.json'))
wids = [w[0] for w in W] + [r[0] for r in W2['tbd']]; WI = {s: j for j, s in enumerate(wids)}
CODE = {76: 'g', 20: 'k', 21: 'k', 15: 'k', 51: 'd', 93: 'd', 25: 'b', 82: 'p', 75: 'c', 42: 'f'}
info = {}
for l in open(D + 'person.jsonlines'):
    r = json.loads(l)
    if r['type'] in (2, 3):
        m = re.search(r'\|简体中文名\s*=\s*([^\r\n|]*)', r.get('infobox') or '')
        info[r['id']] = (r['name'], m.group(1).strip() if m else '')
SI = {s[0]: i for i, s in enumerate(S)}; extra = []
def ci(p):
    if p in SI: return SI[p]
    SI[p] = len(S) + len(extra); extra.append([p, info[p][0], info[p][1] if info[p][1] != info[p][0] else '']); return SI[p]
rel = collections.defaultdict(set)
for l in open(D + 'subject-persons.jsonlines'):
    r = json.loads(l)
    j = WI.get(r['subject_id']); c = CODE.get(r['position'])
    if j is None or c is None or r['person_id'] not in info: continue
    rel[j].add((r['person_id'], c))
# drop companies that are also the work's own animation studio from that work's partner list
studios_of = {j: set() for j in range(len(wids))}
for j, w in enumerate(W): studios_of[j] = {S[t][0] for t in w[5]}
for k, r in enumerate(W2['tbd']): studios_of[len(W) + k] = {S[t][0] for t in r[5]}
out = {}
for j, st in sorted(rel.items()):
    l = sorted({(ci(p), c) for p, c in sorted(st) if p not in studios_of[j]})
    if l: out[j] = [v for x in l for v in x]
json.dump(dict(extra=extra, w={str(k): v for k, v in out.items()}), open('/home/claude/site2/comp.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os
cnt = collections.Counter(c for v in out.values() for c in v[1::2])
print('works with company relations', len(out), 'extra companies', len(extra), dict(cnt), os.path.getsize('/home/claude/site2/comp.json'))
