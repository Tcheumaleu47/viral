# Génère src/theme-studio.generated.css : recopie chaque règle CSS du site qui contient une couleur,
# en remplaçant les violets/bleus "IA" par la palette "salle de montage". Les fichiers d'origine ne sont pas touchés.
# Usage : python3 tools/theme-studio-gen.py
import re, colorsys, glob, tinycss2, os
ROOT = os.path.join(os.path.dirname(__file__), '..', 'src')
ACC_H = 15 / 360          # orange du logo (#ff6b3d)
GRN_H = 145 / 360         # vert piste audio
def mapc(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if l < 0.16 and 0.55 < h < 0.8:          # fonds bleu nuit -> graphite
        s = min(s, 0.08); h = 0.6
    elif s < 0.25 and 0.55 < h < 0.8:        # gris bleutés -> gris neutres
        s = 0.04; h = 0.6
    elif 0.55 <= h <= 0.86 and s >= 0.25:     # bleus/violets/indigo -> orange
        h = ACC_H; s = min(1, s * 1.05)
    elif 0.42 <= h < 0.55 and s >= 0.3:       # turquoise -> vert audio
        h = GRN_H; s = min(s, 0.62)
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    return round(r * 255), round(g * 255), round(b * 255)
def hexrep(m):
    v = m.group(1)
    if len(v) in (3, 4): v = ''.join(c * 2 for c in v)
    r, g, b = int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16)
    a = v[6:8] if len(v) == 8 else ''
    nr, ng, nb = mapc(r, g, b)
    return '#%02x%02x%02x%s' % (nr, ng, nb, a)
def rgbrep(m):
    fn, r, g, b, rest = m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4)), m.group(5) or ''
    nr, ng, nb = mapc(r, g, b)
    return f'{fn}({nr}, {ng}, {nb}{rest})'
HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b')
RGB = re.compile(r'(rgba?)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*((?:,\s*[\d.]+\s*)?)\)')
def recolor(v): return RGB.sub(rgbrep, HEX.sub(hexrep, v))
def prefix(sel):
    out = []
    for s in sel.split(','):
        s = s.strip()
        if not s: continue
        if s.startswith(':root') or s.startswith('html'): out.append('html' + s[len(s.split()[0]):] if s.startswith('html') else s)
        elif s.startswith('body'): out.append('html ' + s)
        else: out.append('html ' + s)
    return ', '.join(out)
def rules(nodes):
    out = []
    for n in nodes:
        if n.type == 'qualified-rule':
            decl = tinycss2.serialize(n.content)
            parts = [d.strip() for d in decl.split(';') if d.strip()]
            keep = [p for p in parts if (HEX.search(p) or RGB.search(p)) and recolor(p) != p and ':' in p and not p.lstrip().startswith('--x')]
            if keep:
                sel = tinycss2.serialize(n.prelude).strip()
                out.append(f'{prefix(sel)} {{ ' + '; '.join(recolor(k) for k in keep) + '; }')
        elif n.type == 'at-rule' and n.lower_at_keyword in ('media', 'supports') and n.content:
            inner = rules(tinycss2.parse_rule_list(n.content, skip_whitespace=True, skip_comments=True))
            if inner: out.append(f'@{n.at_keyword} {tinycss2.serialize(n.prelude).strip()} {{\n' + '\n'.join(inner) + '\n}')
    return out
files = sorted(glob.glob(os.path.join(ROOT, '**', '*.css'), recursive=True))
skip = ('theme-studio',)
res = ['/* GÉNÉRÉ par tools/theme-studio-gen.py — ne pas modifier à la main. */']
for f in files:
    if any(s in f for s in skip): continue
    css = open(f, encoding='utf-8').read()
    r = rules(tinycss2.parse_stylesheet(css, skip_whitespace=True, skip_comments=True))
    if r: res.append(f'/* {os.path.relpath(f, ROOT)} */'); res.extend(r)
open(os.path.join(ROOT, 'theme-studio.generated.css'), 'w', encoding='utf-8').write('\n'.join(res) + '\n')
print(len(res), 'règles')
