import json,collections
D='/home/claude/data/dump/'
subs={int(k):v for k,v in json.load(open('subs.json')).items()}
keep={k for k,v in subs.items() if v['p'] in (1,2,3,5) and v['d'][:4].isdigit() and 2000<=int(v['d'][:4])<=2027}
print('works',len(keep))
cred=collections.defaultdict(set)  # (pid,sid)->positions
pos=collections.Counter()
with open(D+'subject-persons.jsonlines') as f:
    for line in f:
        r=json.loads(line)
        if r['subject_id'] in keep:
            cred[(r['person_id'],r['subject_id'])].add(r['position']); pos[r['position']]+=1
print('credit pairs',len(cred))
print(pos.most_common(60))
json.dump([[p,s,sorted(v)] for (p,s),v in cred.items()],open('cred.json','w'))
