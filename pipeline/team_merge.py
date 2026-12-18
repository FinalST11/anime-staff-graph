"""Attach team-naming signals (lead director, representative works, lead studios) to insights.json."""
import json
I = json.load(open('/home/claude/site2/insights.json')); T = json.load(open('/home/claude/work/teamnames.json'))
for c in I['comms']:
    t = T[str(c['id'])]; c.update(lead=t['lead'], rep=t['rep'], conc=t['conc'], anim=t['anim'])
json.dump(I, open('/home/claude/site2/insights.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('teams', len(I['comms']))
