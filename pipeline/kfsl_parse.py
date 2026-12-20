"""Parse KFSL staff-list JSON exports, match works and people to Bangumi, report coverage."""
import json, re, sys, glob, unicodedata, collections, pickle

# ---- role mapping: KFSL original (JP) role -> our group keys ----
ROLE_RULES = [  # (regex on one role token, group) ; first match wins
    (r'^(総監督|チーフディレクター)$', 'dir'), (r'^(監督|シリーズ監督)$', 'dir'),
    (r'^(副監督|助監督|監督補佐)$', 'adir'),
    (r'^(シリーズ構成|シナリオディレクター|構成)$', 'comp'), (r'^(脚本|シナリオ)$', 'script'),
    (r'^(絵コンテ|コンテ|ストーリーボード)$', 'sb'),
    (r'^(演出|チーフ演出|ユニット演出|ユニットディレクター)$', 'ep'),
    (r'^(キャラクターデザイン|キャラクター原案|キャラクター設定|サブキャラクターデザイン)$', 'cd'),
    (r'^(総作画監督|チーフ作画監督|キャラクター作画監督)$', 'cad'),
    (r'^(作画監督|アクション作画監督|メカ作画監督|エフェクト作画監督|メカニック作画監督)$', 'ad'),
    (r'^(レイアウト|構図)$', 'lo'),
    (r'^(原画|メインアニメーター)$', 'ka'), (r'^(第[2二]原画|第２原画|原画協力)$', 'ka2'),
    (r'^(美術監督)$', 'art'), (r'^(色彩設計|色彩設定)$', 'color'),
    (r'^(撮影監督)$', 'photo'), (r'^(音楽)$', 'music'), (r'^(音響監督)$', 'sound'),
    (r'^(3D監督|3DCG監督|CG監督|3DCGディレクター|CGディレクター)$', 'cg'), (r'^(編集)$', 'edit'),
]
ROLE_RULES = [(re.compile(a), b) for a, b in ROLE_RULES]

def role_groups(original):
    out = set()
    for tok in re.split(r'[・/／、,＆&]', original or ''):
        tok = tok.strip()
        for rx, g in ROLE_RULES:
            if rx.match(tok):
                out.add(g); break
    return out

# ---- name normalisation (old/variant kanji, spaces, width) ----
VAR = str.maketrans({'﨑': '崎', '髙': '高', '濵': '浜', '濱': '浜', '邊': '辺', '邉': '辺', '齋': '斎', '齊': '斉',
                     '櫻': '桜', '國': '国', '澤': '沢', '廣': '広', '德': '徳', '眞': '真', '藏': '蔵', '亞': '亜',
                     '惠': '恵', '曾': '曽', '彥': '彦', '冨': '富', '條': '条', '嶋': '島', '嶌': '島', '槇': '槙',
                     '瀨': '瀬', '龍': '竜', '晄': '晃', '祐': '祐', '靏': '鶴', '﨔': '欅', '塚': '塚', '黑': '黒'})
def norm(s):
    s = unicodedata.normalize('NFKC', s or '').translate(VAR)
    return re.sub(r'[\s\u3000・\.]', '', s).lower()


# English role titles (game cutscenes, some films): only inside production categories, so e.g. a soundtrack
# "Director & Co-Producer" is not read as a series director
EN_ROLES = {'DIRECTOR': 'dir', 'STORYBOARD': 'sb', 'OPENING ANIMATION EVENT': None, 'CHARACTER DESIGN': 'cd', 'CHARACTER DESIGNER': 'cd',
            'ANIMATION CHARACTER DESIGNER': 'cd', 'GENERAL DRAWING DIRECTOR': 'cad', 'ANIMATION DIRECTOR': 'ad', 'KEY ANIMATION DIRECTOR': 'ad',
            'ARTES KEY ANIMATION DIRECTOR': 'ad', 'KEY ANIMATION SUPERVISOR': 'ad', 'ART DIRECTOR': 'art', 'ART DIRECTORS': 'art',
            'COLOR DESIGNER': 'color', 'COLOR COORDINATOR': 'color', 'COMPOSITE DIRECTOR': 'photo', 'CINEMATOGRAPHER': 'photo',
            'CG DIRECTOR': 'cg', '3D DIRECTOR': 'cg', '3DCGI DIRECTOR': 'cg', 'EDITOR': 'edit', 'EDITING': 'edit',
            'SCENARIST': 'script', 'SCENARIO WRITER': 'script', 'SCREENPLAY': 'script'}
