import pickle, collections, numpy as np, json, igraph as ig, random
exec(open('/home/claude/work/edges.py').read().split('# ---------- A. noise')[0])
from sklearn.metrics import adjusted_rand_score
R = {}
# ---------- C. clustering quality: raw vs size-discounted (current) vs typed ----------
D = agg(2015, 2021); act = active(2015, 2021); a, b = D['uk'] // P, D['uk'] % P
m = (D['cnt'] >= 2) & (act[a] >= 3) & (act[b] >= 3)
ea, eb = a[m], b[m]; nodes = np.unique(np.concatenate([ea, eb])); NI = -np.ones(P, np.int64); NI[nodes] = np.arange(len(nodes))
g = ig.Graph(n=len(nodes), edges=np.column_stack([NI[ea], NI[eb]]).tolist())
fa, fc = future(2022, 2025)
WEIGHTS = {'raw count': D['cnt'][m].astype(float), 'size-discounted (current)': D['newman'][m], 'typed (size-discounted + key/hierarchy)': D['newman'][m] + D['kk'][m] + D['hier'][m]}
memb = {}
for name, w in WEIGHTS.items():
    random.seed(0); cl = g.community_leiden(objective_function='modularity', weights=list(w), n_iterations=-1); mb = np.array(cl.membership)
    sizes = collections.Counter(mb); big = [s for s in sizes.values() if s >= 10]
    # predictive lift: future close collaborations among clustered people, same team vs different team
    fk = fc[(NI[fc // P] >= 0) & (NI[fc % P] >= 0)]; same_f = np.mean(mb[NI[fk // P]] == mb[NI[fk % P]])
    rnd = np.random.default_rng(1); ra, rb = rnd.integers(0, len(nodes), 200000), rnd.integers(0, len(nodes), 200000); same_r = np.mean(mb[ra] == mb[rb])
    # studio concentration: share of team members' 2015-21 credits at the team's top studio
    memb[name] = mb
    R.setdefault('C', {})[name] = dict(teams_10plus=len(big), largest_share=round(max(sizes.values()) / len(nodes), 3), future_close_within=round(float(same_f), 3), random_within=round(float(same_r), 4), lift=round(float(same_f / same_r), 1))
names = list(WEIGHTS)
R['C_agreement'] = {f'{x} vs {y}': round(adjusted_rand_score(memb[x], memb[y]), 3) for x, y in itertools.combinations(names, 2)}
del g
# ---------- D. sanity: strongest typed edges (2010-2026) ----------
D = agg(2010, 2026); a, b = D['uk'] // P, D['uk'] % P
def show(score, n=12, extra=None):
    o = np.argsort(-score)[:n]; return [f"{nm(a[i])} — {nm(b[i])} ({int(score[i])}{'' if extra is None else ', ' + str(int(extra[i])) + '家公司'})" for i in o]
R['D_top_keykey'] = show(D['kk'], extra=D['nstu']); R['D_top_hier'] = show(D['hier'], extra=D['nstu'])
cross = np.where(D['kk'] >= 3, D['nstu'], 0); R['D_top_cross_studio_keykey'] = show(cross, extra=None)
R['D_counts'] = dict(pairs=int(len(a)), keykey_ge3=int((D['kk'] >= 3).sum()), hier_ge3=int((D['hier'] >= 3).sum()), keykey_ge3_cross2=int(((D['kk'] >= 3) & (D['nstu'] >= 2)).sum()))
del D
# ---------- E. ufotable: episode-level supervision and mentoring ----------
X = pickle.load(open('/home/claude/work/kfsl_extra.pkl', 'rb'))
first_ad = {}
for (p, s), mm in pmask.items():
    if mm & BIT['ad'] and s in keep: y = int(keep[s]['d'][:4]); first_ad[p] = min(first_ad.get(p, 9999), y)
sup = collections.defaultdict(list); work_pairs = set(); ep_pairs = set()
for sid, el in X['eps'].items():
    y = int(keep[sid]['d'][:4]); wa, wk = set(), set()
    for e in el:
        fl = e[2]; cr = {fl[i]: fl[i + 1] for i in range(0, len(fl), 2)}
        ads = [p for p, mm in cr.items() if mm & BIT['ad']]; kas = [p for p, mm in cr.items() if mm & (BIT['ka'])]
        wa |= set(ads); wk |= set(kas)
        for A in ads:
            for K in kas:
                if A != K: sup[(A, K)].append((y, sid)); ep_pairs.add((A, K))
    work_pairs |= {(A, K) for A in wa for K in wk if A != K}
R['E_work_level_ad_ka_pairs'] = len(work_pairs); R['E_episode_level_pairs'] = len(ep_pairs); R['E_share_real'] = round(len(ep_pairs) / max(1, len(work_pairs)), 3)
ment = collections.defaultdict(set)
for (A, K), l in sup.items():
    y0 = min(y for y, _ in l)
    if len(l) >= 2 and K in first_ad and first_ad[K] > y0: ment[A].add(K)
promoted = {K for s in ment.values() for K in s}
R['E_mentees_promoted'] = len(promoted); R['E_mentors'] = len(ment)
pn = lambda p: (persons.get(p, {}).get('c') or persons.get(p, {}).get('n') or str(p))
R['E_top_mentors'] = [f"{pn(A)}：{len(s)} 人（{'、'.join(pn(k) for k in list(s)[:5])}…）" for A, s in sorted(ment.items(), key=lambda x: -len(x[1]))[:10]]
# ---------- F. sequel succession ----------
rel = []
for line in open('/home/claude/data/dump/subject-relations.jsonlines'):
    r = json.loads(line)
    if r['relation_type'] == 3 and r['subject_id'] in keep and r['related_subject_id'] in keep: rel.append((r['subject_id'], r['related_subject_id']))
byw = collections.defaultdict(dict)
for (p, s), mm in pmask.items():
    if s in keep and persons.get(p, {}).get('t') == 1: byw[s][p] = mm
co_before = collections.defaultdict(set)
F = collections.Counter(); ex = []
for a_, b_ in set(rel):
    if keep[b_]['d'] <= keep[a_]['d']: a_, b_ = b_, a_
    for r in ['dir', 'comp', 'cd', 'music', 'art', 'color', 'photo', 'sound']:
        Ha = {p for p, mm in byw[a_].items() if mm & BIT[r]}; Hb = {p for p, mm in byw[b_].items() if mm & BIT[r]}
        if not Ha or not Hb: continue
        F['pairs'] += 1
        new = Hb - Ha
        if not new: F['kept'] += 1; continue
        F['changed'] += 1
        internal = any(x in byw[a_] for x in new); F['changed_internal'] += internal
        if internal and len(ex) < 12: x = next(x for x in new if x in byw[a_]); ex.append(f"{keep[b_]['c'] or keep[b_]['n']}：{r} {('、'.join(pn(p) for p in Ha))} → {pn(x)}（前作里担任 {'/'.join(G[i] for i in range(len(G)) if byw[a_][x] >> i & 1)}）")
R['F'] = dict(F); R['F_examples'] = ex
json.dump(R, open('/home/claude/work/edges_CDEF.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(R, ensure_ascii=False, indent=1))
