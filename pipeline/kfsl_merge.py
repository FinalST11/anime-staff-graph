"""Merge KFSL ufotable credits into the Bangumi base. Writes base_merged.pkl + kfsl_eps.pkl + report."""
import json, os, pickle, collections, sys, re
sys.path.insert(0, '/home/claude/work')
from kfsl_parse import parse, norm, role_groups, groups_for

OVERRIDE = {'fate-zero-2nd-season': 10639, 'god-eater-prologue': None,
            'fate-stay-night-heaven-s-feel-ii-lost-butterfly': 175599,
            'tales-of-zestiria-dawn-of-the-shepherd': 105155, 'tales-of-zestiria-the-x': 136371,
            'tales-of-zestiria-the-x-season-2': 186184}
B = pickle.load(open('/home/claude/work/base.pkl', 'rb'))
persons, pmask, studio_of = B['persons'], dict(B['pmask']), B['studio_of']
G = [k for k, _ in B['GROUPS']]; BIT = {k: 1 << i for i, k in enumerate(G)}
works = json.load(open('/home/claude/work/kfsl_works.json'))
for w in works:
    if w['slug'] in OVERRIDE: w['sid'] = OVERRIDE[w['slug']]; w['how'] = 'override'
use = [w for w in works if w.get('sid')]

# Bangumi person name index (individuals with in-scope credits)
byname = collections.defaultdict(set)
for pid, p in persons.items():
    if p['t'] == 1: byname[norm(p['n'])].add(pid)
ncred = collections.Counter(p for p, _ in pmask)
# fallback: people in Bangumi's person table without in-scope anime credits
fullname = collections.defaultdict(set); fullrec = {}
for line in open('/home/claude/data/dump/person.jsonlines', encoding='utf-8'):
    r = json.loads(line)
    if r['type'] == 1 and r['id'] not in persons:
        fullname[norm(r['name'])].add(r['id']); fullrec[r['id']] = r['name']
UFO = {s for s, l in studio_of.items() if any(persons[x]['n'].lower().startswith('ufotable') for x in l)}
ufo_cred = collections.Counter(p for p, s in pmask if s in UFO)

RX = re.compile(r'罗马字\|?\s*=?\s*([A-Za-z][A-Za-z \-\.\']+)')
def rk(e):
    e = re.sub(r'[^a-z]', '', (e or '').lower()); return e.replace('ou', 'o').replace('uu', 'u').replace('oo', 'o')
use_sids = {w['sid'] for w in use}
on_work = collections.defaultdict(set)
for (p, s_) in pmask:
    if s_ in use_sids: on_work[s_].add(p)
romaji = {}
for line in open('/home/claude/data/dump/person.jsonlines', encoding='utf-8'):
    r = json.loads(line)
    if r['id'] in persons:
        m = RX.search(r.get('infobox') or '')
        if m: romaji[r['id']] = rk(m.group(1))
def by_romaji(en, sid):
    if not en: return None
    parts = en.split(); keys = {rk(en), rk(' '.join(parts[::-1]))}
    hit = [p for p in on_work[sid] if p > 0 and romaji.get(p) in keys]
    if len(hit) == 1: return hit[0]
    if hit: return None
    hit = {p for s_ in use_sids for p in on_work[s_] if p > 0 and romaji.get(p) in keys}
    return next(iter(hit)) if len(hit) == 1 else None

def pick(cands, sid):
    if len(cands) == 1: return next(iter(cands)), False
    on = [c for c in cands if (c, sid) in pmask]
    if len(on) == 1: return on[0], False
    c = sorted(cands, key=lambda c: (-ufo_cred[c], -ncred[c]))
    if ufo_cred[c[0]] > 0 and (len(c) == 1 or ufo_cred[c[0]] > ufo_cred[c[1]]): return c[0], False
    return None, True

