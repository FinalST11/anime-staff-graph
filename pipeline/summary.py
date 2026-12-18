"""Chinese summary of what a weekly rebuild changed: counts, newly announced staff on upcoming works, and how last week's predictions did."""
import json, sys, os
old, new = sys.argv[1], sys.argv[2]
rd = lambda d, f: json.load(open(os.path.join(d, f)))
I0, I1 = rd(old, 'insights.json')['meta'], rd(new, 'insights.json')['meta']
W0, W1 = rd(old, 'works.json'), rd(new, 'works.json'); P1 = rd(new, 'people.json'); P0 = rd(old, 'people.json')
U0 = rd(old, 'works2.json'); G = [g[0] for g in I1['groups']]; LAB = {g[0]: g[1] for g in I1['groups']}
idx0 = {w[0]: w for w in W0 + U0.get('tbd', [])}; tbd1 = rd(new, 'works2.json').get('tbd', [])
idx1 = {w[0]: w for w in W1 + tbd1}
pid0 = {i: p[0] for i, p in enumerate(P0)}; name1 = {p[0]: (p[2] or p[1]) for p in P1}
def staff(w): fl = w[6]; return {fl[k]: fl[k + 1] for k in range(0, len(fl), 2)}
lines = [f"Bangumi 数据 {I0.get('dump')} → {I1.get('dump')}：作品 {I0['nworks']:,} → {I1['nworks']:,}，制作人员 {I0['nstaff']:,} → {I1['nstaff']:,}，署名 {I0['ncredits']:,} → {I1['ncredits']:,}。"]
hits = tot = 0; notes = []
W0all = W0 + U0.get('tbd', [])
for k, v in U0['up'].items():
    w0 = W0all[int(k)]; w1 = idx1.get(w0[0])
    if not w1: continue
    P1i = {p[0]: i for i, p in enumerate(P1)}
    s1 = {P1[i][0]: m for i, m in staff(w1).items()}
    for g, l in v['p'].items():
        b = 1 << G.index(g)
        got = [pid for pid, m in s1.items() if m & b]
        if not got or not l: continue
        top = pid0.get(l[0][0]); tot += 1; ok = top in got; hits += ok
        notes.append(f"《{w1[2] or w1[1]}》{LAB[g]}：公布 {'、'.join(name1.get(p, str(p)) for p in got[:3])}；预测第一 {name1.get(top, '?')}（{round(l[0][1]*100)}%）{'✓' if ok else '✗'}")
if tot: lines.append(f"上周有预测、本周新公布的职位 {tot} 个，预测第一名命中 {hits} 个：")
lines += notes[:15]
if not tot: lines.append("本周没有已预测职位的新公布。")
print('\n'.join(lines))
