import json,collections,sys
D='/home/claude/data/dump/'
subs={}
with open(D+'subject.jsonlines',encoding='utf-8') as f:
    for line in f:
        s=json.loads(line)
        if s['type']!=2 or s.get('nsfw'): continue
        subs[s['id']]=dict(n=s['name'],c=s.get('name_cn') or '',p=s.get('platform'),d=s.get('date') or '',
            sc=s.get('score'),r=s.get('rank'),fav=s.get('favorite'),tags=[t['name'] for t in (s.get('tags') or [])[:8]],mt=s.get('meta_tags') or [])
json.dump(subs,open('subs.json','w'),ensure_ascii=False)
print(len(subs))
c=collections.Counter(v['p'] for v in subs.values());print(c)
y=collections.Counter((v['d'][:4]) for v in subs.values());print(sorted(y.items())[-40:])
print(list(subs.items())[:2])
