import json, collections
rd = lambda f: json.load(open(f)) if open(f).read(1) in '[{' and f.endswith('insights.json') else ([json.loads(l) for l in open(f)] if open(f).read(1) != '[' else json.load(open(f)))
I = json.load(open('/home/claude/site2/insights.json'))
P = rd('/home/claude/site2/people.json'); S = rd('/home/claude/site2/studios.json'); W = rd('/home/claude/site2/works.json')
G = [g[0] for g in I['meta']['groups']]; BIT = {k: 1 << i for i, k in enumerate(G)}
WI = {w[0]: j for j, w in enumerate(W)}
pn = lambda i: P[i][2] or P[i][1]; sn = lambda s: S[s][2] or S[s][1]; wn = lambda j: W[j][2] or W[j][1]
members = collections.defaultdict(set)
for i, p in enumerate(P):
    if p[3] >= 0: members[p[3]].add(i)
out = {}
for c in I['comms']:
    M = members[c['id']]
    rc = dict(c['roles']); tot = sum(rc.values())
    anim = (rc.get('ka', 0) + rc.get('ka2', 0)) / tot
    top_share = c['studios'][0][2] if c['studios'] else 0
    # representative works: highest share of the work's staff belonging to this team (min 15 team members)
    rep = []
    for sid, n in c['works'][:40]:
        j = WI.get(sid)
        if j is None: continue
        staff = {W[j][6][k] for k in range(0, len(W[j][6]), 2)}
        rep.append((n / max(1, len(staff)), n, j))
    rep.sort(reverse=True)
    rep_works = [j for _, n, j in rep if n >= 15][:3] or [j for _, n, j in rep[:2]]
    # leader: director of the representative works who is in the team; else most frequent director of those works
    dirs = collections.Counter()
    for _, n, j in rep[:8]:
        fl = W[j][6]
        for k in range(0, len(fl), 2):
            if fl[k + 1] & BIT['dir']: dirs[fl[k]] += 2 if fl[k] in M else 1
    leader = dirs.most_common(1)[0][0] if dirs else None
    # studio part: only if concentrated
    conc = [s for s, n, sh in c['studios'][:2] if sh >= .25]
    out[c['id']] = dict(size=c['size'], anim=round(anim, 2), top=round(top_share, 2), studios=[sn(s) for s in conc],
                        leader=pn(leader) if leader is not None else None, leader_in=leader in M if leader is not None else None,
                        rep=[wn(j) for j in rep_works], old=f"{' / '.join(sn(x[0]) for x in c['studios'][:2])} · {pn(c['top'][0])}等")
for k, v in list(out.items())[:30]: print(k, v)

print('\n=== proposals ===')
props = {}
for c in I['comms']:
    M = members[c['id']]; rc = dict(c['roles']); tot = sum(rc.values())
    anim = (rc.get('ka', 0) + rc.get('ka2', 0)) / tot
    sh = c['studios'][0][2] if c['studios'] else 0
    conc = [s for s, n, x in c['studios'][:2] if x >= .2]
    scored = []
    for sid, n in c['works'][:40]:
        j = WI.get(sid)
        if j is None: continue
        staff = {W[j][6][k] for k in range(0, len(W[j][6]), 2)}
        scored.append((n * n / max(1, len(staff)), j, n))
    scored.sort(reverse=True)
    rep = [j for _, j, n in scored[:2]]
    sc = collections.Counter(); dn = collections.Counter()
    for _, j, n in scored[:20]:
        fl = W[j][6]
        for k in range(0, len(fl), 2):
            p, m = fl[k], fl[k + 1]
            if p not in M: continue
            if m & BIT['dir']: sc[p] += 3; dn[p] += 1
            if m & (BIT['sb'] | BIT['ep']): sc[p] += 1
    lead = None
    if sc:
        p, v = sc.most_common(1)[0]
        if dn[p] >= 2: lead = p
    st = ' / '.join(sn(s) for s in conc) if conc else '跨公司'
    kind = '原画群' if (not conc and anim >= .8) else ''
    who = f'{pn(lead)}组' if lead is not None else f'《{wn(rep[0])}》' if rep else ''
    label = f"{st}{kind} · {who}"
    props[c['id']] = dict(label=label, lead=lead, rep=rep, conc=conc, anim=round(anim, 2))
    print(c['id'], c['size'], label, '| 代表作:', ' / '.join(wn(j)[:16] for j in rep), '| 原画占比', round(anim, 2), '| 第一公司占比', round(sh, 2))
json.dump({k: dict(lead=v['lead'], rep=v['rep'], conc=[S.index(S[s]) if False else s for s in v['conc']], anim=v['anim']) for k, v in props.items()}, open('/home/claude/work/teamnames.json', 'w'))