SUS = {(x['slug'], x.get('menu'), x['role'], x['name']) for x in json.load(open('/home/claude/work/kfsl_suspect.json', encoding='utf-8'))}
def suspect(slug, menu, role, st): return any((slug, mm, role, st.get(k) or '') in SUS for mm in (menu, None) for k in ('ja', 'en'))
stats = collections.Counter(); ambiguous = collections.Counter(); kpersons = {}
aid2pid = {}; eps = {}; added = collections.defaultdict(set); authors = {}
for w in use:
    sid = w['sid']; f = '/home/claude/kfsl/ufo/%s.json' % w['slug']
    meta, rows = parse(f); d = json.load(open(f, encoding='utf-8'))
    authors[sid] = authors.get(sid, []) + [dict(slug=w['slug'], author=d.get('author', ''), title=meta['title'])]
    ep_rows = collections.defaultdict(lambda: collections.defaultdict(int))
    for r in rows:
        if not r['groups'] or r['nc'] or suspect(w['slug'], r['ep'], r['role'], r): continue
        m = 0
        for g in r['groups']: m |= BIT[g]
        key = r['aid'] or ('n:' + norm(r['ja'] or r['en']))
        if key in aid2pid: pid = aid2pid[key]
        else:
            cands = byname.get(norm(r['ja'])) or (byname.get(norm(r['pn'])) if r['pn'] else None) or set()
            pid, amb = pick(cands, sid) if cands else (None, False)
            if pid is None and not amb:
                rp = by_romaji(r['en'], sid)
                if rp: pid = rp; stats['matched_by_romaji'] += 1
            if pid is None and not amb:
                fc = fullname.get(norm(r['ja'])) or set()
                if len(fc) == 1:
                    pid = next(iter(fc)); persons[pid] = dict(n=fullrec[pid], c='', t=1); stats['matched_outside_scope'] += 1
            if amb: ambiguous[r['ja']] += 1; stats['ambiguous'] += 1
            if pid is None:
                pid = -int(r['aid']) if r['aid'].isdigit() else -(10_000_000 + len(kpersons))
                kpersons[pid] = dict(n=r['ja'] or r['en'], c='', t=1, en=r['en'], kfsl=r['aid'], amb=bool(amb))
                persons[pid] = kpersons[pid]
            aid2pid[key] = pid
        ep_rows[(r['ep'], r['date'])][pid] |= m
        old = pmask.get((pid, sid), 0)
        if (old | m) != old:
            added[sid].add(pid); stats['credit_bits_added'] += 1
            if old == 0: stats['new_person_work_pairs'] += 1
        pmask[(pid, sid)] = old | m
    eps.setdefault(sid, []).extend([[e, dte, [x for p, mm in em.items() for x in (p, mm)]] for (e, dte), em in ep_rows.items()])

# ---- other departments (KFSL only): photography, 3DCG, tools, backgrounds, finishing, in-between, production desk, AD assistants ----
DEPTS = [('photo_s', r'Photography', None), ('tool', r'3DCG', r'ツール'), ('cg_s', r'3DCG', None), ('bg', r'Background Art', None),
         ('paint', r'Finish Animation', None), ('douga', r'In-Between Animation', None), ('edit_s', r'Editing', None),
         ('desk', r'Production', r'制作進行|制作補佐|制作話数担当|制作担当|設定制作|制作マネージャー|制作デスク'),
         ('adhelp', r'Main Staff', r'作画監督補佐|原画作画監督')]
SKIP = re.compile(r'予告|宣伝|プロデューサー|製作|企画')
def dept_of(cat, role):
    for k, c, rx in DEPTS:
        if cat == c and (rx is None or re.search(rx, role or '')) and not SKIP.search(role or ''): return k
    return None
COMPAT = {'bg': {'art'}, 'photo_s': {'photo'}, 'cg_s': {'cg'}, 'tool': {'cg', 'photo'}, 'paint': {'color'}, 'douga': {'ka', 'ka2', 'ad', 'cad', 'lo'},
          'adhelp': {'ad', 'cad', 'ka', 'ka2'}, 'desk': {'ep', 'sb', 'adir', 'dir'}, 'edit_s': {'edit'}}
COMPAT_BITS = {d: sum(BIT[g] for g in gs) for d, gs in COMPAT.items()}
pmask_or = collections.defaultdict(int)
for (p_, s_), m_ in pmask.items(): pmask_or[p_] |= m_
dept = collections.defaultdict(lambda: collections.defaultdict(set)); dpeople = {}
for w in works:
    sid = w['sid'] if w.get('sid') else 'slug:' + w['slug']; meta, rows = parse('/home/claude/kfsl/ufo/%s.json' % w['slug'])
    for r in rows:
        if r['groups'] or r['nc'] or suspect(w['slug'], r['ep'], r['role'], r): continue
        k = dept_of(r['cat'], r['role'])
        if not k: continue
        key = r['aid'] or ('n:' + norm(r['ja'] or r['en']))
        if key not in dpeople:
            pid = aid2pid.get(key)
            if pid is None:
                cands = byname.get(norm(r['ja'])) or set()
                pid, amb = pick(cands, sid if isinstance(sid, int) else None) if cands else (None, False)
                if pid is None and not amb: pid = by_romaji(r['en'], sid if isinstance(sid, int) else None)
                # a name match alone is not enough: require ufotable credits or a related role elsewhere (avoid same-name strangers)
                if pid is not None and not ufo_cred[pid] and not (pmask_or.get(pid, 0) & COMPAT_BITS[k]): pid = None; stats['dept_name_match_rejected'] += 1
            dpeople[key] = dict(ja=r['ja'], en=r['en'], aid=r['aid'], pid=pid)
        dept[sid][k].add(key)
stats['dept_people'] = len(dpeople); stats['dept_people_linked'] = sum(1 for v in dpeople.values() if v['pid'] is not None)

