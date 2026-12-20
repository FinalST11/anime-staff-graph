import json, re, pickle
D = '/home/claude/data/dump/'
rd = lambda f: json.load(open(f)) if open(f).read(1) == '[' else [json.loads(l) for l in open(f)]
P, S, W = rd('/home/claude/site2/people.json'), rd('/home/claude/site2/studios.json'), rd('/home/claude/site2/works.json')
W2 = json.load(open('/home/claude/site2/works2.json'))
pid = {p[0] for p in P} | {s[0] for s in S}
wid = {w[0] for w in W} | {r[0] for r in W2['tbd']}
def field(ib, key):
    m = re.search(r'\[' + key + r'\|([^\]\r\n]*)\]', ib) or re.search(r'\|' + key + r'\s*=\s*([^\r\n|]*)', ib)
    return m.group(1).strip() if m else ''
ascii_ok = lambda s: s and re.fullmatch(r"[\x20-\x7e\u00c0-\u024f\u2018-\u201d\u2013\u2014\u2026\u00b7\u2606\u2605]+", s) and re.search('[A-Za-z]', s)
pen = {}
for l in open(D + 'person.jsonlines'):
    r = json.loads(l)
    if r['id'] not in pid: continue
    ib = r.get('infobox') or ''
    en = field(ib, '英文名'); ro = field(ib, '罗马字')
    nm = r['name']
    v = en if ascii_ok(en) else ro if ascii_ok(ro) else nm if ascii_ok(nm) else ''
    if v: pen[r['id']] = v
# romaji in Bangumi is usually "Family Given" (e.g. Nakayama Ryuu) — keep as is
kp = pickle.load(open('kfsl_extra.pkl', 'rb'))['kpersons']
byname = {}
for k, v in kp.items():
    if v.get('en'): byname.setdefault(v['n'], v['en'])
wen = {}
for l in open(D + 'subject.jsonlines'):
    r = json.loads(l)
    if r['id'] not in wid: continue
    ib = r.get('infobox') or ''
    if ascii_ok(r['name']): wen[r['id']] = r['name']; continue
    al = re.search(r'\|别名=\{(.*?)\}', ib, re.S)
    cands = []
    if al:
        for a in re.findall(r'\[([^\]]*)\]', al.group(1)):
            a = a.split('|', 1)[1] if '|' in a else a
            a = a.strip()
            if ascii_ok(a) and len(a) > 2: cands.append(a)
    if cands:
        # prefer an alias that looks like an English title (has a space or lowercase words) over romaji-ish ones
        wen[r['id']] = cands[0]
out = dict(
  p=[pen.get(p[0]) or byname.get(p[1]) or '' for p in P],
  s=[(s[1] if ascii_ok(s[1]) else '') or (s[2] if ascii_ok(s[2]) else '') or pen.get(s[0]) or '' for s in S],
  w=[wen.get(w[0], '') for w in W] + [wen.get(r[0], '') for r in W2['tbd']] + [r[8].get('en', '') for r in W2.get('kw', [])])
print('people', sum(1 for x in out['p'] if x), len(P), 'studios', sum(1 for x in out['s'] if x), len(S), 'works', sum(1 for x in out['w'] if x), len(out['w']))
json.dump(out, open('/home/claude/site2/names_en.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print(os.path.getsize('/home/claude/site2/names_en.json'))
ix = {p[0]: i for i, p in enumerate(P)}
for b in [12606, 1459]: print(P[ix[b]][1], out['p'][ix[b]])
for j, w in enumerate(W):
    if w[0] in (400602, 245665, 514926): print(w[1], '->', out['w'][j])
