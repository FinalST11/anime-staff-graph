"""Sanity checks before publishing: every file parses, and core counts did not collapse vs the live site."""
import json, sys, os
new, old = sys.argv[1], sys.argv[2]
rd = lambda f: json.load(open(f)) if open(f).read(1) in '[{' else None
files = ['insights.json', 'people.json', 'works.json', 'studios.json', 'pred.json', 'works2.json', 'comp.json', 'names_en.json', 'dept.json']
for f in files:
    json.load(open(os.path.join(new, f)))
I1, I0 = json.load(open(os.path.join(new, 'insights.json'))), json.load(open(os.path.join(old, 'insights.json')))
m1, m0 = I1['meta'], I0['meta']
problems = []
for k in ('nworks', 'nstaff', 'ncredits'):
    if m1[k] < 0.97 * m0[k]: problems.append(f'{k} dropped {m0[k]} -> {m1[k]}')
if len(I1['comms']) < 40: problems.append('too few teams')
W2 = json.load(open(os.path.join(new, 'works2.json')))
if len(W2['up']) < 30: problems.append('too few upcoming works')
print(json.dumps(dict(old={k: m0[k] for k in ('nworks', 'nstaff', 'ncredits', 'dump')}, new={k: m1[k] for k in ('nworks', 'nstaff', 'ncredits', 'dump')},
                      teams=len(I1['comms']), upcoming=len(W2['up']), tbd=len(W2.get('tbd', [])), problems=problems), ensure_ascii=False))
sys.exit(1 if problems else 0)
