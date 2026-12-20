"""Re-apply frozen KFSL (ufotable) credits onto a fresh Bangumi base. In: base.pkl, kfsl_delta.json. Out: base_merged.pkl, kfsl_extra.pkl."""
import json, pickle, collections
B = pickle.load(open('/home/claude/work/base.pkl', 'rb'))
X = json.load(open('/home/claude/work/kfsl_delta.json'))
persons, pmask, keep = dict(B['persons']), dict(B['pmask']), B['keep']
for k, v in {**X['extra_persons'], **X['kpersons']}.items():
    persons.setdefault(int(k), v)
eps = {int(k): v for k, v in X['eps'].items() if int(k) in keep}
added = collections.defaultdict(set)
for sid, el in eps.items():
    km = collections.defaultdict(int)
    for _, _, flat in el:
        for i in range(0, len(flat), 2): km[flat[i]] |= flat[i + 1]
    for p, m in km.items():
        old = pmask.get((p, sid), 0)
        if (old | m) != old: added[sid].add(p)
        pmask[(p, sid)] = old | m
B2 = dict(B); B2['pmask'] = pmask; B2['persons'] = persons
cnt = collections.Counter(p for (p, s) in pmask if persons.get(p, {}).get('t') == 1)
kp = {p for (p, s) in pmask if s in eps}
B2['staff_ids'] = sorted(p for p, c in cnt.items() if c >= 2 or p in kp)
pickle.dump(B2, open('/home/claude/work/base_merged.pkl', 'wb'))
pickle.dump(dict(eps=eps, added={k: sorted(v) for k, v in added.items()}, authors={int(k): v for k, v in X['authors'].items()},
                 kpersons={int(k): v for k, v in X['kpersons'].items()}, works=X['works'],
                 dept={(int(k) if k.lstrip('-').isdigit() else k): v for k, v in X.get('dept', {}).items() if not k.lstrip('-').isdigit() or int(k) in keep}, dpeople=X.get('dpeople', {})), open('/home/claude/work/kfsl_extra.pkl', 'wb'))
print('kfsl works', len(eps), 'staff', len(B2['staff_ids']), 'added pairs', sum(len(v) for v in added.values()))
