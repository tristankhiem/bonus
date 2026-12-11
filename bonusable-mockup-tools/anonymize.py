"""Make an anonymized design mockup from bonusable-replica/.

python anonymize.py <replica_dir> <out_dir>

Replaces (consistently across all pages and recorded responses):
  - person / client names written "LASTNAME Firstname"  -> fake names
  - the signed-in user (name, email, code, photo)          -> "Demo USER"
  - employee / user ids                                    -> fake ids
  - money amounts (1,234.56 / 1,234 / 12.34)               -> randomized, same format
UI labels (DNA, YTD, AI, OL, SM, ...) are kept.
"""
import hashlib, os, re, shutil, sys, glob, json

SRC, OUT = sys.argv[1], sys.argv[2]

U = "A-ZÀ-ÖØ-Ý"
L = "a-zß-öø-ÿ"
NAME = re.compile(
    rf"(?<![\w{U}{L}])((?:[{U}][{U}'\-]+)(?: (?:[{U}][{U}'\-]+|de|De|DE|van|VAN|da|DA|dos|DOS|del|DEL|di|DI|le|LE))*)"
    rf" ((?:[{U}][{L}'\-]+)(?:[ \-][{U}][{L}'\-]+)*)(?![\w{U}{L}])")
KEEP_FIRST = {'DNA', 'YTD', 'AI', 'OL', 'SM', 'EM', 'PO1', 'PO2', 'EUR', 'USD', 'KPI', 'TB', 'GM', 'CM', 'ID', 'HR',
              'MANAGER', 'BONUS', 'TOTAL', 'REMAINING', 'ESTIMATED', 'PAYMENT', 'UTC', 'EPM', 'API', 'JSON', 'CSV',
              'PDF', 'URL', 'IT', 'N', 'OK', 'NB', 'FX', 'BU', 'PVA011', 'MAF', 'MVC', 'CSS', 'HTML', 'YYYY', 'MM'}
KEEP_FULL = {'OL File', 'OL Delivery', 'AI Read', 'AI Prompt', 'SM Proximity'}

LAST = ['MARTIN', 'BERNARD', 'DUBOIS', 'THOMAS', 'ROBERT', 'RICHARD', 'PETIT', 'DURAND', 'LEROY', 'MOREAU', 'SIMON',
        'LAURENT', 'LEFEBVRE', 'MICHEL', 'GARCIA', 'DAVID', 'BERTRAND', 'ROUX', 'VINCENT', 'FOURNIER', 'MOREL',
        'GIRARD', 'ANDRE', 'MERCIER', 'DUPONT', 'LAMBERT', 'BONNET', 'FRANCOIS', 'MARTINEZ', 'LEGRAND', 'GARNIER',
        'FAURE', 'ROUSSEAU', 'BLANC', 'GUERIN', 'MULLER', 'HENRY', 'ROUSSEL', 'NICOLAS', 'PERRIN', 'MORIN', 'MATHIEU',
        'CLEMENT', 'GAUTHIER', 'DUMONT', 'LOPEZ', 'FONTAINE', 'CHEVALIER', 'ROBIN', 'MASSON', 'SANCHEZ', 'NGUYEN',
        'BOYER', 'DENIS', 'LEMAIRE', 'DUVAL', 'JOLY', 'GAUTIER', 'ROGER', 'ROCHE', 'ROY', 'NOEL', 'MEYER', 'LUCAS']
FIRST = ['Alex', 'Sam', 'Camille', 'Jordan', 'Lou', 'Noa', 'Eden', 'Charlie', 'Morgan', 'Robin', 'Sacha', 'Andrea',
         'Dominique', 'Claude', 'Ali', 'Jules', 'Lea', 'Hugo', 'Emma', 'Louis', 'Chloe', 'Lucas', 'Ines', 'Adam',
         'Sarah', 'Nathan', 'Julia', 'Tom', 'Anna', 'Leo', 'Mila', 'Paul', 'Nina', 'Victor', 'Clara', 'Marc', 'Lina',
         'Ethan', 'Zoe', 'Simon', 'Rose', 'Oscar', 'Alice', 'Max', 'Eva', 'Theo', 'Laura', 'Mia', 'Yann', 'Elena']

def h(s, n):
    return int(hashlib.sha1(s.encode('utf-8')).hexdigest(), 16) % n

name_map = {}
def fake_name(real):
    if real not in name_map:
        i = len(name_map)
        name_map[real] = LAST[h(real, len(LAST))] + ' ' + FIRST[(h(real[::-1], len(FIRST)) + i) % len(FIRST)]
    return name_map[real]

def rep_name(m):
    full = m.group(0)
    if full in KEEP_FULL or m.group(1).split(' ')[0] in KEEP_FIRST:
        return full
    return fake_name(full)

AMOUNT = re.compile(r"(?<![\w.,/=#%+\-:])(-?)(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d{2})(?![\w.%:/])")
def rep_amount(m):
    sign, num = m.group(1), m.group(2)
    raw = num.replace(',', '')
    dec = len(raw.split('.')[1]) if '.' in raw else 0
    v = float(raw)
    f = 0.55 + h(num, 900) / 1000.0           # 0.55 .. 1.45, deterministic per value
    nv = v * f
    s = f"{nv:,.{dec}f}" if ',' in num else f"{nv:.{dec}f}"
    return sign + s

BASE64ISH = "A-Za-z0-9+/"

