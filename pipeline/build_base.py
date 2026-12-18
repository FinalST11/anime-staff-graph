"""Build base tables: works, people, studios, credits (role-group bitmasks)."""
import json, re, collections, pickle

D = '/home/claude/data/dump/'
import os, datetime
TODAY = os.environ.get('SG_TODAY') or datetime.date.today().isoformat()

# role groups: (key, label, positions)
GROUPS = [
    ('dir', '导演', {2, 74}),
    ('adir', '副导演', {72}),
    ('comp', '系列构成', {10}),
    ('script', '脚本', {3}),
    ('sb', '分镜', {4}),
    ('ep', '演出', {5, 89}),
    ('cd', '人物设定', {7, 8}),
    ('cad', '总作画监督', {14, 140}),
    ('ad', '作画监督', {15, 77, 70, 88}),
    ('lo', '构图', {9}),
    ('ka', '原画', {20, 92}),
    ('ka2', '第二原画', {21}),
    ('art', '美术监督', {11}),
    ('color', '色彩设计', {13}),
    ('photo', '摄影监督', {17}),
    ('music', '音乐', {6}),
    ('sound', '音响监督', {44}),
    ('cg', 'CG导演', {69, 86}),
    ('edit', '剪辑', {28}),
]
POS2BIT = {}
for i, (_, _, ps) in enumerate(GROUPS):
    for p in ps:
        POS2BIT[p] = 1 << i
STUDIO_POS = 67  # 动画制作

subs = {int(k): v for k, v in json.load(open('/home/claude/work/subs.json')).items()}
keep = {k: v for k, v in subs.items()
        if v['p'] in (1, 2, 3, 5) and v['d'][:4].isdigit() and 2000 <= int(v['d'][:4]) <= 2027}

cred = json.load(open('/home/claude/work/cred.json'))
pmask = collections.defaultdict(int)       # (pid,sid)->mask
studio_of = collections.defaultdict(list)  # sid -> [pid]
for p, s, ps in cred:
    if s not in keep:
        continue
    if STUDIO_POS in ps:
        studio_of[s].append(p)
    m = 0
    for x in ps:
        m |= POS2BIT.get(x, 0)
    if m:
        pmask[(p, s)] |= m

# persons
need = {p for p, _ in pmask} | {p for l in studio_of.values() for p in l}
persons = {}
cnre = re.compile(r'\|简体中文名\s*=\s*([^\r\n|]*)')
with open(D + 'person.jsonlines', encoding='utf-8') as f:
    for line in f:
        r = json.loads(line)
        if r['id'] in need:
            m = cnre.search(r.get('infobox') or '')
            persons[r['id']] = dict(n=r['name'], c=(m.group(1).strip() if m else ''), t=r['type'])

# split: individuals for staff graph; companies credited as studio
staff_works = collections.Counter()
for (p, s), m in pmask.items():
    if persons.get(p, {}).get('t') == 1:
        staff_works[p] += 1
staff_ids = sorted(p for p, c in staff_works.items() if c >= 2)
studio_ids = sorted({p for l in studio_of.values() for p in l if persons.get(p, {}).get('t') in (2, 3)})

work_ids = sorted(keep, key=lambda s: (keep[s]['d'], s))
base = dict(GROUPS=[(k, l) for k, l, _ in GROUPS], keep=keep, pmask=dict(pmask),
            studio_of={s: [p for p in l if p in set(studio_ids)] for s, l in studio_of.items()},
            persons=persons, staff_ids=staff_ids, studio_ids=studio_ids, work_ids=work_ids, TODAY=TODAY)
pickle.dump(base, open('/home/claude/work/base.pkl', 'wb'))
print('works', len(work_ids), 'staff', len(staff_ids), 'studios', len(studio_ids),
      'works with studio', sum(1 for s in work_ids if base['studio_of'].get(s)))
print('sample cn', [persons[p] for p in staff_ids[:5]])