# ---- complete copy of every list (all people and companies, uncredited marked), people resolved to Bangumi where evidence allows ----
import glob
def resolve(r, sid):
    key = r['aid'] or ('n:' + norm(r['ja'] or r['en']))
    if key in aid2pid: return aid2pid[key]
    if key in dpeople and dpeople[key]['pid'] is not None: return dpeople[key]['pid']
    cands = byname.get(norm(r['ja'])) or set()
    pid, amb = pick(cands, sid) if cands else (None, False)
    if pid is None and not amb: pid = by_romaji(r['en'], sid)
    if pid is None: return None
    gb = sum(BIT[g] for g in r['groups']) if r['groups'] else 0
    dk = dept_of(r['cat'], r['role']); db = COMPAT_BITS.get(dk, 0) if dk else 0
    return pid if (ufo_cred[pid] or (pmask_or.get(pid, 0) & (gb | db))) else None
lists = {}
slug2sid = {w['slug']: w.get('sid') for w in works}
for f in sorted(glob.glob('/home/claude/kfsl/ufo/*.json')):
    d = json.load(open(f, encoding='utf-8')); slug = os.path.basename(f)[:-5]  # file name = the key used by the work-match table
    meta, _ = parse(f); sid = slug2sid.get(slug)
    menus = [m.get('name', '') for m in d.get('menus', [])]; agg = collections.OrderedDict()
    for mi, m in enumerate(d.get('menus', [])):
        for cat in m.get('credits', []):
            for r in cat.get('roles', []):
                role = r.get('original', '') or r.get('name', '')
                gs = groups_for(role, cat.get('name'))
                for st in r.get('staff', []):
                    if not isinstance(st, dict) or not (st.get('ja') or st.get('en')): continue
                    if ('id' in st and st['id'] is None and not st.get('ja')) or re.search(r'kfsl|scraper', st.get('en') or '', re.I): continue
                    isS = bool(st.get('isStudio')); nc = bool(st.get('isNC'))
                    row = dict(cat=cat.get('name', ''), role=role, groups=sorted(gs), ja=st.get('ja', ''), en=st.get('en', ''), aid=str(st.get('id') or ''))
                    sus = suspect(slug, m.get('name', ''), role, st)  # listed as wrong: keep the text, link nobody, count nothing
                    pid = None if (isS or sus) else resolve(row, sid if isinstance(sid, int) else None)
                    k = (row['cat'], role, row['ja'], row['en'], row['aid'], isS, nc, sus)
                    if k not in agg: agg[k] = [row['cat'], role, [] if sus else row['groups'], row['ja'], row['en'], row['aid'], pid, int(isS), int(nc), [], int(sus)]
                    if mi not in agg[k][9]: agg[k][9].append(mi)
    st_ = (meta.get('start') or {})
    iv = lambda x, dft: int(x) if str(x or '').strip().isdigit() else dft
    date = '%04d-%02d-%02d' % (iv(st_.get('year'), 0), iv(st_.get('month'), 1), iv(st_.get('day'), 1)) if iv(st_.get('year'), 0) else ''
    if not date and str((d.get('anilist') or {}).get('seasonYear') or '').isdigit(): date = str(d['anilist']['seasonYear'])  # year only
    lists[slug] = dict(t=meta.get('title') or slug, n=meta.get('native') or '', f=meta.get('format') or '', d=date, sid=sid if isinstance(sid, int) else None,
                       au=d.get('author', ''), menus=menus, rows=list(agg.values()))
json.dump(lists, open('/home/claude/work/kfsl_lists.json', 'w'), ensure_ascii=False, separators=(',', ':'))
stats['full_lists'] = len(lists); stats['full_rows'] = sum(len(v['rows']) for v in lists.values())
stats['full_people_rows_linked'] = sum(1 for v in lists.values() for r in v['rows'] if not r[7] and r[6] is not None)
stats['kfsl_only_people'] = len(kpersons)
stats['works_merged'] = len({w['sid'] for w in use})
print(dict(stats)); print('ambiguous names (left separate):', list(ambiguous)[:20])
B2 = dict(B); B2['pmask'] = pmask; B2['persons'] = persons
B2['staff_ids'] = sorted({p for (p, s) in pmask if persons.get(p, {}).get('t') == 1 and sum(1 for _ in [0]) and True},
                         key=lambda x: x)
cnt = collections.Counter(p for (p, s) in pmask if persons.get(p, {}).get('t') == 1)
ksids = {w['sid'] for w in use}
kp = {p for (p, s) in pmask if s in ksids}
B2['staff_ids'] = sorted(p for p, c in cnt.items() if c >= 2 or p in kp)
pickle.dump(B2, open('/home/claude/work/base_merged.pkl', 'wb'))
pickle.dump(dict(dept={s_: {k: sorted(v) for k, v in d.items()} for s_, d in dept.items()}, dpeople=dpeople, eps=eps, added={k: sorted(v) for k, v in added.items()}, authors=authors, kpersons=kpersons,
                 works=[dict(slug=w['slug'], sid=w['sid']) for w in use]), open('/home/claude/work/kfsl_extra.pkl', 'wb'))
print('staff before', len(B['staff_ids']), 'after', len(B2['staff_ids']))