def main():
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    shutil.copytree(SRC, OUT)

    targets = (glob.glob(os.path.join(OUT, '*.html')) + glob.glob(os.path.join(OUT, 'assets', 'fixtures', '*.js'))
               + [os.path.join(OUT, 'assets', 'pages.js')])
    texts = {p: open(p, encoding='utf-8').read() for p in targets}

    # ---- signed-in user ----
    avatar = ("data:image/svg+xml;base64," +
              __import__('base64').b64encode(b'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">'
                                             b'<rect width="64" height="64" fill="#cfc8d8"/><circle cx="32" cy="25" r="12" fill="#fff"/>'
                                             b'<rect x="12" y="42" width="40" height="22" rx="11" fill="#fff"/></svg>').decode())
    thumbs = set()
    for t in texts.values():
        for m in re.finditer(r'<img[^>]*?(?:alt="Thumbnail"|class="[^"]*thumbnail[^"]*")[^>]*?src="(data:image/[^"]+)"', t, re.I):
            thumbs.add(m.group(1))
        for m in re.finditer(r'<img[^>]*?src="(data:image/[^"]+)"[^>]*?(?:alt="Thumbnail"|class="[^"]*thumbnail[^"]*")', t, re.I):
            thumbs.add(m.group(1))
    user_fixed = [('Anh Khanh Linh LE', 'Demo USER'), ('ale@mantu.com', 'demo.user@example.com'), ('ALE073', 'DEM001')]

    # ---- ids ----
    ids = set()
    for t in texts.values():
        for m in re.finditer(r'(?:managerId|userId|employeeId|EmployeeId|UserId|ManagerId)(?:=|\\?"?:\\?"?|":)(\d{4,6})', t):
            ids.add(m.group(1))
        for m in re.finditer(r'GetEmployeeThumbnail/(\d{4,6})', t):
            ids.add(m.group(1))
        for m in re.finditer(r'managerId=(\d{4,6})[^<]*?</a>\s*(\d{4,6})', t):
            ids.add(m.group(2))
    id_map = {i: str(10000 + h('id' + i, 89999)) for i in sorted(ids)}

    id_re = re.compile(r"(?<![\w])(" + '|'.join(sorted(id_map, key=len, reverse=True)) + r")(?![\w])") if id_map else None
    for p, t in texts.items():
        # JSON string escapes (\r \n \t) would glue to the next word: swap them for non-letter placeholders
        t = t.replace('\\r', '\x01').replace('\\n', '\x02').replace('\\t', '\x03')
        for a, b in user_fixed:
            t = t.replace(a, b)
        for th in thumbs:
            t = t.replace(th, avatar)
        # everything below only outside data: URIs
        parts = re.split(r'(data:[\w/+.\-]+;base64,[A-Za-z0-9+/=]+)', t)
        for i in range(0, len(parts), 2):
            if id_re:
                parts[i] = id_re.sub(lambda m: id_map[m.group(1)], parts[i])
            if not p.endswith('pages.js'):
                parts[i] = NAME.sub(rep_name, parts[i])
                parts[i] = AMOUNT.sub(rep_amount, parts[i])
        texts[p] = ''.join(parts)

    # ---- pass 2: surname tokens left in file names, URL params, "Firstname LASTNAME", ALL-CAPS ----
    code_text = ''.join(open(f, encoding='utf-8', errors='ignore').read() for f in glob.glob(os.path.join(OUT, 'assets', 'js', '*.js')))
    tok_map = {}
    for real, fake in name_map.items():
        m = NAME.fullmatch(real)
        if not m:
            continue
        fl, ff = fake.split(' ', 1)
        for tok in m.group(1).split(' '):
            if len(tok) >= 3 and tok not in KEEP_FIRST and tok.lower() not in ('de', 'van', 'da', 'dos', 'del', 'di', 'le'):
                tok_map.setdefault(tok, fl)
        for tok in m.group(2).replace('-', ' ').split(' '):
            if len(tok) >= 4:
                tok_map.setdefault(tok.upper(), ff.upper())
    tok_map = {k: v for k, v in tok_map.items() if not re.search(r'(?<![A-Za-z])' + re.escape(k) + r'(?![A-Za-z])', code_text)}
    if tok_map:
        tok_re = re.compile(r'(?<![A-Za-zÀ-ÖØ-öø-ÿ])(' + '|'.join(map(re.escape, sorted(tok_map, key=len, reverse=True))) + r')(?![a-zß-öø-ÿA-ZÀ-ÖØ-Ý])')
        for p, t in texts.items():
            if p.endswith('pages.js'):
                continue
            parts = re.split(r'(data:[\w/+.\-]+;base64,[A-Za-z0-9+/=]+)', t)
            for i in range(0, len(parts), 2):
                parts[i] = tok_re.sub(lambda m: tok_map[m.group(1)], parts[i])
            texts[p] = ''.join(parts)
    print('surname tokens replaced:', len(tok_map))

    for p, t in texts.items():
        t = t.replace('\x01', '\\r').replace('\x02', '\\n').replace('\x03', '\\t')
        open(p, 'w', encoding='utf-8', newline='').write(t)

    readme = os.path.join(OUT, 'README.md')
    if os.path.exists(readme):
        r = open(readme, encoding='utf-8').read()
        r = r.replace('# Bonusable – offline read-only replica', '# Bonusable – anonymized design mockup')
        r = r.replace('- Contains real employee and bonus data: keep it internal.',
                      '- Names, ids, the signed-in user and money amounts are fake (generated). UI, layout and behaviour are the original.')
        open(readme, 'w', encoding='utf-8').write(r)

    print('names replaced:', len(name_map), '| ids replaced:', len(id_map), '| thumbnails:', len(thumbs))

main()