EN_CATS = {'Main Staff', 'Background Art', 'Photography', '3DCG', 'Editing', 'Finish Animation', 'Key Animation'}
def groups_for(role, cat):
    gs = role_groups(role or '')
    if not gs and cat == 'Key Animation': gs = {'ka'}
    if not gs and cat == '2nd Key Animation': gs = {'ka2'}
    if not gs and cat in EN_CATS and not re.search(r'[\u3040-\u30ff\u4e00-\u9fff]', role or ''):
        for part in re.split(r'\s*[,/&]\s*', (role or '').upper()):
            g = EN_ROLES.get(part.strip())
            if g: gs = gs | {g}
    return gs

def parse(path):
    d = json.load(open(path, encoding='utf-8'))
    rows = []
    for m in d.get('menus', []):
        ep = m.get('name', '')
        for cat in m.get('credits', []):
            for r in cat.get('roles', []):
                gs = groups_for(r.get('original', ''), cat.get('name'))
                for s in r.get('staff', []):
                    if not isinstance(s, dict) or s.get('isStudio') or not (s.get('ja') or s.get('en')):
                        continue
                    # KFSL plants canary entries ("Evil KFSL scraper", id null) in exports: drop them
                    if ('id' in s and s['id'] is None and not s.get('ja')) or re.search(r'kfsl|scraper', s.get('en') or '', re.I):
                        continue
                    rows.append(dict(ep=ep, date=m.get('airedDate', ''), cat=cat.get('name'), role=r.get('original', ''),
                                     groups=gs, ja=s.get('ja', ''), en=s.get('en', ''), aid=str(s.get('id', '')),
                                     pn=(s['pn'].get('ja', '') if isinstance(s.get('pn'), dict) else str(s.get('pn') or '')), nc=bool(s.get('isNC'))))
    a = d.get('anilist') or {}
    meta = dict(title=d.get('title'), native=(a.get('title') or {}).get('native', ''), slug=d.get('slug'),
                anilist=d.get('anilistId'), format=a.get('format'), start=a.get('startDate') or {},
                menus=[m.get('name') for m in d.get('menus', [])])
    return meta, rows

if __name__ == '__main__':
    B = pickle.load(open('/home/claude/work/base.pkl', 'rb'))
    persons = B['persons']
    # bangumi person index by normalized name, plus aliases from infobox
    byname = collections.defaultdict(set)
    for pid, p in persons.items():
        if p['t'] == 1: byname[norm(p['n'])].add(pid)
    sid = int(sys.argv[2]) if len(sys.argv) > 2 else None
    meta, rows = parse(sys.argv[1])
    print(meta['title'], '|', meta['native'], '| menus:', len(meta['menus']), '| person-role rows:', len(rows))
    mapped = [r for r in rows if r['groups']]
    print('rows in our role groups:', len(mapped))
    # bangumi credits for this work
    bc = collections.defaultdict(int)
    for (p, s), m in B['pmask'].items():
        if s == sid: bc[p] |= m
    G = [k for k, _ in B['GROUPS']]; BIT = {k: 1 << i for i, k in enumerate(G)}
    stats = collections.Counter(); unmatched = collections.Counter(); new_credit = collections.Counter()
    seen = set()
    for r in mapped:
        cands = byname.get(norm(r['ja'])) or (byname.get(norm(r['pn'])) if r['pn'] else None) or set()
        key = (r['ja'], tuple(sorted(r['groups'])))
        if key in seen: continue
        seen.add(key)
        if not cands:
            stats['person_not_in_bangumi'] += 1; unmatched[r['ja'] or r['en']] += 1; continue
        if len(cands) > 1: stats['ambiguous_name'] += 1
        inb = [c for c in cands if c in bc]
        for g in r['groups']:
            if any(bc[c] & BIT[g] for c in inb): stats['already_in_bangumi'] += 1
            else: stats['new_credit'] += 1; new_credit[g] += 1
    print(dict(stats)); print('new credits by role:', dict(new_credit))
    print('people not found in Bangumi:', list(unmatched)[:25])
